# Architecture overview

Part of the Accountable spec. The index is in `docs/spec.md`.

Monorepo with three workspaces:

- `backend/` — FastAPI application serving a JSON API. Data lives in Postgres on Supabase (production/dev) or a local SQLite file (tests) via SQLAlchemy Core (no raw SQL). On first start / new database, it inserts the sample data. Exposes REST endpoints for organizations, contacts, deals, activities, dashboard aggregates, pipeline board, and recycle bin, protected by Supabase Auth (or test auth in tests).
- `frontend/` — Vite + React + TypeScript SPA. Consumes the backend JSON API (relative `/api` calls, same-origin). Pages: Dashboard, Organizations, Contacts, Deals, Pipeline, record detail pages, recycle bin. Features global search, user menu under initials (theme and sign out), charts, drag-and-drop, and data tables.
- `e2e/` — Playwright Test against installed Chrome. Starts backend + frontend itself, uses a test database and test auth.

Root `package.json` wires `npm run dev`, `npm test`, `npm run seed` with `frontend/` as an npm workspace, identical on Mac/Linux/Windows.

Deployment: Deploys to Render's free plan as a single web service (`render.yaml`, region `frankfurt`, Python 3.12): the build installs the backend with uv and builds the frontend (mapping `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` onto the `VITE_` names the bundle needs), the start command runs the migrations (`init_db`: schema creation plus attribution columns) and then uvicorn serving both the API and the built frontend (`frontend/dist`, SPA fallback for client routes) at its onrender.com address. `DATABASE_URL` (Supabase Postgres, via the psycopg driver) and the Supabase settings are entered in Render, never written in `render.yaml`; locally `npm start` builds and runs the app the same way. Tests always override `DATABASE_URL` with their own SQLite file. Outside test mode the service refuses to start when Supabase is not configured (`SUPABASE_URL`/`SUPABASE_JWT_SECRET` unset), so a skipped Render prompt fails the health check instead of serving an unauthenticated API; test auth exists only under `ACCOUNTABLE_ENV=test`.

Communication: frontend → backend JSON over HTTP with Supabase Bearer token. Backend → database (Postgres or SQLite).
