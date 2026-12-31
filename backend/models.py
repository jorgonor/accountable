"""SQLAlchemy Core table definitions for Accountable.

All tables carry ``id``, ``created_at``, ``updated_at`` and a nullable
``deleted_at`` for soft-deletion. Normal queries filter ``deleted_at IS NULL``.

The core record tables (organizations, contacts, deals, activities) also carry
the user attribution columns ``created_by_id`` and ``updated_by_id`` (nullable
foreign keys to ``users``): who added the record and who last changed it. The
API records them on every write (authentication is required on every route),
so they are only NULL on rows that predate the multi-user schema (added by the
startup migration in ``backend/database.py``) or on rows inserted straight into
the database.

Foreign keys use ``ON DELETE NO ACTION`` / ``ON UPDATE NO ACTION`` and are
enforced by SQLite when ``PRAGMA foreign_keys=ON``. There is no
``ON DELETE CASCADE`` anywhere: soft-delete cascade is done in application
code (see the API routers).
"""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    MetaData,
    Numeric,
    String,
    Table,
    Text,
    func,
)

metadata = MetaData()

users = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("email", String, nullable=False, unique=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String, nullable=False),
    Column("website", String, nullable=True),
    Column("industry", String, nullable=True),
    Column("notes", Text, nullable=True),
    Column("business_address", Text, nullable=True),
    Column("bank_details", Text, nullable=True),
    Column(
        "created_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column(
        "updated_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
    Column("deleted_at", DateTime, nullable=True),
)

contacts = Table(
    "contacts",
    metadata,
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=False,
    ),
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String, nullable=False),
    Column("email", String, nullable=True),
    Column("phone", String, nullable=True),
    Column("job_title", String, nullable=True),
    Column("status", String, nullable=False),
    Column(
        "created_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column(
        "updated_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
    Column("deleted_at", DateTime, nullable=True),
)

deals = Table(
    "deals",
    metadata,
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=False,
    ),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String, nullable=False),
    Column("stage", String, nullable=False),
    Column("value_cents", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("currency", String, nullable=False, server_default="USD"),
    Column("expected_close_date", Date, nullable=True),
    Column("actual_close_date", Date, nullable=True),
    Column("position", Integer, nullable=False, server_default="0"),
    Column(
        "created_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column(
        "updated_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
    Column("deleted_at", DateTime, nullable=True),
)

activities = Table(
    "activities",
    metadata,
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column(
        "deal_id",
        Integer,
        ForeignKey("deals.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("type", String, nullable=False),
    Column("description", Text, nullable=False),
    Column("happened_at", DateTime, nullable=False, server_default=func.now()),
    Column("follow_up_date", Date, nullable=True),
    Column("done", Boolean, nullable=False, server_default="0"),
    Column(
        "created_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column(
        "updated_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
    Column("deleted_at", DateTime, nullable=True),
)

organization_currencies = Table(
    "organization_currencies",
    metadata,
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        primary_key=True,
    ),
    Column("currency", String, primary_key=True),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

exchange_rates = Table(
    "exchange_rates",
    metadata,
    Column("currency", String, primary_key=True),
    Column("rate", Numeric(12, 8), nullable=False),
    Column(
        "updated_by_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("updated_at", DateTime, nullable=False, server_default=func.now()),
)

audit_log = Table(
    "audit_log",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("entity_type", String, nullable=False),
    Column("entity_ref", String, nullable=False),
    Column("action", String, nullable=False),
    Column("field", String, nullable=False),
    Column("previous_value", Text, nullable=True),
    Column("new_value", Text, nullable=True),
    Column(
        "actor_id",
        Integer,
        ForeignKey("users.id", ondelete="NO ACTION", onupdate="NO ACTION"),
        nullable=True,
    ),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
)

ALL_TABLES = [
    organizations,
    contacts,
    deals,
    activities,
    users,
    organization_currencies,
    exchange_rates,
    audit_log,
]

# Child-first order, safe for hard deletes (respects ON DELETE NO ACTION).
DELETE_ORDER = [
    activities,
    deals,
    contacts,
    organization_currencies,
    organizations,
    exchange_rates,
    audit_log,
    users,
]

TABLES_BY_NAME = {
    "organizations": organizations,
    "contacts": contacts,
    "deals": deals,
    "activities": activities,
    "organization_currencies": organization_currencies,
    "exchange_rates": exchange_rates,
    "audit_log": audit_log,
}
