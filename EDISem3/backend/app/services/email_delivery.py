"""Direct email delivery via per-user encrypted Gmail/SMTP, Resend HTTPS API, or server SMTP."""

from __future__ import annotations

import base64
import hashlib
import hmac
import ipaddress
import smtplib
import socket
import ssl
from email.message import EmailMessage
from typing import Any, Literal

import requests
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.core.config import settings
from app.db.database import get_connection

EmailProvider = Literal["gmail", "resend", "smtp", "none"]
_ALLOWED_SMTP_PORTS = {25, 465, 587, 2525}


def _clean_header(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned or "\r" in cleaned or "\n" in cleaned or "\x00" in cleaned:
        raise HTTPException(422, f"Invalid {label}.")
    return cleaned


def _legacy_cipher() -> Fernet:
    key = hmac.new(settings.jwt_secret.encode("utf-8"), b"codesentra:smtp-secret:v1", hashlib.sha256).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def _secret_cipher() -> Fernet:
    raw_key = settings.token_encryption_key
    if raw_key:
        try:
            return Fernet(raw_key.encode("ascii"))
        except (ValueError, TypeError, UnicodeEncodeError):
            derived = hmac.new(raw_key.encode("utf-8"), b"codesentra:smtp-secret:v2", hashlib.sha256).digest()
            return Fernet(base64.urlsafe_b64encode(derived))
    return _legacy_cipher()


def seal_smtp_password(value: str) -> str:
    if not value:
        return ""
    prefix = "enc:v2:" if settings.token_encryption_key else "enc:v1:"
    return prefix + _secret_cipher().encrypt(value.encode("utf-8")).decode("ascii")


def unseal_smtp_password(value: str) -> str:
    if not value:
        return ""
    if not value.startswith(("enc:v1:", "enc:v2:")):
        return value
    token_body = value[7:].encode("ascii")
    try:
        return _secret_cipher().decrypt(token_body).decode("utf-8")
    except (InvalidToken, ValueError, UnicodeError):
        if value.startswith("enc:v1:") and settings.token_encryption_key:
            try:
                return _legacy_cipher().decrypt(token_body).decode("utf-8")
            except (InvalidToken, ValueError, UnicodeError):
                pass
        raise HTTPException(
            409,
            "Saved email password could not be decrypted. Re-enter your Gmail App Password or SMTP password in Settings.",
        )


def validate_public_smtp_host(raw_host: str, port: int) -> str:
    """Validate SMTP host and reject private/loopback/reserved IPs to prevent SSRF."""
    host = _clean_header(raw_host, "SMTP host").lower().strip("[]")
    if port not in _ALLOWED_SMTP_PORTS:
        raise HTTPException(422, f"Unsupported SMTP port. Use one of: {sorted(_ALLOWED_SMTP_PORTS)}.")
    if "/" in host or ":" in host or " " in host:
        raise HTTPException(422, "Enter a valid SMTP hostname without scheme or path.")
    if host in {"localhost", "metadata.google.internal"} or host.endswith(".local"):
        raise HTTPException(422, "Private or local SMTP hosts are not allowed.")
    try:
        ip = ipaddress.ip_address(host)
        if not ip.is_global:
            raise HTTPException(422, "Private or reserved SMTP IP addresses are not allowed.")
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise HTTPException(422, "SMTP hostname could not be resolved.") from exc
        for info in infos:
            addr = info[4][0]
            try:
                resolved = ipaddress.ip_address(addr)
                if not resolved.is_global:
                    raise HTTPException(422, "SMTP host resolves to a private or reserved IP address.")
            except ValueError:
                raise HTTPException(422, "SMTP hostname resolved to an invalid address.")
    return host


def _sender_address() -> str:
    return (settings.email_from or settings.smtp_username or "").strip()


def _load_user_smtp_row(user_id: str) -> dict[str, Any] | None:
    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT smtp_host, smtp_port, smtp_username, smtp_password_enc, smtp_from_email, smtp_use_tls
            FROM user_settings WHERE user_id = ?
            """,
            (user_id,),
        ).fetchone()
    return dict(row) if row else None


def get_user_smtp_status(user_id: str) -> dict[str, Any]:
    row = _load_user_smtp_row(user_id)
    if not row:
        return {
            "configured": False,
            "host": "",
            "port": 587,
            "username": "",
            "fromEmail": "",
            "useTls": True,
            "hasPassword": False,
            "isGmail": False,
        }
    host = str(row.get("smtp_host") or "").strip()
    username = str(row.get("smtp_username") or "").strip()
    from_email = str(row.get("smtp_from_email") or "").strip()
    has_pw = bool(row.get("smtp_password_enc"))
    configured = bool(host and username and has_pw)
    return {
        "configured": configured,
        "host": host,
        "port": int(row.get("smtp_port") or 587),
        "username": username,
        "fromEmail": from_email,
        "useTls": bool(row.get("smtp_use_tls", 1)),
        "hasPassword": has_pw,
        "isGmail": host.lower() == "smtp.gmail.com",
    }


def get_email_delivery_status(user_id: str | None = None) -> dict[str, Any]:
    """Return non-sensitive email delivery availability for the Settings UI."""
    if user_id:
        user_smtp = get_user_smtp_status(user_id)
        if user_smtp["configured"]:
            return {
                "configured": True,
                "provider": "gmail" if user_smtp["isGmail"] else "smtp",
            }
    sender = _sender_address()
    if settings.resend_api_key and sender:
        return {"configured": True, "provider": "resend"}
    if settings.smtp_host and sender:
        provider = "gmail" if settings.smtp_host.strip().lower() == "smtp.gmail.com" else "smtp"
        return {"configured": True, "provider": provider}
    return {"configured": False, "provider": "none"}


def _send_via_resend(to_address: str, subject: str, text_body: str, html_body: str | None) -> dict[str, Any]:
    sender = _clean_header(_sender_address(), "sender email address")
    payload: dict[str, Any] = {
        "from": sender,
        "to": [to_address],
        "subject": subject,
        "text": text_body,
    }
    if html_body:
        payload["html"] = html_body
    try:
        resp = requests.post(
            "https://api.resend.com/emails",
            json=payload,
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
                "User-Agent": "CodeSentra-Mailer/1.0",
            },
            timeout=settings.smtp_timeout_seconds,
            allow_redirects=False,
        )
    except requests.RequestException as exc:
        raise HTTPException(502, "Could not reach the Resend email API.") from exc

    if resp.status_code >= 400:
        detail = ""
        try:
            body = resp.json()
            if isinstance(body, dict):
                detail = str(body.get("message") or body.get("error") or "")
        except ValueError:
            detail = ""
        suffix = f": {detail[:180]}" if detail else ""
        raise HTTPException(502, f"Resend rejected the test email (HTTP {resp.status_code}){suffix}.")

    return {"sent": True, "provider": "resend", "recipient": to_address}


def _send_via_smtp(
    *,
    host: str,
    port: int,
    username: str,
    password: str,
    sender: str,
    use_tls: bool,
    use_ssl: bool,
    to_address: str,
    subject: str,
    text_body: str,
    html_body: str | None,
) -> dict[str, Any]:
    clean_host = _clean_header(host, "SMTP host")
    clean_sender = _clean_header(sender, "sender email address")
    timeout = int(settings.smtp_timeout_seconds or 10)
    is_gmail = clean_host.lower() == "smtp.gmail.com"

    msg = EmailMessage()
    msg["From"] = clean_sender
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    tls_context = ssl.create_default_context()
    ssl_mode = bool(use_ssl or port == 465)

    try:
        if ssl_mode:
            with smtplib.SMTP_SSL(clean_host, port, timeout=timeout, context=tls_context) as client:
                client.ehlo()
                if username and password:
                    client.login(username, password)
                client.send_message(msg)
        else:
            with smtplib.SMTP(clean_host, port, timeout=timeout) as client:
                client.ehlo()
                if use_tls:
                    client.starttls(context=tls_context)
                    client.ehlo()
                if username and password:
                    client.login(username, password)
                client.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        hint = (
            " For Gmail, turn on 2-Step Verification and generate a 16-character App Password."
            if is_gmail
            else " Verify your SMTP username and password."
        )
        raise HTTPException(502, f"SMTP authentication failed.{hint}") from exc
    except (smtplib.SMTPException, OSError, ssl.SSLError) as exc:
        raise HTTPException(
            502,
            f"SMTP delivery failed while connecting to {clean_host}:{port}. Verify host, port, and TLS/SSL settings.",
        ) from exc

    return {"sent": True, "provider": "gmail" if is_gmail else "smtp", "recipient": to_address}


def send_email(
    to_address: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
    *,
    user_id: str | None = None,
) -> dict[str, Any]:
    """Send an email using per-user encrypted Gmail/SMTP first, then Resend, then server SMTP."""
    clean_to = _clean_header(to_address, "recipient email address")
    clean_subject = _clean_header(subject, "email subject")

    if user_id:
        row = _load_user_smtp_row(user_id)
        if row and row.get("smtp_host") and row.get("smtp_username") and row.get("smtp_password_enc"):
            port = int(row.get("smtp_port") or 587)
            host = validate_public_smtp_host(str(row["smtp_host"]), port)
            password = unseal_smtp_password(str(row["smtp_password_enc"]))
            username = str(row["smtp_username"]).strip()
            sender = str(row.get("smtp_from_email") or username).strip()
            return _send_via_smtp(
                host=host,
                port=port,
                username=username,
                password=password,
                sender=sender,
                use_tls=bool(row.get("smtp_use_tls", 1)),
                use_ssl=port == 465,
                to_address=clean_to,
                subject=clean_subject,
                text_body=text_body,
                html_body=html_body,
            )

    status = get_email_delivery_status()
    if status["provider"] == "resend":
        return _send_via_resend(clean_to, clean_subject, text_body, html_body)
    if status["provider"] in ("smtp", "gmail"):
        return _send_via_smtp(
            host=settings.smtp_host,
            port=int(settings.smtp_port or 587),
            username=settings.smtp_username,
            password=settings.smtp_password,
            sender=_sender_address(),
            use_tls=settings.smtp_use_tls,
            use_ssl=settings.smtp_use_ssl,
            to_address=clean_to,
            subject=clean_subject,
            text_body=text_body,
            html_body=html_body,
        )

    raise HTTPException(
        503,
        "Email delivery is not configured yet. Connect Gmail / SMTP in Settings → Notifications "
        "(or set RESEND_API_KEY and EMAIL_FROM on the server).",
    )
