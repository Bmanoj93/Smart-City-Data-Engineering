import argparse
from datetime import datetime, timezone
import getpass
import sys

from auth import get_db, hash_password, init_user_db


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _prompt_password():
    pw1 = getpass.getpass("Enter password (min 10 chars): ")
    if len(pw1) < 10:
        print("Error: Password must be at least 10 characters.")
        sys.exit(1)

    pw2 = getpass.getpass("Confirm password: ")
    if pw1 != pw2:
        print("Error: Passwords do not match.")
        sys.exit(1)

    return pw1


def _create_user(identifier, approved, is_owner):
    cleaned = identifier.strip().lower()

    if len(cleaned) < 3 or " " in cleaned:
        print("Error: Email/username must be at least 3 characters with no spaces.")
        sys.exit(1)

    password = _prompt_password()
    pw_hash = hash_password(password)
    now = _now_iso()
    email_val = cleaned if "@" in cleaned else None

    try:
        with get_db() as conn:
            conn.execute("""
                INSERT INTO users
                (username, email, password_hash, role, is_approved,
                 is_owner, created_at, updated_at)
                VALUES (%s, %s, %s, 'admin', %s, %s, %s, %s)
            """, (
                cleaned, email_val, pw_hash, approved,
                is_owner, now, now
            ))

        if is_owner:
            print(f"Created PROJECT OWNER '{cleaned}'.")
        elif approved:
            print(f"Created APPROVED user '{cleaned}'.")
        else:
            print(f"Created PENDING user '{cleaned}'.")

    except Exception as exc:
        if "unique" in str(exc).lower():
            print(f"Error: Account '{cleaned}' already exists.")
            sys.exit(1)
        raise


def cmd_add_owner(args):
    _create_user(args.email, True, True)


def cmd_add(args):
    _create_user(args.email, bool(args.approve), False)


def cmd_approve(args):
    target = args.identifier.strip()

    with get_db() as conn:
        cur = conn.execute("""
            UPDATE users
            SET is_approved = TRUE, role = 'admin', updated_at = %s
            WHERE LOWER(email) = LOWER(%s)
               OR LOWER(username) = LOWER(%s)
        """, (_now_iso(), target, target))

        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            return

    print(f"Approved '{target}'.")


def cmd_revoke(args):
    target = args.identifier.strip()

    with get_db() as conn:
        cur = conn.execute("""
            UPDATE users SET is_approved = FALSE, updated_at = %s
            WHERE LOWER(email) = LOWER(%s)
               OR LOWER(username) = LOWER(%s)
        """, (_now_iso(), target, target))

        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            return

    print(f"Disabled '{target}'.")


def cmd_reset_password(args):
    target = args.identifier.strip()
    password = _prompt_password()
    pw_hash = hash_password(password)

    with get_db() as conn:
        cur = conn.execute("""
            UPDATE users SET password_hash = %s, updated_at = %s
            WHERE LOWER(email) = LOWER(%s)
               OR LOWER(username) = LOWER(%s)
        """, (pw_hash, _now_iso(), target, target))

        if cur.rowcount == 0:
            print(f"Error: User '{target}' not found.")
            return

    print(f"Password updated for '{target}'.")


def cmd_list(_args):
    with get_db() as conn:
        rows = conn.execute("""
            SELECT id, username, email, role, is_approved,
                   is_owner, updated_at
            FROM users
            ORDER BY is_owner DESC, username ASC
        """).fetchall()

    if not rows:
        print("No user accounts found. Create the owner first.")
        return

    print(f"{'ID':<4} {'EMAIL / USERNAME':<30} {'ACCESS':<10} {'STATUS':<10} {'UPDATED_AT'}")
    print("-" * 82)

    for row in rows:
        ident = row["email"] or row["username"]
        access = "OWNER" if row["is_owner"] else "ADMIN"
        status = "ACTIVE" if row["is_approved"] else "DISABLED"
        print(f"{row['id']:<4} {ident:<30} {access:<10} {status:<10} {row['updated_at']}")


def main():
    init_user_db()

    parser = argparse.ArgumentParser(
        description="Manage Smart City Dashboard accounts."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("add-owner")
    p.add_argument("email")
    p.set_defaults(func=cmd_add_owner)

    p = sub.add_parser("add")
    p.add_argument("email")
    p.add_argument("--approve", action="store_true")
    p.set_defaults(func=cmd_add)

    p = sub.add_parser("approve")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_approve)

    p = sub.add_parser("revoke")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_revoke)

    p = sub.add_parser("reset-password")
    p.add_argument("identifier")
    p.set_defaults(func=cmd_reset_password)

    p = sub.add_parser("list")
    p.set_defaults(func=cmd_list)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()