"""Pytest configuration for the backend test suite.

Runs against the test SQLite database, never the user's data file. A unique
test database file is created per test session and removed after execution.
The test environment variable and test database path are set here, before
``backend.database`` is imported, so the SQLAlchemy engine uses the test path.
"""

import os
import uuid

os.environ["ACCOUNTABLE_ENV"] = "test"
os.environ["ACCOUNTABLE_TEST_DB_PATH"] = f"data/test-accountable-{uuid.uuid4().hex}.db"

import pytest  # noqa: E402  (must be imported after env vars are set)
from fastapi.testclient import TestClient  # noqa: E402

from backend.database import engine, init_db  # noqa: E402
from backend import models  # noqa: E402
from backend.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Create all tables once per session; remove the test DB file afterwards."""
    init_db()
    yield
    engine.dispose()
    test_path = os.environ["ACCOUNTABLE_TEST_DB_PATH"]
    try:
        os.remove(test_path)
    except OSError:
        pass


@pytest.fixture(autouse=True)
def clean_tables():
    """Hard-delete every row before each test for test isolation."""
    with engine.begin() as conn:
        for table in models.DELETE_ORDER:
            conn.execute(table.delete())
    yield


@pytest.fixture
def client():
    """FastAPI test client against the test database (seed skipped in test mode)."""
    with TestClient(app) as client:
        yield client
