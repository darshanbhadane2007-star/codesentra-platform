import base64
import hashlib
import hmac
import json
import logging
import secrets
import time

from fastapi import HTTPException, status

from app.core.config import settings

security_logger = logging.getLogger("codesentra.security")
MAX_TOKEN_LENGTH = 2048
_PBKDF2_ITERATIONS = 310_000
_DUMMY_PASSWORD_HASH = (
    "pbkdf2_sha256$AAAAAAAAAAAAAAAAAAAAAA==$"
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
)


def sanitize_log_value(value: object, max_len: int = 120) -> str:
    """Strip control characters and bound length to prevent log injection."""
    text = str(value) if value is not None else ""
    cleaned = "".join(ch if 32 <= ord(ch) < 127 else "_" for ch in text)
    return cleaned[:max_len]


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(digest).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, salt_b64, digest_b64 = stored_hash.split("$", 2)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.urlsafe_b64decode(salt_b64)
        expected = base64.urlsafe_b64decode(digest_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def dummy_verify_password(password: str) -> None:
    """Run constant-cost hash verification to reduce user-enumeration timing signals."""
    verify_password(password, _DUMMY_PASSWORD_HASH)


def create_access_token(user_id: str, token_version: int = 1) -> str:
    now = int(time.time())
    claims = {
        "sub": user_id,
        "iss": settings.jwt_issuer,
        "iat": now,
        "nbf": now,
        "tv": int(token_version),
        "jti": secrets.token_urlsafe(24),
        "exp": now + settings.token_ttl_seconds,
    }
    payload = base64.urlsafe_b64encode(
        json.dumps(claims, separators=(",", ":")).encode("utf-8")
    ).rstrip(b"=").decode("ascii")
    signature = hmac.new(settings.jwt_secret.encode("utf-8"), payload.encode("ascii"), hashlib.sha256).digest()
    encoded_signature = base64.urlsafe_b64encode(signature).rstrip(b"=").decode("ascii")
    return f"{payload}.{encoded_signature}"


def get_token_claims(token: str) -> dict:
    try:
        if not isinstance(token, str) or not token or len(token) > MAX_TOKEN_LENGTH:
            raise ValueError("Invalid token length")
        if token.count(".") != 1:
            raise ValueError("Malformed token format")
        payload, signature = token.split(".", 1)
        if not payload or not signature:
            raise ValueError("Empty token component")
        expected = base64.urlsafe_b64encode(
            hmac.new(settings.jwt_secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).digest()
        ).rstrip(b"=").decode("ascii")
        if not hmac.compare_digest(signature, expected):
            raise ValueError("Invalid token signature")
        decoded = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        claims = json.loads(decoded)
        if not isinstance(claims, dict):
            raise ValueError("Invalid token claims")
        now = int(time.time())
        exp = claims.get("exp")
        if not isinstance(exp, int) or isinstance(exp, bool) or exp <= now:
            raise ValueError("Expired token")
        nbf = claims.get("nbf")
        if nbf is not None and (not isinstance(nbf, int) or isinstance(nbf, bool) or nbf > now + 30):
            raise ValueError("Token not yet valid")
        iss = claims.get("iss")
        if iss is not None and iss != settings.jwt_issuer:
            raise ValueError("Invalid token issuer")
        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub.strip() or len(sub) > 128:
            raise ValueError("Invalid token subject")
        return claims
    except (ValueError, KeyError, TypeError, json.JSONDecodeError, UnicodeDecodeError):
        security_logger.warning("token_validation_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_token_subject(token: str) -> str:
    return str(get_token_claims(token)["sub"])
