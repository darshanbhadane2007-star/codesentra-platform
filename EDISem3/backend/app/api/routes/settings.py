import hashlib
import html
import ipaddress
import re
import socket
import time
import urllib.parse
from pathlib import Path
from typing import Any

import requests
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials

from app.api.dependencies import CurrentUser, bearer_scheme
from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_connection
from app.schemas.auth import UserProfile
from app.schemas.settings import (
    AnalysisSettings,
    AppearanceSettings,
    DangerConfirmRequest,
    NotificationSettings,
    NotificationTestRequest,
    PasswordChangeRequest,
    ProfileUpdateRequest,
    SmtpConfigRequest,
    UserSettingsPayload,
    UserSettingsResponse,
    UserSmtpStatus,
)
from app.services.email_delivery import (
    get_email_delivery_status,
    get_user_smtp_status,
    seal_smtp_password,
    send_email,
    validate_public_smtp_host,
)

router = APIRouter()

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
_TEST_COOLDOWN: dict[str, list[float]] = {}
_TEST_LIMIT = 5
_TEST_WINDOW_SEC = 60.0


def _validate_public_https_url(raw_url: str) -> str:
    url = raw_url.strip()
    if not url:
        raise HTTPException(422, "Webhook URL is required.")
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise HTTPException(422, "Webhook URL must be a valid https:// URL without credentials.")
    host = parsed.hostname.lower().strip("[]")
    if host in {"localhost", "metadata.google.internal"} or host.endswith(".local"):
        raise HTTPException(422, "Private or local webhook hosts are not allowed.")
    try:
        ip = ipaddress.ip_address(host)
        if not ip.is_global:
            raise HTTPException(422, "Private or reserved IP addresses are not allowed.")
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise HTTPException(422, "Webhook hostname could not be resolved.") from exc
        for info in infos:
            addr = info[4][0]
            try:
                resolved_ip = ipaddress.ip_address(addr)
                if not resolved_ip.is_global:
                    raise HTTPException(422, "Webhook host resolves to a private or reserved IP address.")
            except ValueError:
                raise HTTPException(422, "Webhook hostname resolved to an invalid address.")
    return url


def _ensure_settings_row(user_id: str) -> dict[str, Any]:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM user_settings WHERE user_id = ?", (user_id,)
        ).fetchone()
        if not row:
            connection.execute(
                "INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)", (user_id,)
            )
            row = connection.execute(
                "SELECT * FROM user_settings WHERE user_id = ?", (user_id,)
            ).fetchone()
    return dict(row)


def _serialize_settings(row: dict[str, Any]) -> UserSettingsResponse:
    user_id = str(row.get("user_id") or "")
    email_status = get_email_delivery_status(user_id or None)
    smtp_status = get_user_smtp_status(user_id) if user_id else {}
    return UserSettingsResponse(
        analysis=AnalysisSettings(
            riskThreshold=float(row["risk_threshold"]),
            autoSelectModified=bool(row["auto_select_modified"]),
            includeDownstreamTests=bool(row["include_downstream_tests"]),
        ),
        notifications=NotificationSettings(
            emailEnabled=bool(row["email_notifications"]),
            emailAddress=str(row["notification_email"] or ""),
            n8nWebhookEnabled=bool(row["n8n_webhook_enabled"]),
            n8nWebhookUrl=str(row["n8n_webhook_url"] or ""),
        ),
        appearance=AppearanceSettings(
            themeMode=row["theme_mode"] if row["theme_mode"] in ("light", "dark", "system") else "light"
        ),
        updatedAt=str(row["updated_at"]) if row.get("updated_at") else None,
        emailDeliveryConfigured=bool(email_status["configured"]),
        emailDeliveryProvider=email_status["provider"],
        smtp=UserSmtpStatus(**smtp_status) if smtp_status else UserSmtpStatus(),
    )


def _delete_user_archives(user_id: str, paths: list[str | None]) -> None:
    archive_root = settings.archive_dir.resolve()
    for rel in paths:
        if not rel or not rel.startswith(f"{user_id}/"):
            continue
        candidate = (archive_root / rel).resolve()
        if candidate.is_relative_to(archive_root) and candidate.is_file():
            try:
                candidate.unlink(missing_ok=True)
            except OSError:
                pass


@router.get("", response_model=UserSettingsResponse)
def get_settings(user: CurrentUser) -> UserSettingsResponse:
    return _serialize_settings(_ensure_settings_row(user["id"]))


@router.put("", response_model=UserSettingsResponse)
def update_settings(payload: UserSettingsPayload, user: CurrentUser) -> UserSettingsResponse:
    notif_email = payload.notifications.emailAddress.strip()
    if payload.notifications.emailEnabled:
        if not notif_email or not _EMAIL_RE.fullmatch(notif_email):
            raise HTTPException(422, "Enter a valid email address for email notifications.")
    webhook_url = payload.notifications.n8nWebhookUrl.strip()
    if payload.notifications.n8nWebhookEnabled or webhook_url:
        if not webhook_url:
            raise HTTPException(422, "Enter an HTTPS webhook URL when webhook notifications are enabled.")
        parsed = urllib.parse.urlsplit(webhook_url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise HTTPException(422, "Webhook URL must be a valid https:// URL without credentials.")

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO user_settings (
              user_id, risk_threshold, auto_select_modified, include_downstream_tests,
              email_notifications, notification_email, n8n_webhook_enabled, n8n_webhook_url,
              theme_mode, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            ON CONFLICT(user_id) DO UPDATE SET
              risk_threshold = excluded.risk_threshold,
              auto_select_modified = excluded.auto_select_modified,
              include_downstream_tests = excluded.include_downstream_tests,
              email_notifications = excluded.email_notifications,
              notification_email = excluded.notification_email,
              n8n_webhook_enabled = excluded.n8n_webhook_enabled,
              n8n_webhook_url = excluded.n8n_webhook_url,
              theme_mode = excluded.theme_mode,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            """,
            (
                user["id"],
                float(payload.analysis.riskThreshold),
                int(payload.analysis.autoSelectModified),
                int(payload.analysis.includeDownstreamTests),
                int(payload.notifications.emailEnabled),
                notif_email,
                int(payload.notifications.n8nWebhookEnabled),
                webhook_url,
                payload.appearance.themeMode,
            ),
        )
    return _serialize_settings(_ensure_settings_row(user["id"]))


@router.patch("/profile", response_model=UserProfile)
def update_profile(payload: ProfileUpdateRequest, user: CurrentUser) -> UserProfile:
    with get_connection() as connection:
        connection.execute(
            "UPDATE users SET name = ?, organization = ?, avatar_url = ? WHERE id = ?",
            (payload.name.strip(), payload.organization.strip(), payload.avatarUrl.strip(), user["id"]),
        )
        row = connection.execute(
            "SELECT id, name, email, organization, avatar_url FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
    return UserProfile(
        id=row["id"],
        name=row["name"],
        email=row["email"],
        organization=row["organization"],
        avatarUrl=row["avatar_url"] or "",
    )


@router.get("/account")
def get_account_overview(user: CurrentUser) -> dict[str, Any]:
    with get_connection() as connection:
        u = connection.execute(
            "SELECT password_hash, token_version, created_at FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
        has_google = bool(
            connection.execute("SELECT 1 FROM google_accounts WHERE user_id = ?", (user["id"],)).fetchone()
        )
        gh_row = connection.execute(
            "SELECT github_login, needs_reconnect FROM github_tokens WHERE user_id = ?",
            (user["id"],),
        ).fetchone()
    pw_hash = str(u["password_hash"] or "") if u else ""
    has_password = pw_hash.startswith("pbkdf2_sha256$")
    return {
        "email": user["email"],
        "hasPassword": has_password,
        "googleLinked": has_google,
        "githubLinked": gh_row is not None,
        "githubLogin": str(gh_row["github_login"]) if gh_row else None,
        "githubReconnectRequired": bool(gh_row["needs_reconnect"]) if gh_row else False,
        "tokenVersion": int(u["token_version"] or 1) if u else 1,
        "createdAt": str(u["created_at"]) if u and u["created_at"] else None,
    }


@router.post("/password")
def change_password(payload: PasswordChangeRequest, user: CurrentUser) -> dict[str, Any]:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT password_hash, token_version FROM users WHERE id = ?", (user["id"],)
        ).fetchone()
        if not row:
            raise HTTPException(404, "Account not found.")
        stored = str(row["password_hash"] or "")
        if stored.startswith("pbkdf2_sha256$"):
            if not payload.currentPassword or not verify_password(payload.currentPassword, stored):
                raise HTTPException(400, "Current password is incorrect.")
        new_tv = int(row["token_version"] or 1) + 1
        connection.execute(
            "UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?",
            (hash_password(payload.newPassword), new_tv, user["id"]),
        )
    return {
        "updated": True,
        "accessToken": create_access_token(user["id"], new_tv),
        "expiresIn": settings.token_ttl_seconds,
    }


@router.post("/sessions/revoke-all")
def revoke_all_sessions(
    user: CurrentUser,
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict[str, Any]:
    with get_connection() as connection:
        row = connection.execute("SELECT token_version FROM users WHERE id = ?", (user["id"],)).fetchone()
        new_tv = (int(row["token_version"] or 1) if row else 1) + 1
        connection.execute("UPDATE users SET token_version = ? WHERE id = ?", (new_tv, user["id"]))
        if credentials and credentials.credentials:
            digest = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
            connection.execute(
                "INSERT OR IGNORE INTO revoked_sessions VALUES (?, ?)",
                (digest, int(time.time()) + settings.token_ttl_seconds),
            )
    return {
        "revoked": True,
        "accessToken": create_access_token(user["id"], new_tv),
        "expiresIn": settings.token_ttl_seconds,
    }


@router.put("/email/smtp", response_model=UserSmtpStatus)
def save_user_smtp(payload: SmtpConfigRequest, user: CurrentUser) -> UserSmtpStatus:
    host = validate_public_smtp_host(payload.host, payload.port)
    username = payload.username.strip()
    if not username or "\r" in username or "\n" in username:
        raise HTTPException(422, "Enter a valid SMTP username or Gmail address.")
    from_email = payload.fromEmail.strip()
    if from_email and (not _EMAIL_RE.fullmatch(from_email) or "\r" in from_email or "\n" in from_email):
        raise HTTPException(422, "Enter a valid sender email address.")
    if not from_email and _EMAIL_RE.fullmatch(username):
        from_email = username

    row = _ensure_settings_row(user["id"])
    raw_password = payload.password
    if host.lower() == "smtp.gmail.com" and raw_password:
        # Google displays 16-char App Passwords in 4 groups separated by spaces
        raw_password = raw_password.replace(" ", "")
    if raw_password:
        if "\x00" in raw_password or "\r" in raw_password or "\n" in raw_password:
            raise HTTPException(422, "Password contains invalid characters.")
        password_enc = seal_smtp_password(raw_password)
    else:
        password_enc = str(row.get("smtp_password_enc") or "")
        if not password_enc:
            raise HTTPException(422, "Enter your Gmail App Password or SMTP password.")

    with get_connection() as connection:
        connection.execute(
            """
            UPDATE user_settings
            SET smtp_host = ?, smtp_port = ?, smtp_username = ?, smtp_password_enc = ?,
                smtp_from_email = ?, smtp_use_tls = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE user_id = ?
            """,
            (host, int(payload.port), username, password_enc, from_email, int(payload.useTls), user["id"]),
        )
    return UserSmtpStatus(**get_user_smtp_status(user["id"]))


@router.delete("/email/smtp", response_model=UserSmtpStatus)
def clear_user_smtp(user: CurrentUser) -> UserSmtpStatus:
    _ensure_settings_row(user["id"])
    with get_connection() as connection:
        connection.execute(
            """
            UPDATE user_settings
            SET smtp_host = '', smtp_port = 587, smtp_username = '', smtp_password_enc = '',
                smtp_from_email = '', smtp_use_tls = 1,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE user_id = ?
            """,
            (user["id"],),
        )
    return UserSmtpStatus(**get_user_smtp_status(user["id"]))


@router.post("/notifications/test")
def send_notification_test(payload: NotificationTestRequest, user: CurrentUser) -> dict[str, Any]:
    now = time.monotonic()
    hits = [ts for ts in _TEST_COOLDOWN.get(user["id"], []) if now - ts < _TEST_WINDOW_SEC]
    if len(hits) >= _TEST_LIMIT:
        raise HTTPException(429, "Too many test notifications sent. Please wait a minute and try again.")
    hits.append(now)
    _TEST_COOLDOWN[user["id"]] = hits

    if payload.channel == "email":
        if not payload.emailAddress:
            raise HTTPException(422, "Enter a valid email address first.")
        sent_at = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())
        text_body = (
            f"Hello {user['name']},\n\n"
            f"This is a test notification from CodeSentra AI sent at {sent_at}.\n"
            "Your direct email alert channel is working.\n"
        )
        safe_name = html.escape(str(user["name"]))
        html_body = (
            "<div style=\"font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#0f172a;line-height:1.5\">"
            "<h2 style=\"margin:0 0 8px\">CodeSentra AI — Test notification</h2>"
            f"<p>Hello {safe_name},</p>"
            f"<p>This test email was sent at <strong>{sent_at}</strong>. "
            "Your direct email alert channel is configured and working.</p>"
            "</div>"
        )
        result = send_email(
            to_address=str(payload.emailAddress),
            subject="CodeSentra AI — Test notification",
            text_body=text_body,
            html_body=html_body,
            user_id=user["id"],
        )
        return {
            "sent": True,
            "channel": "email",
            "provider": result["provider"],
            "recipient": result["recipient"],
        }

    webhook_url = _validate_public_https_url(payload.webhookUrl or "")
    test_body = {
        "event": "codesentra.notification.test",
        "source": "codesentra-settings",
        "sentAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "user": {"id": user["id"], "email": user["email"]},
    }
    try:
        resp = requests.post(
            webhook_url,
            json=test_body,
            timeout=8,
            allow_redirects=False,
            headers={"User-Agent": "CodeSentra-Webhook-Test/1.0"},
        )
    except requests.RequestException as exc:
        raise HTTPException(502, "Could not reach the webhook endpoint.") from exc
    if resp.status_code >= 400:
        raise HTTPException(502, f"Webhook endpoint responded with HTTP {resp.status_code}.")
    return {"sent": True, "channel": "n8n", "statusCode": resp.status_code}


@router.delete("/data")
def delete_user_data(payload: DangerConfirmRequest, user: CurrentUser) -> dict[str, Any]:
    if payload.confirmation.strip() != "DELETE DATA":
        raise HTTPException(400, "Type DELETE DATA exactly to confirm.")
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT storage_path, metadata_json FROM projects WHERE user_id = ?", (user["id"],)
        ).fetchall()
        paths: list[str | None] = []
        import json as _json
        for r in rows:
            paths.append(r["storage_path"])
            try:
                meta = _json.loads(r["metadata_json"] or "{}")
                if isinstance(meta, dict):
                    paths.append(meta.get("targetStoragePath"))
            except ValueError:
                pass
        cursor = connection.execute("DELETE FROM projects WHERE user_id = ?", (user["id"],))
        deleted = cursor.rowcount
    _delete_user_archives(user["id"], paths)
    return {"deletedProjects": deleted}


@router.delete("/account", status_code=status.HTTP_200_OK)
def delete_user_account(
    payload: DangerConfirmRequest,
    user: CurrentUser,
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict[str, bool]:
    if payload.confirmation.strip() != "DELETE ACCOUNT":
        raise HTTPException(400, "Type DELETE ACCOUNT exactly to confirm.")
    import json as _json
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT storage_path, metadata_json FROM projects WHERE user_id = ?", (user["id"],)
        ).fetchall()
        paths: list[str | None] = []
        for r in rows:
            paths.append(r["storage_path"])
            try:
                meta = _json.loads(r["metadata_json"] or "{}")
                if isinstance(meta, dict):
                    paths.append(meta.get("targetStoragePath"))
            except ValueError:
                pass
        if credentials and credentials.credentials:
            digest = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
            connection.execute(
                "INSERT OR IGNORE INTO revoked_sessions VALUES (?, ?)",
                (digest, int(time.time()) + settings.token_ttl_seconds),
            )
        connection.execute("DELETE FROM github_tokens WHERE user_id = ?", (user["id"],))
        connection.execute("DELETE FROM github_accounts WHERE user_id = ?", (user["id"],))
        connection.execute("DELETE FROM google_accounts WHERE user_id = ?", (user["id"],))
        connection.execute("DELETE FROM user_settings WHERE user_id = ?", (user["id"],))
        connection.execute("DELETE FROM projects WHERE user_id = ?", (user["id"],))
        connection.execute("DELETE FROM users WHERE id = ?", (user["id"],))
    _delete_user_archives(user["id"], paths)
    return {"deleted": True}
