"""Deployment tests: DATABASE_URL handling and built-frontend serving.

Render runs one service: FastAPI serves the API and the built SPA, with
migrations (``init_db``) on start against Postgres via ``DATABASE_URL``.
Tests always use their own SQLite file, so these cover the URL selection
logic and the static-serving wiring without touching a real Postgres.
"""

from fastapi import FastAPI
from fastapi.testclient import TestClient

import backend.database
from backend.database import database_url
from backend.main import serve_frontend


def test_database_url_prefers_sqlite_in_test_mode(monkeypatch):
    """Even with DATABASE_URL set, tests never reach the deployment database."""
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql://user:pass@db.example.test:5432/postgres"
    )
    assert database_url().startswith("sqlite:///")


def test_database_url_uses_postgres_outside_test_mode(monkeypatch):
    monkeypatch.setattr(backend.database, "is_testing", lambda: False)
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql://user:pass@db.example.test:5432/postgres"
    )
    assert (
        database_url() == "postgresql+psycopg://user:pass@db.example.test:5432/postgres"
    )


def test_database_url_normalizes_postgres_scheme(monkeypatch):
    monkeypatch.setattr(backend.database, "is_testing", lambda: False)
    monkeypatch.setenv(
        "DATABASE_URL", "postgres://user:pass@db.example.test:5432/postgres"
    )
    assert database_url().startswith("postgresql+psycopg://")


def test_database_url_falls_back_to_dev_sqlite(monkeypatch):
    monkeypatch.setattr(backend.database, "is_testing", lambda: False)
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("ACCOUNTABLE_DB_PATH", "data/dev-test.db")
    assert database_url() == "sqlite:///data/dev-test.db"


def _client_for_dist(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    assets = dist / "assets"
    assets.mkdir(parents=True)
    (dist / "index.html").write_text("<html>built app</html>")
    (assets / "app.js").write_text("console.log('built')")
    monkeypatch.setenv("ACCOUNTABLE_FRONTEND_DIST", str(dist))
    application = FastAPI()
    serve_frontend(application)
    return TestClient(application)


def test_serves_built_frontend_and_spa_routes(tmp_path, monkeypatch):
    client = _client_for_dist(tmp_path, monkeypatch)
    assert client.get("/").text == "<html>built app</html>"
    # Deep links are client-side routes: the SPA shell answers for them.
    assert client.get("/organizations/3").text == "<html>built app</html>"
    assert client.get("/assets/app.js").text == "console.log('built')"


def test_unknown_api_path_is_404_not_spa(tmp_path, monkeypatch):
    client = _client_for_dist(tmp_path, monkeypatch)
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_no_frontend_dist_means_no_serving(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_FRONTEND_DIST", str(tmp_path / "missing"))
    application = FastAPI()
    serve_frontend(application)
    assert TestClient(application).get("/").status_code == 404
