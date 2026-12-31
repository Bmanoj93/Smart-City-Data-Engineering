"""
Owner-only CLI tool to manage Smart City Dashboard accounts in Neon PostgreSQL.

Usage (run from project root):
  .\\venv\\Scripts\\python.exe backend\\manage_users.py reset-owner <new-email> [--name "Your Name"]
  .\\venv\\Scripts\\python.exe backend\\manage_users.py add <email> [--name "Full Name"] [--approve]
  .\\venv\\Scripts\\python.exe backend\\manage_users.py approve <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py reject <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py revoke <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py restore <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py reset-password <email>
  .\\venv\\Scripts\\python.exe backend\\manage_users.py list

Passwords are prompted securely via getpass (never echoed, logged, or stored in plaintext).
"""

import argparse
import getpass
from pathlib import Path
import sys

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(BACKEND_DIR.parent / ".env", override=False)

from auth import (
    approve_user,
    create_approved_user,
    get_user_by_identifier,
    init_user_db,
    list_all_users,
    register_pending_user,
    reject_user,
    reset_owner_account,
    reset_user_password,
    set_user_active_status,
)


def _prompt_password() -> str:
    pw1 = getpass.getpass("Enter password (min 10 chars): ")
    if len(pw1) < 10:
        print("Error: Password must be at least 10 characters.")
        sys.exit(1)

    pw2 = getpass.getpass("Confirm password: ")
    if pw1 != pw2:
        print("Error: Passwords do not match.")
        sys.exit(1)

    return pw1


def _require_user(identifier: str) -> dict:
    user = get_user_by_identifier(identifier)
    if not user:
        print(f"Error: User '{identifier}' not found in Neon PostgreSQL.")
        sys.exit(1)
    return user


def cmd_reset_owner(args) -> None:
    password = _prompt_password()
    owner, action = reset_owner_account(
        new_email=args.email,
        new_password=password,
        full_name=args.name,
    )
    print(
        f"Project owner {action}: '{owner['email']}' "
        f"(id={owner['id']}, role={owner['role']}, is_owner={owner['is_owner']})."
    )
    print("All previous owner sessions/tokens have been invalidated.")


def cmd_add(args) -> None:
    password = _prompt_password()
    if args.approve:
        user = create_approved_user(
            email=args.email,
            temporary_password=password,
            is_owner=False,
            full_name=args.name,
        )
        print(f"Created APPROVED regular user '{user['email']}' (role={user['role']}).")
    else:
        user = register_pending_user(
            full_name=args.name or args.email,
            email=args.email,
            password=password,
        )
        print(f"Created PENDING user '{user['email']}' (status={user['approval_status']}).")


def cmd_approve(args) -> None:
    user = _require_user(args.identifier)
    updated = approve_user(user["id"])
    print(f"Approved '{updated['email']}' (status={updated['approval_status']}, role={updated['role']}).")


def cmd_reject(args) -> None:
    user = _require_user(args.identifier)
    updated = reject_user(user["id"])
    print(f"Rejected '{updated['email']}' (status={updated['approval_status']}).")


def cmd_revoke(args) -> None:
    user = _require_user(args.identifier)
    updated = set_user_active_status(user["id"], is_approved=False, actor_id=-1)
    print(f"Revoked '{updated['email']}' (status={updated['approval_status']}). Sessions invalidated.")


def cmd_restore(args) -> None:
    user = _require_user(args.identifier)
    updated = set_user_active_status(user["id"], is_approved=True, actor_id=-1)
    print(f"Restored '{updated['email']}' (status={updated['approval_status']}, role={updated['role']}).")


def cmd_reset_password(args) -> None:
    user = _require_user(args.identifier)
    password = _prompt_password()
    updated = reset_user_password(user["id"], password)
    print(f"Password updated for '{updated['email']}'. Existing sessions invalidated.")


def cmd_list(_args) -> None:
    users = list_all_users()
    if not users:
        print("No user accounts found in Neon PostgreSQL.")
        print("Create the owner account with:")
        print("  .\\venv\\Scripts\\python.exe backend\\manage_users.py reset-owner <your-email>")
        return

    print(f"{'ID':<4} {'NAME':<20} {'EMAIL':<28} {'ROLE':<10} {'STATUS':<10} {'TRIGGER'}")
    print("-" * 92)
    for u in users:
        role_label = "OWNER" if u["is_owner"] else ("OPERATOR" if u["can_trigger_pipeline"] else "USER")
        trig_label = "ALWAYS" if u["is_owner"] else ("YES" if u["can_trigger_pipeline"] else "NO")
        print(
            f"{u['id']:<4} {(u['full_name'] or '')[:19]:<20} "
            f"{(u['email'] or '')[:27]:<28} {role_label:<10} "
            f"{u['approval_status']:<10} {trig_label}"
        )


def main() -> None:
    init_user_db()

    parser = argparse.ArgumentParser(
        description="Manage Smart City Dashboard accounts in Neon PostgreSQL."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("reset-owner", help="Replace or create the single project owner account")
    p.add_argument("email")
    p.add_argument("--name", default="Project Owner")
    p.set_defaults(func=cmd_reset_owner)

    p = sub.add_parser("add", help="Add a user (pending by default, or --approve as regular user)")
    p.add_argument("email")
    p.add_argument("--name", default="")
    p.add_argument("--approve", action="store_true")
    p.set_defaults(func=cmd_add)

    p = sub.add_parser("approve", help="Approve a pending user as regular user")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_approve)

    p = sub.add_parser("reject", help="Reject a pending registration request")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_reject)

    p = sub.add_parser("revoke", help="Revoke/disable an approved user account")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_revoke)

    p = sub.add_parser("restore", help="Restore a disabled/revoked user account")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_restore)

    p = sub.add_parser("reset-password", help="Reset a user's password and invalidate old sessions")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_reset_password)

    p = sub.add_parser("list", help="List all user accounts in Neon PostgreSQL")
    p.set_defaults(func=cmd_list)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
