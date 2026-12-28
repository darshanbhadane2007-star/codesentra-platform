"""GitHub OAuth 2.0 and repository analysis API routes."""

from __future__ import annotations

import base64
import re
import secrets
import urllib.parse
from typing import Any

import requests
from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field

from app.api.dependencies import CurrentUser
from app.core.config import settings
from app.services import autofix, github_oauth, repository_browser

auth_github_router = APIRouter()
github_router = APIRouter()


class GitHubAnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    owner: str = Field(..., min_length=1, max_length=100)
    repo: str = Field(..., min_length=1, max_length=100)
    baseRef: str = Field(..., min_length=1, max_length=200)
    targetRef: str = Field(..., min_length=1, max_length=200)


class GitHubRunTestsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ref: str = Field(default="main", min_length=1, max_length=200)
    workflow: str = Field(default="codesentra-verify.yml", min_length=1, max_length=100)
    selectedFiles: list[str] = Field(default_factory=list, max_length=200)


class GitHubCommitFileRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(..., min_length=1, max_length=1000)
    branch: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., max_length=512_000)
    message: str = Field(..., min_length=1, max_length=200)
    sha: str | None = Field(default=None, max_length=100)


class AutoFixPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    branch: str = Field(default="main", min_length=1, max_length=200)
    runId: int | None = Field(default=None, ge=1)
    selectedFiles: list[str] = Field(default_factory=list, max_length=50)


class AutoFixFileEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(..., min_length=1, max_length=1000)
    sha: str | None = Field(default=None, max_length=100)
    content: str = Field(..., max_length=512_000)


class AutoFixCommitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseBranch: str = Field(default="main", min_length=1, max_length=200)
    targetBranch: str | None = Field(default=None, max_length=200)
    createBranch: bool = Field(default=True)
    message: str = Field(default="fix: resolve issues detected by CodeSentra", min_length=1, max_length=200)
    files: list[AutoFixFileEdit] = Field(..., min_length=1, max_length=10)
    rerunWorkflow: str | None = Field(default="codesentra-verify.yml", max_length=100)
    selectedFiles: list[str] = Field(default_factory=list, max_length=200)


_WORKFLOW_FILE_RE = re.compile(r"^[A-Za-z0-9_.-]+\.(yml|yaml)$")


@auth_github_router.get("/available")
def available():
    return {"enabled": bool(settings.github_client_id and settings.github_client_secret)}


def start(response: Response, user_id=None):
    url = github_oauth.build_authorize_url(user_id=user_id)
    state = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)["state"][0]
    response.set_cookie("github_state", state, max_age=600, httponly=True, secure=settings.frontend_url.startswith("https://"),
                        samesite="lax", path="/api/auth/github/callback")
    response.headers["Cache-Control"] = "no-store"
    return {"authorizeUrl": url}


@auth_github_router.get("/signup")
def github_signup_or_login(response: Response) -> dict[str, str]:
    """Public endpoint: return GitHub OAuth URL to sign up or sign in with GitHub."""
    return start(response)


@auth_github_router.get("/login")
def github_login(user: CurrentUser, response: Response) -> dict[str, str]:
    """Return the GitHub OAuth authorization URL for the signed-in user."""
    return start(response, user["id"])


@auth_github_router.get("/callback")
def github_callback(
    request: Request,
    code: str | None = Query(None, min_length=1),
    error: str | None = None,
    state: str = Query(..., min_length=1),
) -> RedirectResponse:
    """Handle GitHub OAuth redirect, store token, and redirect back to frontend."""
    if not secrets.compare_digest(request.cookies.get("github_state","").encode(),state.encode()):
        raise HTTPException(400, "Please restart GitHub sign-in in this browser.")
    if error or not code:
        redirect_url = settings.frontend_url.rstrip("/") + "/login?github_error=cancelled"
    else:
        try:
            _, redirect_url = github_oauth.handle_oauth_callback(code, state)
        except HTTPException as exc:
            reason = {409: "existing", 403: "verify"}.get(exc.status_code, "failed")
            redirect_url = settings.frontend_url.rstrip("/") + "/login?github_error=" + reason
    result = RedirectResponse(url=redirect_url, status_code=302)
    result.delete_cookie("github_state", path="/api/auth/github/callback")
    return result


@github_router.get("/status")
def github_status(user: CurrentUser) -> dict[str, Any]:
    return github_oauth.get_github_status(user["id"])


@github_router.delete("/disconnect")
def github_disconnect(user: CurrentUser) -> dict[str, bool]:
    github_oauth.disconnect_github(user["id"])
    return {"disconnected": True}


@github_router.get("/repos")
def list_github_repos(user: CurrentUser) -> list[dict[str, Any]]:
    return github_oauth.list_user_repos(user["id"])


@github_router.get("/repos/{owner}/{repo}/branches")
def list_github_branches(owner: str, repo: str, user: CurrentUser) -> list[dict[str, Any]]:
    return github_oauth.list_repo_branches(user["id"], owner, repo)


@github_router.post("/analyze")
def analyze_github_repository(
    payload: GitHubAnalyzeRequest,
    user: CurrentUser,
) -> dict[str, Any]:
    return github_oauth.analyze_github_repo(
        user_id=user["id"],
        owner=payload.owner,
        repo=payload.repo,
        base_ref=payload.baseRef,
        target_ref=payload.targetRef,
    )



@github_router.get("/repos/{owner}/{repo}/summary")
def github_repository_summary(owner: str, repo: str, user: CurrentUser) -> dict[str, Any]:
    return repository_browser.repository_summary(user["id"], owner, repo)


@github_router.get("/repos/{owner}/{repo}/browse")
def github_repository_browse(owner: str, repo: str, user: CurrentUser,
                             ref: str = Query(..., min_length=1, max_length=200),
                             path: str = Query("", max_length=1000)) -> dict[str, Any]:
    return repository_browser.browse_repository(user["id"], owner, repo, ref, path)

@github_router.get("/repos/{owner}/{repo}/diff")
def revision_diff(owner: str, repo: str, user: CurrentUser,
                  base: str = Query(pattern="^[a-f0-9]{40}$"),
                  target: str = Query(pattern="^[a-f0-9]{40}$"),
                  single: bool = False):
    """Load patches on demand without storing source code in project metadata."""
    root = repository_browser._repo_base(owner, repo)
    path = f"/commits/{target}" if single else f"/compare/{base}...{target}"
    if hasattr(github_oauth, "_read_repo_for_user"):
        result = github_oauth._read_repo_for_user(
            user["id"],
            root[len(github_oauth.GITHUB_API_URL):] + path,
            github_oauth._get_user_token(user["id"]),
        )
    elif hasattr(github_oauth, "_read_repo"):
        result = github_oauth._read_repo(root[len(github_oauth.GITHUB_API_URL):] + path,
                                         github_oauth._get_user_token(user["id"]))
    else:
        result = repository_browser._get(root + path, user["id"])
    if not isinstance(result, dict) or not isinstance(result.get("files"), list):
        raise HTTPException(502, "Diff unavailable")
    return [{"path": f["filename"], "patch": f.get("patch")} for f in result["files"]]


@github_router.get("/repos/{owner}/{repo}/compare-status")
def compare_status(
    owner: str,
    repo: str,
    user: CurrentUser,
    base: str = Query(..., min_length=1, max_length=200),
    head: str = Query(..., min_length=1, max_length=200),
) -> dict[str, Any]:
    """Compare two branches/commits and report ahead/behind/diverged merge status."""
    root = repository_browser._repo_base(owner, repo)
    url = f"{root}/compare/{urllib.parse.quote(base, safe='')}...{urllib.parse.quote(head, safe='')}"
    data = repository_browser._get(url, user["id"])
    if not isinstance(data, dict):
        raise HTTPException(502, "Comparison unavailable.")
    st = str(data.get("status") or "unknown")
    merge_base = data.get("merge_base_commit") if isinstance(data.get("merge_base_commit"), dict) else {}
    return {
        "status": st,
        "aheadBy": int(data.get("ahead_by") or 0),
        "behindBy": int(data.get("behind_by") or 0),
        "totalCommits": int(data.get("total_commits") or 0),
        "mergeBaseSha": str(merge_base.get("sha") or "")[:12],
        "conflictHint": st == "diverged",
        "filesCount": len(data.get("files") or []),
    }


@github_router.get("/repos/{owner}/{repo}/pulls/{number}")
def pull_merge_status(owner: str, repo: str, number: int, user: CurrentUser) -> dict[str, Any]:
    """Return live mergeability and conflict status for a pull request."""
    if number < 1:
        raise HTTPException(422, "Invalid pull request number.")
    root = repository_browser._repo_base(owner, repo)
    data = repository_browser._get(f"{root}/pulls/{number}", user["id"])
    if not isinstance(data, dict):
        raise HTTPException(502, "Pull request unavailable.")
    return {
        "number": data.get("number", number),
        "title": data.get("title", ""),
        "state": data.get("state", "open"),
        "merged": bool(data.get("merged")),
        "mergeable": data.get("mergeable"),
        "mergeableState": str(data.get("mergeable_state") or "unknown"),
        "changedFiles": int(data.get("changed_files") or 0),
        "additions": int(data.get("additions") or 0),
        "deletions": int(data.get("deletions") or 0),
        "htmlUrl": data.get("html_url"),
    }


@github_router.put("/repos/{owner}/{repo}/file")
def commit_file_to_github(
    owner: str,
    repo: str,
    payload: GitHubCommitFileRequest,
    user: CurrentUser,
) -> dict[str, Any]:
    """Commit and push a file edit directly to GitHub via the Contents API."""
    parts = payload.path.split("/")
    if (
        "\\" in payload.path
        or payload.path.startswith("/")
        or any(part in ("", ".", "..", ".git") for part in parts)
        or any(ord(c) < 32 for c in payload.path + payload.branch + payload.message)
    ):
        raise HTTPException(422, "Invalid repository file path or branch.")
    root = repository_browser._repo_base(owner, repo)
    token = github_oauth._get_user_token(user["id"])
    if not token:
        raise HTTPException(409, "Connect your GitHub account first to push changes.")
    encoded_path = "/".join(urllib.parse.quote(p, safe="") for p in parts)
    body: dict[str, Any] = {
        "message": payload.message.strip(),
        "content": base64.b64encode(payload.content.encode("utf-8")).decode("ascii"),
        "branch": payload.branch,
    }
    if payload.sha:
        body["sha"] = payload.sha
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    target_branch = payload.branch
    try:
        resp = requests.put(
            f"{root}/contents/{encoded_path}",
            headers=headers,
            json=body,
            timeout=20,
            allow_redirects=False,
        )
        # If the selected branch doesn't exist, retry against the repo's real default branch
        if resp.status_code == 404:
            meta_resp = requests.get(root, headers=headers, timeout=10, allow_redirects=False)
            if meta_resp.status_code == 200:
                default_branch = str((meta_resp.json() or {}).get("default_branch") or "")
                if default_branch and default_branch != target_branch:
                    target_branch = default_branch
                    body["branch"] = target_branch
                    resp = requests.put(
                        f"{root}/contents/{encoded_path}",
                        headers=headers,
                        json=body,
                        timeout=20,
                        allow_redirects=False,
                    )
    except requests.RequestException as exc:
        raise HTTPException(502, "Could not reach GitHub API.") from exc
    if resp.status_code in (200, 201):
        res = resp.json()
        commit = res.get("commit") if isinstance(res.get("commit"), dict) else {}
        content = res.get("content") if isinstance(res.get("content"), dict) else {}
        return {
            "path": payload.path,
            "branch": target_branch,
            "commitSha": str(commit.get("sha") or "")[:12],
            "contentSha": str(content.get("sha") or ""),
            "htmlUrl": commit.get("html_url") or f"https://github.com/{owner}/{repo}/blob/{urllib.parse.quote(target_branch, safe='')}/{encoded_path}",
        }
    gh_msg = ""
    try:
        gh_msg = str((resp.json() or {}).get("message") or "")
    except Exception:
        pass
    is_workflow = payload.path.startswith(".github/workflows/")
    if resp.status_code == 409:
        raise HTTPException(409, "File changed on GitHub since you opened it (conflict). Refresh the file and retry.")
    if resp.status_code in (401, 403) or (resp.status_code == 404 and is_workflow):
        hint = (
            " Disconnect and reconnect GitHub in Settings to grant 'workflow' permission."
            if is_workflow
            else " Ensure your account has write access and 'repo' scope."
        )
        raise HTTPException(403, f"GitHub refused creating/updating '{payload.path}' ({resp.status_code}: {gh_msg or 'missing permission'}).{hint}")
    if resp.status_code == 404:
        raise HTTPException(404, f"Repository or branch '{target_branch}' not found on GitHub. ({gh_msg or 'check repository access'})")
    raise HTTPException(502, f"GitHub commit failed ({resp.status_code}: {gh_msg}).")


@github_router.get("/repos/{owner}/{repo}/workflows")
def list_workflows(owner: str, repo: str, user: CurrentUser) -> list[dict[str, Any]]:
    """List actual GitHub Actions workflow files on the selected repository."""
    root = repository_browser._repo_base(owner, repo)
    try:
        data = repository_browser._get(f"{root}/actions/workflows", user["id"])
    except HTTPException as exc:
        if exc.status_code in (403, 404):
            return []
        raise
    rows = data.get("workflows") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return []
    out: list[dict[str, Any]] = []
    for item in rows:
        path = str(item.get("path") or "")
        filename = path.rsplit("/", 1)[-1]
        if not filename.endswith((".yml", ".yaml")):
            continue
        out.append({
            "id": item.get("id"),
            "name": item.get("name") or filename,
            "path": path,
            "filename": filename,
            "state": item.get("state") or "unknown",
        })
    return out


@github_router.get("/repos/{owner}/{repo}/runs/{run_id}/jobs")
def get_run_jobs(owner: str, repo: str, run_id: int, user: CurrentUser) -> dict[str, Any]:
    """Fetch real GitHub Actions jobs and steps for a workflow run."""
    if run_id < 1:
        raise HTTPException(422, "Invalid workflow run ID.")
    root = repository_browser._repo_base(owner, repo)
    data = repository_browser._get(f"{root}/actions/runs/{run_id}/jobs", user["id"])
    raw_jobs = data.get("jobs") if isinstance(data, dict) else None
    if not isinstance(raw_jobs, list):
        return {"jobs": []}
    jobs = []
    for job in raw_jobs:
        steps = [
            {
                "number": s.get("number"),
                "name": s.get("name") or f"Step {s.get('number')}",
                "status": s.get("status") or "queued",
                "conclusion": s.get("conclusion"),
            }
            for s in (job.get("steps") or [])
            if isinstance(s, dict)
        ]
        jobs.append({
            "id": job.get("id"),
            "name": job.get("name") or "job",
            "status": job.get("status") or "queued",
            "conclusion": job.get("conclusion"),
            "startedAt": job.get("started_at"),
            "completedAt": job.get("completed_at"),
            "htmlUrl": job.get("html_url"),
            "steps": steps,
        })
    return {"jobs": jobs}


@github_router.post("/repos/{owner}/{repo}/auto-fix/plan")
def create_autofix_plan(
    owner: str,
    repo: str,
    payload: AutoFixPlanRequest,
    user: CurrentUser,
) -> dict[str, Any]:
    """Inspect failed CI steps and ML-selected files, returning real diagnostics & proposed fixes."""
    repository_browser._repo_base(owner, repo)
    token = github_oauth._get_user_token(user["id"])
    if not token:
        raise HTTPException(409, "Connect your GitHub account first to inspect files and propose fixes.")
    return autofix.build_autofix_plan(
        owner=owner,
        repo=repo,
        branch=payload.branch,
        selected_files=payload.selectedFiles,
        run_id=payload.runId,
        token=token,
    )


@github_router.post("/repos/{owner}/{repo}/auto-fix/commit")
def commit_autofix_and_rerun(
    owner: str,
    repo: str,
    payload: AutoFixCommitRequest,
    user: CurrentUser,
) -> dict[str, Any]:
    """Commit approved fixes to GitHub (new fix branch by default) and re-run workflow tests."""
    repository_browser._repo_base(owner, repo)
    token = github_oauth._get_user_token(user["id"])
    if not token:
        raise HTTPException(409, "Connect your GitHub account first to commit fixes.")
    return autofix.commit_and_rerun(
        owner=owner,
        repo=repo,
        base_branch=payload.baseBranch,
        target_branch=payload.targetBranch,
        create_branch=payload.createBranch,
        message=payload.message,
        files=[f.model_dump() for f in payload.files],
        rerun_workflow=payload.rerunWorkflow,
        selected_files=payload.selectedFiles,
        token=token,
    )


@github_router.post("/repos/{owner}/{repo}/run-tests", status_code=202)
def run_tests_via_actions(
    owner: str,
    repo: str,
    payload: GitHubRunTestsRequest,
    user: CurrentUser,
) -> dict[str, Any]:
    """Trigger a real GitHub Actions workflow_dispatch run on the selected repository."""
    if not _WORKFLOW_FILE_RE.fullmatch(payload.workflow):
        raise HTTPException(400, "Workflow filename must be a simple .yml or .yaml file name.")
    root = repository_browser._repo_base(owner, repo)
    token = github_oauth._get_user_token(user["id"])
    if not token:
        raise HTTPException(409, "Connect your GitHub account first to trigger workflow runs.")
    url = f"{root}/actions/workflows/{urllib.parse.quote(payload.workflow, safe='')}/dispatches"
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    target_ref = payload.ref
    try:
        resp = requests.post(url, headers=headers, json={"ref": target_ref}, timeout=15, allow_redirects=False)
        # If the comparison branch lacks the workflow file, fall back to the repo's default branch
        if resp.status_code in (404, 422):
            meta_resp = requests.get(root, headers=headers, timeout=10, allow_redirects=False)
            if meta_resp.status_code == 200:
                default_branch = str((meta_resp.json() or {}).get("default_branch") or "")
                if default_branch and default_branch != target_ref:
                    target_ref = default_branch
                    resp = requests.post(url, headers=headers, json={"ref": target_ref}, timeout=15, allow_redirects=False)
    except requests.RequestException as exc:
        raise HTTPException(502, "Could not reach GitHub Actions API.") from exc
    if resp.status_code == 204:
        return {
            "dispatched": True,
            "workflow": payload.workflow,
            "ref": target_ref,
            "selectedCount": len(payload.selectedFiles),
            "actionsUrl": f"https://github.com/{owner}/{repo}/actions/workflows/{payload.workflow}",
        }
    if resp.status_code == 404:
        raise HTTPException(
            404,
            f"Workflow '{payload.workflow}' not found on {owner}/{repo} or missing Actions permission.",
        )
    if resp.status_code == 422:
        raise HTTPException(
            422,
            f"Workflow '{payload.workflow}' does not support workflow_dispatch on ref '{payload.ref}'.",
        )
    if resp.status_code in (401, 403):
        raise HTTPException(
            403,
            "GitHub denied workflow dispatch. Ensure your account has Actions write access on this repository.",
        )
    raise HTTPException(502, f"GitHub Actions dispatch failed ({resp.status_code}).")


@github_router.get("/repos/{owner}/{repo}/history/{kind}")
def history(owner: str, repo: str, user: CurrentUser, kind: str, page: int = Query(1, ge=1, le=100)):
    if kind not in {"commits", "pulls", "issues", "actions"}:
        raise HTTPException(404, "Unknown history")
    root = repository_browser._repo_base(owner, repo)
    if kind == "actions":
        data = repository_browser._get(f"{root}/actions/runs?per_page=20&page={page}", user["id"])
        runs = data.get("workflow_runs") if isinstance(data, dict) else None
        if not isinstance(runs, list):
            raise HTTPException(502, "Workflow runs unavailable")
        return [
            {
                "id": item.get("id"),
                "number": item.get("run_number"),
                "title": item.get("display_title") or item.get("name") or f"Run #{item.get('run_number')}",
                "name": item.get("name"),
                "status": item.get("status"),
                "conclusion": item.get("conclusion"),
                "branch": item.get("head_branch"),
                "target": item.get("head_sha") or "",
                "base": item.get("head_sha") or "",
                "author": (item.get("actor") or {}).get("login"),
                "updatedAt": item.get("updated_at") or item.get("created_at"),
                "htmlUrl": item.get("html_url"),
            }
            for item in runs
        ]
    suffix = "state=all&" if kind in {"pulls", "issues"} else ""
    data = repository_browser._get(f"{root}/{kind}?{suffix}per_page=30&page={page}", user["id"])
    if not isinstance(data, list):
        raise HTTPException(502, "History unavailable")
    if kind == "pulls":
        return [
            {
                "title": item["title"],
                "number": item["number"],
                "base": item["base"]["sha"],
                "target": item["head"]["sha"],
                "baseRef": item["base"].get("ref"),
                "headRef": item["head"].get("ref"),
                "state": item.get("state"),
                "draft": bool(item.get("draft")),
                "author": (item.get("user") or {}).get("login"),
                "updatedAt": item.get("updated_at"),
                "htmlUrl": item.get("html_url"),
            }
            for item in data
        ]
    if kind == "issues":
        return [
            {
                "title": item["title"],
                "number": item["number"],
                "state": item.get("state"),
                "author": (item.get("user") or {}).get("login"),
                "comments": item.get("comments", 0),
                "labels": [lbl.get("name") for lbl in (item.get("labels") or []) if isinstance(lbl, dict) and lbl.get("name")],
                "updatedAt": item.get("updated_at"),
                "htmlUrl": item.get("html_url"),
            }
            for item in data
            if "pull_request" not in item
        ]
    return [
        {
            "title": item["commit"]["message"].splitlines()[0] if item["commit"]["message"] else item["sha"],
            "target": item["sha"],
            "base": item["sha"],
            "author": (item.get("author") or {}).get("login") or ((item.get("commit") or {}).get("author") or {}).get("name"),
            "updatedAt": ((item.get("commit") or {}).get("author") or {}).get("date"),
            "htmlUrl": item.get("html_url"),
        }
        for item in data
    ]
