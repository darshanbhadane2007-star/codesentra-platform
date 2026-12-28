"""Automated security tests covering auth, BOLA, validation, headers, uploads, SSRF, and OAuth."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from io import BytesIO

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import create_access_token, sanitize_log_value
from app.db.database import get_connection, initialize_database
from app.main import app, reset_rate_limits
from app.services import github_oauth


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "database_path", tmp_path / "sec.sqlite3")
    monkeypatch.setattr(settings, "archive_dir", tmp_path / "archives")
    monkeypatch.setattr(settings, "github_repos_dir", tmp_path / "repos")
    monkeypatch.setattr(settings, "jwt_secret", "test-security-secret-key-0123456789abcdef")
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    reset_rate_limits()
    initialize_database()
    with TestClient(app) as tc:
        yield tc
    reset_rate_limits()


def _signup(client: TestClient, email: str, password: str = "StrongPass!123") -> dict:
    r = client.post(
        "/api/auth/signup",
        json={"name": "Sec User", "email": email, "password": password, "organization": "QA"},
    )
    assert r.status_code == 201, r.text
    return r.json()


def _forge_token(claims: dict, secret: str) -> str:
    payload = base64.urlsafe_b64encode(json.dumps(claims, separators=(",", ":")).encode()).rstrip(b"=").decode()
    sig = base64.urlsafe_b64encode(
        hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()
    ).rstrip(b"=").decode()
    return f"{payload}.{sig}"


# --- Authentication ---


def test_protected_endpoint_rejects_missing_and_malformed_tokens(client: TestClient):
    assert client.get("/api/projects").status_code == 401
    assert client.get("/api/projects", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get("/api/projects", headers={"Authorization": "Bearer a.b.c"}).status_code == 401
    assert client.get("/api/projects", headers={"Authorization": "Basic dXNlcjpwYXNz"}).status_code == 401
    assert client.get("/api/projects", headers={"Authorization": f"Bearer {'a' * 2500}"}).status_code == 401


def test_token_rejects_bad_signature_expired_future_nbf_and_wrong_issuer(client: TestClient):
    user = _signup(client, "tok@example.com")
    uid = user["user"]["id"]
    now = int(time.time())

    # Wrong signature
    bad_sig = _forge_token({"sub": uid, "exp": now + 600}, "wrong-secret-0123456789abcdef012345")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {bad_sig}"}).status_code == 401

    # Expired
    expired = _forge_token({"sub": uid, "exp": now - 10}, settings.jwt_secret)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    # Future nbf
    future = _forge_token({"sub": uid, "exp": now + 600, "nbf": now + 3600}, settings.jwt_secret)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {future}"}).status_code == 401

    # Wrong issuer
    wrong_iss = _forge_token({"sub": uid, "exp": now + 600, "iss": "evil-issuer"}, settings.jwt_secret)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_iss}"}).status_code == 401

    # Non-existent account
    ghost = create_access_token("usr_does_not_exist")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {ghost}"}).status_code == 401


def test_logout_revokes_session(client: TestClient):
    auth = _signup(client, "logout@example.com")
    hdr = {"Authorization": f"Bearer {auth['accessToken']}"}
    assert client.get("/api/auth/me", headers=hdr).status_code == 200
    assert client.post("/api/auth/logout", headers=hdr).status_code == 204
    assert client.get("/api/auth/me", headers=hdr).status_code == 401


def test_login_does_not_reveal_account_existence(client: TestClient):
    _signup(client, "known@example.com", "CorrectHorse!1")
    r_unknown = client.post("/api/auth/login", json={"email": "unknown@example.com", "password": "WrongPassword!1"})
    r_wrong = client.post("/api/auth/login", json={"email": "known@example.com", "password": "WrongPassword!1"})
    assert r_unknown.status_code == 401
    assert r_wrong.status_code == 401
    assert r_unknown.json()["detail"] == r_wrong.json()["detail"]


# --- Authorization & BOLA ---


def test_cross_user_project_access_and_deletion_blocked(client: TestClient):
    alice = _signup(client, "alice@example.com")
    bob = _signup(client, "bob@example.com")
    ahdr = {"Authorization": f"Bearer {alice['accessToken']}"}
    bhdr = {"Authorization": f"Bearer {bob['accessToken']}"}

    created = client.post(
        "/api/projects",
        headers=ahdr,
        json={
            "name": "Alice Private Repo",
            "sourceType": "github_url",
            "repoUrl": "https://github.com/alice/private-repo",
            "baseRef": "main",
            "targetRef": "HEAD",
        },
    )
    assert created.status_code == 201, created.text
    pid = created.json()["id"]

    assert client.get("/api/projects", headers=bhdr).json() == []
    assert client.get(f"/api/projects/{pid}/analysis", headers=bhdr).status_code == 404
    assert client.delete(f"/api/projects/{pid}", headers=bhdr).status_code == 404
    # Alice still owns her project
    assert len(client.get("/api/projects", headers=ahdr).json()) == 1


def test_mass_assignment_and_foreign_archive_reference_rejected(client: TestClient):
    r_extra = client.post(
        "/api/auth/signup",
        json={"name": "Eve", "email": "eve@example.com", "password": "StrongPassword!1", "role": "admin"},
    )
    assert r_extra.status_code == 422

    alice = _signup(client, "owner@example.com")
    ahdr = {"Authorization": f"Bearer {alice['accessToken']}"}
    foreign = client.post(
        "/api/projects",
        headers=ahdr,
        json={
            "name": "Attempt",
            "sourceType": "local_upload",
            "baseRef": "v1",
            "targetRef": "v2",
            "storagePath": "usr_someone_else/proj_baseline_deadbeef_evil.zip",
        },
    )
    assert foreign.status_code == 422


# --- Security Headers, CORS, TrustedHost, Limits ---


def test_security_headers_cors_and_host_validation(client: TestClient):
    r = client.get("/api/health", headers={"Origin": "https://evil.example", "X-Request-ID": "bad\r\nid"})
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") != "https://evil.example"
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert r.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "no-store" in r.headers.get("cache-control", "")
    assert "\r" not in r.headers.get("x-request-id", "")

    bad_host = client.get("/api/health", headers={"Host": "evil.example"})
    assert bad_host.status_code == 400


def test_content_length_limits(client: TestClient):
    r_bad = client.post("/api/auth/login", headers={"Content-Length": "abc"}, content=b"")
    assert r_bad.status_code == 400
    r_big = client.post(
        "/api/auth/login",
        headers={"Content-Length": str(settings.max_request_bytes + 10)},
        content=b"{}",
    )
    assert r_big.status_code == 413


def test_auth_rate_limiting_returns_429(client: TestClient):
    codes = []
    for _ in range(25):
        r = client.post("/api/auth/login", json={"email": "rl@example.com", "password": "WrongPassword!1"})
        codes.append(r.status_code)
    assert 429 in codes


# --- Upload Content Validation ---


def test_upload_rejects_disguised_file_and_accepts_valid_zip(client: TestClient):
    auth = _signup(client, "uploader@example.com")
    hdr = {"Authorization": f"Bearer {auth['accessToken']}"}

    fake = client.post(
        "/api/archives?project_id=proj1&variant=baseline",
        headers=hdr,
        files={"file": ("../../shell.zip", BytesIO(b"#!/bin/sh\necho pwned\n"), "application/zip")},
    )
    assert fake.status_code == 415

    empty = client.post(
        "/api/archives?project_id=proj1&variant=baseline",
        headers=hdr,
        files={"file": ("empty.zip", BytesIO(b""), "application/zip")},
    )
    assert empty.status_code in (400, 415)

    real_zip = client.post(
        "/api/archives?project_id=proj1&variant=baseline",
        headers=hdr,
        files={"file": ("../../repo.zip", BytesIO(b"PK\x03\x04dummy-zip-payload"), "application/zip")},
    )
    assert real_zip.status_code == 201, real_zip.text
    assert ".." not in real_zip.json()["path"]


# --- OAuth State Replay, SSRF, and Git Arg Injection ---


def test_oauth_state_single_use_and_tamper_rejected(client: TestClient):
    state = github_oauth._sign_state("auth")
    assert github_oauth._consume_state(state) == "auth"
    with pytest.raises(HTTPException) as exc:
        github_oauth._consume_state(state)
    assert exc.value.status_code == 400

    tampered = state[:-1] + ("0" if state[-1] != "0" else "1")
    with pytest.raises(HTTPException):
        github_oauth._consume_state(tampered)


def test_github_url_and_ref_guards():
    for bad_url in (
        "http://api.github.com/user",
        "https://169.254.169.254/latest/meta-data/",
        "https://evil.example/repos/a/b",
        "https://user:pass@api.github.com/user",
    ):
        with pytest.raises(HTTPException):
            github_oauth._validate_github_url(bad_url)

    github_oauth._validate_github_url("https://api.github.com/user")

    for bad_ref in ("--upload-pack=sh", "-flag", "main..evil", "bad\nref"):
        with pytest.raises(HTTPException):
            github_oauth._validate_ref(bad_ref)

    for bad_name in ("..", ".", "-owner", "a/b"):
        with pytest.raises(HTTPException):
            github_oauth._validate_owner_repo(bad_name, "repo")


def test_log_sanitization():
    assert "\n" not in sanitize_log_value("ok\nforged=true\r\n")
    assert len(sanitize_log_value("a" * 500, max_len=32)) == 32


def test_automation_status_isolated_per_user(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    from unittest.mock import MagicMock

    alice = _signup(client, "alice-auto@example.org")
    bob = _signup(client, "bob-auto@example.org")
    alice_h = {"Authorization": f"Bearer {alice['accessToken']}"}
    bob_h = {"Authorization": f"Bearer {bob['accessToken']}"}

    # Alice owns commit SHA aaa1111..., Bob owns no projects
    res = client.post(
        "/api/projects",
        headers=alice_h,
        json={
            "name": "alice-repo",
            "sourceType": "github_oauth",
            "repoUrl": "https://github.com/alice/alice-repo",
            "baseRef": "main",
            "targetRef": "main",
            "metadata": {"analysis": {"resolvedTarget": "a" * 40}},
        },
    )
    assert res.status_code == 201

    monkeypatch.setenv("CODESENTRA_PUBLISHABLE", "pub_key")
    monkeypatch.setenv("CODESENTRA_SYNC_KEY", "sync_key")
    monkeypatch.setenv("LOCAL_TEST", "0")
    mock_resp = MagicMock(status_code=200)
    mock_resp.raise_for_status = lambda: None
    mock_resp.json.return_value = {
        "enabled": True,
        "counts": {"forwarded": 2},
        "recentDeliveries": [
            {"deliveryId": "d1", "state": "forwarded", "targetSha": "a" * 40},
            {"deliveryId": "d2", "state": "forwarded", "targetSha": "b" * 40},
        ],
        "recentCiResults": [
            {"deliveryId": "d1", "targetSha": "a" * 40, "conclusion": "success"},
            {"deliveryId": "d2", "targetSha": "b" * 40, "conclusion": "failure"},
        ],
    }
    monkeypatch.setattr("app.api.routes.automation.requests.post", MagicMock(return_value=mock_resp))

    alice_status = client.get("/api/automation/status", headers=alice_h).json()
    assert alice_status["enabled"] is True
    assert [d["deliveryId"] for d in alice_status["recentDeliveries"]] == ["d1"]
    assert [c["deliveryId"] for c in alice_status["recentCiResults"]] == ["d1"]

    bob_status = client.get("/api/automation/status", headers=bob_h).json()
    assert bob_status["enabled"] is False
    assert bob_status["recentDeliveries"] == []
    assert bob_status["recentCiResults"] == []
    assert bob_status["counts"]["forwarded"] == 0
