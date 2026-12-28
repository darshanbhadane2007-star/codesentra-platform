"""Real error diagnostics, optional AI patch proposal, commit, and test re-run."""

from __future__ import annotations

import ast
import base64
import json
import os
import re
import time
import urllib.parse
from typing import Any

import requests
from fastapi import HTTPException

GITHUB_API = "https://api.github.com"
MAX_FILES = 6
MAX_FILE_BYTES = 64_000
_SAFE_BRANCH_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,120}$")
_SAFE_MODEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
_WORKFLOW_FILE_RE = re.compile(r"^[A-Za-z0-9_.-]+\.(yml|yaml)$")


def _gh_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def _validate_path(path: str) -> list[str]:
    parts = path.split("/")
    if (
        not path
        or "\\" in path
        or path.startswith("/")
        or any(p in ("", ".", "..", ".git") for p in parts)
        or any(ord(c) < 32 for c in path)
    ):
        raise HTTPException(422, f"Invalid repository file path: {path}")
    return parts


def _detect_ai_provider() -> tuple[str | None, str | None]:
    if os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY"):
        return "gemini", os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if os.getenv("ANTHROPIC_API_KEY"):
        return "anthropic", os.getenv("ANTHROPIC_API_KEY")
    if os.getenv("OPENAI_API_KEY"):
        return "openai", os.getenv("OPENAI_API_KEY")
    return None, None


def _diagnose_file(path: str, content: str) -> tuple[list[dict[str, Any]], str]:
    """Run deterministic, real static checks; return (diagnostics, safely_fixed_content)."""
    diags: list[dict[str, Any]] = []
    proposed = content
    lower = path.lower()

    if lower.endswith(".py"):
        try:
            ast.parse(content, filename=path)
        except SyntaxError as exc:
            diags.append({
                "path": path,
                "line": exc.lineno or 1,
                "severity": "error",
                "message": f"Python SyntaxError: {exc.msg}",
            })
        if "\t" in content:
            tab_lines = [i + 1 for i, ln in enumerate(content.splitlines()) if ln.startswith("\t")]
            if tab_lines:
                diags.append({
                    "path": path,
                    "line": tab_lines[0],
                    "severity": "warning",
                    "message": f"Leading tab indentation on {len(tab_lines)} line(s); Python expects 4 spaces.",
                })
                proposed = "\n".join(
                    re.sub(r"^\t+", lambda m: "    " * len(m.group(0)), ln)
                    for ln in proposed.splitlines()
                ) + ("\n" if content.endswith("\n") else "")
    elif lower.endswith(".json"):
        try:
            json.loads(content)
        except json.JSONDecodeError as exc:
            diags.append({
                "path": path,
                "line": exc.lineno,
                "severity": "error",
                "message": f"JSON error: {exc.msg}",
            })
    elif lower.endswith((".yml", ".yaml")):
        for idx, line in enumerate(content.splitlines(), start=1):
            if "\t" in line[: len(line) - len(line.lstrip())]:
                diags.append({
                    "path": path,
                    "line": idx,
                    "severity": "error",
                    "message": "YAML does not allow tab characters for indentation.",
                })
        fixed_lines = [
            re.sub(r"^\t+", lambda m: "  " * len(m.group(0)), ln)
            for ln in proposed.splitlines()
        ]
        if fixed_lines != proposed.splitlines():
            proposed = "\n".join(fixed_lines) + ("\n" if content.endswith("\n") else "")
        if re.search(r"actions/(checkout|setup-node|setup-python)@v[1-4]\b", proposed):
            diags.append({
                "path": path,
                "line": 1,
                "severity": "warning",
                "message": "Uses older GitHub Action major version (Node 20 deprecation warning on newer runners).",
            })
    elif lower.endswith((".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs")):
        # Fast bracket balance check without executing untrusted code
        stack: list[tuple[str, int]] = []
        pairs = {")": "(", "]": "[", "}": "{"}
        in_str: str | None = None
        escaped = False
        for line_no, line in enumerate(content.splitlines(), start=1):
            if line.strip().startswith("//"):
                continue
            for ch in line:
                if escaped:
                    escaped = False
                    continue
                if ch == "\\":
                    escaped = True
                    continue
                if in_str:
                    if ch == in_str:
                        in_str = None
                    continue
                if ch in ("'", '"', "`"):
                    in_str = ch
                elif ch in "([{":
                    stack.append((ch, line_no))
                elif ch in pairs:
                    if not stack or stack[-1][0] != pairs[ch]:
                        diags.append({
                            "path": path,
                            "line": line_no,
                            "severity": "error",
                            "message": f"Unmatched closing '{ch}'.",
                        })
                        break
                    stack.pop()
        if stack:
            ch, line_no = stack[-1]
            diags.append({
                "path": path,
                "line": line_no,
                "severity": "error",
                "message": f"Unclosed '{ch}' starting near line {line_no}.",
            })

    if proposed and not proposed.endswith("\n"):
        proposed = proposed + "\n"
        diags.append({
            "path": path,
            "line": len(content.splitlines()) or 1,
            "severity": "info",
            "message": "Missing trailing newline at end of file (safe auto-fix applied).",
        })

    return diags, proposed


def _extract_json_block(text: str) -> dict[str, Any] | None:
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.DOTALL)
    raw = fence.group(1) if fence else text
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        return None


def _call_ai_fixer(
    provider: str,
    api_key: str,
    failed_steps: list[str],
    diagnostics: list[dict[str, Any]],
    files: list[dict[str, Any]],
) -> dict[str, dict[str, str]]:
    """Ask the configured AI provider for minimal, validated patches. Returns {path: {content, summary}}."""
    prompt_files = [
        {"path": f["path"], "content": f["original"]}
        for f in files
        if len(f["original"]) <= 24_000
    ]
    if not prompt_files:
        return {}

    user_msg = (
        "Fix ONLY real errors causing test/CI failures or static diagnostics in these files. "
        "Keep changes minimal and preserve all existing behavior. "
        "Return strict JSON: {\"fixes\":[{\"path\":\"...\",\"summary\":\"...\",\"content\":\"<full fixed file>\"}]}. "
        "Include only files that actually need edits. Never invent fake tests or suppress assertions.\n\n"
        f"Failed CI steps: {json.dumps(failed_steps)}\n"
        f"Static diagnostics: {json.dumps(diagnostics)}\n"
        f"Files: {json.dumps(prompt_files)}"
    )

    text = ""
    if provider == "anthropic":
        r = requests.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-20250514"),
                "max_tokens": 4096,
                "messages": [{"role": "user", "content": user_msg}],
            },
            timeout=45,
            allow_redirects=False,
        )
        r.raise_for_status()
        parts = (r.json() or {}).get("content") or []
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
    elif provider == "openai":
        r = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={
                "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                "response_format": {"type": "json_object"},
                "messages": [{"role": "user", "content": user_msg}],
            },
            timeout=45,
            allow_redirects=False,
        )
        r.raise_for_status()
        choices = (r.json() or {}).get("choices") or []
        text = choices[0]["message"]["content"] if choices else ""
    elif provider == "gemini":
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        if not _SAFE_MODEL_RE.fullmatch(model):
            raise ValueError("Invalid GEMINI_MODEL configuration.")
        r = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
            json={
                "contents": [{"parts": [{"text": user_msg}]}],
                "generationConfig": {"responseMimeType": "application/json"},
            },
            timeout=45,
            allow_redirects=False,
        )
        r.raise_for_status()
        cands = (r.json() or {}).get("candidates") or []
        parts = (((cands[0] if cands else {}).get("content") or {}).get("parts") or [])
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))

    data = _extract_json_block(text)
    if not data or not isinstance(data.get("fixes"), list):
        return {}

    allowed = {f["path"] for f in prompt_files}
    validated: dict[str, dict[str, str]] = {}
    for item in data["fixes"]:
        if not isinstance(item, dict):
            continue
        p = str(item.get("path") or "")
        new_content = item.get("content")
        summary = str(item.get("summary") or "Proposed fix").strip()[:240]
        if p not in allowed or not isinstance(new_content, str):
            continue
        # Validate syntax before ever proposing the patch
        if p.endswith(".py"):
            try:
                ast.parse(new_content, filename=p)
            except SyntaxError:
                continue
        elif p.endswith(".json"):
            try:
                json.loads(new_content)
            except json.JSONDecodeError:
                continue
        validated[p] = {"content": new_content, "summary": summary}
    return validated


def _fetch_file(root: str, path: str, branch: str, token: str) -> dict[str, Any] | None:
    parts = _validate_path(path)
    encoded = "/".join(urllib.parse.quote(p, safe="") for p in parts)
    url = f"{root}/contents/{encoded}?ref={urllib.parse.quote(branch, safe='')}"
    r = requests.get(url, headers=_gh_headers(token), timeout=15, allow_redirects=False)
    if r.status_code != 200:
        return None
    data = r.json()
    if not isinstance(data, dict) or data.get("type") != "file":
        return None
    if int(data.get("size") or 0) > MAX_FILE_BYTES:
        return None
    raw_b64 = str(data.get("content") or "")
    try:
        text = base64.b64decode(raw_b64).decode("utf-8")
    except Exception:
        return None
    return {"path": path, "sha": str(data.get("sha") or ""), "content": text}


def _fetch_failed_steps(root: str, run_id: int | None, token: str) -> tuple[int | None, list[str]]:
    headers = _gh_headers(token)
    target_id = run_id
    if not target_id:
        r = requests.get(f"{root}/actions/runs?per_page=10", headers=headers, timeout=12, allow_redirects=False)
        if r.status_code == 200:
            for run in (r.json() or {}).get("workflow_runs") or []:
                if run.get("conclusion") in ("failure", "timed_out"):
                    target_id = int(run["id"])
                    break
    if not target_id:
        return None, []
    jr = requests.get(f"{root}/actions/runs/{target_id}/jobs", headers=headers, timeout=12, allow_redirects=False)
    if jr.status_code != 200:
        return target_id, []
    failed: list[str] = []
    for job in (jr.json() or {}).get("jobs") or []:
        job_name = str(job.get("name") or "job")
        for step in job.get("steps") or []:
            if step.get("conclusion") in ("failure", "timed_out"):
                failed.append(f"{job_name} / {step.get('name', 'step')}")
    return target_id, failed


def build_autofix_plan(
    owner: str,
    repo: str,
    branch: str,
    selected_files: list[str],
    run_id: int | None,
    token: str,
) -> dict[str, Any]:
    root = f"{GITHUB_API}/repos/{urllib.parse.quote(owner, safe='')}/{urllib.parse.quote(repo, safe='')}"
    resolved_run_id, failed_steps = _fetch_failed_steps(root, run_id, token)

    candidates: list[str] = []
    for f in selected_files:
        if f and f not in candidates:
            candidates.append(f)
        if len(candidates) >= MAX_FILES:
            break

    fetched: list[dict[str, Any]] = []
    all_diags: list[dict[str, Any]] = []
    effective_branch = branch

    for path in candidates:
        item = _fetch_file(root, path, effective_branch, token)
        if item is None and effective_branch != "main":
            item = _fetch_file(root, path, "main", token)
            if item is not None:
                effective_branch = "main"
        if item is None:
            all_diags.append({
                "path": path,
                "line": 1,
                "severity": "warning",
                "message": f"File could not be read from branch '{branch}' on GitHub.",
            })
            continue
        diags, safe_fixed = _diagnose_file(path, item["content"])
        all_diags.extend(diags)
        fetched.append({
            "path": path,
            "sha": item["sha"],
            "original": item["content"],
            "proposed": safe_fixed,
            "summary": "Deterministic static hygiene fix" if safe_fixed != item["content"] else "No static issues detected",
            "changed": safe_fixed != item["content"],
            "diagnostics": diags,
        })

    provider, api_key = _detect_ai_provider()
    mode = "static"
    used_provider: str | None = None
    note = (
        "Running real static diagnostics (no AI API key configured on server). "
        "Review findings, edit any file directly if needed, then commit & re-run tests."
    )

    if provider and api_key and fetched:
        try:
            ai_fixes = _call_ai_fixer(provider, api_key, failed_steps, all_diags, fetched)
            mode = "ai"
            used_provider = provider
            applied = 0
            for row in fetched:
                fix = ai_fixes.get(row["path"])
                if fix and fix["content"] != row["original"]:
                    row["proposed"] = fix["content"]
                    row["summary"] = fix["summary"]
                    row["changed"] = True
                    applied += 1
            note = (
                f"AI fixer ({provider}) proposed {applied} validated patch(es). "
                "Review the diff before committing and re-running tests."
            )
        except Exception as exc:
            note = f"AI fixer ({provider}) unavailable ({type(exc).__name__}). Showing real static diagnostics instead."

    return {
        "mode": mode,
        "provider": used_provider,
        "branch": effective_branch,
        "runId": resolved_run_id,
        "failedSteps": failed_steps,
        "diagnostics": all_diags,
        "files": fetched,
        "note": note,
    }


def _create_branch(root: str, base_branch: str, new_branch: str, token: str) -> str:
    headers = _gh_headers(token)
    effective_base = base_branch
    ref_r = requests.get(
        f"{root}/git/ref/heads/{urllib.parse.quote(effective_base, safe='/')}",
        headers=headers,
        timeout=15,
        allow_redirects=False,
    )
    if ref_r.status_code != 200:
        # Fall back to repo's real default branch if base_branch was a commit SHA or missing branch
        meta_r = requests.get(root, headers=headers, timeout=10, allow_redirects=False)
        if meta_r.status_code == 200:
            default_branch = str((meta_r.json() or {}).get("default_branch") or "")
            if default_branch and default_branch != effective_base:
                effective_base = default_branch
                ref_r = requests.get(
                    f"{root}/git/ref/heads/{urllib.parse.quote(effective_base, safe='/')}",
                    headers=headers,
                    timeout=15,
                    allow_redirects=False,
                )
    if ref_r.status_code != 200:
        raise HTTPException(404, f"Base branch '{base_branch}' not found on GitHub.")
    base_sha = ((ref_r.json() or {}).get("object") or {}).get("sha")
    if not base_sha:
        raise HTTPException(502, "Could not resolve base branch commit SHA.")
    create_r = requests.post(
        f"{root}/git/refs",
        headers=headers,
        json={"ref": f"refs/heads/{new_branch}", "sha": base_sha},
        timeout=15,
        allow_redirects=False,
    )
    if create_r.status_code not in (200, 201):
        msg = ""
        try:
            msg = str((create_r.json() or {}).get("message") or "")
        except Exception:
            pass
        raise HTTPException(502, f"Could not create branch '{new_branch}' ({create_r.status_code}: {msg}).")
    return effective_base


def commit_and_rerun(
    owner: str,
    repo: str,
    base_branch: str,
    target_branch: str | None,
    create_branch: bool,
    message: str,
    files: list[dict[str, Any]],
    rerun_workflow: str | None,
    selected_files: list[str],
    token: str,
) -> dict[str, Any]:
    if not files:
        raise HTTPException(400, "No modified files provided to commit.")
    root = f"{GITHUB_API}/repos/{urllib.parse.quote(owner, safe='')}/{urllib.parse.quote(repo, safe='')}"
    headers = _gh_headers(token)

    branch = target_branch or base_branch
    effective_base = base_branch
    if create_branch:
        stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
        branch = f"codesentra/fix-{stamp}"
        effective_base = _create_branch(root, base_branch, branch, token)
    elif not _SAFE_BRANCH_RE.fullmatch(branch):
        raise HTTPException(422, "Invalid target branch name.")

    committed: list[dict[str, str]] = []
    for entry in files:
        path = str(entry.get("path") or "")
        content = entry.get("content")
        sha = entry.get("sha")
        if not isinstance(content, str):
            raise HTTPException(422, f"Invalid content for {path}")
        parts = _validate_path(path)
        encoded = "/".join(urllib.parse.quote(p, safe="") for p in parts)
        body: dict[str, Any] = {
            "message": message.strip() or f"fix: update {path} via CodeSentra",
            "content": base64.b64encode(content.encode("utf-8")).decode("ascii"),
            "branch": branch,
        }
        if sha:
            body["sha"] = str(sha)
        resp = requests.put(f"{root}/contents/{encoded}", headers=headers, json=body, timeout=20, allow_redirects=False)
        if resp.status_code not in (200, 201):
            gh_msg = ""
            try:
                gh_msg = str((resp.json() or {}).get("message") or "")
            except Exception:
                pass
            raise HTTPException(
                resp.status_code if resp.status_code in (403, 404, 409) else 502,
                f"GitHub refused committing '{path}' on '{branch}' ({resp.status_code}: {gh_msg}).",
            )
        res = resp.json() or {}
        commit_obj = res.get("commit") if isinstance(res.get("commit"), dict) else {}
        committed.append({
            "path": path,
            "commitSha": str(commit_obj.get("sha") or "")[:12],
            "htmlUrl": str(commit_obj.get("html_url") or ""),
        })

    dispatched = False
    actions_url = None
    dispatch_error = None
    if rerun_workflow and _WORKFLOW_FILE_RE.fullmatch(rerun_workflow):
        dr = requests.post(
            f"{root}/actions/workflows/{urllib.parse.quote(rerun_workflow, safe='')}/dispatches",
            headers=headers,
            json={"ref": branch},
            timeout=15,
            allow_redirects=False,
        )
        if dr.status_code == 204:
            dispatched = True
            actions_url = f"https://github.com/{owner}/{repo}/actions/workflows/{rerun_workflow}"
        else:
            dispatch_error = f"Workflow dispatch returned HTTP {dr.status_code} on branch '{branch}'."

    compare_url = (
        f"https://github.com/{owner}/{repo}/compare/{urllib.parse.quote(effective_base, safe='')}...{urllib.parse.quote(branch, safe='')}"
        if create_branch
        else f"https://github.com/{owner}/{repo}/commits/{urllib.parse.quote(branch, safe='')}"
    )

    return {
        "branch": branch,
        "baseBranch": effective_base,
        "createdBranch": create_branch,
        "committed": committed,
        "compareUrl": compare_url,
        "dispatched": dispatched,
        "actionsUrl": actions_url,
        "dispatchError": dispatch_error,
        "selectedCount": len(selected_files),
    }
