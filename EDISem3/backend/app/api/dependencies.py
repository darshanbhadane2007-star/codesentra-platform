import hashlib
from typing import Annotated, Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import get_token_claims, security_logger
from app.db.database import get_connection

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> dict[str, Any]:
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    claims = get_token_claims(credentials.credentials)
    user_id = str(claims["sub"])
    token_tv = claims.get("tv", 1)
    digest = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
    with get_connection() as connection:
        if connection.execute("SELECT 1 FROM revoked_sessions WHERE digest=?", (digest,)).fetchone():
            security_logger.warning("revoked_session_rejected")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session signed out.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        row = connection.execute(
            "SELECT id, name, email, organization, avatar_url, token_version FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    if row is None:
        security_logger.warning("deleted_account_token_rejected")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if int(token_tv) != int(row["token_version"] or 1):
        security_logger.warning("revoked_token_version_rejected")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session was signed out. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "organization": row["organization"],
        "avatarUrl": row["avatar_url"] or "",
    }


CurrentUser = Annotated[dict[str, Any], Depends(get_current_user)]
