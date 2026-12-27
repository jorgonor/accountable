# Plan: sign-in, search and a user menu

This plan outlines the implementation of multi-user authentication via Supabase Auth, user attribution across all records, global search, a user menu with theme selection (Light, Dark, System), and Render deployment.

## Files that change

To enable parallel development without file conflicts, files are grouped by distinct parts:

### Part 1: Backend Database & Authentication
- `backend/database.py` — adding `users` table and attribution columns (`created_by_id`, `updated_by_id`) to core tables.
- `backend/models.py` — defining SQLAlchemy schemas for users and attribution.
- `backend/main.py` — adding Supabase JWT verification middleware / dependency and local test auth fallback.
- `backend/seed.py` — updating seed script to attribute sample data to default seed user(s).
- `backend/api/organizations.py`, `backend/api/contacts.py`, `backend/api/deals.py`, `backend/api/activities.py`, `backend/api/recycle_bin.py`, `backend/api/pipeline.py`, `backend/api/dashboard.py` — recording and filtering by user attribution, adding global search support.
- `backend/tests/**/*.py` — updating pytest tests for attribution and test auth.

### Part 2: Frontend API & Sign-In UI
- `frontend/src/lib/api.ts` — attaching Supabase/test auth Bearer tokens to API requests and handling 401 unauthenticated states.
- `frontend/src/types.ts` — adding user and attribution types.
- `frontend/src/App.tsx` — handling sign-in state, showing sign-in screen when unauthenticated.
- `frontend/src/components/forms/*.tsx` — no change for attribution display: forms show no creator or last-updater tags.

### Part 3: Global Search
- `frontend/src/components/layout/Layout.tsx` (or search component) — top bar global search input for organizations, contacts, and deals.
- `frontend/src/lib/api.ts` — client method for global search query (`/api/search` or parameterized list queries).

### Part 4: User Menu & Theme
- `frontend/src/components/layout/Layout.tsx` — theme selector (light, dark, system) and a sign out button in the header actions area.
- `frontend/src/lib/theme.ts` — supporting Light, Dark, and System (device preference) themes.

### Part 5: Deployment & E2E Tests
- `render.yaml` — Render web service deployment configuration.
- `e2e/helpers/app.ts`, `e2e/helpers/fixtures.ts` — test auth helpers for Playwright.
- `e2e/tests/**/*.spec.ts` — updating E2E test suites for multi-user sign-in and search.

---

## Order of work

The work is organized in phases:

### Phase 1: Sign-in and the database
1. Update `backend/database.py` and `backend/models.py` to create the `users` table and add `created_by_id` and `updated_by_id` foreign keys to organizations, contacts, deals, and activities.
2. Implement Supabase JWT token verification in `backend/main.py` with a test auth fallback for offline/test environments.
3. Update `backend/seed.py` to populate initial users and attribute seeded records.
4. Update backend API routers and run pytest suite to verify database models, authentication, and attribution logic.

### Phase 2: Frontend authentication & sign-in integration
1. Update `frontend/src/lib/api.ts` to include authentication headers and handle unauthorized responses.
2. Implement the sign-in screen and session management in `frontend/src/App.tsx`.
3. Display user attribution (the user's email) in the specified places only: each table row shows its entity's creator email only (organization, contact, and deal lists, plus the contact/deal sub-tables on organization detail); each organization, contact, and deal detail page shows both the creator and last updater emails for the entity; each activity in the contact timeline, deal timeline, dashboard Recent activity, and dashboard Follow-ups shows "Created by <email>", extended with "and updated by <email>" only when the last updater differs from the creator. Show no attribution in forms, on the pipeline board or its cards, or in other dashboard sections (metric cards, charts, Pipeline at a glance).

### Phase 3: Global search
1. Implement global search support in backend API routes (`/api/search` or search query params) across organizations, contacts, and deals.
2. Add the top bar search component in `frontend/src/components/layout/Layout.tsx` with instant results navigation and case-insensitive matching.

### Phase 4: User menu & theme
1. Build the theme selector in the top bar (`frontend/src/components/layout/Layout.tsx`) with light, dark, and system options, plus a sign out button as a standalone header action. Signing out clears the session and returns the user to the sign-in screen.
2. Implement theme switching in `frontend/src/lib/theme.ts` supporting Light, Dark, and System (following device settings).

### Phase 5: Deployment & E2E tests
1. Create `render.yaml` for Render deployment (FastAPI serving frontend + API, migration on start).
2. Update Playwright E2E tests and helpers (`e2e/`) to use the test auth mechanism.
3. Run `npm test` and `npm run check` to ensure all unit and E2E suites pass successfully.

---

## Risks

1. **JWT Verification Mismatch**: Discrepancies between Supabase JWT verification in production and the local test auth mock in tests. *Mitigation:* Clear conditional environment checks (`TESTING` or test DB flag) ensuring robust local fallback.
2. **Database Migration Safety**: Schema modifications to production or test SQLite/Postgres databases. *Mitigation:* Ensure safe SQLAlchemy column additions and automated migration handling on startup.
3. **Cross-Database Search Compatibility**: SQL query syntax differences between SQLite and Postgres for case-insensitive search (`ILIKE` vs `LIKE`). *Mitigation:* Use SQLAlchemy case-insensitive filters compatible with both engines.
4. **System Theme Syncing**: Handling OS-level `prefers-color-scheme` changes dynamically while respecting user manual overrides in localStorage. *Mitigation:* Listen to media query change events when "System" is selected.

---

## Proof

The changes are validated by running:
- **Backend Unit Tests (`pytest`)**: Via `npm test` / backend test suite, verifying authentication middleware, user attribution, soft-delete cascades, and search queries.
- **Frontend Unit Tests (`vitest`)**: Via `npm test`, validating components, theme management, search interaction, and the activity attribution wording (creator only when creator and last updater are the same person; "Created by … and updated by …" when they differ).
- **End-to-End Tests (`Playwright`)**: Via `npm test`, verifying sign-in via test auth, full CRUD operations with attribution visible in the UI (table creator emails; both emails on organization, contact, and deal detail pages; the activity rule in the contact and deal timelines and in dashboard Recent activity and Follow-ups, including an activity edited by a second user; and no attribution in forms or on the pipeline board), global search, user menu (theme switching & sign out), and dashboard metrics. API `created_by_id`/`updated_by_id` checks alone do not prove this criterion.
