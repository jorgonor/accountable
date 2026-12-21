# Architecture overview

Part of the Accountable spec. The index is in `docs/spec.md`.

Monorepo with three workspaces:

- `backend/` — FastAPI application serving a JSON API. Data lives in a single local SQLite file via SQLAlchemy Core (no raw SQL). On first start / new database, it inserts the sample data. Exposes REST endpoints for organizations, contacts, deals, activities, dashboard aggregates, pipeline board, and recycle bin.
- `frontend/` — Vite + React + TypeScript SPA. Consumes the backend JSON API (relative `/api` calls, same-origin). Pages: Dashboard, Organizations, Contacts, Deals, Pipeline, record detail pages, recycle bin. Charts via a mature charting library; drag-and-drop via a mature DnD library; data tables via a mature table library (do not hand-roll).
- `e2e/` — Playwright Test against installed Chrome. Starts backend + frontend itself, uses a test database.

Root `package.json` wires `npm run dev`, `npm test`, `npm run seed` with `frontend/` as an npm workspace, identical on Mac/Linux/Windows.

Communication: frontend → backend JSON over HTTP. Backend → SQLite file on disk. No message bus, no auth, no websockets for MVP.
