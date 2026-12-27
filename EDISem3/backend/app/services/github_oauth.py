"""GitHub OAuth 2.0 flow and direct GitHub repository analysis using trained ML models."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.security import create_access_token
from app.db.database import get_connection
from app.services.local_git import _changed_files, _test_candidates

_ML_ROOT = Path(__file__).resolve().parents[3] / "ml"
if str(_ML_ROOT) not in sys.path:
    sys.path.insert(0, str(_ML_ROOT))

from codesentra_ml.defect_risk import predict_defect_risk  # noqa: E402
from codesentra_ml.predict import predict as ml_predict  # noqa: E402

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_API_URL = "https://api.github.com"
_ALLOWED_GITHUB_HOSTS = {"github.com", "api.github.com"}
_OWNER_REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_STATE_TTL_SECONDS = 600


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url, code, f"Refusing redirect ({code})", headers, fp)


def _validate_owner_repo(owner: str, repo: str) -> None:
    for part in (owner, repo):
        if (
            not part
            or part in (".", "..")
            or part.startswith("-")
            or not _OWNER_REPO_RE.fullmatch(part)
        ):
            raise HTTPException(status_code=422, detail="Invalid repository owner or name.")


def _validate_ref(ref: str) -> None:
    if (
        not ref
        or len(ref) > 200
        or ref.startswith("-")
        or ".." in ref
        or any(ord(ch) < 32 or ord(ch) == 127 for ch in ref)
    ):
        raise HTTPException(status_code=422, detail="Invalid Git branch or commit reference.")


def _validate_github_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in _ALLOWED_GITHUB_HOSTS or parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="Disallowed outbound GitHub URL.")


def _consume_state(state: str) -> str:
    """Verify and atomically consume an OAuth state value so it cannot be replayed."""
    subject = _verify_state(state)
    digest = hashlib.sha256(state.encode("utf-8")).hexdigest()
    now = int(time.time())
    with get_connection() as connection:
        connection.execute(
            "CREATE TABLE IF NOT EXISTS consumed_oauth_states (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)"
        )
        connection.execute("DELETE FROM consumed_oauth_states WHERE expires <= ?", (now,))
        cursor = connection.execute(
            "INSERT OR IGNORE INTO consumed_oauth_states (digest, expires) VALUES (?, ?)",
            (digest, now + _STATE_TTL_SECONDS),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=400, detail="OAuth state was already used. Please restart sign-in.")
    return subject


def _sign_state(subject: str) -> str:
    ts = str(int(time.time()))
    payload = f"{subject}:{secrets.token_hex(16)}|{ts}"
    sig = hmac.new(
        settings.jwt_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{payload}|{sig}"


def _verify_state(state: str) -> str:
    parts = state.split("|", 2)
    if len(parts) != 3:
        raise HTTPException(status_code=400, detail="Invalid OAuth state parameter.")
    subject, ts_str, sig = parts
    expected = hmac.new(
        settings.jwt_secret.encode("utf-8"),
        f"{subject}|{ts_str}".encode(),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=400, detail="OAuth state signature mismatch.")
    try:
        age = int(time.time()) - int(ts_str)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid OAuth state timestamp.") from exc
    if age < 0 or age > _STATE_TTL_SECONDS:
        raise HTTPException(status_code=400, detail="OAuth session expired. Please try connecting again.")
    return subject.rsplit(":",1)[0]


def _http_json(
    url: str,
    *,
    method: str = "GET",
    token: str | None = None,
    form_data: dict[str, str] | None = None,
) -> Any:
    _validate_github_url(url)
    headers = {
        "Accept": "application/json",
        "User-Agent": "CodeSentra-AI",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if form_data is not None:
        data = urllib.parse.urlencode(form_data).encode("utf-8")
        headers["Content-Type"] = "application/x-www-form-urlencoded"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    opener = urllib.request.build_opener(_NoRedirectHandler())
    try:
        with opener.open(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        # A provider credential can expire independently of the CodeSentra session.
        # Do not return an app-level 401 for a rejected GitHub bearer token.
        if exc.code == 401 and token:
            raise HTTPException(409, "GitHub authorization expired or was revoked. Reconnect GitHub.") from exc
        body = exc.read().decode("utf-8", errors="ignore")
        try:
            detail = json.loads(body).get("message") or body
        except json.JSONDecodeError:
            detail = body or str(exc)
        raise HTTPException(status_code=exc.code, detail=f"GitHub API error: {detail}") from exc
    except urllib.error.URLError as exc:
        raise HTTPException(status_code=502, detail=f"Could not reach GitHub: {exc.reason}") from exc


def _token_cipher() -> Fernet:
    # Domain-separated key derived from the server-only signing secret.
    key = hmac.new(settings.jwt_secret.encode("utf-8"), b"codesentra:github-token:v1", hashlib.sha256).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def _seal_token(token: str) -> str:
    return "enc:v1:" + _token_cipher().encrypt(token.encode("utf-8")).decode("ascii")


def _unseal_token(value: str) -> str:
    if not value.startswith("enc:v1:"):
        # Existing deployments can still read pre-upgrade tokens. The next
        # successful OAuth callback replaces the legacy value with ciphertext.
        return value
    try:
        return _token_cipher().decrypt(value[len("enc:v1:"):].encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, UnicodeError) as exc:
        raise HTTPException(409, "GitHub authorization expired or was revoked. Reconnect GitHub.") from exc


def oauth_enabled() -> bool:
    return bool(settings.github_client_id and settings.github_client_secret)


def build_authorize_url(user_id: str | None = None) -> str:
    if not oauth_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GitHub OAuth is not configured on the server (missing GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET).",
        )
    subject = f"connect:{user_id}" if user_id else "auth"
    params = urllib.parse.urlencode(
        {
            "client_id": settings.github_client_id,
            "redirect_uri": settings.github_redirect_uri,
            "scope": settings.github_scopes,
            "state": _sign_state(subject),
        }
    )
    return f"{GITHUB_AUTHORIZE_URL}?{params}"


def _resolve_github_email(access_token: str, gh_user: dict[str, Any], login: str) -> str:
    try:
        emails = _http_json(f"{GITHUB_API_URL}/user/emails", token=access_token)
        if isinstance(emails, list):
            for item in emails:
                if item.get("primary") and item.get("verified") and item.get("email"):
                    return str(item["email"]).strip().lower()
            for item in emails:
                if item.get("verified") and item.get("email"):
                    return str(item["email"]).strip().lower()
    except HTTPException:
        pass
    raise HTTPException(403, "Verify an email on GitHub before signing in.")


def handle_oauth_callback(code: str, state: str) -> tuple[str, str]:
    """Exchange OAuth code for token, create/link user if auth mode, return (github_login, redirect_url)."""
    if not oauth_enabled():
        raise HTTPException(503, "GitHub OAuth is not configured on this server.")
    subject = _consume_state(state)
    if subject != "auth" and not subject.startswith("connect:"):
        raise HTTPException(400, "Invalid OAuth flow.")
    token_resp = _http_json(
        GITHUB_TOKEN_URL,
        method="POST",
        form_data={
            "client_id": settings.github_client_id,
            "client_secret": settings.github_client_secret,
            "code": code,
            "redirect_uri": settings.github_redirect_uri,
        },
    )
    access_token = token_resp.get("access_token")
    if not access_token:
        err = token_resp.get("error_description") or token_resp.get("error") or "No access token returned."
        raise HTTPException(status_code=400, detail=f"GitHub OAuth failed: {err}")

    scope = token_resp.get("scope", settings.github_scopes)
    gh_user = _http_json(f"{GITHUB_API_URL}/user", token=access_token)
    login = str(gh_user.get("login", "github-user"))
    avatar_url = str(gh_user.get("avatar_url", ""))

    github_id = str(gh_user.get("id") or "")
    if not github_id.isdigit() or int(github_id) <= 0:
        raise HTTPException(502, "GitHub did not return a valid account identity.")

    auth_jwt: str | None = None
    email = _resolve_github_email(access_token, gh_user, login) if subject == "auth" else None

    # Identity and repository authorization are saved atomically on the same
    # CodeSentra account. A verified matching email alone never links accounts.
    with get_connection() as connection:
        connection.execute("BEGIN IMMEDIATE")
        existing = connection.execute(
            "SELECT user_id FROM github_accounts WHERE github_id=?", (github_id,)
        ).fetchone()
        if subject == "auth":
            if existing:
                user_id = str(existing["user_id"])
            else:
                if connection.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
                    raise HTTPException(409, "Email already registered. Use the original sign-in method, then connect GitHub.")
                user_id = str(uuid.uuid4())
                connection.execute(
                    "INSERT INTO users (id, name, email, organization, password_hash) VALUES (?, ?, ?, ?, ?)",
                    (user_id, str(gh_user.get("name") or login), email,
                     str(gh_user.get("company") or "GitHub"), f"github-oauth:{secrets.token_hex(16)}"),
                )
                connection.execute("INSERT INTO github_accounts (github_id,user_id) VALUES (?,?)", (github_id, user_id))
            auth_jwt = create_access_token(user_id)
        else:
            user_id = subject.split(":", 1)[1]
            if not connection.execute("SELECT 1 FROM users WHERE id=?", (user_id,)).fetchone():
                raise HTTPException(403, "Sign in to CodeSentra again before connecting GitHub.")
            if existing and str(existing["user_id"]) != user_id:
                raise HTTPException(409, "This GitHub account is linked to another CodeSentra account.")
            previous = connection.execute("SELECT github_id FROM github_accounts WHERE user_id=?", (user_id,)).fetchone()
            if previous and str(previous["github_id"]) != github_id:
                raise HTTPException(409, "This CodeSentra account is linked to another GitHub account.")
            if not existing:
                connection.execute("INSERT INTO github_accounts (github_id,user_id) VALUES (?,?)", (github_id, user_id))

        connection.execute(
            """
            INSERT INTO github_tokens (user_id, github_login, github_avatar_url, access_token, scope)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              github_login = excluded.github_login,
              github_avatar_url = excluded.github_avatar_url,
              access_token = excluded.access_token,
              scope = excluded.scope,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            """,
            (user_id, login, avatar_url, _seal_token(access_token), scope),
        )

    base = f"{settings.frontend_url.rstrip('/')}/?github_connected=1&github_login={urllib.parse.quote(login)}"
    if auth_jwt:
        redirect = f"{base}#github_auth={urllib.parse.quote(auth_jwt)}"
    else:
        redirect = base
    return login, redirect


def get_github_status(user_id: str) -> dict[str, Any]:
    if not oauth_enabled():
        return {"connected": False, "authorizationAvailable": False}
    with get_connection() as connection:
        row = connection.execute(
            "SELECT github_login, github_avatar_url, scope, updated_at FROM github_tokens WHERE user_id = ?",
            (user_id,),
        ).fetchone()
    if not row:
        return {"connected": False, "authorizationAvailable": True}
    return {
        "connected": True,
        "authorizationAvailable": True,
        "login": row["github_login"],
        "avatarUrl": row["github_avatar_url"],
        "scope": row["scope"],
        "updatedAt": row["updated_at"],
    }


def disconnect_github(user_id: str) -> None:
    with get_connection() as connection:
        connection.execute("DELETE FROM github_tokens WHERE user_id = ?", (user_id,))
        connection.execute("DELETE FROM github_accounts WHERE user_id = ?", (user_id,))


def _get_user_token(user_id: str) -> str | None:
    if not oauth_enabled():
        return None
    with get_connection() as connection:
        row = connection.execute(
            "SELECT access_token FROM github_tokens WHERE user_id = ?", (user_id,)
        ).fetchone()
    return _unseal_token(str(row["access_token"])) if row else None


def list_user_repos(user_id: str) -> list[dict[str, Any]]:
    token = _get_user_token(user_id)
    if not token:
        raise HTTPException(status_code=409, detail="Connect your GitHub account first.")
    repos: list[dict[str, Any]] = []
    for page in (1, 2):
        batch = _http_json(
            f"{GITHUB_API_URL}/user/repos?sort=updated&per_page=100&page={page}&affiliation=owner,collaborator,organization_member",
            token=token,
        )
        if not isinstance(batch, list) or not batch:
            break
        repos.extend(batch)
        if len(batch) < 100:
            break
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "fullName": r["full_name"],
            "owner": {
                "login": r["owner"]["login"],
                "avatarUrl": r["owner"].get("avatar_url"),
                "htmlUrl": r["owner"].get("html_url", ""),
            },
            "description": r.get("description"),
            "private": bool(r.get("private")),
            "htmlUrl": r["html_url"],
            "defaultBranch": r.get("default_branch") or "main",
            "language": r.get("language"),
            "stargazersCount": r.get("stargazers_count", 0),
            "forksCount": r.get("forks_count", 0),
            "updatedAt": r.get("updated_at"),
            "sizeKb": r.get("size", 0),
            "openIssuesCount": r.get("open_issues_count", 0),
        }
        for r in repos
    ]


def list_repo_branches(user_id: str, owner: str, repo: str) -> list[dict[str, Any]]:
    _validate_owner_repo(owner, repo)
    token = _get_user_token(user_id)
    branches = _http_json(
        f"{GITHUB_API_URL}/repos/{owner}/{repo}/branches?per_page=100",
        token=token,
    )
    return [
        {
            "name": b["name"],
            "commitSha": b["commit"]["sha"],
            "protected": bool(b.get("protected", False)),
        }
        for b in branches
    ]


def _run_git(args: list[str], cwd: Path | None = None, token: str | None = None, timeout: int = 120) -> str:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GIT_CONFIG_NOSYSTEM"] = "1"
    cmd = ["git", "-c", "protocol.file.allow=never", "-c", "core.hooksPath=/dev/null"]
    if token:
        # Pass token via GIT_CONFIG_* env vars scoped strictly to github.com (never on CLI argv).
        basic = base64.b64encode(f"x-access-token:{token}".encode("utf-8")).decode("ascii")
        env["GIT_CONFIG_COUNT"] = "1"
        env["GIT_CONFIG_KEY_0"] = "http.https://github.com/.extraheader"
        env["GIT_CONFIG_VALUE_0"] = f"AUTHORIZATION: basic {basic}"
    cmd.extend(args)
    try:
        res = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
            env=env,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise HTTPException(status_code=504, detail=f"Git operation timed out or failed: {exc}") from exc
    if res.returncode:
        detail = res.stderr.strip().splitlines()
        raise HTTPException(
            status_code=422,
            detail=detail[-1] if detail else "Git operation failed on the repository.",
        )
    return res.stdout


def analyze_github_repo(
    user_id: str,
    owner: str,
    repo: str,
    base_ref: str,
    target_ref: str,
) -> dict[str, Any]:
    """Clone/fetch the GitHub repo, diff refs, discover tests, and score with trained ML models."""
    _validate_owner_repo(owner, repo)
    _validate_ref(base_ref)
    _validate_ref(target_ref)

    token = _get_user_token(user_id)
    clone_url = f"https://github.com/{owner}/{repo}.git"
    repos_root = settings.github_repos_dir.resolve()
    safe_user_id = "".join(c if c.isalnum() or c in "_-" else "_" for c in user_id)
    dest_dir = (repos_root / safe_user_id / f"{owner}__{repo}").resolve()
    if not dest_dir.is_relative_to(repos_root):
        raise HTTPException(status_code=422, detail="Invalid repository path.")
    dest_dir.parent.mkdir(parents=True, exist_ok=True)

    # Fresh shallow clone (depth 30) so branch comparisons & HEAD~1 work cleanly
    if dest_dir.exists():
        shutil.rmtree(dest_dir, ignore_errors=True)
    _run_git(["clone", "--depth", "30", "--no-single-branch", "--", clone_url, str(dest_dir)], token=token)

    def _resolve_ref(ref: str) -> str:
        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"
        env["GIT_CONFIG_NOSYSTEM"] = "1"
        for candidate in (f"origin/{ref}", ref):
            chk = subprocess.run(
                ["git", "-C", str(dest_dir), "rev-parse", "--verify", "--end-of-options", f"{candidate}^{{commit}}"],
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
                env=env,
            )
            if chk.returncode == 0:
                return chk.stdout.strip()
        raise HTTPException(status_code=422, detail=f"Could not resolve Git ref '{ref}' in {owner}/{repo}.")

    resolved_target = _resolve_ref(target_ref)
    if base_ref == target_ref:
        # Compare target against its parent commit when same branch is selected
        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"
        env["GIT_CONFIG_NOSYSTEM"] = "1"
        parent_chk = subprocess.run(
            ["git", "-C", str(dest_dir), "rev-parse", "--verify", "--end-of-options", f"{resolved_target}~1"],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
            env=env,
        )
        resolved_base = parent_chk.stdout.strip() if parent_chk.returncode == 0 else resolved_target
    else:
        resolved_base = _resolve_ref(base_ref)

    # Checkout target commit so AST & test discovery inspect the target state
    _run_git(["checkout", "--quiet", "--detach", resolved_target], cwd=dest_dir)

    changes = _changed_files(dest_dir, resolved_base, resolved_target)
    candidates, total_tests_discovered = _test_candidates(dest_dir, changes)

    candidates = [dict(path=t["testId"], confidence=round(100*t["score"]),
                       language=Path(t["testId"]).suffix.lstrip("."), reasons=t["evidence"]) for t in candidates]
    patch = _run_git(["diff", "--no-ext-diff", "--no-textconv", resolved_base, resolved_target, "--"], cwd=dest_dir)
    hunks = sum(line.startswith("@@ ") for line in patch.splitlines())
    missing = patch.count("Binary files ")
    additions = sum(c.get("additions", 0) for c in changes)
    deletions = sum(c.get("deletions", 0) for c in changes)
    changed_paths = [c["path"] for c in changes]

    # Compute JIT commit defect risk using git-jit-defects model
    dirs = {str(Path(p).parent) for p in changed_paths}
    exts = {Path(p).suffix for p in changed_paths if Path(p).suffix}
    test_files_changed = sum(1 for p in changed_paths if "test" in p.lower())
    test_ratio = test_files_changed / len(changed_paths) if changed_paths else 0.0

    from app.services.attribution import explain
    risk_resp, attribution = explain(predict_defect_risk, {
        "commit_id": resolved_target[:10], "nfiles": len(changed_paths),
        "la": additions, "ld": deletions, "hunks": hunks,
        "ndirs": len(dirs), "nexts": len(exts), "test_ratio": round(test_ratio, 3),
    })
    risk_pred = risk_resp["predictions"][-1]

    # Score every discovered test candidate with our trained Random Forest
    ml_candidates = [
        {
            "test_id": cand["path"],
            "changed_files_count": len(changed_paths),
            "lines_added": additions,
            "lines_deleted": deletions,
            "static_import_overlap_pct": float(cand.get("confidence", 0)),
            "changed_module_paths": changed_paths,
        }
        for cand in candidates
    ]

    ml_scores_by_id: dict[str, dict[str, Any]] = {}
    ml_meta: dict[str, Any] = {"model_used": "heuristic", "data_limitations": []}
    if ml_candidates:
        for offset in range(0, len(ml_candidates), 128):
            pred_res = ml_predict(ml_candidates[offset:offset+128], target="regression").to_dict()
            ml_scores_by_id.update({p["test_id"]: p for p in pred_res["predictions"]})
        ml_meta = {
            "model_used": pred_res["model_used"],
            "label_meaning": pred_res["label_meaning"],
            "data_limitations": pred_res["data_limitations"],
        }

    enriched_tests = []
    for cand in candidates:
        ml_info = ml_scores_by_id.get(cand["path"], {})
        enriched_tests.append(
            {
                **cand,
                "mlScore": ml_info.get("score"),
                "mlSelected": ml_info.get("selected"),
                "mlConfidence": ml_info.get("confidence"),
            }
        )

    return {
        "repository": f"{owner}/{repo}",
        "baseRef": base_ref,
        "targetRef": target_ref,
        "resolvedBase": resolved_base,
        "resolvedTarget": resolved_target,
        "changedFiles": changes,
        "hunks": hunks, "missingPatches": missing,
        "changedFilesCount": len(changes),
        "linesAdded": additions,
        "linesDeleted": deletions,
        "totalTestsDiscovered": total_tests_discovered,
        "selectedTestsCount": len(enriched_tests),
        "candidateTests": enriched_tests,
        "defectRisk": {
            "modelUsed": risk_resp["model_used"],
            "attribution": attribution,
            "riskScore": risk_pred["risk_score"],
            "riskLevel": risk_pred["risk_level"],
            "dataLimitations": risk_resp["data_limitations"],
        },
        "mlSummary": ml_meta,
    }

