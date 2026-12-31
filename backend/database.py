"""SQLAlchemy Core engine and SQLite database paths for Accountable.

Dev and test use separate SQLite files so that `npm test` never touches the
user's data file. The dev database path comes from an environment variable
with a sensible default; the test database path likewise, defaulting to a
distinct file.

Tables are defined in ``backend.models`` and created with ``create_all`` on
first start / new database.
"""

import os
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine

import backend.models as models

metadata = models.metadata

# Columns the multi-user schema adds to the core record tables. Databases created
# before the multi-user change are missing them; ``init_db`` adds them on start
# (see ``migrate_attribution_columns``).
ATTRIBUTION_COLUMNS = ("created_by_id", "updated_by_id")


def dev_database_path() -> str:
    """Path to the dev (user's) SQLite database, from env with a default."""
    return os.getenv("ACCOUNTABLE_DB_PATH", "data/accountable.db")


def test_database_path() -> str:
    """Path to the test SQLite database, never the user's data file."""
    return os.getenv("ACCOUNTABLE_TEST_DB_PATH", "data/test-accountable.db")


def is_testing() -> bool:
    return os.getenv("ACCOUNTABLE_ENV", "").lower() == "test"


def database_path() -> str:
    return test_database_path() if is_testing() else dev_database_path()


def _configured_database_url() -> str | None:
    """The deployment database URL (``DATABASE_URL``), normalized for SQLAlchemy.

    Production (Render) reads the Supabase Postgres connection string from
    ``DATABASE_URL``. Providers hand out ``postgres://`` or bare
    ``postgresql://`` URLs; SQLAlchemy needs the dialect driver spelled out,
    so both are rewritten to ``postgresql+psycopg://``.
    """
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        return None
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def database_url() -> str:
    # Tests always use their own SQLite file — ``npm test`` must never touch
    # the deployment database, even when DATABASE_URL is present in .env.
    if is_testing():
        return f"sqlite:///{test_database_path()}"
    configured = _configured_database_url()
    if configured is not None:
        return configured
    return f"sqlite:///{dev_database_path()}"


def ensure_parent_dir(path: str) -> None:
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)


_is_sqlite_url = database_url().startswith("sqlite:")
engine: Engine = create_engine(
    database_url(),
    connect_args={"check_same_thread": False} if _is_sqlite_url else {},
)


# SQLite enforces foreign keys only when PRAGMA foreign_keys=ON, and that pragma
# is per-connection (not persistent). Apply it to every new connection so FKs
# (ON DELETE NO ACTION / ON UPDATE NO ACTION) are actually enforced.
if _is_sqlite_url:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def migrate_attribution_columns(engine: Engine) -> None:
    """Add the attribution columns to core tables of an older database.

    ``metadata.create_all`` only creates missing tables; it never alters
    existing ones, so a database created before the multi-user change keeps
    its old shape. This inspects each core table and adds any missing
    ``created_by_id`` / ``updated_by_id`` column (a nullable FK to users).
    It is idempotent and a no-op on a database that already has the columns.
    """
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    if "users" not in table_names:
        # Nothing to attribute to yet; create_all builds the full schema.
        return
    for table in (
        models.organizations,
        models.contacts,
        models.deals,
        models.activities,
    ):
        if table.name not in table_names:
            continue
        columns = {column["name"] for column in inspector.get_columns(table.name)}
        missing = [name for name in ATTRIBUTION_COLUMNS if name not in columns]
        if not missing:
            continue
        with engine.begin() as conn:
            for name in missing:
                conn.execute(
                    text(
                        f"ALTER TABLE {table.name} ADD COLUMN {name} "
                        "INTEGER REFERENCES users(id)"
                    )
                )


def init_db() -> None:
    """Create the data directory and all defined tables (idempotent).

    This is also the deployment migration step: on Render the service runs
    it on start (see ``render.yaml``), so a fresh Postgres database gets the
    full schema and an older one gains any missing attribution columns.
    """
    if database_url().startswith("sqlite:"):
        ensure_parent_dir(database_path())
    metadata.create_all(engine)
    migrate_attribution_columns(engine)
    migrate_payments_multi_currency(engine)


def migrate_payments_multi_currency(engine: Engine) -> None:
    """Add multi-currency and organization address/bank columns to an older database,
    and backfill USD allowed currencies and deal currencies.
    """
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())

    with engine.begin() as conn:
        if "organizations" in table_names:
            cols = {c["name"] for c in inspector.get_columns("organizations")}
            if "business_address" not in cols:
                conn.execute(
                    text("ALTER TABLE organizations ADD COLUMN business_address TEXT")
                )
            if "bank_details" not in cols:
                conn.execute(
                    text("ALTER TABLE organizations ADD COLUMN bank_details TEXT")
                )

        if "deals" in table_names:
            cols = {c["name"] for c in inspector.get_columns("deals")}
            if "currency" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE deals ADD COLUMN currency TEXT "
                        "NOT NULL DEFAULT 'USD'"
                    )
                )
            else:
                conn.execute(
                    text(
                        "UPDATE deals SET currency = 'USD' "
                        "WHERE currency IS NULL OR currency = ''"
                    )
                )

    if "organizations" in table_names and "organization_currencies" in table_names:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO organization_currencies (organization_id, currency) "
                    "SELECT id, 'USD' FROM organizations "
                    "WHERE id NOT IN (SELECT organization_id "
                    "FROM organization_currencies WHERE currency = 'USD')"
                )
            )
