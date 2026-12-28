"""Direct email delivery via Resend HTTPS API or standard SMTP (STARTTLS/SSL)."""

from __future__ import annotations

import smtplib
import ssl
from email.message import EmailMessage
from typing import Any, Literal

import requests
from fastapi import HTTPException

from app.core.config import settings

EmailProvider = Literal["resend", "smtp", "none"]


def _clean_header(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned or "\r" in cleaned or "\n" in cleaned or "\x00" in cleaned:
        raise HTTPException(422, f"Invalid {label}.")
    return cleaned


def _sender_address() -> str:
    return (settings.email_from or settings.smtp_username or "").strip()


def get_email_delivery_status() -> dict[str, Any]:
    """Return non-sensitive email delivery availability for the Settings UI."""
    sender = _sender_address()
    if settings.resend_api_key and sender:
        return {"configured": True, "provider": "resend"}
    if settings.smtp_host and sender:
        return {"configured": True, "provider": "smtp"}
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


def _send_via_smtp(to_address: str, subject: str, text_body: str, html_body: str | None) -> dict[str, Any]:
    host = _clean_header(settings.smtp_host, "SMTP host")
    sender = _clean_header(_sender_address(), "sender email address")
    port = int(settings.smtp_port or 587)
    timeout = int(settings.smtp_timeout_seconds or 10)

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    tls_context = ssl.create_default_context()
    use_ssl = bool(settings.smtp_use_ssl or port == 465)

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(host, port, timeout=timeout, context=tls_context) as client:
                client.ehlo()
                if settings.smtp_username and settings.smtp_password:
                    client.login(settings.smtp_username, settings.smtp_password)
                client.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=timeout) as client:
                client.ehlo()
                if settings.smtp_use_tls:
                    client.starttls(context=tls_context)
                    client.ehlo()
                if settings.smtp_username and settings.smtp_password:
                    client.login(settings.smtp_username, settings.smtp_password)
                client.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        raise HTTPException(
            502,
            "SMTP authentication failed. Check SMTP_USERNAME and SMTP_PASSWORD (for Gmail, use an App Password).",
        ) from exc
    except (smtplib.SMTPException, OSError, ssl.SSLError) as exc:
        raise HTTPException(
            502,
            f"SMTP delivery failed while connecting to {host}:{port}. Verify host, port, and TLS/SSL settings.",
        ) from exc

    return {"sent": True, "provider": "smtp", "recipient": to_address}


def send_email(
    to_address: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
) -> dict[str, Any]:
    """Send an email using the first configured provider (Resend API or SMTP)."""
    clean_to = _clean_header(to_address, "recipient email address")
    clean_subject = _clean_header(subject, "email subject")

    status = get_email_delivery_status()
    if status["provider"] == "resend":
        return _send_via_resend(clean_to, clean_subject, text_body, html_body)
    if status["provider"] == "smtp":
        return _send_via_smtp(clean_to, clean_subject, text_body, html_body)

    raise HTTPException(
        503,
        "Email delivery is not configured yet. Set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, and EMAIL_FROM "
        "(or RESEND_API_KEY and EMAIL_FROM) in EDISem3/backend/.env or your Vercel environment variables.",
    )
