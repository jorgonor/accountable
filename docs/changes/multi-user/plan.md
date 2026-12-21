# Plan: sign-in, search and a user menu

Implements `docs/changes/multi-user/intent.md`. Adds Supabase Auth sign-in, user attribution via a local `users` table, global search across organizations/contacts/deals in the top bar, a user menu under initials (theme switcher including Light, Dark, System, and Sign out), and Render deployment configuration. Tests continue using SQLite and run offline without Supabase secrets.

## Decisions (from intent and discussion)

- **Auth & Users**:
  - Backend has a `users` table (`id` INTEGER PRIMARY KEY AUTOINCREMENT / SERIAL, `email` TEXT UNIQUE, `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP, `updated_at` TIMESTAMP).
  - When requests hit backend endpoints with a valid Supabase Auth Bearer token, the backend extracts the user's email from the JWT claims, finds or auto-creates the user in the local `users` table (recording `created_at` on first appearance), and associates `created_by` / `updated_by` (integer user IDs) on organizations, contacts, deals, and activities.
  - Signed-out state shows a professional Sign In screen (email & password using Supabase JS client with publishable key). Every API route returns 401 Unauthorized if unauthenticated.
  - In tests (pytest and Playwright E2E), auth is bypassed or mocked using a dedicated test middleware/fixture operating solely on SQLite, so tests never touch Supabase or require secrets.
- **Search**:
  - Search box in the top header bar searches organizations (by name), contacts (by name or email), and deals (by name).
  - Case-insensitive search using SQLAlchemy `ilike` (or `lower() LIKE lower()`) working identically on SQLite and Postgres.
- **User Menu & Theme**:
  - Menu under user initials (e.g. "AB" or email initials) in the top right.
  - Holds Theme selection (Light, Dark, System) and Sign out.
  - "System" follows the device's setting (`prefers-color-scheme`).
- **Deployment**:
  - `render.yaml` describes the service for Render's free plan (FastAPI serving built frontend and API, migrations on start, environment variables configured in Render).
- **Dependencies**:
  - No new external Python or Node dependencies unless justified (use Supabase JS client `@supabase/supabase-js` which is standard or already available / lightweight; Python uses python-jose or PyJWT / Supabase Python client if needed, or verifies JWT tokens directly).

## Files that change / are created

### Backend (`backend/`)
- `backend/app/models.py` — add `users` table schema, add `created_by` and `updated_by` foreign key columns to `organizations`, `contacts`, `deals`, and `activities`.
- `backend/app/database.py` / seed scripts — seed initial default user(s) for sample data and tests.
- `backend/app/auth.py` (new) — FastAPI dependency / middleware to verify Supabase JWT token (or bypass in test mode), lookup/create local user, and provide current user context.
- `backend/app/routers/` — update CRUD endpoints to record `created_by` on create and `updated_by` on update. Add search endpoint or support `?q=` / search parameter on global search or list endpoints.
- `backend/tests/` — update tests to work with user attribution and test auth mode.

### Frontend (`frontend/`)
- `frontend/src/lib/supabase.ts` (new) — Supabase client setup using publishable key from `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- `frontend/src/components/auth/SignInModal.tsx` or `SignInScreen.tsx` (new) — Sign-in screen shown when not authenticated.
- `frontend/src/components/layout/Layout.tsx` — add top bar search box, user menu dropdown under initials (Theme: Light / Dark / System, and Sign out).
- `frontend/src/components/layout/UserMenu.tsx` (new) — dropdown menu for initials.
- `frontend/src/components/layout/SearchBar.tsx` (new) — global search input in top bar with instant search results (organizations, contacts, deals).
- `frontend/src/api/client.ts` — attach Supabase access token (Bearer token) to API requests.

### Root & Deployment
- `render.yaml` (new) — Render service definition.
- `docs/spec.md` — update spec to reflect multi-user, sign-in, search, and user menu.

## Order of work

1. **Database schema & Seed**: Add `users` table and `created_by` / `updated_by` columns across tables. Update seed script.
2. **Backend Authentication & Search**: Implement token verification, local user mapping, test auth bypass, and case-insensitive global search.
3. **Frontend Auth & API Client**: Add Supabase client, sign-in screen, API token header injection, and test mode support.
4. **Top Bar Search & User Menu**: Add search input with results dropdown in header, and user menu under initials with Theme (Light, Dark, System) and Sign out.
5. **Render Config & Docs**: Add `render.yaml` and update `docs/spec.md`.
6. **Testing & Verification**: Run `npm run check` and ensure all unit tests, pytest suites, and Playwright E2E tests pass successfully.

## Proof

- `npm run check` passes completely (lint, type-check, formatting, pytest, Vitest, Playwright E2E) without touching Supabase or needing secrets.
- Signed-out state shows sign-in screen and blocks API routes. Signed-in state works seamlessly.
- Records show who added them.
- Search finds organizations, contacts, and deals case-insensitively.
- Theme menu supports Light, Dark, and System (following device setting), remembering preference.
- `render.yaml` correctly configured.
