"""
Automated security, permission, session-invalidation, and email-fallback tests
for the Smart City authentication & access management system.

Uses an isolated in-memory database adapter and mocked SMTP so no production
Neon rows are created/deleted and no real emails are sent.
"""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-must-be-at-least-32-chars-long!!")
os.environ.setdefault("JWT_EXPIRE_MINUTES", "60")

import auth  # noqa: E402
import email_service  # noqa: E402


class FakeCursor:
    def __init__(self, row=None, rows=None):
        self._row = row
        self._rows = rows or []

    def fetchone(self):
        return self._row

    def fetchall(self):
        return self._rows


class FakeNeonConn:
    """Minimal in-memory transactional emulation of the Neon users table."""

    def __init__(self, store: dict):
        self.store = store

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def execute(self, sql: str, params=()):
        q = " ".join(sql.split()).upper()

        if q.startswith("SELECT PG_ADVISORY_XACT_LOCK"):
            return FakeCursor()

        if q.startswith("CREATE ") or q.startswith("ALTER ") or q.startswith("UPDATE USERS SET APPROVAL_STATUS = 'APPROVED' WHERE IS_APPROVED") or q.startswith("UPDATE USERS SET CAN_TRIGGER_PIPELINE = TRUE WHERE IS_OWNER"):
            return FakeCursor()

        if q.startswith("INSERT INTO USERS"):
            users = self.store["users"]
            email = params[1]
            username = params[0]
            for u in users.values():
                if (u["email"] or "").lower() == (email or "").lower() or u["username"].lower() == username.lower():
                    raise auth.UniqueViolation("duplicate key")
            uid = self.store["next_id"]
            self.store["next_id"] += 1
            if "VALUES (%S, %S, %S, %S, 'USER', FALSE, 'PENDING', FALSE, FALSE" in q:
                row = {
                    "id": uid, "username": username, "email": email, "full_name": params[2],
                    "password_hash": params[3], "role": "user", "is_approved": False,
                    "approval_status": "PENDING", "is_owner": False, "can_trigger_pipeline": False,
                    "token_version": 1, "created_at": params[4], "updated_at": params[5],
                }
            elif "VALUES (%S, %S, %S, %S, 'ADMIN', TRUE, 'APPROVED', TRUE, TRUE, 1" in q:
                row = {
                    "id": uid, "username": username, "email": email, "full_name": params[2],
                    "password_hash": params[3], "role": "admin", "is_approved": True,
                    "approval_status": "APPROVED", "is_owner": True, "can_trigger_pipeline": True,
                    "token_version": 1, "created_at": params[4], "updated_at": params[5],
                }
            else:
                row = {
                    "id": uid, "username": username, "email": email, "full_name": params[2],
                    "password_hash": params[3], "role": params[4], "is_approved": True,
                    "approval_status": "APPROVED", "is_owner": bool(params[5]),
                    "can_trigger_pipeline": bool(params[6]),
                    "token_version": 1, "created_at": params[7], "updated_at": params[8],
                }
            users[uid] = row
            return FakeCursor(row={"id": uid})

        if "FROM USERS WHERE LOWER(EMAIL) = LOWER(%S)" in q:
            ident = params[0].lower()
            for u in self.store["users"].values():
                if (u["email"] or "").lower() == ident or u["username"].lower() == ident:
                    return FakeCursor(row=dict(u))
            return FakeCursor(row=None)

        if "FROM USERS WHERE ID = %S" in q:
            u = self.store["users"].get(params[0])
            return FakeCursor(row=dict(u) if u else None)

        if "FROM USERS WHERE IS_OWNER = TRUE" in q:
            for u in self.store["users"].values():
                if u["is_owner"]:
                    return FakeCursor(row=dict(u))
            return FakeCursor(row=None)

        if "FROM USERS WHERE IS_OWNER = FALSE AND CAN_TRIGGER_PIPELINE = TRUE AND ID <> %S" in q:
            exclude_id = params[0]
            for u in self.store["users"].values():
                if not u["is_owner"] and u["can_trigger_pipeline"] and u["id"] != exclude_id:
                    return FakeCursor(row=dict(u))
            return FakeCursor(row=None)

        if q.startswith("UPDATE USERS SET USERNAME = %S, EMAIL = %S"):
            u = self.store["users"][params[5]]
            for other in self.store["users"].values():
                if other["id"] != u["id"] and (other["email"] or "").lower() == params[1].lower():
                    raise auth.UniqueViolation("duplicate key")
            u.update({
                "username": params[0], "email": params[1], "full_name": params[2],
                "password_hash": params[3], "token_version": u["token_version"] + 1,
                "updated_at": params[4],
            })
            return FakeCursor()

        if "SET IS_APPROVED = TRUE, APPROVAL_STATUS = 'APPROVED'" in q:
            u = self.store["users"][params[1]]
            u["is_approved"] = True
            u["approval_status"] = "APPROVED"
            u["updated_at"] = params[0]
            return FakeCursor()

        if "SET IS_APPROVED = FALSE, APPROVAL_STATUS = 'REJECTED'" in q:
            u = self.store["users"][params[1]]
            u["is_approved"] = False
            u["approval_status"] = "REJECTED"
            u["can_trigger_pipeline"] = False
            u["role"] = "user"
            u["token_version"] += 1
            u["updated_at"] = params[0]
            return FakeCursor()

        if "SET IS_APPROVED = TRUE, APPROVAL_STATUS = %S" in q:
            u = self.store["users"][params[2]]
            u["is_approved"] = True
            u["approval_status"] = params[0]
            u["updated_at"] = params[1]
            return FakeCursor()

        if "SET IS_APPROVED = FALSE, APPROVAL_STATUS = %S" in q:
            u = self.store["users"][params[2]]
            u["is_approved"] = False
            u["approval_status"] = params[0]
            u["can_trigger_pipeline"] = False
            u["role"] = "user"
            u["token_version"] += 1
            u["updated_at"] = params[1]
            return FakeCursor()

        if "SET CAN_TRIGGER_PIPELINE = TRUE, ROLE = 'ADMIN'" in q:
            u = self.store["users"][params[1]]
            u["can_trigger_pipeline"] = True
            u["role"] = "admin"
            u["updated_at"] = params[0]
            return FakeCursor()

        if "SET CAN_TRIGGER_PIPELINE = FALSE, ROLE = 'USER'" in q:
            u = self.store["users"][params[1]]
            u["can_trigger_pipeline"] = False
            u["role"] = "user"
            u["token_version"] += 1
            u["updated_at"] = params[0]
            return FakeCursor()

        if "SET PASSWORD_HASH = %S" in q:
            u = self.store["users"][params[2]]
            u["password_hash"] = params[0]
            u["token_version"] += 1
            u["updated_at"] = params[1]
            return FakeCursor()

        return FakeCursor(rows=[dict(u) for u in self.store["users"].values()])


class AuthPermissionsTest(unittest.TestCase):
    def setUp(self):
        self.store = {"next_id": 1, "users": {}}
        self.db_patcher = patch.object(auth, "get_db", side_effect=lambda: FakeNeonConn(self.store))
        self.db_patcher.start()

    def tearDown(self):
        self.db_patcher.stop()

    def _creds(self, token: str):
        return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    def test_full_auth_lifecycle_and_permissions(self):
        # 1. Create initial owner & test owner reset invalidates old token and avoids duplicates
        owner, action1 = auth.reset_owner_account("oldowner@example.com", "OldOwnerPass123!", "Owner")
        self.assertEqual(action1, "created")
        old_owner_token, _ = auth.create_access_token(owner)

        new_owner, action2 = auth.reset_owner_account("newowner@example.com", "NewOwnerPass123!", "Owner")
        self.assertEqual(action2, "updated")
        self.assertEqual(len([u for u in self.store["users"].values() if u["is_owner"]]), 1)
        self.assertEqual(new_owner["id"], owner["id"])

        # Old owner credentials & JWT invalidated
        with self.assertRaises(HTTPException) as ctx:
            auth.authenticate_user("oldowner@example.com", "OldOwnerPass123!")
        self.assertEqual(ctx.exception.status_code, 401)
        with self.assertRaises(HTTPException) as ctx:
            auth.get_current_user(self._creds(old_owner_token))
        self.assertEqual(ctx.exception.status_code, 401)

        # New owner login works and has full access
        authed_owner = auth.authenticate_user("newowner@example.com", "NewOwnerPass123!")
        self.assertTrue(authed_owner["is_owner"])
        self.assertTrue(authed_owner["can_trigger_pipeline"])
        self.assertEqual(auth.require_pipeline_trigger_access(authed_owner)["id"], authed_owner["id"])

        # 2. Public registration creates PENDING role='user' (never auto-approved)
        alice = auth.register_pending_user("Alice Smith", "alice@example.com", "AlicePass123!")
        bob = auth.register_pending_user("Bob Jones", "bob@example.com", "BobPass12345!")
        charlie = auth.register_pending_user("Charlie Ray", "charlie@example.com", "CharliePass12!")
        self.assertEqual(alice["approval_status"], "PENDING")
        self.assertEqual(alice["role"], "user")
        self.assertFalse(alice["is_approved"])
        self.assertFalse(alice["can_trigger_pipeline"])

        # Pending user cannot log in
        with self.assertRaises(HTTPException) as ctx:
            auth.authenticate_user("alice@example.com", "AlicePass123!")
        self.assertEqual(ctx.exception.status_code, 403)

        # 3. Email failure does not lose PENDING registration
        with patch.object(email_service.smtplib, "SMTP", side_effect=OSError("smtp down")):
            sent = email_service.send_registration_notification("Alice Smith", "alice@example.com")
            self.assertFalse(sent)
        self.assertEqual(auth.get_user_by_id(alice["id"])["approval_status"], "PENDING")

        # 4. Owner rejects Charlie -> cannot log in
        rejected = auth.reject_user(charlie["id"])
        self.assertEqual(rejected["approval_status"], "REJECTED")
        with self.assertRaises(HTTPException) as ctx:
            auth.authenticate_user("charlie@example.com", "CharliePass12!")
        self.assertEqual(ctx.exception.status_code, 403)

        # 5. Owner approves Alice & Bob as regular users (no trigger access by default)
        alice = auth.approve_user(alice["id"])
        bob = auth.approve_user(bob["id"])
        self.assertEqual(alice["role"], "user")
        self.assertFalse(alice["can_trigger_pipeline"])

        # Regular user can log in, cannot trigger pipeline, cannot manage users
        authed_alice = auth.authenticate_user("alice@example.com", "AlicePass123!")
        with self.assertRaises(HTTPException) as ctx:
            auth.require_pipeline_trigger_access(authed_alice)
        self.assertEqual(ctx.exception.status_code, 403)
        with self.assertRaises(HTTPException) as ctx:
            auth.require_owner(authed_alice)
        self.assertEqual(ctx.exception.status_code, 403)

        # 6. Owner grants pipeline-trigger permission to Alice (operator)
        alice = auth.set_pipeline_trigger_access(alice["id"], True)
        self.assertTrue(alice["can_trigger_pipeline"])
        self.assertEqual(alice["role"], "admin")
        self.assertEqual(auth.require_pipeline_trigger_access(alice)["id"], alice["id"])
        # Operator still CANNOT manage users
        with self.assertRaises(HTTPException) as ctx:
            auth.require_owner(alice)
        self.assertEqual(ctx.exception.status_code, 403)

        # 7. Enforces single non-owner operator limit (Bob rejected with 409)
        with self.assertRaises(HTTPException) as ctx:
            auth.set_pipeline_trigger_access(bob["id"], True)
        self.assertEqual(ctx.exception.status_code, 409)

        # 8. Owner revokes Alice's operator permission -> Bob can now be granted
        alice_token, _ = auth.create_access_token(alice)
        alice = auth.set_pipeline_trigger_access(alice["id"], False)
        self.assertFalse(alice["can_trigger_pipeline"])
        self.assertEqual(alice["role"], "user")
        with self.assertRaises(HTTPException):
            auth.get_current_user(self._creds(alice_token))  # token invalidated

        bob = auth.set_pipeline_trigger_access(bob["id"], True)
        self.assertTrue(bob["can_trigger_pipeline"])

        # 9. Revoking Bob disables login & invalidates existing JWT; restoring re-enables login
        bob_token, _ = auth.create_access_token(bob)
        bob = auth.set_user_active_status(bob["id"], False, actor_id=new_owner["id"])
        self.assertEqual(bob["approval_status"], "DISABLED")
        self.assertFalse(bob["can_trigger_pipeline"])
        with self.assertRaises(HTTPException):
            auth.get_current_user(self._creds(bob_token))
        with self.assertRaises(HTTPException) as ctx:
            auth.authenticate_user("bob@example.com", "BobPass12345!")
        self.assertEqual(ctx.exception.status_code, 403)

        bob = auth.set_user_active_status(bob["id"], True, actor_id=new_owner["id"])
        self.assertEqual(bob["approval_status"], "APPROVED")
        restored_bob = auth.authenticate_user("bob@example.com", "BobPass12345!")
        self.assertFalse(restored_bob["can_trigger_pipeline"])


if __name__ == "__main__":
    unittest.main()
