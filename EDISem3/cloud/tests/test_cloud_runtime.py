"""Run with LOCAL_TEST=1 and a temporary JWT_SECRET in a fresh process."""
import os

import pytest

if os.getenv("VERCEL") or os.getenv("LOCAL_TEST") != "1":
    pytest.skip("Local test storage required", allow_module_level=True)

from api.index import app, store
from fastapi.testclient import TestClient
from store import ConcurrentUpdate


def test_failure_and_recovery(monkeypatch, capsys):
    with TestClient(app) as client:
        def fail():
            raise RuntimeError('sensitive fixture')
        with monkeypatch.context() as m:
            m.setattr(store,'load',fail)
            failed=client.get('/api/ready?private=omitted')
        assert failed.status_code==503
        assert 'sensitive fixture' not in failed.text
        ok=client.get('/api/ready')
        assert ok.status_code==200 and ok.headers['server-timing'].startswith('app;dur=')
        assert 'no-store' in failed.headers['cache-control']
        assert ok.headers['x-request-id'] != failed.headers['x-request-id']
        messages=capsys.readouterr().out
        assert 'sensitive fixture' not in messages and 'private=omitted' not in messages


def test_conflict(monkeypatch):
    def conflict():
        raise ConcurrentUpdate()
    monkeypatch.setattr(store,'save',conflict)
    with TestClient(app) as client:
        import secrets
        r=client.post('/api/auth/signup',json={'name':'QA User','email':secrets.token_hex(6)+'@example.org','password':secrets.token_hex(13)+'A8!'})
        assert r.status_code==409 and 'Refresh' in r.json()['detail']


def test_input_limits_and_private_routes():
    with TestClient(app) as client:
        for value,status in [('invalid',400),('3200001',413)]:
            assert client.get('/api/health',headers={'content-length':value}).status_code==status
        assert client.get('/api/projects').status_code==401
        assert client.get('/api/auth/me').status_code==401
        assert client.get('/api/automation/status').status_code==401


def test_project_lifecycle_and_models():
    import secrets
    with TestClient(app) as client:
        def signup():
            credentials = dict(name="QA User", email=secrets.token_hex(8)+"@example.org",
                               password=secrets.token_hex(14)+"Aa1!")
            result = client.post("/api/auth/signup", json=credentials)
            assert result.status_code == 201
            return {"Authorization":"Bearer " + result.json()["accessToken"]}
        owner, other = signup(), signup()
        project = dict(name="Release check", sourceType="github_url",
                       repoUrl="https://github.com/darshanbhadane2007-star/DSA",
                       baseRef="main", targetRef="main")
        response = client.post("/api/projects", headers=owner, json=project)
        assert response.status_code == 201
        url = "/api/projects/" + response.json()["id"]
        assert client.get("/api/projects", headers=other).json() == []
        assert client.delete(url, headers=other).status_code == 404
        assert len(client.get("/api/projects", headers=owner).json()) == 1
        for target in ("coverage", "regression"):
            r = client.post("/api/ml/predict", headers=owner, json={
                "target":target, "candidates":[{"test_id":"test_release", "changed_files_count":1,"lines_added":3,"lines_deleted":2}]})
            assert r.status_code == 200
            assert "forest" in r.json()["model_used"]
        assert client.delete(url, headers=owner).status_code == 204
        assert client.get("/api/projects", headers=owner).json() == []


def test_device_flow_token_available_without_client_secret(monkeypatch):
    from app.core.config import settings
    from app.services import github_oauth
    with TestClient(app) as client:
        import secrets
        r = client.post("/api/auth/signup", json={
            "name": "GH User",
            "email": secrets.token_hex(8) + "@example.org",
            "password": secrets.token_hex(14) + "Aa1!",
        })
        assert r.status_code == 201
        token = r.json()["accessToken"]
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
        monkeypatch.setattr(settings, "github_client_secret", "")
        unique_gh_id = int(secrets.token_hex(4), 16) % 900_000_000 + 100_000
        monkeypatch.setattr(github_oauth, "_http_json", lambda url, **kw: {
            "id": unique_gh_id, "login": "gh-device-user", "avatar_url": "", "name": "GH User"
        })
        _, redirect = github_oauth.finish_authorization("connect:" + me["id"], {"access_token": "gho_test123", "scope": "read:user user:email repo"})
        assert "github_connected=1" in redirect
        assert github_oauth._get_user_token(me["id"]) == "gho_test123"
        status = client.get("/api/github/status", headers={"Authorization": f"Bearer {token}"}).json()
        assert status["connected"] is True and status["login"] == "gh-device-user"


def test_device_flow_poll_decrypts_v2_and_legacy_v1_ticket(monkeypatch):
    import json
    import time

    from app.core.config import settings
    from app.services import github_oauth
    from cryptography.fernet import Fernet

    # Simulate production Vercel where CODESENTRA_DATA_KEY sets token_encryption_key -> enc:v2: tickets
    monkeypatch.setattr(settings, "token_encryption_key", Fernet.generate_key().decode("ascii"))
    monkeypatch.setattr(settings, "github_client_id", "gh_test_id")
    monkeypatch.setenv("GITHUB_CLIENT_ID", "gh_test_id")

    def fake_http(url, method="GET", token=None, form_data=None):
        if url == "https://github.com/login/device/code":
            return {"device_code": "dev_code_123", "user_code": "ABCD-1234", "expires_in": 600, "interval": 5}
        if url == github_oauth.GITHUB_TOKEN_URL:
            return {"error": "authorization_pending"}
        raise AssertionError(url)

    monkeypatch.setattr(github_oauth, "_http_json", fake_http)
    origin = "https://codesentra-darshan.vercel.app"
    with TestClient(app, base_url=origin) as client:
        start = client.post("/api/auth/github/device/start", headers={"Origin": origin})
        assert start.status_code == 200, start.text
        nonce = start.json()["nonce"]
        cookie_val = start.cookies.get("__Host-cs-device")
        assert cookie_val and cookie_val.strip('"').startswith("enc:v2:")

        # Must decrypt enc:v2: ticket cleanly instead of failing with HTTP 400 "Restart GitHub sign-in."
        poll = client.post(
            "/api/auth/github/device/poll",
            headers={"Origin": origin},
            cookies={"__Host-cs-device": cookie_val},
            json={"nonce": nonce},
        )
        assert poll.status_code == 200, poll.text
        assert poll.json()["pending"] is True

        # Legacy enc:v1: ticket must also still decrypt during rollout
        legacy_raw = json.dumps(["auth", "legacy-nonce", "dev_code_old", time.time() + 300, 0]).encode("utf-8")
        legacy_ticket = "enc:v1:" + github_oauth._legacy_token_cipher().encrypt(legacy_raw).decode("ascii")
        legacy_poll = client.post(
            "/api/auth/github/device/poll",
            headers={"Origin": origin},
            cookies={"__Host-cs-device": legacy_ticket},
            json={"nonce": "legacy-nonce"},
        )
        assert legacy_poll.status_code == 200, legacy_poll.text
        assert legacy_poll.json()["pending"] is True


def test_cloud_github_link_rejects_cross_account_takeover(monkeypatch):
    import secrets
    from fastapi import HTTPException
    from app.services import github_oauth

    with TestClient(app) as client:
        def signup():
            r = client.post("/api/auth/signup", json={
                "name": "User",
                "email": secrets.token_hex(8) + "@example.org",
                "password": secrets.token_hex(14) + "Aa1!",
            })
            assert r.status_code == 201
            tok = r.json()["accessToken"]
            me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()
            return me["id"], tok

        user_a, tok_a = signup()
        user_b, _ = signup()
        unique_gh_id = int(secrets.token_hex(4), 16) % 900_000_000 + 100_000
        monkeypatch.setattr(github_oauth, "_http_json", lambda url, **kw: {
            "id": unique_gh_id, "login": "exclusive-gh", "avatar_url": "", "name": "Exclusive"
        })

        github_oauth.finish_authorization(f"connect:{user_a}", {"access_token": "gho_a", "scope": "repo"})
        assert client.get("/api/github/status", headers={"Authorization": f"Bearer {tok_a}"}).json()["connected"] is True

        with pytest.raises(HTTPException) as exc:
            github_oauth.finish_authorization(f"connect:{user_b}", {"access_token": "gho_b", "scope": "repo"})
        assert exc.value.status_code == 409
        # User A's connection must remain intact
        assert github_oauth._get_user_token(user_a) == "gho_a"
