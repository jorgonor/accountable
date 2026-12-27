"""Authentication: Supabase JWT verification with a test auth fallback.

Production: every request carries a Supabase access token as a Bearer token.
The token is verified — HS256 against ``SUPABASE_JWT_SECRET`` (legacy
projects) or ES256/RS256 against the project's JSON Web Key Set (current
projects, discovered at ``{SUPABASE_URL}/auth/v1/.well-known/jwks.json``) —
and the user's email is taken from the token's claims, never from the request
body. The email is find-or-created in the local ``users`` table, so the first
time a Supabase user is seen in our system records when that happened.

Tests only: when the testing flag is set (``ACCOUNTABLE_ENV=test``, as pytest
and the e2e harness set it), the test auth fallback identifies the user from
the Bearer token — a JWT-like token is decoded (unverified) for its ``email``
claim, any other token is taken as the email itself — and a request without a
token gets the default test user. Tests never touch Supabase and need no
secrets.

Fail closed outside test mode: test auth is never available merely because
Supabase is unconfigured. A non-test deployment without ``SUPABASE_URL`` (or
``SUPABASE_JWT_SECRET`` for legacy projects) refuses to start (see
``require_supabase_configured``, called from the app lifespan) and, if it is
reached anyway, every request is refused with 401 — a skipped or mistyped
setting must never turn the API into an unauthenticated one.
"""

import base64
import json
import os

import jwt
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.database import engine, is_testing
from backend import models

# The user a request without a Bearer token resolves to in test mode.
DEFAULT_TEST_USER_EMAIL = "test@accountable.local"

# Current Supabase projects sign access tokens with an asymmetric key; legacy
# projects use HS256 with the project's JWT secret. PyJWT verifies both —
# hand-rolling asymmetric signature checks is a security anti-pattern.
_SUPABASE_ALGORITHMS = ("ES256", "RS256")

# One JWKS client per discovery URL, so key rotation is picked up without
# re-fetching the set on every request (PyJWKClient caches the set itself).
_jwks_clients: dict[str, jwt.PyJWKClient] = {}


def _unauthorized(error: str, fix: str) -> HTTPException:
    return HTTPException(status_code=401, detail={"error": error, "fix": fix})


def get_current_user(request: Request) -> dict:
    """FastAPI dependency: the authenticated user for this request.

    Returns the local user row (``id``, ``email``, ``created_at``). See the
    module docstring for how the user is identified in each mode.
    """
    token = _bearer_token(request)
    if _use_test_auth():
        email = _test_auth_email(token)
    else:
        email = _supabase_auth_email(token)
    return ensure_user(email)


def ensure_user(email: str) -> dict:
    """Find or create the local user for an email; returns the user row.

    The first time a user is seen (first sign-in) a row is created whose
    ``created_at`` records that moment. Emails are normalized (trimmed and
    lowercased) so one person is always one row. A concurrent first sign-in
    for the same email is safe: the unique constraint rejects the duplicate
    insert and the row is read back afterwards.
    """
    email = email.strip().lower()
    with engine.begin() as conn:
        row = _select_user(conn, email)
        if row is not None:
            return dict(row)
    try:
        with engine.begin() as conn:
            conn.execute(models.users.insert().values(email=email))
    except IntegrityError:
        pass  # Lost the race to create the same user; the row exists now.
    with engine.connect() as conn:
        row = _select_user(conn, email)
    if row is None:
        # Unreachable in practice: the insert above created the row (or a
        # concurrent request did) moments ago.
        raise RuntimeError(f"could not resolve user {email!r}")
    return dict(row)


def _select_user(conn, email: str):
    return (
        conn.execute(select(models.users).where(models.users.c.email == email))
        .mappings()
        .first()
    )


def _use_test_auth() -> bool:
    """Test auth only in test mode — never as a fallback for missing config."""
    return is_testing()


def _supabase_configured() -> bool:
    return bool(
        (os.getenv("SUPABASE_URL") or "").strip()
        or (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
    )


def require_supabase_configured() -> None:
    """Refuse to start a non-test deployment without Supabase configured.

    Called at startup (``backend/main.py`` lifespan) so a misconfigured
    deployment fails loudly — the process exits and ``/api/health`` never
    answers — instead of serving an unauthenticated API that looks healthy.
    Test mode is exempt: it uses the test auth fallback and needs no secrets.
    """
    if is_testing() or _supabase_configured():
        return
    raise RuntimeError(
        "Supabase is not configured: set SUPABASE_URL (current projects) or "
        "SUPABASE_JWT_SECRET (legacy projects) to verify tokens, or set "
        "ACCOUNTABLE_ENV=test to run with the test auth fallback."
    )


def _bearer_token(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer":
        return None
    return token.strip() or None


def _test_auth_email(token: str | None) -> str:
    """The user email a test-mode Bearer token identifies.

    A JWT-like token is decoded (unverified — test mode never checks
    signatures) for its ``email`` claim; any other token is taken as the email
    itself; no token gets the default test user.
    """
    if not token:
        return DEFAULT_TEST_USER_EMAIL
    if token.count(".") == 2 and "@" not in token:
        email = _jwt_payload_email(token)
        if email:
            return email
        return DEFAULT_TEST_USER_EMAIL
    return token


def _jwt_payload_email(token: str) -> str | None:
    """The ``email`` claim of a JWT payload, decoded without verification.

    Test mode only: the payload is read as-is, no signature is checked.
    """
    try:
        payload_part = token.split(".")[1]
        padding = "=" * (-len(payload_part) % 4)
        payload = json.loads(base64.urlsafe_b64decode(payload_part + padding))
    except (ValueError, IndexError):
        return None
    if not isinstance(payload, dict):
        return None
    email = payload.get("email")
    return str(email) if email else None


def _supabase_auth_email(token: str | None) -> str:
    """The user email a production Bearer token identifies, or 401."""
    if not _supabase_configured():
        # Fail closed: without verification settings there is no safe way to
        # identify a user, and no request may fall back to test auth here
        # (test mode never reaches this path — see get_current_user).
        raise _unauthorized(
            "Authentication is not configured",
            "Set SUPABASE_URL or SUPABASE_JWT_SECRET on the server.",
        )
    if not token:
        raise _unauthorized("Authentication required", "Sign in to continue.")
    try:
        claims = _decode_supabase_token(token)
    except Exception:
        raise _unauthorized(
            "Invalid or expired session", "Sign in again to continue."
        ) from None
    email = claims.get("email") or claims.get("sub")
    if not email:
        raise _unauthorized("Invalid session", "Sign in again to continue.")
    return str(email)


def _decode_supabase_token(token: str) -> dict:
    """Verify a Supabase access token and return its claims.

    HS256 when ``SUPABASE_JWT_SECRET`` is set (legacy projects); otherwise the
    token's signing key is fetched from the project's JWKS endpoint
    (ES256/RS256, current projects). Expiration is always verified.
    """
    secret = (os.getenv("SUPABASE_JWT_SECRET") or "").strip()
    if secret:
        return jwt.decode(
            token, secret, algorithms=["HS256"], options={"verify_aud": False}
        )
    supabase_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    if not supabase_url:
        # Unreachable through _supabase_auth_email, which refuses unconfigured
        # deployments with a 401 first. Kept as a guard for direct calls.
        raise ValueError("Supabase is not configured")
    jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"
    signing_key = _jwks_client(jwks_url).get_signing_key_from_jwt(token)
    return jwt.decode(
        token,
        signing_key.key,
        algorithms=list(_SUPABASE_ALGORITHMS),
        options={"verify_aud": False},
    )


def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = jwt.PyJWKClient(jwks_url, cache_keys=True)
        _jwks_clients[jwks_url] = client
    return client
