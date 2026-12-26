"""
Owner-only CLI tool to manage approved Smart City Dashboard accounts.

Usage (run from project root):
  .\\venv\\Scripts\\python.exe backend\\manage_users.py add-owner <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py add <email> [--approve]
  .\\venv\\Scripts\\python.exe backend\\manage_users.py approve <email_or_username>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py revoke <email_or_username>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py reset-password <email_or_username>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py list

Passwords are prompted securely via getpass (never logged or echoed).
"""

import argparse
from datetime import datetime, timezone
import getpass
import sys

from auth import get_db, hash_password, init_user_db


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _prompt_password() -> str:
    pw1 = getpass.getpass("Enter password (min 10 chars): ")
    if len(pw1) < 10:
        print("Error: Password must be at least 10 characters long.")
        sys.exit(1)
    pw2 = getpass.getpass("Confirm password: ")
    if pw1 != pw2:
        print("Error: Passwords do not match.")
        sys.exit(1)
    return pw1


def _create_user(identifier: str, approved: bool, is_owner: bool) -> None:
    cleaned = identifier.strip().lower()
    if len(cleaned) < 3 or " " in cleaned:
        print("Error: Email/username must be at least 3 characters with no spaces.")
        sys.exit(1)

    password = _prompt_password()
    pw_hash = hash_password(password)
    now = _now_iso()
    email_val = cleaned if "@" in cleaned else None

    conn = get_db()
    try:
        conn.execute(
            """
            INSERT INTO users (username, email, password_hash, role, is_approved, is_owner, created_at, updated_at)
            VALUES (?, ?, ?, 'admin', ?, ?, ?, ?)
            """,
            (cleaned, email_val, pw_hash, 1 if approved else 0, 1 if is_owner else 0, now, now),
        )
        conn.commit()
        if is_owner:
            print(f"Created PROJECT OWNER '{cleaned}' (role: admin, is_owner: True).")
        elif approved:
            print(f"Created APPROVED user '{cleaned}' (role: admin).")
        else:
            print(f"Created PENDING user '{cleaned}' (not yet approved).")
    except Exception as exc:
        if "UNIQUE" in str(exc).upper():
            print(f"Error: Account '{cleaned}' already exists.")
            sys.exit(1)
        raise
    finally:
        conn.close()


def cmd_add_owner(args) -> None:
    _create_user(args.email, approved=True, is_owner=True)


def cmd_add(args) -> None:
    _create_user(args.email, approved=bool(args.approve), is_owner=False)


def cmd_approve(args) -> None:
    target = args.identifier.strip()
    conn = get_db()
    try:
        cur = conn.execute(
            "UPDATE users SET is_approved = 1, role = 'admin', updated_at = ? "
            "WHERE email = ? OR username = ?",
            (_now_iso(), target, target),
        )
        conn.commit()
        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            sys.exit(1)
        print(f"Approved '{target}' with role 'admin'.")
    finally:
        conn.close()


def cmd_revoke(args) -> None:
    target = args.identifier.strip()
    conn = get_db()
    try:
        cur = conn.execute(
            "UPDATE users SET is_approved = 0, updated_at = ? "
            "WHERE email = ? OR username = ?",
            (_now_iso(), target, target),
        )
        conn.commit()
        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            sys.exit(1)
        print(f"Disabled '{target}'. Existing JWTs are now invalid.")
    finally:
        conn.close()


def cmd_reset_password(args) -> None:
    target = args.identifier.strip()
    password = _prompt_password()
    pw_hash = hash_password(password)
    conn = get_db()
    try:
        cur = conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? "
            "WHERE email = ? OR username = ?",
            (pw_hash, _now_iso(), target, target),
        )
        conn.commit()
        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            sys.exit(1)
        print(f"Password updated for '{target}'.")
    finally:
        conn.close()


def cmd_list(_args) -> None:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT id, username, email, role, is_approved, is_owner, updated_at "
            "FROM users ORDER BY is_owner DESC, username ASC"
        ).fetchall()
        if not rows:
            print("No user accounts found. Create the owner first:")
            print("  .\\venv\\Scripts\\python.exe backend\\manage_users.py add-owner <your-email>")
            return
        print(f"{'ID':<4} {'EMAIL / USERNAME':<30} {'ACCESS':<10} {'STATUS':<10} {'UPDATED_AT'}")
        print("-" * 82)
        for r in rows:
            ident = r["email"] or r["username"]
            access = "OWNER" if r["is_owner"] else "ADMIN"
            st = "ACTIVE" if r["is_approved"] else "DISABLED"
            print(f"{r['id']:<4} {ident:<30} {access:<10} {st:<10} {r['updated_at']}")
    finally:
        conn.close()


def main() -> None:
    init_user_db()

    parser = argparse.ArgumentParser(
        description="Manage owner and approved accounts for Smart City Control Center."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_owner = sub.add_parser("add-owner", help="Create the project owner account")
    p_owner.add_argument("email")
    p_owner.set_defaults(func=cmd_add_owner)

    p_add = sub.add_parser("add", help="Create a new user account")
    p_add.add_argument("email")
    p_add.add_argument("--approve", action="store_true", help="Approve immediately as admin")
    p_add.set_defaults(func=cmd_add)

    p_approve = sub.add_parser("approve", help="Approve/enable a user account as admin")
    p_approve.add_argument("identifier")
    p_approve.set_defaults(func=cmd_approve)

    p_revoke = sub.add_parser("revoke", help="Disable a user account immediately")
    p_revoke.add_argument("identifier")
    p_revoke.set_defaults(func=cmd_revoke)

    p_reset = sub.add_parser("reset-password", help="Reset a user's password")
    p_reset.add_argument("identifier")
    p_reset.set_defaults(func=cmd_reset_password)

    p_list = sub.add_parser("list", help="List all user accounts")
    p_list.set_defaults(func=cmd_list)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
