"""Placeholder backend unit suite (T1). Real tests arrive in T2."""

import backend.database as db


def test_runs_against_test_database():
    assert db.is_testing()


def test_dev_and_test_database_paths_are_separate():
    assert db.dev_database_path() != db.test_database_path()
