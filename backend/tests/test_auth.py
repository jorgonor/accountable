"""Authentication tests: test auth fallback, Supabase JWT verification, users.

Test mode (ACCOUNTABLE_ENV=test, set for the whole suite) exercises the test
auth fallback: the Bearer token is the user's email, and a request without a
token gets the default test user. The Supabase path is exercised directly with
a locally generated HS256 token and secret — no network, no Supabase.
"""

import base64
import json
import secrets
import time
from types import SimpleNamespace

import jwt as pyjwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

import backend.auth
from backend.auth import DEFAULT_TEST_USER_EMAIL, require_supabase_configured
from backend.database import engine
from backend import models
from backend.main import app

# HMAC signing secrets for the Supabase-path tests, generated at runtime
# (like the ES256 key below) so no secret-like literal sits in the source.
# token_hex(32) is 64 characters, above the 32-byte minimum PyJWT warns about
# (RFC 7518 §3.2). The foreign secret only has to differ from the real one.
_HS256_SECRET = secrets.token_hex(32)
_HS256_SECRET_FOREIGN = secrets.token_hex(32)


def _users_by_email() -> dict:
    with engine.connect() as conn:
        rows = conn.execute(models.users.select()).mappings().all()
    return {row["email"]: dict(row) for row in rows}


def _user_id(email: str) -> int:
    users = _users_by_email()
    assert email in users, f"no user {email!r}; have {sorted(users)}"
    return users[email]["id"]


def _unsigned_jwt(payload: dict) -> str:
    """A JWT-like token (three dot-separated parts) with the given payload."""

    def b64(data: bytes) -> str:
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

    header = b64(json.dumps({"alg": "none", "typ": "JWT"}).encode())
    body = b64(json.dumps(payload).encode())
    return f"{header}.{body}."


def _create_org(client, headers=None):
    return client.post("/api/organizations", json={"name": "Acme"}, headers=headers)


def test_request_without_token_gets_default_test_user(client):
    resp = _create_org(client)
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id(DEFAULT_TEST_USER_EMAIL)
    assert resp.json()["updated_by_id"] == _user_id(DEFAULT_TEST_USER_EMAIL)


def test_bearer_token_identifies_the_user(client, auth):
    resp = _create_org(client, auth("alice@example.com"))
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("alice@example.com")

    resp = _create_org(client, auth("bob@example.com"))
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("bob@example.com")
    assert _user_id("alice@example.com") != _user_id("bob@example.com")


def test_bearer_token_email_with_multiple_dots(client, auth):
    # Emails with two dots (e.g. alice.smith@accountable.local) must not be
    # mistaken for a three-part JWT.
    resp = _create_org(client, auth("alice.smith@accountable.local"))
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("alice.smith@accountable.local")


def test_bearer_token_email_is_normalized(client, auth):
    _create_org(client, auth("Alice@Example.com"))
    _create_org(client, auth("alice@example.com"))
    # One person, one row: the email is trimmed and lowercased.
    assert sorted(_users_by_email()) == ["alice@example.com"]


def test_jwt_like_token_uses_its_email_claim(client, auth):
    token = _unsigned_jwt({"email": "carol@example.com"})
    resp = _create_org(client, {"Authorization": f"Bearer {token}"})
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("carol@example.com")


def test_same_email_is_one_user_with_created_at(client, auth):
    _create_org(client, auth("dave@example.com"))
    _create_org(client, auth("dave@example.com"))
    users = _users_by_email()
    assert sorted(users) == ["dave@example.com"]
    assert users["dave@example.com"]["created_at"] is not None


def test_testing_flag_wins_over_supabase_configuration(client, auth, monkeypatch):
    # Tests never touch Supabase: with the testing flag set, the test auth
    # fallback is used even when Supabase is configured.
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "some-secret")
    resp = _create_org(client)
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id(DEFAULT_TEST_USER_EMAIL)


def _unconfigured_outside_test_mode(monkeypatch):
    """Non-test mode with no Supabase settings at all (e.g. a skipped Render
    prompt): the .env loaded at import may supply values, so remove both."""
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)


def test_unconfigured_outside_test_mode_refuses_every_request(client, monkeypatch):
    # Fail closed: no token, a bare-email Bearer, and an unsigned JWT-like
    # token are all refused — none of them may resolve to a user, and no
    # record may be created.
    _unconfigured_outside_test_mode(monkeypatch)

    assert client.get("/api/organizations").status_code == 401
    assert _create_org(client).status_code == 401
    assert (
        _create_org(client, {"Authorization": "Bearer alice@example.com"}).status_code
        == 401
    )
    unsigned = _unsigned_jwt({"email": "alice@example.com"})
    resp = _create_org(client, {"Authorization": f"Bearer {unsigned}"})
    assert resp.status_code == 401
    detail = resp.json()["detail"]
    assert "error" in detail and "fix" in detail
    assert _users_by_email() == {}


def test_unconfigured_outside_test_mode_refuses_to_start(monkeypatch):
    _unconfigured_outside_test_mode(monkeypatch)
    with pytest.raises(RuntimeError, match="Supabase is not configured"):
        require_supabase_configured()


def test_startup_fails_when_unconfigured_outside_test_mode(monkeypatch):
    # The lifespan guard runs before init_db/seed: entering the app raises
    # instead of serving, so /api/health can never mask the misconfiguration.
    _unconfigured_outside_test_mode(monkeypatch)
    with pytest.raises(RuntimeError, match="Supabase is not configured"):
        with TestClient(app, raise_server_exceptions=True):
            pass


def test_startup_guard_allows_test_mode_and_configured_supabase(monkeypatch):
    # Test mode needs no secrets (pytest/e2e set ACCOUNTABLE_ENV=test).
    monkeypatch.setenv("ACCOUNTABLE_ENV", "test")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    require_supabase_configured()

    # Configured outside test mode (either verification route) also passes.
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_URL", "https://project.test")
    require_supabase_configured()
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", _HS256_SECRET)
    require_supabase_configured()


def test_supabase_mode_requires_a_token(client, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", _HS256_SECRET)
    resp = client.get("/api/organizations")
    assert resp.status_code == 401
    detail = resp.json()["detail"]
    assert "error" in detail and "fix" in detail


def test_supabase_mode_accepts_a_valid_token(client, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", _HS256_SECRET)
    token = pyjwt.encode(
        {"email": "erin@example.com", "exp": time.time() + 3600},
        _HS256_SECRET,
        algorithm="HS256",
    )
    resp = _create_org(client, {"Authorization": f"Bearer {token}"})
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("erin@example.com")


def test_supabase_mode_rejects_an_expired_token(client, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", _HS256_SECRET)
    token = pyjwt.encode(
        {"email": "erin@example.com", "exp": time.time() - 100},
        _HS256_SECRET,
        algorithm="HS256",
    )
    resp = client.get(
        "/api/organizations", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp.status_code == 401


def test_supabase_mode_rejects_a_foreign_signature(client, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", _HS256_SECRET)
    token = pyjwt.encode(
        {"email": "erin@example.com", "exp": time.time() + 3600},
        _HS256_SECRET_FOREIGN,
        algorithm="HS256",
    )
    resp = client.get(
        "/api/organizations", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp.status_code == 401


def test_supabase_mode_verifies_es256_tokens_via_jwks(client, monkeypatch):
    # The production path for current Supabase projects: asymmetric ES256
    # signing keys, discovered through the project's JWKS endpoint. The JWKS
    # client is stubbed with the test project's public key — no network, no
    # Supabase — so the verification wiring itself is what gets exercised.
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    token = pyjwt.encode(
        {"email": "frank@example.com", "exp": time.time() + 3600},
        private_key,
        algorithm="ES256",
    )
    foreign_token = pyjwt.encode(
        {"email": "mallory@example.com", "exp": time.time() + 3600},
        ec.generate_private_key(ec.SECP256R1()),
        algorithm="ES256",
    )

    class _StubJwkClient:
        def get_signing_key_from_jwt(self, _token: str) -> SimpleNamespace:
            return SimpleNamespace(key=public_key)

    monkeypatch.setenv("ACCOUNTABLE_ENV", "")
    monkeypatch.setenv("SUPABASE_URL", "https://project.test")
    monkeypatch.setattr(
        backend.auth,
        "_jwks_clients",
        {"https://project.test/auth/v1/.well-known/jwks.json": _StubJwkClient()},
    )

    resp = _create_org(client, {"Authorization": f"Bearer {token}"})
    assert resp.status_code == 201
    assert resp.json()["created_by_id"] == _user_id("frank@example.com")

    # A token signed by a different key does not verify against the project's
    # public key.
    resp = client.get(
        "/api/organizations", headers={"Authorization": f"Bearer {foreign_token}"}
    )
    assert resp.status_code == 401
