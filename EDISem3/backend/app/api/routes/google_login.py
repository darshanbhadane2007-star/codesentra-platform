"""Google Identity Services popup. Bind accounts by subject, never by email alone."""
import uuid

import jwt
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, SecretStr

from app.core.security import verify_password
from app.db.database import get_connection
from app.schemas.auth import AuthResponse
from app.services.auth import AuthService

router = APIRouter()
CLIENT_ID = "964529799745-6nbnil9ho0oo1kn1qba2lhe9fm3c2st0.apps.googleusercontent.com"
keys = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", timeout=5)


class GoogleLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    credential: SecretStr
    password: SecretStr | None = None


def verify(credential: str) -> dict:
    try:
        if len(credential) > 8192:
            raise ValueError()
        header = jwt.get_unverified_header(credential)
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError()
        key = keys.get_signing_key(header["kid"]).key
        claims = jwt.decode(
            credential, key, algorithms=["RS256"], audience=CLIENT_ID,
            issuer=["accounts.google.com", "https://accounts.google.com"],
            options={"require": ["exp", "iat", "sub", "email"], "strict_aud": True},
        )
        if claims.get("email_verified") is not True or not claims["sub"] or not claims["email"]:
            raise ValueError()
        return claims
    except jwt.exceptions.PyJWKClientConnectionError:
        raise HTTPException(503, "Google verification unavailable. Try again later.")
    except (jwt.PyJWTError, ValueError, TypeError, KeyError):
        raise HTTPException(401, "Google verification failed. Please sign in again.")


@router.post("/google", response_model=AuthResponse)
def google_login(payload: GoogleLogin) -> AuthResponse:
    claims = verify(payload.credential.get_secret_value())
    subject, email = claims["sub"], claims["email"].strip().lower()
    with get_connection() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS google_accounts (
            subject TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE)""")
        user = db.execute("SELECT users.* FROM users JOIN google_accounts ON users.id=user_id WHERE subject=?",
                          (subject,)).fetchone()
        if user is None:
            user = db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
            if user:
                if not payload.password:
                    raise HTTPException(409, "Confirm your existing CodeSentra password to link Google.")
                if not verify_password(payload.password.get_secret_value(), user["password_hash"]):
                    raise HTTPException(403, "Cannot link this account. Check your CodeSentra password.")
                if db.execute("SELECT 1 FROM google_accounts WHERE user_id=?", (user["id"],)).fetchone():
                    raise HTTPException(403, "Another Google account is already linked.")
            else:
                user = dict(id="usr_" + uuid.uuid4().hex, email=email, organization="",
                            name=(claims.get("name") or email.split("@")[0])[:120])
                db.execute("""INSERT INTO users(id,email,name,password_hash)
                              VALUES(:id,:email,:name,'!')""", user)
            db.execute("INSERT INTO google_accounts VALUES (?,?)", (subject, user["id"]))
    return AuthService._response(dict(user))
