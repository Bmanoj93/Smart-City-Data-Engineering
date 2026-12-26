"""
JWT authentication, bcrypt password hashing, and SQLite-backed approved user
store for the Smart City Data Platform.

Security rules:
- No public self-registration endpoint exists.
- Owner accounts (is_owner=1) are created exclusively via backend/manage_users.py.
- Only owner accounts can access /admin/users/* APIs.
- Every approved account receives the `admin` role and can trigger POST /pipeline/trigger.
- Revoking/disabling an account immediately invalidates existing JWTs.
"""

from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
from typing import Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

BACKEND_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("AUTH_DB_PATH", str(BACKEND_DIR / "users.db")))
JWT_ALGORITHM = "HS256"
DEFAULT_EXPIRE_MINUTES = 60

bearer_scheme = HTTPBearer(auto_error=False)


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if len(secret) < 32:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication secret is not properly configured on the server.",
        )
    return secret


def _get_expire_minutes() -> int:
    raw = os.getenv("JWT_EXPIRE_MINUTES", str(DEFAULT_EXPIRE_MINUTES))
    try:
        minutes = int(raw)
        return max(5, min(minutes, 1440))
    except ValueError:
        return DEFAULT_EXPIRE_MINUTES


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_user_db() -> None:
    conn = get_db()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL COLLATE NOCASE,
                email TEXT COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'admin',
                is_approved INTEGER NOT NULL DEFAULT 0,
                is_owner INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        # Safe migrations for existing users.db databases
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(users)").fetchall()
        }
        if "email" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN email TEXT COLLATE NOCASE")
        if "is_owner" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0")

        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique "
            "ON users(email) WHERE email IS NOT NULL"
        )
        conn.commit()
    finally:
        conn.close()


def _serialize_user(row: dict) -> dict:
    """Public-safe user representation (never includes password_hash)."""
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"] or row["username"],
        "role": row["role"],
        "is_approved": bool(row["is_approved"]),
        "is_owner": bool(row["is_owner"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except Exception:
        return False


def get_user_by_identifier(identifier: str) -> Optional[dict]:
    """Lookup user by either email or username (case-insensitive)."""
    init_user_db()
    cleaned = identifier.strip()
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT id, username, email, password_hash, role, is_approved, is_owner, created_at, updated_at "
            "FROM users WHERE email = ? OR username = ? LIMIT 1",
            (cleaned, cleaned),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: int) -> Optional[dict]:
    init_user_db()
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT id, username, email, password_hash, role, is_approved, is_owner, created_at, updated_at "
            "FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def list_all_users() -> list[dict]:
    init_user_db()
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT id, username, email, role, is_approved, is_owner, created_at, updated_at "
            "FROM users ORDER BY is_owner DESC, email ASC, username ASC"
        ).fetchall()
        return [_serialize_user(dict(r)) for r in rows]
    finally:
        conn.close()


def create_approved_user(email: str, temporary_password: str, is_owner: bool = False) -> dict:
    init_user_db()
    cleaned_email = email.strip().lower()
    if "@" not in cleaned_email or "." not in cleaned_email.split("@")[-1]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid email address.",
        )
    if len(temporary_password) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Temporary password must be at least 10 characters long.",
        )

    now = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(temporary_password)

    conn = get_db()
    try:
        cur = conn.execute(
            """
            INSERT INTO users (username, email, password_hash, role, is_approved, is_owner, created_at, updated_at)
            VALUES (?, ?, ?, 'admin', 1, ?, ?, ?)
            """,
            (cleaned_email, cleaned_email, pw_hash, 1 if is_owner else 0, now, now),
        )
        conn.commit()
        user_id = cur.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    finally:
        conn.close()

    return _serialize_user(get_user_by_id(user_id))


def set_user_active_status(user_id: int, is_approved: bool, actor_id: int) -> dict:
    target = get_user_by_id(user_id)
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )
    if target["id"] == actor_id and not is_approved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The project owner cannot disable their own account.",
        )
    if target["is_owner"] and not is_approved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Owner accounts cannot be disabled from the dashboard.",
        )

    now = datetime.now(timezone.utc).isoformat()
    conn = get_db()
    try:
        conn.execute(
            "UPDATE users SET is_approved = ?, role = 'admin', updated_at = ? WHERE id = ?",
            (1 if is_approved else 0, now, user_id),
        )
        conn.commit()
    finally:
        conn.close()

    return _serialize_user(get_user_by_id(user_id))


def reset_user_password(user_id: int, temporary_password: str) -> dict:
    if len(temporary_password) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Temporary password must be at least 10 characters long.",
        )
    target = get_user_by_id(user_id)
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    now = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(temporary_password)
    conn = get_db()
    try:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (pw_hash, now, user_id),
        )
        conn.commit()
    finally:
        conn.close()

    return _serialize_user(get_user_by_id(user_id))


def authenticate_user(identifier: str, password: str) -> dict:
    user = get_user_by_identifier(identifier)
    if not user or not verify_password(password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )

    if not user["is_approved"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been disabled or is pending owner approval.",
        )

    return _serialize_user(user)


def create_access_token(user: dict) -> tuple[str, int]:
    secret = _get_jwt_secret()
    expire_minutes = _get_expire_minutes()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=expire_minutes)

    payload = {
        "sub": user["email"] or user["username"],
        "uid": user["id"],
        "role": user["role"],
        "is_owner": bool(user["is_owner"]),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(payload, secret, algorithm=JWT_ALGORITHM)
    return token, expire_minutes * 60


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    secret = _get_jwt_secret()
    try:
        payload = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=[JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    identifier = payload.get("sub")
    if not identifier:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Re-verify user existence, approval status & owner flag in DB on every call
    user = get_user_by_identifier(identifier)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user["is_approved"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account has been disabled.",
        )

    return _serialize_user(user)


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role is required to trigger the pipeline.",
        )
    return current_user


def require_owner(current_user: dict = Depends(get_current_user)) -> dict:
    if not current_user.get("is_owner"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the project owner can manage user accounts.",
        )
    return current_user
