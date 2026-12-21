# Architecture overview

Part of the Accountable spec. The index is in `docs/spec.md`.

Monorepo with three workspaces:

- `backend/` — FastAPI application serving a JSON API. Data lives in Postgres on Supabase (production/dev) or a local SQLite file (tests) via SQLAlchemy Core (no raw SQL). On first start / new database, it inserts the sample data. Exposes REST endpoints for organizations, contacts, deals, activities, dashboard aggregates, pipeline board, and recycle bin, protected by Supabase Auth (or test auth in tests).
- `frontend/` — Vite + React + TypeScript SPA. Consumes the backend JSON API (relative `/api` calls, same-origin). Pages: Dashboard, Organizations, Contacts, Deals, Pipeline, record detail pages, recycle bin. Features global search, user menu under initials (theme and sign out), charts, drag-and-drop, and data tables.
- `e2e/` — Playwright Test against installed Chrome. Starts backend + frontend itself, uses a test database and test auth.

Root `package.json` wires `npm run dev`, `npm test`, `npm run seed` with `frontend/` as an npm workspace, identical on Mac/Linux/Windows.

Deployment: Deploys to Render's free plan as a single web service (`render.yaml`): FastAPI serves both the built frontend and the API, runs migrations on startup, and answers at its onrender.com address, with Supabase credentials configured in Render.

Communication: frontend → backend JSON over HTTP with Supabase Bearer token. Backend → database (Postgres or SQLite).
