from fastapi.testclient import TestClient
from urllib.parse import parse_qs,urlsplit
from app.core.config import settings
from app.services import github_oauth as gh
from app.main import app


def test_github(test_storage,monkeypatch):
    monkeypatch.setattr(settings,'github_client_id','test')
    monkeypatch.setattr(settings,'github_client_secret','test')
    def provider(url,**kwargs):
        if url == gh.GITHUB_TOKEN_URL:
            return {'access_token':'stub'}
        if url.endswith('emails'):
            return [{'verified':True,'primary':True,'email':'demo@example.org'}]
        return {'id':55,'login':'test'}
    monkeypatch.setattr(gh,'_http_json',provider)
    c=TestClient(app,base_url='https://testserver',follow_redirects=False)
    def start():
        return parse_qs(urlsplit(c.get('/api/auth/github/signup').json()['authorizeUrl']).query)['state'][0]
    old=start()
    state=start()
    assert state != old
    def finish(s):
        return c.get('/api/auth/github/callback',params={'state':s,'code':'sample'})
    assert finish(old).status_code==400
    response=finish(state)
    assert response.status_code==302 and '#github_auth=' in response.headers['location']
    assert finish(state).status_code==400
    assert finish(start()).status_code==302
