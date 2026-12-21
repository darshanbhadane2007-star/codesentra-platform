import hashlib
import time
from fastapi import Depends, Response
from fastapi.security import HTTPAuthorizationCredentials
from app.api.dependencies import bearer_scheme
from app.core.config import settings
from app.db.database import get_connection
from app.api.routes import google_login
from fastapi import APIRouter, status

from app.api.dependencies import CurrentUser
from app.schemas.auth import AuthResponse, LoginRequest, SignUpRequest, UserProfile
from app.services.auth import AuthService


router = APIRouter()
router.include_router(google_login.router)
service = AuthService()


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def sign_up(payload: SignUpRequest) -> AuthResponse:
    return service.sign_up(payload)


@router.post("/login", response_model=AuthResponse)
def sign_in(payload: LoginRequest) -> AuthResponse:
    return service.sign_in(payload)


@router.get("/me", response_model=UserProfile)
def get_me(user: CurrentUser) -> UserProfile:
    return UserProfile(**user)



@router.post("/logout", status_code=204)
def logout(user: CurrentUser, credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    digest = hashlib.sha256(credentials.credentials.encode()).hexdigest()
    now = int(time.time())
    with get_connection() as db:
        db.execute("DELETE FROM revoked_sessions WHERE expires <= ?", (now,))
        db.execute("INSERT OR IGNORE INTO revoked_sessions VALUES (?, ?)",
                   (digest, now + settings.token_ttl_seconds))
    return Response(status_code=204)
