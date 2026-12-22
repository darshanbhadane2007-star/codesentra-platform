"""Run with LOCAL_TEST=1 and a temporary JWT_SECRET in a fresh process."""
import os
import pytest

if os.getenv("VERCEL") or os.getenv("LOCAL_TEST") != "1":
    pytest.skip("Local test storage required", allow_module_level=True)

from fastapi.testclient import TestClient
from api.index import app, store
from store import ConcurrentUpdate


def test_failure_and_recovery(monkeypatch, capsys):
    with TestClient(app) as client:
        def fail():
            raise RuntimeError('sensitive fixture')
        with monkeypatch.context() as m:
            m.setattr(store,'load',fail)
            failed=client.get('/api/health?private=omitted')
        assert failed.status_code==503
        assert 'sensitive fixture' not in failed.text
        ok=client.get('/api/health')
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
