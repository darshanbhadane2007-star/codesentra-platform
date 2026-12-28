from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=8, max_length=200)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if "\x00" in value or not value.strip():
            raise ValueError("Password cannot be blank or contain null bytes.")
        return value


class SignUpRequest(LoginRequest):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    organization: str = Field(default="", max_length=160)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Name cannot be blank.")
        return normalized


class UserProfile(BaseModel):
    id: str
    name: str
    email: str
    organization: str
    avatarUrl: str = ""


class AuthResponse(BaseModel):
    accessToken: str
    tokenType: str = "bearer"
    expiresIn: int
    user: UserProfile
