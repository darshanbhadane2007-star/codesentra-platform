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
    def account(name):
        credentials=dict(email=name+'@example.com',password=secrets.token_urlsafe(30))
        assert client.post('/api/auth/signup',json=dict(name=name,**credentials)).status_code==201
        login=client.post('/api/auth/login',json=credentials)
        assert login.status_code==200
        headers={'Authorization':'Bearer '+login.json()['accessToken']}
        assert client.get('/api/auth/me',headers=headers).json()['email']==credentials['email']
        return headers

    owner,other=account('owner'),account('other')
    rejected=client.post('/api/projects',headers=owner,json=dict(name='Private review',sourceType='local_upload',baseRef='a',targetRef='b',metadata={'marker':'isolated'}))
    assert rejected.status_code==422
    project=client.post('/api/projects',headers=owner,json=dict(name='Private review',sourceType='local_upload',baseRef='a',targetRef='b',metadata={'baselineArchiveName':'private.zip'}))
    assert project.status_code==201,project.status_code
    pid=project.json()['id']
    assert client.get('/api/projects',headers=other).json()==[]
    assert client.delete('/api/projects/'+pid,headers=other).status_code in (403,404)
    assert client.get('/api/projects',headers=owner).json()[0]['id']==pid
    assert client.post('/api/auth/logout',headers=owner).status_code==204
    assert client.get('/api/projects',headers=owner).status_code==401
    print('Release checks passed: signup, login, project isolation and logout')
