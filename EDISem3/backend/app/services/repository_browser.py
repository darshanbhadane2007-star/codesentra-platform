"""Read-only GitHub repository explorer. Provider credentials stay server-side."""

from __future__ import annotations

import base64
import binascii
from typing import Any
from urllib.parse import quote, urlencode

from fastapi import HTTPException

from app.services.github_oauth import _OWNER_REPO_RE, GITHUB_API_URL, _get_user_token, _http_json, _refresh_github_token

MAX_PREVIEW_BYTES = 128 * 1024


def _repo_base(owner: str, repo: str) -> str:
    if any(not _OWNER_REPO_RE.fullmatch(part) or part in (".", "..") for part in (owner, repo)):
        raise HTTPException(422, "Invalid GitHub repository name.")
    return f"{GITHUB_API_URL}/repos/{quote(owner, safe='')}/{quote(repo, safe='')}"


def _get(url: str, user_id: str) -> Any:
    token = _get_user_token(user_id)
    try:
        return _http_json(url, token=token)
    except HTTPException as exc:
        if exc.status_code != 409 or not token:
            raise
        refreshed = _refresh_github_token(user_id, failed_token=token)
        return _http_json(url, token=refreshed)


def repository_summary(user_id: str, owner: str, repo: str) -> dict[str, Any]:
    data = _get(_repo_base(owner, repo), user_id)
    if not isinstance(data, dict):
        raise HTTPException(502, "GitHub did not return repository information.")
    return {
        "name": data.get("name", repo),
        "fullName": data.get("full_name", f"{owner}/{repo}"),
        "description": data.get("description") or "",
        "private": bool(data.get("private")),
        "defaultBranch": data.get("default_branch") or "",
        "language": data.get("language") or "",
        "stars": data.get("stargazers_count", 0),
        "forks": data.get("forks_count", 0),
        "openIssues": data.get("open_issues_count", 0),
        "updatedAt": data.get("updated_at", ""),
        "topics": [str(topic) for topic in (data.get("topics") or [])[:12]],
    }


def browse_repository(user_id: str, owner: str, repo: str, ref: str, path: str = "") -> dict[str, Any]:
    base = _repo_base(owner, repo)
    parts = path.split("/") if path else []
    if (not ref or len(ref) > 200 or len(path) > 1000
            or any(part in ("", ".", "..") for part in parts)
            or "\\" in path or any(ord(c) < 32 for c in path + ref)):
        raise HTTPException(422, "Invalid repository path or revision.")
    url = base + "/contents" + ("/" + "/".join(quote(p, safe="") for p in parts) if parts else "")
    result = _get(url + "?" + urlencode({"ref": ref}), user_id)
    if isinstance(result, list):
        entries = [{
            "name": obj.get("name", ""),
            "path": obj.get("path", ""),
            "type": obj.get("type", "file"),
            "size": obj.get("size", 0),
        } for obj in result if isinstance(obj, dict) and obj.get("name") and obj.get("path")]
        entries.sort(key=lambda item: (item["type"] != "dir", item["name"].casefold()))
        return {"kind": "directory", "path": path, "entries": entries}
    if not isinstance(result, dict):
        raise HTTPException(502, "GitHub did not return file information.")
    size = result.get("size", 0)
    preview = None
    if isinstance(size, int) and 0 <= size <= MAX_PREVIEW_BYTES and result.get("type") == "file" and result.get("encoding") == "base64":
        try:
            encoded = "".join(str(result.get("content", "")).split())
            if len(encoded) <= (MAX_PREVIEW_BYTES * 4 // 3 + 8):
                decoded = base64.b64decode(encoded, validate=True)
                if len(decoded) <= MAX_PREVIEW_BYTES and b"\x00" not in decoded:
                    preview = decoded.decode("utf-8")
        except (ValueError, UnicodeError, binascii.Error):
            pass
    return {
        "kind": "file", "path": path, "name": result.get("name", ""),
        "size": size, "sha": result.get("sha", ""), "text": preview,
        "message": "" if preview is not None else "Preview is unavailable for this binary, linked or large file. Open the file on GitHub.",
    }
