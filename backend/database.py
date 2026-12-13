"""SQLAlchemy Core engine and SQLite database paths for Accountable.

Dev and test use separate SQLite files so that `npm test` never touches the
user's data file. The dev database path comes from an environment variable
with a sensible default; the test database path likewise, defaulting to a
distinct file.
"""

import os
from sqlalchemy import create_engine, MetaData
from sqlalchemy.engine import Engine

metadata = MetaData()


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


engine: Engine = create_engine(database_url(), connect_args={"check_same_thread": False})


def init_db() -> None:
    """Create the data directory and all defined tables.

    With no tables defined yet (T1) this only ensures the data directory
    exists. Table definitions are added in T2.
    """
    ensure_parent_dir(database_path())
    metadata.create_all(engine)
