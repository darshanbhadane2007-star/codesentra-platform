import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_ROOT / ".env")

DEV_JWT_PLACEHOLDER = "development-only-change-this-secret"


def _path_from_env(name: str, default: Path) -> Path:
    value = os.getenv(name)
    if not value:
        return default
    path = Path(value).expanduser()
    return path if path.is_absolute() else (BACKEND_ROOT / path).resolve()


def _paths_from_env(name: str, default: tuple[Path, ...]) -> tuple[Path, ...]:
    value = os.getenv(name)
    if not value:
        return tuple(path.resolve() for path in default)
    paths = []
    for item in value.split(","):
        item = item.strip()
        if not item:
            continue
        path = Path(item).expanduser()
        paths.append((path if path.is_absolute() else BACKEND_ROOT / path).resolve())
    return tuple(paths)


def _csv_from_env(name: str, default: str) -> tuple[str, ...]:
    return tuple(
        item.strip()
        for item in os.getenv(name, default).split(",")
        if item.strip()
    )


def _bool_from_env(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class Settings:
    app_name: str = "CodeSentra API"
    app_version: str = "1.0.0"
    environment: str = os.getenv("ENVIRONMENT", "production" if os.getenv("VERCEL") else "development").strip().lower()
    enable_docs: bool = _bool_from_env(
        "ENABLE_DOCS",
        not bool(os.getenv("VERCEL") or os.getenv("ENVIRONMENT", "").strip().lower() == "production"),
    )
    database_path: Path = _path_from_env("DATABASE_PATH", BACKEND_ROOT / "data" / "codesentra.sqlite3")
    archive_dir: Path = _path_from_env("ARCHIVE_DIR", BACKEND_ROOT / "data" / "archives")
    github_repos_dir: Path = _path_from_env("GITHUB_REPOS_DIR", BACKEND_ROOT / "data" / "github_repos")
    jwt_secret: str = os.getenv("JWT_SECRET", DEV_JWT_PLACEHOLDER)
    jwt_issuer: str = os.getenv("JWT_ISSUER", "codesentra-api")
    token_encryption_key: str = os.getenv("TOKEN_ENCRYPTION_KEY", os.getenv("CODESENTRA_DATA_KEY", "")).strip()
    token_ttl_seconds: int = max(300, min(int(os.getenv("TOKEN_TTL_SECONDS", str(60 * 60 * 24 * 7))), 60 * 60 * 24 * 30))
    max_archive_bytes: int = int(os.getenv("MAX_ARCHIVE_BYTES", str(100 * 1024 * 1024)))
    max_request_bytes: int = int(os.getenv("MAX_REQUEST_BYTES", str(105 * 1024 * 1024)))
    local_repository_roots: tuple[Path, ...] = _paths_from_env(
        "LOCAL_REPOSITORY_ROOTS", (BACKEND_ROOT.parent,)
    )
    cors_origins: tuple[str, ...] = _csv_from_env(
        "CORS_ORIGINS", "http://localhost:8443,http://127.0.0.1:8443"
    )
    allowed_hosts: tuple[str, ...] = _csv_from_env(
        "ALLOWED_HOSTS",
        "localhost,127.0.0.1,testserver,codesentra-darshan.vercel.app,*.vercel.app,codesentra-edge.darshanbhadane2007.workers.dev",
    )
    rate_limit_enabled: bool = _bool_from_env("RATE_LIMIT_ENABLED", True)
    github_client_id: str = os.getenv("GITHUB_CLIENT_ID", "")
    github_client_secret: str = os.getenv("GITHUB_CLIENT_SECRET", "")
    github_redirect_uri: str = os.getenv(
        "GITHUB_REDIRECT_URI", "http://localhost:8443/api/auth/github/callback"
    )
    github_scopes: str = os.getenv("GITHUB_SCOPES", "read:user user:email repo")
    frontend_url: str = os.getenv("FRONTEND_URL", "http://localhost:8443")

    # Optional direct email delivery (Resend HTTPS API or standard SMTP)
    resend_api_key: str = os.getenv("RESEND_API_KEY", "").strip()
    smtp_host: str = os.getenv("SMTP_HOST", "").strip()
    smtp_port: int = int(os.getenv("SMTP_PORT", "587") or "587")
    smtp_username: str = os.getenv("SMTP_USERNAME", "").strip()
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_use_tls: bool = _bool_from_env("SMTP_USE_TLS", True)
    smtp_use_ssl: bool = _bool_from_env("SMTP_USE_SSL", False)
    smtp_timeout_seconds: int = max(3, min(int(os.getenv("SMTP_TIMEOUT_SECONDS", "10") or "10"), 30))
    email_from: str = (
        os.getenv("EMAIL_FROM", "").strip()
        or os.getenv("SMTP_FROM_EMAIL", "").strip()
        or os.getenv("SMTP_USERNAME", "").strip()
    )

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


settings = Settings()
