"""Database layer tests: FK enforcement, PRAGMA foreign_keys, soft-delete basics."""

from sqlalchemy import inspect, text

import pytest

from backend.database import engine, is_testing
from backend import models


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
