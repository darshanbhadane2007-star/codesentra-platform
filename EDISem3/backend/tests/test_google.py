import time
from types import SimpleNamespace

import jwt
import pytest
from app.api.routes import google_login as google
from app.main import app
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def _rsa_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def login(test_storage, monkeypatch, _rsa_key):
    key = _rsa_key
    monkeypatch.setattr(google.keys, "get_signing_key", lambda kid: SimpleNamespace(key=key.public_key()))
    client = TestClient(app)

    def submit(password=None, **claims):
        data = dict(iss="https://accounts.google.com", aud=google.CLIENT_ID,
                    exp=int(time.time())+300, iat=int(time.time()), email_verified=True,
                    name="Demo", sub="1234", email="demo@example.org")
        data.update(claims)
        token = jwt.encode(data, key, algorithm="RS256", headers={"kid": "test"})
        return client.post("/api/auth/google", json={"credential": token, "password": password})
    return client, submit


def test_returning_subject(login):
    client, submit = login
    r = submit()
    assert r.status_code == 200
    h = {"Authorization": "Bearer " + r.json()["accessToken"]}
    assert client.get("/api/auth/me", headers=h).json() == submit().json()["user"]
    assert submit(email="changed@example.org").json()["user"] == r.json()["user"]


def test_link(login):
    client, submit = login
    account = client.post("/api/auth/signup", json=dict(name="User", email="demo@example.org", password="test-only-123"))
    assert submit().status_code == 409
    assert submit("wrong").status_code == 403
    assert submit("test-only-123").json()["user"] == account.json()["user"]
    assert submit().json()["user"] == account.json()["user"]
    assert submit("test-only-123", sub="5678").status_code == 403


@pytest.mark.parametrize("changes", [dict(aud="wrong"), dict(iss="other"), dict(exp=1), dict(email_verified=False)])
def test_reject(login, changes):
    assert login[1](**changes).status_code == 401


def test_invalid(login):
    assert login[0].post("/api/auth/google", json={"credential": "invalid"}).status_code == 401
