"""Run with the cloud overlay on PYTHONPATH."""
import pytest
from app.services import github_oauth as gh
from fastapi import HTTPException

pytestmark = pytest.mark.skipif(not hasattr(gh, "_read_repo"), reason="cloud overlay only")


@pytest.mark.parametrize("base", ["main", "feature/one"])
def test_public_compare(monkeypatch, base):
    def read(path, token):
        assert token is None
        files = [{"filename":"src/cart.py", "status":"modified","additions":5,"deletions":3,"patch":"do not persist"}]
        if "/commits/" in path:
            return {"sha":"a"*40, "parents":[{"sha":"b"*40}], "files":files}
        if "/compare/" in path:
            assert "feature%2Fone..." in path
            return {"base_commit":{"sha":"b"*40}, "files":files}
        assert "/git/trees/" in path
        return {"tree":[{"type":"blob", "path":p} for p in ("tests/test_cart.py","src/cart.py","vendor/test_lib.py")]}
    monkeypatch.setattr(gh, "_get_user_token", lambda user:None)
    monkeypatch.setattr(gh, "_read_repo", read)
    report = gh.analyze_github_repo("u","owner","repo",base,"main")
    assert report["resolvedBase"] == "b"*40
    assert report["linesAdded"] == 5
    assert report["totalTestsDiscovered"] == 1
    assert "patch" not in report["changedFiles"][0]
    assert 0 <= report["candidateTests"][0]["mlScore"] <= 1
    assert report["candidateTests"][0]["confidence"] == 80
    assert 0 <= report["defectRisk"]["riskScore"] <= 1


def test_no_traversal():
    with pytest.raises(HTTPException) as exc:
        gh.analyze_github_repo("u","..","repo","main","main")
    assert exc.value.status_code == 422
