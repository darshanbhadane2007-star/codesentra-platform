from urllib.parse import parse_qs, urlsplit

from app.core.config import settings
from app.main import app
from app.services import github_oauth as gh
from fastapi.testclient import TestClient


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


def test_link_once_and_restore_same_account(test_storage, monkeypatch):
    """Email login, GitHub connection, later GitHub login use one workspace."""
    import pytest
    from app.core.security import get_token_subject
    from app.db.database import get_connection
    from fastapi import HTTPException

    monkeypatch.setattr(settings, 'github_client_id', 'fixture')
    monkeypatch.setattr(settings, 'github_client_secret', 'fixture')
    def provider(url, **kwargs):
        if url == gh.GITHUB_TOKEN_URL:
            return {'access_token': 'fake-provider-token'}
        if url.endswith('/user/emails'):
            return [{'verified': True, 'primary': True, 'email': 'linked@example.org'}]
        if url.endswith('/user'):
            return {'id': 512, 'login': 'linked-user'}
        if '/user/repos?' in url:
            assert kwargs['token'] == 'fake-provider-token'
            return []
        raise AssertionError(url)
    monkeypatch.setattr(gh, '_http_json', provider)
    with TestClient(app, base_url='https://testserver', follow_redirects=False) as client:
        credentials = dict(email='linked@example.org', password='FixturePassword123!')
        signup = client.post('/api/auth/signup', json={**credentials, 'name':'Linked User'})
        assert signup.status_code == 201
        headers = {'Authorization':'Bearer '+signup.json()['accessToken']}
        user_id = get_token_subject(signup.json()['accessToken'])
        assert client.get('/api/github/status', headers=headers).json()['connected'] is False
        assert client.get('/api/github/repos', headers=headers).status_code == 409
        state = parse_qs(urlsplit(client.get('/api/auth/github/login', headers=headers).json()['authorizeUrl']).query)['state'][0]
        assert client.get('/api/auth/github/callback', params={'state':state, 'code':'fixture'}).status_code == 302
        assert client.get('/api/github/status', headers=headers).json()['connected'] is True
        # A fresh password login restores the same persisted authorization.
        login = client.post('/api/auth/login', json=credentials)
        fresh = {'Authorization':'Bearer '+login.json()['accessToken']}
        assert client.get('/api/github/repos', headers=fresh).json() == []
        state = parse_qs(urlsplit(client.get('/api/auth/github/signup').json()['authorizeUrl']).query)['state'][0]
        callback = client.get('/api/auth/github/callback', params={'state':state,'code':'fixture'})
        jwt = parse_qs(urlsplit(callback.headers['location']).fragment)['github_auth'][0]
        assert get_token_subject(jwt) == user_id
        with get_connection() as db:
            assert db.execute('SELECT count(*) FROM users').fetchone()[0] == 1
            stored = db.execute('SELECT access_token FROM github_tokens WHERE user_id=?', (user_id,)).fetchone()[0]
            assert stored.startswith('enc:v1:') and 'fake-provider-token' not in stored
            assert db.execute('SELECT user_id FROM github_accounts WHERE github_id=?', ('512',)).fetchone()[0] == user_id
        other = client.post('/api/auth/signup', json={'email':'other@example.org','password':'FixturePassword123!', 'name':'Other User'})
        assert other.status_code == 201
        other_id = get_token_subject(other.json()['accessToken'])
        with pytest.raises(HTTPException) as err:
            gh.handle_oauth_callback('fixture', gh._sign_state('connect:'+other_id))
        assert err.value.status_code == 409
        assert gh.get_github_status(other_id)['connected'] is False
        # An unavailable deployment does not use old provider tokens.
        monkeypatch.setattr(settings, 'github_client_secret', '')
        assert gh.get_github_status(user_id) == {'connected':False,'authorizationAvailable':False,'reconnectRequired':False}
        assert gh._get_user_token(user_id) is None


def test_expired_provider_token_not_app_unauthorized(monkeypatch):
    """GitHub rejection is a reconnectable conflict, not a CodeSentra logout."""
    import io
    import urllib.error

    import pytest
    from fastapi import HTTPException
    def unauthorized(*args, **kwargs):
        raise urllib.error.HTTPError('https://api.github.com/user/repos', 401, 'Unauthorized', None, io.BytesIO(b'{}'))
    monkeypatch.setattr(gh.urllib.request, 'urlopen', unauthorized)
    with pytest.raises(HTTPException) as err:
        gh._http_json(gh.GITHUB_API_URL+'/user/repos', token='fixture')
    assert err.value.status_code == 409
    assert 'Reconnect GitHub' in err.value.detail
