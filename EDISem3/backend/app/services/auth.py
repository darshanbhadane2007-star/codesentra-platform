import sqlite3
import uuid
from typing import Any

from fastapi import HTTPException, status

from app.core.config import settings
from app.core.security import create_access_token, dummy_verify_password, hash_password, security_logger, verify_password
from app.repositories.users import UserRepository
from app.schemas.auth import AuthResponse, LoginRequest, SignUpRequest


class AuthService:
    def __init__(self, users: UserRepository | None = None):
        self.users = users or UserRepository()

    def sign_up(self, payload: SignUpRequest) -> AuthResponse:
        user = {
            "id": f"usr_{uuid.uuid4().hex}",
            "name": payload.name.strip(),
            "email": str(payload.email).lower(),
            "organization": payload.organization.strip(),
            "password_hash": hash_password(payload.password),
        }
        try:
            self.users.create(user)
        except sqlite3.IntegrityError as error:
            if "unique constraint failed" in str(error).lower():
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
            raise
        return self._response(user)

    def sign_in(self, payload: LoginRequest) -> AuthResponse:
        user = self.users.get_by_email(str(payload.email))
        if user is None:
            dummy_verify_password(payload.password)
            security_logger.warning("login_failed reason=invalid_credentials")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")
        if not verify_password(payload.password, user["password_hash"]):
            security_logger.warning("login_failed reason=invalid_credentials")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")
        return self._response(user)

    @staticmethod
    def _response(user: dict[str, Any]) -> AuthResponse:
        profile = {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "organization": user.get("organization", ""),
            "avatarUrl": user.get("avatar_url", ""),
        }
        return AuthResponse(
            accessToken=create_access_token(user["id"], int(user.get("token_version", 1) or 1)),
            expiresIn=settings.token_ttl_seconds,
            user=profile,
        )
