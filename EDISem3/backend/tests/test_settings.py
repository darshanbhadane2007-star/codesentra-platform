"""Tests for per-user /api/settings endpoints, project PATCH, and GitHub expiring token refresh."""

from __future__ import annotations

import concurrent.futures
import json
import threading
import time
from unittest.mock import MagicMock

import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import settings
from app.db.database import get_connection
from app.main import app
from app.services import github_oauth


def _signup(client: TestClient, email: str = "dev@example.org", password: str = "StrongPass123!") -> tuple[str, dict]:
    resp = client.post(
        "/api/auth/signup",
        json={"name": "Ada Lovelace", "email": email, "organization": "CodeSentra", "password": password},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["accessToken"], data["user"]


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_settings_require_auth(test_storage: None) -> None:
    client = TestClient(app)
    assert client.get("/api/settings").status_code == 401
    assert client.get("/api/settings/account").status_code == 401
    assert client.put("/api/settings", json={}).status_code == 401


def test_settings_roundtrip_and_isolation(test_storage: None) -> None:
    client = TestClient(app)
    tok_a, _ = _signup(client, "alice@example.org")
    tok_b, _ = _signup(client, "bob@example.org")

    default_resp = client.get("/api/settings", headers=_auth(tok_a))
    assert default_resp.status_code == 200
    assert default_resp.json()["appearance"]["themeMode"] == "light"
    assert default_resp.json()["analysis"]["riskThreshold"] == 0.25

    payload = {
        "analysis": {
            "riskThreshold": 0.65,
            "autoSelectModified": False,
            "includeDownstreamTests": False,
        },
        "notifications": {
            "emailEnabled": True,
            "emailAddress": "alerts@example.com",
            "n8nWebhookEnabled": True,
            "n8nWebhookUrl": "https://hooks.example.com/codesentra",
        },
        "appearance": {"themeMode": "dark"},
    }
    put_resp = client.put("/api/settings", headers=_auth(tok_a), json=payload)
    assert put_resp.status_code == 200, put_resp.text
    assert put_resp.json()["analysis"]["riskThreshold"] == 0.65
    assert put_resp.json()["appearance"]["themeMode"] == "dark"
    assert put_resp.json()["notifications"]["emailAddress"] == "alerts@example.com"

    # Bob's settings stay isolated
    bob_resp = client.get("/api/settings", headers=_auth(tok_b))
    assert bob_resp.status_code == 200
    assert bob_resp.json()["analysis"]["riskThreshold"] == 0.25
    assert bob_resp.json()["appearance"]["themeMode"] == "light"

    # Validation checks
    bad_email = {**payload, "notifications": {**payload["notifications"], "emailAddress": "not-an-email"}}
    assert client.put("/api/settings", headers=_auth(tok_a), json=bad_email).status_code == 422

    bad_hook = {**payload, "notifications": {**payload["notifications"], "n8nWebhookUrl": "http://insecure.example.com/hook"}}
    assert client.put("/api/settings", headers=_auth(tok_a), json=bad_hook).status_code == 422


def test_profile_update_and_account_overview(test_storage: None) -> None:
    client = TestClient(app)
    token, _ = _signup(client)

    bad_avatar = client.patch(
        "/api/settings/profile",
        headers=_auth(token),
        json={"name": "Ada", "organization": "Analytical", "avatarUrl": "javascript:alert(1)"},
    )
    assert bad_avatar.status_code == 422

    ok = client.patch(
        "/api/settings/profile",
        headers=_auth(token),
        json={"name": "Ada King", "organization": "Analytical Engine", "avatarUrl": "https://example.com/ada.png"},
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["name"] == "Ada King"
    assert ok.json()["avatarUrl"] == "https://example.com/ada.png"

    acct = client.get("/api/settings/account", headers=_auth(token))
    assert acct.status_code == 200
    body = acct.json()
    assert body["hasPassword"] is True
    assert body["googleLinked"] is False
    assert body["githubLinked"] is False
    assert "access_token" not in json.dumps(body)


def test_password_change_and_revoke_all_invalidate_old_jwt(test_storage: None) -> None:
    client = TestClient(app)
    old_token, _ = _signup(client, "sec@example.org", "OldPassword1!")

    # Wrong current password rejected
    bad_pw = client.post(
        "/api/settings/password",
        headers=_auth(old_token),
        json={"currentPassword": "WrongPassword!", "newPassword": "NewPassword2!"},
    )
    assert bad_pw.status_code == 400

    # Valid change rotates token_version and returns fresh token
    changed = client.post(
        "/api/settings/password",
        headers=_auth(old_token),
        json={"currentPassword": "OldPassword1!", "newPassword": "NewPassword2!"},
    )
    assert changed.status_code == 200, changed.text
    new_token = changed.json()["accessToken"]
    assert client.get("/api/settings", headers=_auth(old_token)).status_code == 401
    assert client.get("/api/settings", headers=_auth(new_token)).status_code == 200

    # Revoke all sessions invalidates new_token too
    revoked = client.post("/api/settings/sessions/revoke-all", headers=_auth(new_token))
    assert revoked.status_code == 200
    newest_token = revoked.json()["accessToken"]
    assert client.get("/api/settings", headers=_auth(new_token)).status_code == 401
    assert client.get("/api/settings", headers=_auth(newest_token)).status_code == 200


def test_notification_test_ssrf_guard_and_mocked_send(test_storage: None, monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    token, _ = _signup(client, "notify@example.org")

    # Ensure email env is blank so unconfigured path returns honest 503
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "email_from", "")
    monkeypatch.setattr(settings, "smtp_username", "")
    monkeypatch.setattr(settings, "smtp_password", "")

    unconfigured = client.get("/api/settings", headers=_auth(token))
    assert unconfigured.status_code == 200
    assert unconfigured.json()["emailDeliveryConfigured"] is False
    assert unconfigured.json()["emailDeliveryProvider"] == "none"

    email_res = client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "email", "emailAddress": "notify@example.com"},
    )
    assert email_res.status_code == 503
    assert "Gmail" in email_res.json()["detail"]

    # Clear per-user cooldown helper for distinct SSRF cases, then test rate limit
    from app.api.routes import settings as settings_route

    settings_route._TEST_COOLDOWN.clear()

    # Private / loopback URLs rejected
    for bad_url in (
        "https://localhost/webhook",
        "https://127.0.0.1/webhook",
        "https://169.254.169.254/latest/meta-data/",
        "https://10.0.0.5/hook",
        "http://example.com/hook",
    ):
        res = client.post(
            "/api/settings/notifications/test",
            headers=_auth(token),
            json={"channel": "n8n", "webhookUrl": bad_url},
        )
        assert res.status_code == 422, f"Expected 422 for {bad_url}, got {res.status_code}"

    # 6th call within window hits rate limit
    assert client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "n8n", "webhookUrl": "https://hooks.example.com/test"},
    ).status_code == 429

    settings_route._TEST_COOLDOWN.clear()

    # Mock DNS resolution to public IP and mock requests.post
    monkeypatch.setattr(
        "app.api.routes.settings.socket.getaddrinfo",
        lambda host, port, type=0: [(2, 1, 6, "", ("93.184.216.34", 443))],
    )
    mock_post = MagicMock(return_value=MagicMock(status_code=200))
    monkeypatch.setattr("app.api.routes.settings.requests.post", mock_post)

    ok = client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "n8n", "webhookUrl": "https://hooks.example.com/test"},
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["sent"] is True
    assert mock_post.call_count == 1
    assert mock_post.call_args.kwargs["allow_redirects"] is False


def test_direct_email_delivery_smtp_and_resend(test_storage: None, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.api.routes import settings as settings_route

    settings_route._TEST_COOLDOWN.clear()
    client = TestClient(app)
    resp = client.post(
        "/api/auth/signup",
        json={"name": "Ada <b>Dev</b>", "email": "mailer@example.org", "organization": "CodeSentra", "password": "StrongPass123!"},
    )
    assert resp.status_code == 201
    token = resp.json()["accessToken"]

    # 1. Mocked SMTP delivery (STARTTLS + login + send_message)
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.org")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_username", "noreply@example.org")
    monkeypatch.setattr(settings, "smtp_password", "super-secret-app-pw")
    monkeypatch.setattr(settings, "email_from", "CodeSentra <noreply@example.org>")
    monkeypatch.setattr(settings, "smtp_use_tls", True)
    monkeypatch.setattr(settings, "smtp_use_ssl", False)

    status_smtp = client.get("/api/settings", headers=_auth(token))
    assert status_smtp.status_code == 200
    assert status_smtp.json()["emailDeliveryConfigured"] is True
    assert status_smtp.json()["emailDeliveryProvider"] == "smtp"

    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=10):
            self.host = host
            self.port = port
            self.started_tls = False
            self.logged_in = None

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            return None

        def starttls(self, context=None):
            self.started_tls = True

        def login(self, user, pw):
            self.logged_in = (user, pw)

        def send_message(self, msg):
            sent_messages.append((self.started_tls, self.logged_in, msg))

    monkeypatch.setattr("app.services.email_delivery.smtplib.SMTP", FakeSMTP)
    smtp_res = client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "email", "emailAddress": "target@example.com"},
    )
    assert smtp_res.status_code == 200, smtp_res.text
    assert smtp_res.json() == {
        "sent": True,
        "channel": "email",
        "provider": "smtp",
        "recipient": "target@example.com",
    }
    assert "super-secret-app-pw" not in smtp_res.text
    assert len(sent_messages) == 1
    started_tls, logged_in, msg = sent_messages[0]
    assert started_tls is True
    assert logged_in == ("noreply@example.org", "super-secret-app-pw")
    assert msg["To"] == "target@example.com"
    html_part = msg.get_body(preferencelist=("html",)).get_content()
    assert "&lt;b&gt;Dev&lt;/b&gt;" in html_part

    # 2. Mocked Resend HTTPS API takes priority when RESEND_API_KEY is set
    monkeypatch.setattr(settings, "resend_api_key", "re_test_secret_key")
    status_resend = client.get("/api/settings", headers=_auth(token))
    assert status_resend.json()["emailDeliveryConfigured"] is True
    assert status_resend.json()["emailDeliveryProvider"] == "resend"

    mock_post = MagicMock(return_value=MagicMock(status_code=200, json=lambda: {"id": "em_123"}))
    monkeypatch.setattr("app.services.email_delivery.requests.post", mock_post)
    resend_res = client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "email", "emailAddress": "target@example.com"},
    )
    assert resend_res.status_code == 200, resend_res.text
    assert resend_res.json()["provider"] == "resend"
    assert "re_test_secret_key" not in resend_res.text
    assert mock_post.call_count == 1
    assert mock_post.call_args.args[0] == "https://api.resend.com/emails"
    assert mock_post.call_args.kwargs["allow_redirects"] is False
    assert mock_post.call_args.kwargs["headers"]["Authorization"] == "Bearer re_test_secret_key"


def test_per_user_gmail_smtp_encrypted_and_ssrf_safe(
    test_storage: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.api.routes import settings as settings_route

    settings_route._TEST_COOLDOWN.clear()
    enc_key = Fernet.generate_key().decode("ascii")
    monkeypatch.setattr(settings, "token_encryption_key", enc_key)
    monkeypatch.setattr(settings, "resend_api_key", "")
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "email_from", "")

    client = TestClient(app)
    token, user = _signup(client, "gmailowner@example.org")
    uid = user["id"]

    # Reject private/loopback SMTP host (SSRF protection)
    for bad_host in ("localhost", "127.0.0.1", "169.254.169.254", "10.0.0.1"):
        res = client.put(
            "/api/settings/email/smtp",
            headers=_auth(token),
            json={"host": bad_host, "port": 587, "username": "u@gmail.com", "password": "abcd efgh ijkl mnop"},
        )
        assert res.status_code == 422, f"Expected 422 for {bad_host}, got {res.status_code}"

    # Mock DNS for smtp.gmail.com to public IP
    monkeypatch.setattr(
        "app.services.email_delivery.socket.getaddrinfo",
        lambda host, port, type=0: [(2, 1, 6, "", ("142.250.190.108", port))],
    )

    saved = client.put(
        "/api/settings/email/smtp",
        headers=_auth(token),
        json={
            "host": "smtp.gmail.com",
            "port": 587,
            "username": "me@gmail.com",
            "password": "abcd efgh ijkl mnop",
            "fromEmail": "",
            "useTls": True,
        },
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["configured"] is True
    assert saved.json()["isGmail"] is True
    assert saved.json()["hasPassword"] is True
    assert saved.json()["fromEmail"] == "me@gmail.com"
    assert "abcdefghijklmnop" not in saved.text
    assert "abcd efgh" not in saved.text

    # Password is encrypted in SQLite and spaces stripped for Gmail
    with get_connection() as conn:
        raw_pw = conn.execute("SELECT smtp_password_enc FROM user_settings WHERE user_id = ?", (uid,)).fetchone()[0]
    assert raw_pw.startswith("enc:v2:")
    assert "abcdefghijklmnop" not in raw_pw

    # Blank password on re-save preserves existing encrypted password
    resave = client.put(
        "/api/settings/email/smtp",
        headers=_auth(token),
        json={"host": "smtp.gmail.com", "port": 587, "username": "me@gmail.com", "password": "", "useTls": True},
    )
    assert resave.status_code == 200
    assert resave.json()["hasPassword"] is True

    # GET /api/settings reports connected via gmail without exposing secret
    cfg = client.get("/api/settings", headers=_auth(token))
    assert cfg.status_code == 200
    assert cfg.json()["emailDeliveryConfigured"] is True
    assert cfg.json()["emailDeliveryProvider"] == "gmail"
    assert "abcdefghijklmnop" not in cfg.text

    # Sending test email uses decrypted per-user Gmail credentials
    sent = []

    class FakeGmailSMTP:
        def __init__(self, host, port, timeout=10):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            return None

        def starttls(self, context=None):
            return None

        def login(self, user, pw):
            sent.append(("login", self.host, self.port, user, pw))

        def send_message(self, msg):
            sent.append(("send", msg["From"], msg["To"]))

    monkeypatch.setattr("app.services.email_delivery.smtplib.SMTP", FakeGmailSMTP)
    send_res = client.post(
        "/api/settings/notifications/test",
        headers=_auth(token),
        json={"channel": "email", "emailAddress": "recipient@example.org"},
    )
    assert send_res.status_code == 200, send_res.text
    assert send_res.json()["provider"] == "gmail"
    assert sent[0] == ("login", "smtp.gmail.com", 587, "me@gmail.com", "abcdefghijklmnop")
    assert sent[1] == ("send", "me@gmail.com", "recipient@example.org")

    # Disconnect clears stored Gmail config
    cleared = client.delete("/api/settings/email/smtp", headers=_auth(token))
    assert cleared.status_code == 200
    assert cleared.json()["configured"] is False
    assert cleared.json()["hasPassword"] is False
    assert client.get("/api/settings", headers=_auth(token)).json()["emailDeliveryProvider"] == "none"


def test_project_patch_updates_default_branch(test_storage: None) -> None:
    client = TestClient(app)
    token, _ = _signup(client, "proj@example.org")

    created = client.post(
        "/api/projects",
        headers=_auth(token),
        json={
            "name": "payments-api",
            "sourceType": "github_url",
            "repoUrl": "https://github.com/acme/payments-api",
            "defaultBranch": "main",
            "baseRef": "main",
            "targetRef": "feat/retry",
        },
    )
    assert created.status_code == 201, created.text
    pid = created.json()["id"]

    patched = client.patch(
        f"/api/projects/{pid}",
        headers=_auth(token),
        json={"defaultBranch": "develop", "baseRef": "develop"},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["defaultBranch"] == "develop"
    assert patched.json()["baseRef"] == "develop"


def test_danger_zone_delete_data_and_account(test_storage: None) -> None:
    client = TestClient(app)
    token, _ = _signup(client, "danger@example.org")

    created = client.post(
        "/api/projects",
        headers=_auth(token),
        json={
            "name": "temp-repo",
            "sourceType": "github_url",
            "repoUrl": "https://github.com/acme/temp-repo",
            "defaultBranch": "main",
            "baseRef": "main",
            "targetRef": "main",
        },
    )
    assert created.status_code == 201

    # Wrong confirmations rejected
    assert client.request("DELETE", "/api/settings/data", headers=_auth(token), json={"confirmation": "delete"}).status_code == 400
    assert client.request("DELETE", "/api/settings/account", headers=_auth(token), json={"confirmation": "WRONG"}).status_code == 400

    # Delete data removes projects but preserves account
    del_data = client.request("DELETE", "/api/settings/data", headers=_auth(token), json={"confirmation": "DELETE DATA"})
    assert del_data.status_code == 200
    assert del_data.json()["deletedProjects"] == 1
    assert client.get("/api/projects", headers=_auth(token)).json() == []
    assert client.get("/api/settings", headers=_auth(token)).status_code == 200

    # Delete account revokes token and removes user
    del_acct = client.request("DELETE", "/api/settings/account", headers=_auth(token), json={"confirmation": "DELETE ACCOUNT"})
    assert del_acct.status_code == 200
    assert client.get("/api/settings", headers=_auth(token)).status_code == 401


def test_github_token_encryption_non_expiring_and_single_flight_refresh(
    test_storage: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = TestClient(app)
    _, user = _signup(client, "gh@example.org")
    uid = user["id"]

    enc_key = Fernet.generate_key().decode("ascii")
    monkeypatch.setattr(settings, "github_client_id", "gh_test_id")
    monkeypatch.setattr(settings, "github_client_secret", "gh_test_secret")
    monkeypatch.setattr(settings, "token_encryption_key", enc_key)

    # 1. Non-expiring token (no expires_in) stays valid and never triggers refresh
    with get_connection() as conn:
        github_oauth._save_token_row(
            conn, uid, "octocat", "https://avatars.githubusercontent.com/u/1",
            {"access_token": "gho_non_expiring", "scope": "repo"}, "repo",
        )
        raw_row = conn.execute("SELECT access_token, refresh_token, expires_at FROM github_tokens WHERE user_id = ?", (uid,)).fetchone()
    assert raw_row["access_token"].startswith("enc:v2:")
    assert "gho_non_expiring" not in raw_row["access_token"]
    assert raw_row["expires_at"] is None

    st = github_oauth.get_github_status(uid)
    assert st["connected"] is True
    assert st["tokenMode"] == "non-expiring"
    assert st["reconnectRequired"] is False
    assert "accessToken" not in st and "refreshToken" not in st
    assert github_oauth._get_user_token(uid) == "gho_non_expiring"

    # 2. Expiring token triggers SINGLE refresh call under concurrent requests
    with get_connection() as conn:
        github_oauth._save_token_row(
            conn, uid, "octocat", "https://avatars.githubusercontent.com/u/1",
            {
                "access_token": "ghu_old_expired",
                "refresh_token": "ghr_valid_refresh",
                "expires_in": 10,  # within 60s refresh buffer
                "refresh_token_expires_in": 3600,
                "scope": "repo",
            },
            "repo",
        )

    refresh_calls = 0
    count_lock = threading.Lock()

    def fake_http_json(url: str, *, method: str = "GET", token: str | None = None, form_data=None):
        nonlocal refresh_calls
        assert url == github_oauth.GITHUB_TOKEN_URL
        with count_lock:
            refresh_calls += 1
        time.sleep(0.05)
        return {
            "access_token": "ghu_brand_new",
            "refresh_token": "ghr_rotated_refresh",
            "expires_in": 28800,
            "refresh_token_expires_in": 15897600,
            "scope": "repo",
        }

    monkeypatch.setattr(github_oauth, "_http_json", fake_http_json)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda _: github_oauth._get_user_token(uid), range(5)))

    assert results == ["ghu_brand_new"] * 5
    assert refresh_calls == 1
    st_after = github_oauth.get_github_status(uid)
    assert st_after["tokenMode"] == "expiring"
    assert st_after["hasRefreshToken"] is True
    assert st_after["reconnectRequired"] is False

    # 3. Failed refresh marks reconnectRequired=True and raises 409
    with get_connection() as conn:
        conn.execute("UPDATE github_tokens SET expires_at = ? WHERE user_id = ?", (int(time.time()) - 10, uid))

    def fail_refresh(*args, **kwargs):
        raise HTTPException(400, "bad_refresh_token")

    monkeypatch.setattr(github_oauth, "_http_json", fail_refresh)
    with pytest.raises(HTTPException) as exc:
        github_oauth._get_user_token(uid)
    assert exc.value.status_code == 409
    assert github_oauth.get_github_status(uid)["reconnectRequired"] is True


def test_github_legacy_v1_token_decryption_after_key_added(
    test_storage: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "token_encryption_key", "")
    sealed_v1 = github_oauth._seal_token("gho_legacy_token")
    assert sealed_v1.startswith("enc:v1:")

    # Adding a dedicated TOKEN_ENCRYPTION_KEY still decrypts legacy v1 tokens
    monkeypatch.setattr(settings, "token_encryption_key", Fernet.generate_key().decode("ascii"))
    assert github_oauth._unseal_token(sealed_v1) == "gho_legacy_token"


def test_github_oauth_preserves_token_version_on_login(
    test_storage: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = TestClient(app)
    token, user = _signup(client, "ghtv@example.org")
    uid = user["id"]
    with get_connection() as conn:
        conn.execute("UPDATE users SET token_version = 4 WHERE id = ?", (uid,))
        conn.execute("INSERT INTO github_accounts (github_id, user_id) VALUES (?, ?)", ("999001", uid))

    monkeypatch.setattr(settings, "github_client_id", "gh_id")
    monkeypatch.setattr(settings, "github_client_secret", "gh_sec")
    monkeypatch.setattr(github_oauth, "_consume_state", lambda s: "auth")
    monkeypatch.setattr(github_oauth, "_resolve_github_email", lambda *a, **kw: "ghtv@example.org")

    def fake_http(url: str, **kwargs):
        if url == github_oauth.GITHUB_TOKEN_URL:
            return {"access_token": "gho_relogin", "scope": "repo"}
        return {"id": 999001, "login": "ghtv", "name": "GH TV", "avatar_url": "https://example.com/a.png"}

    monkeypatch.setattr(github_oauth, "_http_json", fake_http)
    _, redirect = github_oauth.handle_oauth_callback("code123", "state123")
    assert "#github_auth=" in redirect
    new_jwt = redirect.split("#github_auth=")[1]
    assert client.get("/api/settings", headers=_auth(new_jwt)).status_code == 200
    assert client.get("/api/settings", headers=_auth(token)).status_code == 401
