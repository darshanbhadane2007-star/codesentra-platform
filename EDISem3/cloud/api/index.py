import asyncio
import json
import os
import re
import time
import uuid

from pydantic import BaseModel, ConfigDict, Field
from store import ConcurrentUpdate
from store import active_store as store

_ALLOWED_FRONTEND_ORIGINS = (
    'https://codesentra-darshan.vercel.app',
    'https://codesentra-edge.darshanbhadane2007.workers.dev',
)
os.environ.setdefault('GITHUB_CLIENT_ID', 'Ov23lix1OuFBZVCyjhaq')
os.environ.setdefault('GITHUB_REDIRECT_URI', 'https://codesentra-darshan.vercel.app/api/auth/github/callback')
os.environ.setdefault('GITHUB_SCOPES', 'read:user user:email repo workflow')
os.environ.setdefault('DATABASE_PATH', str(store.path))
os.environ.setdefault('ARCHIVE_DIR', str(store.root / 'uploads'))
os.environ.setdefault('MAX_ARCHIVE_BYTES', '3000000')
os.environ.setdefault('CORS_ORIGINS', ','.join(_ALLOWED_FRONTEND_ORIGINS))
os.environ.setdefault('FRONTEND_URL', 'https://codesentra-darshan.vercel.app')
os.environ.setdefault('LOCAL_REPOSITORY_ROOTS', str(store.root / 'disabled'))
if len(os.environ.get('JWT_SECRET', '')) < 32:
    raise RuntimeError('JWT_SECRET must be set to at least 32 characters.')
from app.db.database import initialize_database
from app.main import app
from fastapi.responses import JSONResponse

lock=asyncio.Lock()
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
_MAX_RATE_BUCKETS = 4096
_rate_buckets: dict[str, list[float]] = {}
_RATE_LIMITS = {
    "/api/auth/login": (15, 60.0),
    "/api/auth/signup": (10, 60.0),
    "/api/auth/google": (15, 60.0),
    "/api/auth/github/device/start": (10, 60.0),
    "/api/auth/github/device/connect": (10, 60.0),
    "/api/auth/github/device/poll": (30, 60.0),
}


def _check_rate_limit(request, path: str):
    limit_cfg = _RATE_LIMITS.get(path)
    if not limit_cfg or request.method != "POST":
        return None
    max_hits, window = limit_cfg
    ip = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()[:64] or (
        request.client.host if request.client else "unknown"
    )
    key = f"{path}:{ip}"
    now = time.monotonic()
    if len(_rate_buckets) >= _MAX_RATE_BUCKETS and key not in _rate_buckets:
        stale = [k for k, v in _rate_buckets.items() if not v or now - v[-1] >= window]
        for k in stale:
            _rate_buckets.pop(k, None)
        if len(_rate_buckets) >= _MAX_RATE_BUCKETS:
            _rate_buckets.pop(next(iter(_rate_buckets)), None)
    hits = [ts for ts in _rate_buckets.get(key, []) if now - ts < window]
    if len(hits) >= max_hits:
        return JSONResponse(
            {"detail": "Too many requests. Please wait a minute and try again."},
            status_code=429,
            headers={"Retry-After": str(int(window))},
        )
    hits.append(now)
    _rate_buckets[key] = hits
    return None

@app.middleware('http')
async def state(request, call_next):
    started = time.monotonic()
    raw_rid = request.headers.get('x-request-id', '')
    request_id = raw_rid if _REQUEST_ID_RE.fullmatch(raw_rid) else uuid.uuid4().hex
    try:
        result = await dispatch(request, call_next)
    except ConcurrentUpdate:
        result = JSONResponse({'detail':'Data changed in another session. Refresh and check your changes before retrying.'},409)
    except Exception as exc:
        print(json.dumps(dict(event='request_failed', request_id=request_id, error=type(exc).__name__)))
        result = JSONResponse({'detail':'Service temporarily unavailable. Refresh before retrying.'},503)
    elapsed = round((time.monotonic() - started) * 1000, 1)
    result.headers.update({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'X-Request-ID': request_id,
        'Server-Timing': f'app;dur={elapsed}',
    })
    route = getattr(request.scope.get('route'), 'path', 'middleware')
    print(json.dumps(dict(event='request', request_id=request_id, route=route,
                          method=request.method, status=result.status_code, duration_ms=elapsed)))
    return result


async def dispatch(request, call_next):
    length = request.headers.get('content-length', '0')
    if not length.isascii() or not length.isdigit() or len(length)>18:
        return JSONResponse({'detail':'Invalid content length.'},400)
    if int(length)>3200000:
        return JSONResponse({'detail':'3 MB maximum upload'},413)
    path=request.url.path
    limited = _check_rate_limit(request, path)
    if limited is not None:
        return limited
    if '/local-git' in path:
        return JSONResponse({'detail':'Local disk access requires the desktop server. Use a public GitHub URL or a ZIP.'},422)
    if path == '/api/auth/github/available':
        return JSONResponse({'enabled':True,'mode':'device'},headers={'Cache-Control':'no-store'})
    if path == '/api/health':
        return await call_next(request)
    if path.startswith('/api/auth/github') and not path.startswith('/api/auth/github/device/') and not (os.getenv('GITHUB_CLIENT_ID') and os.getenv('GITHUB_CLIENT_SECRET')):
        return JSONResponse({'detail':'GitHub OAuth has not been configured. Use email and password.'},503)
    async with lock:
        await asyncio.to_thread(store.load)
        await asyncio.to_thread(initialize_database)
        result=await call_next(request)
        if result.status_code < 400 and result.headers.get('x-cs-skip-save') != '1' and (
            (request.method in {'POST','PUT','PATCH','DELETE'}
             and path not in {'/api/github/analyze', '/api/auth/github/device/start', '/api/auth/github/device/connect'}
             and not path.startswith('/api/ml/'))
            or path.endswith('/callback')
        ):
            await asyncio.to_thread(store.save)
        return result

import secrets

from app.api.dependencies import CurrentUser, bearer_scheme
from app.services import github_oauth as provider
from cryptography.fernet import InvalidToken
from fastapi import Depends, HTTPException, Request, Response


def _allowed_origins() -> set[str]:
    configured = {o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()}
    return configured | set(_ALLOWED_FRONTEND_ORIGINS)


def same_origin(request) -> str:
    origin = request.headers.get("origin", "").strip()
    if not origin or origin not in _allowed_origins():
        raise HTTPException(403, "Start GitHub authorization from CodeSentra.")
    return origin

def start_device(request,response,subject,scope="read:user user:email"):
    req_origin = same_origin(request)
    data=provider._http_json("https://github.com/login/device/code",method="POST",
        form_data={"client_id":os.environ["GITHUB_CLIENT_ID"],"scope":scope})
    if not data.get("device_code") or not data.get("user_code"):
        raise HTTPException(502,"GitHub device authorization is unavailable.")
    nonce=secrets.token_urlsafe(24)
    ttl=min(int(data["expires_in"]),900)
    delay=max(int(data.get("interval",5)),5)
    ticket=provider._seal_token(json.dumps([subject,nonce,data["device_code"],time.time()+ttl,time.time()+delay]))
    response.set_cookie("__Host-cs-device",ticket,secure=True,httponly=True,samesite="strict",max_age=ttl,path="/")
    return dict(code=data["user_code"],nonce=nonce,interval=delay,expires=ttl)

@app.post("/api/auth/github/device/start")
def start(request:Request,response:Response):
    return start_device(request,response,"auth","read:user user:email repo workflow")

@app.post("/api/auth/github/device/connect")
def connect(request:Request,response:Response,user:CurrentUser):
    return start_device(request,response,"connect:"+user["id"],"read:user user:email repo workflow")

class DevicePollRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nonce: str = Field(..., min_length=1, max_length=128)


def _unseal_device_ticket(ticket: str) -> str:
    cleaned = ticket.strip().strip('"')
    if cleaned.startswith("enc:v2:"):
        raw = cleaned[7:].encode("ascii")
        return provider._token_cipher().decrypt(raw, ttl=900).decode("utf-8")
    if cleaned.startswith("enc:v1:"):
        raw = cleaned[7:].encode("ascii")
        try:
            return provider._token_cipher().decrypt(raw, ttl=900).decode("utf-8")
        except InvalidToken:
            return provider._legacy_token_cipher().decrypt(raw, ttl=900).decode("utf-8")
    raise InvalidToken("Unknown device ticket format")


@app.post("/api/auth/github/device/poll")
def poll(request:Request,response:Response,body:DevicePollRequest,credentials=Depends(bearer_scheme)):
    req_origin = same_origin(request)
    try:
        ticket=request.cookies.get("__Host-cs-device","")
        subject,nonce,code,expiry,after=json.loads(_unseal_device_ticket(ticket))
    except (ValueError,InvalidToken,TypeError,UnicodeError):
        raise HTTPException(400,"Restart GitHub sign-in.")
    if not secrets.compare_digest(nonce.encode(),body.nonce.encode()) or time.time()>expiry:
        raise HTTPException(400,"GitHub authorization expired. Try again.")
    if subject!="auth":
        from app.api.dependencies import get_current_user
        if subject!="connect:"+get_current_user(credentials)['id']:
            raise HTTPException(403,"Account changed. Restart authorization.")
    if time.time()<after:
        response.headers["x-cs-skip-save"] = "1"
        return {"pending":True}
    data=provider._http_json(provider.GITHUB_TOKEN_URL,method="POST",form_data={
        "client_id":os.environ["GITHUB_CLIENT_ID"],"device_code":code,
        "grant_type":"urn:ietf:params:oauth:grant-type:device_code"})
    if data.get("error") in ("authorization_pending","slow_down"):
        response.headers["x-cs-skip-save"] = "1"
        return dict(pending=True,slow=data["error"]=="slow_down")
    if not data.get("access_token"):
        raise HTTPException(400,"GitHub authorization was denied or expired.")
    _,url=provider.finish_authorization(subject,data)
    if req_origin != os.environ.get("FRONTEND_URL", ""):
        from urllib.parse import urlparse, urlunparse
        parsed = urlparse(url)
        target = urlparse(req_origin)
        url = urlunparse(parsed._replace(scheme=target.scheme, netloc=target.netloc))
    response.delete_cookie("__Host-cs-device",secure=True,httponly=True,samesite="strict",path="/")
    return {"redirect":url}
