from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ThemeMode = Literal["light", "dark", "system"]


class AnalysisSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    riskThreshold: float = Field(default=0.25, ge=0.0, le=1.0)
    autoSelectModified: bool = True
    includeDownstreamTests: bool = True


class NotificationSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    emailEnabled: bool = False
    emailAddress: str = Field(default="", max_length=254)
    n8nWebhookEnabled: bool = False
    n8nWebhookUrl: str = Field(default="", max_length=1000)


class AppearanceSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    themeMode: ThemeMode = "light"


class UserSettingsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisSettings
    notifications: NotificationSettings
    appearance: AppearanceSettings


class UserSmtpStatus(BaseModel):
    configured: bool = False
    host: str = ""
    port: int = 587
    username: str = ""
    fromEmail: str = ""
    useTls: bool = True
    hasPassword: bool = False
    isGmail: bool = False


class SmtpConfigRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    host: str = Field(..., min_length=1, max_length=255)
    port: int = Field(default=587, ge=1, le=65535)
    username: str = Field(..., min_length=1, max_length=254)
    password: str = Field(default="", max_length=256)
    fromEmail: str = Field(default="", max_length=254)
    useTls: bool = True


class UserSettingsResponse(UserSettingsPayload):
    updatedAt: str | None = None
    emailDeliveryConfigured: bool = False
    emailDeliveryProvider: Literal["gmail", "resend", "smtp", "none"] = "none"
    smtp: UserSmtpStatus = Field(default_factory=UserSmtpStatus)


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=120)
    organization: str = Field(default="", max_length=160)
    avatarUrl: str = Field(default="", max_length=1000)

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be blank.")
        return cleaned

    @field_validator("avatarUrl")
    @classmethod
    def check_avatar(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned and not cleaned.startswith("https://"):
            raise ValueError("Avatar URL must start with https://.")
        return cleaned


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currentPassword: str = Field(default="", max_length=200)
    newPassword: str = Field(..., min_length=8, max_length=200)

    @field_validator("newPassword")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        if "\x00" in v or not v.strip():
            raise ValueError("Password cannot be blank or contain null bytes.")
        return v


class NotificationTestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    channel: Literal["email", "n8n"]
    emailAddress: EmailStr | None = None
    webhookUrl: str | None = Field(default=None, max_length=1000)


class DangerConfirmRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmation: str = Field(..., min_length=1, max_length=64)
