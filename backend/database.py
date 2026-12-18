"""SQLAlchemy Core engine and SQLite database paths for Accountable.

Dev and test use separate SQLite files so that `npm test` never touches the
user's data file. The dev database path comes from an environment variable
with a sensible default; the test database path likewise, defaulting to a
distinct file.

Tables are defined in ``backend.models`` and created with ``create_all`` on
first start / new database.
"""

import os
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine

import backend.models as models

metadata = models.metadata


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


def init_db() -> None:
    """Create the data directory and all defined tables (idempotent)."""
    ensure_parent_dir(database_path())
    metadata.create_all(engine)
