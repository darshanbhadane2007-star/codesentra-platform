"""Validate the staged app with disposable credentials and no remote storage."""
import os, secrets
os.environ.clear()
os.environ.update(LOCAL_TEST='1', JWT_SECRET=secrets.token_urlsafe(40))
from fastapi.testclient import TestClient
from api.index import app
from store import active_store
assert active_store.test
with TestClient(app) as client:
    for path, expected in [('health',200),('projects',401),('auth/me',401),('github/repos',401),('auth/github/available',200)]:
        r=client.get('/api/'+path)
        assert r.status_code==expected and isinstance(r.json(),dict), (path,r.status_code)
    print('Release checks passed: health, private routes, provider availability')
