"""Pytest configuration for the backend test suite.

Runs against the test SQLite database, never the user's data file. The test
environment variable and test database path are set here, before
``backend.database`` is imported, so the SQLAlchemy engine uses the test
path.
"""

import os

os.environ.setdefault("ACCOUNTABLE_ENV", "test")
os.environ.setdefault("ACCOUNTABLE_TEST_DB_PATH", "data/test-accountable.db")
