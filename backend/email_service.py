"""
SMTP email notification service for pending user registration requests.

All credentials are read strictly from environment variables.
No passwords, API keys, or secrets are hardcoded or logged.
"""

from email.message import EmailMessage
import logging
import os
import smtplib

logger = logging.getLogger(__name__)


def send_registration_notification(full_name: str, user_email: str) -> bool:
    """
    Sends an email to the project owner notifying them that a new user has
    submitted a registration request and requires manual approval.

    Returns True if sent, False if SMTP is unconfigured or delivery failed.
    Never raises so registration stays safely in PENDING state.
    """
    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_port_raw = os.getenv("SMTP_PORT", "587").strip()
    smtp_username = os.getenv("SMTP_USERNAME", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
    owner_email = os.getenv("OWNER_NOTIFICATION_EMAIL", "").strip()
    from_email = os.getenv("SMTP_FROM_EMAIL", smtp_username).strip()

    if not all([smtp_host, smtp_username, smtp_password, owner_email]):
        logger.warning(
            "Registration notification skipped: SMTP environment variables are not fully configured."
        )
        return False

    try:
        smtp_port = int(smtp_port_raw)
    except ValueError:
        smtp_port = 587

    msg = EmailMessage()
    msg["Subject"] = f"[Smart City] New Access Request: {full_name}"
    msg["From"] = from_email
    msg["To"] = owner_email
    msg.set_content(
        "\n".join(
            [
                "Hello Project Owner,",
                "",
                "A new user has submitted a registration request for the Smart City Control Center dashboard.",
                "",
                f"Name:   {full_name}",
                f"Email:  {user_email}",
                "Status: PENDING (Approval Required)",
                "",
                "Please sign in to the User Management dashboard to approve or reject this request.",
                "New users cannot log in until you explicitly approve them.",
                "",
                "— Smart City Data Engineering Platform",
            ]
        )
    )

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
        logger.info("Sent owner approval notification email for pending registration.")
        return True
    except Exception:
        # Do not leak credentials or internal SMTP details
        logger.warning("Failed to send owner approval notification email.")
        return False
