"""Database layer tests: FK enforcement, PRAGMA foreign_keys, soft-delete basics."""

from sqlalchemy import create_engine, inspect, text

import pytest

from backend.database import engine, is_testing, migrate_attribution_columns
from backend import models


# The shape of the organizations table before the multi-user change: no
# attribution columns. Used to verify the startup migration.
_OLD_ORGANIZATIONS_DDL = """
CREATE TABLE organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    website VARCHAR,
    industry VARCHAR,
    notes TEXT,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    deleted_at DATETIME
)
"""

_OLD_USERS_DDL = """
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email VARCHAR NOT NULL UNIQUE,
    created_at DATETIME NOT NULL
)
"""


def test_runs_against_test_database():
    assert is_testing()


def test_pragma_foreign_keys_is_on():
    """SQLite enforces foreign keys only when PRAGMA foreign_keys=ON."""
    with engine.connect() as conn:
        row = conn.execute(text("PRAGMA foreign_keys")).fetchone()
        assert row is not None and int(row[0]) == 1


def test_foreign_keys_use_no_action():
    """Declared FKs use ON DELETE NO ACTION / ON UPDATE NO ACTION (visible in DDL)."""
    with engine.connect() as conn:
        ddls = {
            row[0]: row[1]
            for row in conn.execute(
                text("SELECT name, sql FROM sqlite_master WHERE type='table'")
            ).fetchall()
        }
    for table_name in ("contacts", "deals", "activities"):
        ddl = ddls[table_name]
        assert "ON DELETE NO ACTION" in ddl, ddl
        assert "ON UPDATE NO ACTION" in ddl, ddl


def test_no_on_delete_cascade_anywhere():

    inspector = inspect(engine)
    for table_name in inspector.get_table_names():
        for fk in inspector.get_foreign_keys(table_name):
            assert fk.get("ondelete") != "CASCADE"
            assert fk.get("onupdate") != "CASCADE"
    with engine.connect() as conn:
        ddls = {
            row[0]: row[1]
            for row in conn.execute(
                text("SELECT name, sql FROM sqlite_master WHERE type='table'")
            ).fetchall()
        }
    for ddl in ddls.values():
        assert "CASCADE" not in ddl.upper()


def test_foreign_key_enforcement_rejects_orphan():
    """With PRAGMA foreign_keys=ON, inserting an orphan contact is rejected."""
    with engine.begin() as conn:
        conn.execute(
            models.organizations.insert().values(
                name="Org", website=None, industry=None, notes=None
            )
        )
    with engine.begin() as conn:
        with pytest.raises(Exception):
            conn.execute(
                models.contacts.insert().values(
                    organization_id=999999, name="Orphan", status="lead"
                )
            )


def test_value_cents_is_integer_not_float():
    """deals.value_cents is stored as INTEGER, never float."""
    with engine.begin() as conn:
        conn.execute(
            models.organizations.insert().values(
                name="Org", website=None, industry=None, notes=None
            )
        )
        conn.execute(
            models.deals.insert().values(
                organization_id=1,
                name="D",
                stage="new",
                value_cents=12345,  # integer cents
                probability=10,
                position=1,
            )
        )
        row = conn.execute(models.deals.select()).mappings().first()
        assert row is not None
    assert isinstance(row["value_cents"], int)
    assert not isinstance(row["value_cents"], float)
    assert row["value_cents"] == 12345


def test_migration_adds_attribution_columns_to_old_database(tmp_path):
    """A database from before the multi-user change gains the attribution columns.

    ``metadata.create_all`` only creates missing tables; it never alters
    existing ones, so ``init_db`` runs a migration that adds the nullable
    ``created_by_id`` / ``updated_by_id`` columns to the core tables.
    """
    db_path = tmp_path / "old.db"
    old_engine = create_engine(f"sqlite:///{db_path}")
    with old_engine.begin() as conn:
        conn.execute(text(_OLD_ORGANIZATIONS_DDL))
        conn.execute(text(_OLD_USERS_DDL))
        conn.execute(
            text(
                "INSERT INTO organizations (name, created_at, updated_at) "
                "VALUES ('Old Co', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            )
        )

    migrate_attribution_columns(old_engine)

    columns = {c["name"] for c in inspect(old_engine).get_columns("organizations")}
    assert {"created_by_id", "updated_by_id"} <= columns

    # The new columns are usable: attribute the pre-existing row and read it back.
    with old_engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO users (email, created_at) "
                "VALUES ('a@b.c', CURRENT_TIMESTAMP)"
            )
        )
        user_id = conn.execute(
            text("SELECT id FROM users WHERE email = 'a@b.c'")
        ).scalar_one()
        conn.execute(
            text("UPDATE organizations SET created_by_id = :uid WHERE name = 'Old Co'"),
            {"uid": user_id},
        )
        row = conn.execute(
            text("SELECT created_by_id FROM organizations WHERE name = 'Old Co'")
        ).one()
        assert row[0] == user_id

    # Idempotent: migrating again is a no-op.
    migrate_attribution_columns(old_engine)
    columns = {c["name"] for c in inspect(old_engine).get_columns("organizations")}
    assert {"created_by_id", "updated_by_id"} <= columns
