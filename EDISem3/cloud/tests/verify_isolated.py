import os,secrets
if os.getenv("VERCEL") or os.getenv("BLOB_READ_WRITE_TOKEN"): raise SystemExit("Use a disposable local test environment")
os.environ.update(LOCAL_TEST="1",JWT_SECRET=secrets.token_hex(32))
from api.index import app
from fastapi.testclient import TestClient
from app.services import github_oauth as gh
from unittest.mock import patch
with TestClient(app) as c:
 def signup(name):
  creds=dict(name=name,email=name+"@example.com",password=secrets.token_urlsafe(20))
  assert c.post('/api/auth/signup',json=creds).status_code==201
  return {'Authorization':'Bearer '+c.post('/api/auth/login',json=creds).json()['accessToken']}
 a=signup('first')
 b=signup('second')
 assert c.get('/api/ready').status_code==200
 assert c.get('/api/projects',headers=a).json()==[]
 r=c.post('/api/projects',headers=a,json=dict(name='Test',sourceType='github_url',repoUrl='https://github.com/demo/demo',baseRef='main',targetRef='main',metadata=dict(analysis={'linesAdded':3})))
 print('save',r.status_code)
 url='/api/projects/'+r.json()['id']+'/analysis'
 assert c.get(url,headers=b).status_code==404
 assert c.get(url,headers=a).json()['linesAdded']==3
 with patch.object(gh,'_read_repo',return_value=dict(files=[dict(filename='app.py',patch='@@ -1 +1 @@')])):
  r=c.get('/api/github/repos/demo/demo/diff?base='+'b'*40+'&target='+'a'*40,headers=a)
  assert r.json()[0]['path']=='app.py', r.text
 assert c.delete(url[:-9],headers=a).status_code==204
 print('Local overlay: signup/login, readiness, save, isolated access, diff, delete passed')
 assert c.post('/api/projects',headers=b,json=dict(name='foreign',sourceType='local_upload',storagePath='other/x_baseline_12345678_x.zip')).status_code==422
 assert c.post('/api/projects',headers=b,json=dict(name='bad',sourceType='github_url',metadata={'userId':'foreign'})).status_code==422
 assert c.post('/api/auth/logout',headers=a).status_code==204
 assert c.get('/api/auth/me',headers=a).status_code==401
 assert c.get('/api/projects',headers=a).status_code==401
 assert c.get('/api/auth/me',headers=b).status_code==200
 print('Archive ownership, metadata rejection and token revocation passed')
