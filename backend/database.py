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


def database_url() -> str:
    return f"sqlite:///{database_path()}"


def ensure_parent_dir(path: str) -> None:
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)


engine: Engine = create_engine(
    database_url(), connect_args={"check_same_thread": False}
)


# SQLite enforces foreign keys only when PRAGMA foreign_keys=ON, and that pragma
# is per-connection (not persistent). Apply it to every new connection so FKs
# (ON DELETE NO ACTION / ON UPDATE NO ACTION) are actually enforced.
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
    """Create the data directory and all defined tables (idempotent)."""
    ensure_parent_dir(database_path())
    metadata.create_all(engine)
    migrate_attribution_columns(engine)
