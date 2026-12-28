"""GitHub OAuth 2.0 flow and direct GitHub repository analysis using trained ML models."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import requests
from app.core.config import settings
from app.core.security import create_access_token
from app.db.database import get_connection
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException, status

_ML_ROOT = Path(__file__).resolve().parents[2] / "ml"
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


def _validate_github_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname not in _ALLOWED_GITHUB_HOSTS or parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="Disallowed outbound GitHub URL.")


def _consume_state(state: str) -> str:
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
    return finish_authorization(subject,token_resp)

def finish_authorization(subject, token_resp):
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
            # If the user just proved live GitHub ownership via OAuth/Device Flow,
            # transfer the repository binding instead of permanently locking them out.
            if existing and str(existing["user_id"]) != user_id:
                old_user_id = str(existing["user_id"])
                connection.execute("DELETE FROM github_tokens WHERE user_id=?", (old_user_id,))
                connection.execute("DELETE FROM github_accounts WHERE github_id=?", (github_id,))
            previous = connection.execute("SELECT github_id FROM github_accounts WHERE user_id=?", (user_id,)).fetchone()
            if previous and str(previous["github_id"]) != github_id:
                connection.execute("DELETE FROM github_accounts WHERE user_id=?", (user_id,))
            connection.execute(
                "INSERT INTO github_accounts (github_id,user_id) VALUES (?,?) ON CONFLICT(github_id) DO UPDATE SET user_id=excluded.user_id",
                (github_id, user_id),
            )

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

    base = f"{settings.frontend_url.rstrip('/')}/workspace?github_connected=1&github_login={urllib.parse.quote(login)}"
    if auth_jwt:
        redirect = f"{base}#github_auth={urllib.parse.quote(auth_jwt)}"
    else:
        redirect = base
    return login, redirect


def get_github_status(user_id: str) -> dict[str, Any]:
    if not settings.github_client_id:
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
    if not settings.github_client_id:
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


def _read_repo(path: str, token: str | None) -> dict[str, Any]:
    headers = {"Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with requests.get(GITHUB_API_URL + path, headers=headers, stream=True,
                          allow_redirects=False, timeout=(3, 9)) as response:
            if response.status_code == 401 and token:
                raise HTTPException(409, "GitHub authorization expired or was revoked. Reconnect GitHub.")
            if response.status_code in (403, 429):
                raise HTTPException(429, "GitHub denied access or reached its request limit. Retry later.")
            if response.status_code in (404, 409, 422):
                raise HTTPException(422, "Check the repository URL, permissions and branch names. Empty repositories cannot be compared.")
            if response.status_code != 200:
                raise HTTPException(502, "GitHub could not complete this comparison.")
            data = bytearray()
            for chunk in response.iter_content(65536):
                data.extend(chunk)
                if len(data) > 6_000_000:
                    raise HTTPException(413, "Repository response too large. Choose a smaller comparison.")
            result = json.loads(data)
            if not isinstance(result, dict):
                raise ValueError
            if 'next' in response.links and '/commits/' in path:
                raise HTTPException(413, "This commit has too many files. Choose a smaller comparison.")
            return result
    except (requests.RequestException, ValueError) as exc:
        raise HTTPException(502, "GitHub did not return a usable response. Please retry.") from exc


def _discover(tree, changes):
    languages = {"js":"JavaScript", "jsx":"JavaScript", "ts":"TypeScript", "tsx":"TypeScript",
                 "java":"Java", "py":"Python", "go":"Go", "rb":"Ruby", "cs":"C#", "kt":"Kotlin",
                 "php":"PHP", "rs":"Rust", "cpp":"C++"}
    paths = {f["path"] for f in changes}
    modules = {Path(p).stem.lower() for p in paths}
    tests = []
    for item in tree:
        if item.get("type") != "blob":
            continue
        path = Path(item["path"])
        lang = languages.get(path.suffix[1:])
        if not lang or set(path.parts) & {"node_modules","vendor",".venv","venv","dist","build","external","resources"}:
            continue
        name = path.stem
        if name in {"__init__", "conftest"}:
            continue
        if not (re.search(r"^(test_|spec_)|([._-](tests?|spec)|Tests?|Spec)$", name)
                or {"test", "tests", "__tests__", "spec"} & set(path.parts[:-1])):
            continue
        module = re.sub(r"^(test_|spec_)|([._-]?(tests?|spec))$", "", name.lower())
        posix_path = path.as_posix()
        score, reason = (100, "Test file changed.") if posix_path in paths else (
            (80, "Filename matches a changed module.") if module in modules else (0, "Test file found by naming convention."))
        tests.append(dict(path=posix_path, language=lang, confidence=score, reasons=[reason]))
    tests.sort(key=lambda t: (-t["confidence"], t["path"]))
    return tests, len(tests)


def analyze_github_repo(user_id: str, owner: str, repo: str, base_ref: str, target_ref: str) -> dict[str, Any]:
    """Resolve immutable commits via GitHub REST. Never clone or execute uploaded code."""
    _validate_owner_repo(owner, repo)
    for ref in (base_ref, target_ref):
        if not ref or len(ref) > 255 or ".." in ref or ref.startswith(".") or "..." in ref:
            raise HTTPException(422, "Invalid branch or commit.")
    token = _get_user_token(user_id)
    prefix = f"/repos/{owner}/{repo}"
    commit = _read_repo(prefix + "/commits/" + urllib.parse.quote(target_ref, safe=""), token)
    resolved_target = commit["sha"]
    if base_ref == target_ref:
        resolved_base = (commit.get("parents") or [commit])[0]["sha"]
        result = commit
    else:
        base = urllib.parse.quote(base_ref, safe="")
        result = _read_repo(f"{prefix}/compare/{base}...{resolved_target}", token)
        resolved_base = result["base_commit"]["sha"]
        if len(result["files"]) >= 300:
            raise HTTPException(413, "GitHub limits comparisons to 300 files. Choose a smaller comparison.")
    patches = [f.get("patch") for f in result["files"]]
    missing = sum(patch is None for patch in patches)
    hunks = sum(len(re.findall(r"^@@ ", patch or "", re.M)) for patch in patches)
    changes = [dict(path=f["filename"], status={"added":"A","removed":"D","renamed":"R"}.get(f["status"],"M"),
                    additions=f.get("additions",0), deletions=f.get("deletions",0))
               for f in result["files"]]
    tree = _read_repo(f"{prefix}/git/trees/{resolved_target}?recursive=1", token)
    if tree.get("truncated"):
        raise HTTPException(413, "GitHub truncated the file list. Choose a smaller repository.")
    candidates, total_tests_discovered = _discover(tree["tree"], changes)

    additions = sum(c.get("additions", 0) for c in changes)
    deletions = sum(c.get("deletions", 0) for c in changes)
    changed_paths = [c["path"] for c in changes]

    # Compute JIT commit defect risk using git-jit-defects model (including commit message features)
    dirs = {str(Path(p).parent) for p in changed_paths}
    exts = {Path(p).suffix for p in changed_paths if Path(p).suffix}
    test_files_changed = sum(1 for p in changed_paths if "test" in p.lower())
    test_ratio = test_files_changed / len(changed_paths) if changed_paths else 0.0
    commit_msg = str((commit.get("commit") or {}).get("message") or "")
    msg_len = len(commit_msg)
    msg_ref = 1 if re.search(r"(#\d+|\bfix(?:es|ed)?\b|\bclose[sd]?\b|\bresolve[sd]?\b|CVE-\d+)", commit_msg, re.I) else 0

    from app.services.attribution import explain
    risk_resp, attribution = explain(predict_defect_risk, {
        "commit_id": resolved_target[:10], "nfiles": len(changed_paths),
        "la": additions, "ld": deletions, "hunks": hunks,
        "ndirs": len(dirs), "nexts": len(exts), "test_ratio": round(test_ratio, 3),
        "msg_len": msg_len, "msg_ref": msg_ref,
    })
    risk_pred = risk_resp["predictions"][-1]

    # Score every discovered test candidate with our trained Random Forest
    changed_set = set(changed_paths)
    def _overlap_pct(test_path: str) -> float:
        if test_path in changed_set:
            return 100.0
        t_parts = {tok for seg in Path(test_path).with_suffix("").parts for tok in re.split(r"[_.\-/]+", seg.lower()) if len(tok) >= 3 and tok not in {"test", "tests", "spec", "app", "src", "api", "routes", "services", "edisem3"}}
        if not t_parts or not changed_paths:
            return 0.0
        best = 0.0
        for cp in changed_paths:
            c_parts = {tok for seg in Path(cp).with_suffix("").parts for tok in re.split(r"[_.\-/]+", seg.lower()) if len(tok) >= 3 and tok not in {"app", "src", "api", "routes", "services", "edisem3"}}
            if not c_parts:
                continue
            shared = len(t_parts & c_parts)
            if shared:
                best = max(best, min(100.0, round(100.0 * shared / len(t_parts), 1)))
        return best

    ml_candidates = [
        {
            "test_id": cand["path"],
            "changed_files_count": len(changed_paths),
            "lines_added": additions,
            "lines_deleted": deletions,
            "static_import_overlap_pct": _overlap_pct(cand["path"]),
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
        limitations = list(pred_res.get("data_limitations") or [])
        limitations.append(
            "Live features used: diff size, path overlap, test-file modified, commit message. "
            "CI pass/fail history and author history are imputed until workflow runs accumulate."
        )
        ml_meta = {
            "model_used": pred_res["model_used"],
            "label_meaning": pred_res["label_meaning"],
            "data_limitations": limitations,
            "featuresAvailable": ["diff_size", "path_overlap", "test_modified", "commit_message"],
            "featuresImputed": ["prior_test_runs", "prior_test_failures", "prior_test_failure_rate", "prior_test_duration_ms"],
        }

    enriched_tests = []
    for cand in candidates:
        ml_info = ml_scores_by_id.get(cand["path"], {})
        test_modified = cand["path"] in changed_set
        score = ml_info.get("score")
        reason = (cand.get("reasons") or [""])[0]
        if test_modified:
            score = max(float(score or 0.0), 0.9)
            reason = "Test file was directly modified in this change."
        enriched_tests.append(
            {
                **cand,
                "reasons": [reason] if reason else cand.get("reasons", []),
                "reason": reason,
                "testModified": test_modified,
                "mlScore": round(float(score), 4) if score is not None else None,
                "mlSelected": True if test_modified else ml_info.get("selected"),
                "mlConfidence": "high" if test_modified else ml_info.get("confidence"),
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
        "selectedTestsCount": sum(bool(t["mlSelected"]) for t in enriched_tests),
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

