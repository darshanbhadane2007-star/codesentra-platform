import hashlib
import logging
import re
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.router import api_router
from app.core.config import DEV_JWT_PLACEHOLDER, settings
from app.core.security import sanitize_log_value
from app.db.database import initialize_database

logger = logging.getLogger("codesentra")
security_logger = logging.getLogger("codesentra.security")

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
_MAX_RATE_BUCKETS = 4096
_RATE_LIMITS: dict[tuple[str, str], tuple[int, float]] = {
    ("POST", "/api/auth/login"): (20, 60.0),
    ("POST", "/api/auth/signup"): (12, 60.0),
    ("POST", "/api/auth/google"): (20, 60.0),
    ("GET", "/api/auth/github/callback"): (20, 60.0),
    ("POST", "/api/github/analyze"): (30, 60.0),
    ("POST", "/api/archives"): (20, 60.0),
    ("POST", "/api/ml/predict"): (60, 60.0),
    ("POST", "/api/ml/risk"): (60, 60.0),
}
_rate_buckets: dict[str, list[float]] = {}

_SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "X-Permitted-Cross-Domain-Policies": "none",
}


def reset_rate_limits() -> None:
    """Clear in-memory rate-limit counters (intended for isolated tests)."""
    _rate_buckets.clear()


def _client_key(request: Request) -> str:
    host = request.client.host if request.client else "unknown"
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer ") and len(auth) > 12:
        token_fp = hashlib.sha256(auth.encode("utf-8")).hexdigest()[:12]
        return f"u:{token_fp}"
    return f"ip:{sanitize_log_value(host, 64)}"


def _enforce_rate_limit(request: Request) -> JSONResponse | None:
    if not settings.rate_limit_enabled:
        return None
    rule = _RATE_LIMITS.get((request.method, request.url.path))
    if not rule:
        return None
    max_hits, window = rule
    now = time.monotonic()
    key = f"{request.method}:{request.url.path}:{_client_key(request)}"

    # Bound memory growth under spoofed source addresses.
    if len(_rate_buckets) >= _MAX_RATE_BUCKETS and key not in _rate_buckets:
        stale = [k for k, v in _rate_buckets.items() if not v or now - v[-1] >= window]
        for k in stale:
            _rate_buckets.pop(k, None)
        if len(_rate_buckets) >= _MAX_RATE_BUCKETS:
            _rate_buckets.pop(next(iter(_rate_buckets)), None)

    hits = [ts for ts in _rate_buckets.get(key, []) if now - ts < window]
    if len(hits) >= max_hits:
        security_logger.warning(
            "rate_limit_exceeded method=%s path=%s",
            sanitize_log_value(request.method, 10),
            sanitize_log_value(request.url.path, 80),
        )
        return JSONResponse(
            {"detail": "Too many requests. Please wait a minute and try again."},
            status_code=429,
            headers={"Retry-After": str(int(window))},
        )
    hits.append(now)
    _rate_buckets[key] = hits
    return None


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.jwt_secret == DEV_JWT_PLACEHOLDER or len(settings.jwt_secret) < 32:
        if settings.is_production:
            raise RuntimeError("JWT_SECRET must be at least 32 characters and not use the development placeholder.")
        logger.warning("JWT_SECRET is using a weak or development placeholder. Set a strong random secret (>=32 chars).")
    initialize_database()
    settings.archive_dir.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
)

app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(settings.allowed_hosts))
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def security_and_limits_middleware(request: Request, call_next):
    raw_rid = request.headers.get("x-request-id", "")
    request_id = raw_rid if _REQUEST_ID_RE.fullmatch(raw_rid) else uuid.uuid4().hex

    # Reject invalid or oversized Content-Length before reading body.
    content_length = request.headers.get("content-length")
    if content_length is not None:
        if not content_length.isascii() or not content_length.isdigit() or len(content_length) > 18:
            response = JSONResponse({"detail": "Invalid Content-Length header."}, status_code=400)
        elif int(content_length) > settings.max_request_bytes:
            response = JSONResponse({"detail": "Request body exceeds the maximum allowed size."}, status_code=413)
        else:
            response = _enforce_rate_limit(request)
    else:
        response = _enforce_rate_limit(request)

    if response is None:
        try:
            response = await call_next(request)
        except Exception as exc:
            security_logger.error(
                "unhandled_exception request_id=%s type=%s",
                request_id,
                type(exc).__name__,
            )
            response = JSONResponse(
                {"detail": "An internal error occurred. Please try again.", "requestId": request_id},
                status_code=500,
            )

    for header, value in _SECURITY_HEADERS.items():
        response.headers.setdefault(header, value)
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "private, no-store")
        response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    if settings.is_production:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    response.headers["X-Request-ID"] = request_id
    return response


app.include_router(api_router)
