import os
import secrets

if os.getenv("VERCEL") or os.getenv("BLOB_READ_WRITE_TOKEN"): raise SystemExit("Use a disposable local test environment")
os.environ.update(LOCAL_TEST="1",JWT_SECRET=secrets.token_hex(32))
from unittest.mock import patch

from api.index import app
from app.services import github_oauth as gh
from fastapi.testclient import TestClient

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

from unittest.mock import Mock

from api.index import store
from cryptography.fernet import Fernet
from store import ConcurrentUpdate

os.environ.update(CODESENTRA_DATA_KEY=Fernet.generate_key().decode(),VERCEL_ENV='production')
initial=store.path.read_bytes()
store.test=False
state={'version':0}
def sync(body):
 if body:
  if state['version']!=body['expected']: raise ConcurrentUpdate()
  state.update(version=state['version']+1,data=body['payload_in'])
 return state.copy()
store.sync=sync
store.load_blob=Mock(side_effect=lambda:setattr(store,'before',initial))
store.load()
assert state['version']==1 and store.path.read_bytes()==initial and 'SQLite' not in state['data']
import gc

gc.collect()
store.path.unlink(missing_ok=True)
store.load()
assert store.path.read_bytes()==initial and store.load_blob.call_count==1
store.version=0
try: store.persist(initial)
except ConcurrentUpdate: pass
else: raise AssertionError('Stale version accepted')
store.test=True
print('Encrypted migration round trip and stale write rejection passed')
with TestClient(app,base_url="https://testserver",headers={"origin":os.environ["FRONTEND_URL"]}) as client:
 path='/api/auth/github/device/'
 with patch.object(gh,'_http_json',return_value=dict(device_code='private',user_code='ABCD-1234',interval=5,expires_in=900)):
  assert client.post(path+'start',headers={'origin':'https://example.invalid'}).status_code==403
  info=client.post(path+'start').json()
  assert info['code']=='ABCD-1234' and 'private' not in str(info)
  assert client.post(path+'poll',json=dict(nonce='wrong')).status_code==400
  cookie=client.cookies.get('__Host-cs-device')
  import json
  fields=json.loads(gh._unseal_token(cookie))
  fields[-1]=0
  client.cookies.clear()
  client.cookies.set('__Host-cs-device',gh._seal_token(json.dumps(fields)),domain='testserver.local',path='/')
 with patch.object(gh,'_http_json',side_effect=[dict(error='slow_down'),dict(access_token='example'),dict(id=1234,login='tester'),[dict(email='tester@example.com',verified=True,primary=True)]]):
  assert client.post(path+'poll',json=dict(nonce=info['nonce'])).json()['slow']
  result=client.post(path+'poll',json=dict(nonce=info['nonce']))
  assert result.status_code==200,result.text[:50]
  assert '#github_auth=' in result.json()['redirect']
  assert client.post(path+'poll',json=dict(nonce=info['nonce'])).status_code==400
print('Device flow nonce, origin, slow down, login and cookie removal passed')
