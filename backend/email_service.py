"""
SMTP email notification service for Smart City access management.

All credentials are read strictly from environment variables.
No passwords, API keys, or secrets are hardcoded, emailed, or logged.
"""

from datetime import datetime, timezone
from email.message import EmailMessage
import logging
import os
import smtplib
from typing import Optional

logger = logging.getLogger(__name__)


def _send_email(to_email: str, subject: str, body: str) -> bool:
    """Internal helper to send a plain-text email via SMTP TLS/SSL safely."""
    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_port_raw = os.getenv("SMTP_PORT", "587").strip()
    smtp_username = os.getenv("SMTP_USERNAME", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
    from_email = os.getenv("SMTP_FROM_EMAIL", smtp_username).strip()

    if not all([smtp_host, smtp_username, smtp_password, to_email]):
        logger.warning(
            "Email notification skipped: SMTP environment variables are not fully configured."
        )
        return False

    try:
        smtp_port = int(smtp_port_raw)
    except ValueError:
        smtp_port = 587

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = to_email
    msg.set_content(body)

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(smtp_username, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(smtp_username, smtp_password)
                server.send_message(msg)
        logger.info("Sent email notification successfully.")
        return True
    except Exception:
        logger.warning("Failed to deliver email notification.")
        return False


def _dashboard_url() -> str:
    return os.getenv("FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")


def _format_utc(iso_timestamp: Optional[str]) -> str:
    if not iso_timestamp:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    try:
        dt = datetime.fromisoformat(iso_timestamp.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    except Exception:
        return iso_timestamp


def send_registration_notification(
    full_name: str,
    user_email: str,
    requested_at: Optional[str] = None,
) -> bool:
    """
    Notifies the project owner whenever a new access request is submitted.
    Never raises so the PENDING request remains safely stored in Neon.
    """
    owner_email = os.getenv("OWNER_NOTIFICATION_EMAIL", "").strip()
    if not owner_email:
        logger.warning("Registration notification skipped: OWNER_NOTIFICATION_EMAIL is not set.")
        return False

    dashboard_link = _dashboard_url()
    request_date = _format_utc(requested_at)

    body = "\n".join(
        [
            "Hello Project Owner,",
            "",
            "A new user has submitted a dashboard access request that requires your review.",
            "",
            f"Applicant Name: {full_name}",
            f"Applicant Email: {user_email}",
            f"Request Date: {request_date}",
            "Status: PENDING (Approval Required)",
            "",
            f"Review and approve/reject in User Management: {dashboard_link}",
            "(Sign in as Project Owner and open the User Management section in the sidebar.)",
            "",
            "New users cannot sign in until you explicitly approve them.",
            "",
            "— Smart City Data Engineering Platform",
        ]
    )
    return _send_email(
        to_email=owner_email,
        subject=f"[Smart City] Access Request Pending Review: {full_name}",
        body=body,
    )


def send_account_status_email(
    user_email: str,
    full_name: str,
    event: str,
) -> bool:
    """
    Sends a safe status update email to a user after an owner decision.
    Supported events: 'approved', 'rejected', 'revoked', 'restored',
    'operator_granted', 'operator_revoked'.
    Never includes passwords or sensitive credentials.
    """
    dashboard_link = _dashboard_url()
    display_name = full_name or user_email

    templates = {
        "approved": (
            "[Smart City] Your Access Request Was Approved",
            [
                f"Hello {display_name},",
                "",
                "Your access request for the Smart City Control Center has been approved by the project owner.",
                "You can now sign in with your registered email and password to view the dashboard.",
                "",
                f"Dashboard: {dashboard_link}",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
        "rejected": (
            "[Smart City] Update on Your Access Request",
            [
                f"Hello {display_name},",
                "",
                "Your access request for the Smart City Control Center was not approved at this time.",
                "If you believe this was a mistake, please contact the project owner.",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
        "revoked": (
            "[Smart City] Your Dashboard Access Was Revoked",
            [
                f"Hello {display_name},",
                "",
                "Your access to the Smart City Control Center has been revoked by the project owner.",
                "Any active sessions have been signed out immediately.",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
        "restored": (
            "[Smart City] Your Dashboard Access Was Restored",
            [
                f"Hello {display_name},",
                "",
                "Your access to the Smart City Control Center has been restored by the project owner.",
                "You can sign in again with your existing email and password.",
                "",
                f"Dashboard: {dashboard_link}",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
        "operator_granted": (
            "[Smart City] Pipeline Operator Permission Granted",
            [
                f"Hello {display_name},",
                "",
                "The project owner has granted you Authorized Pipeline Operator permission.",
                "You can now trigger the Smart City Airflow pipeline from the dashboard.",
                "",
                f"Dashboard: {dashboard_link}",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
        "operator_revoked": (
            "[Smart City] Pipeline Operator Permission Removed",
            [
                f"Hello {display_name},",
                "",
                "Your Authorized Pipeline Operator permission has been removed by the project owner.",
                "You retain read-only dashboard access.",
                "",
                "— Smart City Data Engineering Platform",
            ],
        ),
    }

    if event not in templates:
        return False

    subject, lines = templates[event]
    return _send_email(
        to_email=user_email,
        subject=subject,
        body="\n".join(lines),
    )
