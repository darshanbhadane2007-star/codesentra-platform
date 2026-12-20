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


def test_connect_existing_and_cancel(test_storage, monkeypatch):
    import secrets
    monkeypatch.setattr(settings, 'github_client_id', 'fixture')
    monkeypatch.setattr(settings, 'github_client_secret', secrets.token_hex(18))
    with TestClient(app, base_url='https://testserver', follow_redirects=False) as client:
        profile = client.post('/api/auth/signup', json=dict(
            email='account@example.org', name='QA User', password=secrets.token_hex(16)+'Aa1!'))
        assert profile.status_code == 201
        headers = {'Authorization': 'Bearer '+profile.json()['accessToken']}
        def connect():
            response = client.get('/api/auth/github/login', headers=headers)
            assert response.status_code == 200
            assert 'httponly' in response.headers['set-cookie'].lower()
            return parse_qs(urlsplit(response.json()['authorizeUrl']).query)['state'][0]
        state = connect()
        assert gh._verify_state(state).startswith('connect:')
        callback = '/api/auth/github/callback'
        cancelled = client.get(callback, params={'state':state, 'error':'access_denied'})
        assert cancelled.status_code == 302
        assert cancelled.headers['location'].endswith('/login?github_error=cancelled')
        assert client.get(callback, params={'state':state,'code':'fixture'}).status_code == 400
        def provider(url, **kwargs):
            if url == gh.GITHUB_TOKEN_URL:
                return {'access_token':'stub'}
            return {'id':12, 'login':'fixture-user'}
        monkeypatch.setattr(gh,'_http_json', provider)
        result = client.get(callback, params={'state':connect(), 'code':'fixture'})
        assert result.status_code == 302
        assert 'github_connected=1' in result.headers['location']
        assert client.get('/api/github/status',headers=headers).json()['connected']
