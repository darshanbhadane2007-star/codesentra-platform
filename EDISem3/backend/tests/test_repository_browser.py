import base64

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.services import repository_browser as browser


def test_directory_and_text_preview(test_storage, monkeypatch):
    requests = []
    monkeypatch.setattr(browser, "_get_user_token", lambda _user: "test-token")
    def upstream(url, **kwargs):
        requests.append((url, kwargs))
        if "/contents?" in url:
            return [{"name":"readme.md","path":"readme.md","type":"file","size":4},
                    {"name":"src","path":"src","type":"dir","size":0}]
        if "/contents/" in url:
            return {"type":"file","name":"readme.md","size":4,"encoding":"base64",
                    "content":base64.b64encode(b"test").decode()}
        return {"name":"repo","full_name":"owner/repo","stargazers_count":3,"topics":["python"]}
    monkeypatch.setattr(browser, "_http_json", upstream)
    result = browser.browse_repository("user","owner","repo","feature/a")
    assert [entry["name"] for entry in result["entries"]] == ["src","readme.md"]
    assert browser.browse_repository("user","owner","repo","feature/a","readme.md")["text"] == "test"
    assert "ref=feature%2Fa" in requests[0][0]
    assert all(req[1]["token"] == "test-token" for req in requests)
    assert browser.repository_summary("user","owner","repo")["stars"] == 3


@pytest.mark.parametrize("owner,repo,path", [("..","repo",""),("owner","..",""),("owner","repo","../secret"),("owner","repo","x//y"),("owner","repo","x\\y")])
def test_invalid_paths_rejected(test_storage, owner, repo, path):
    with pytest.raises(HTTPException) as err:
        browser.browse_repository("user", owner, repo, "main", path)
    assert err.value.status_code == 422


def test_binary_preview_and_session_required(test_storage, monkeypatch):
    monkeypatch.setattr(browser, "_get_user_token", lambda _user: None)
    monkeypatch.setattr(browser, "_http_json", lambda *_args, **_kwargs: {"name":"file","size":2,"type":"file","encoding":"base64","content":"AAE="})
    assert browser.browse_repository("user","owner","repo","main","file")["text"] is None
    with TestClient(app) as client:
        for endpoint in ("summary","browse?ref=main"):
            assert client.get("/api/github/repos/owner/repo/"+endpoint).status_code == 401
