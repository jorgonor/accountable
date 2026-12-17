# Plan: Accountable MVP

Based on `docs/changes/mvp/intent.md`, `docs/spec.md`, `docs/TECH_STACK.md` and `docs/BRAND.md`.
No code is written by this document; it only plans what to change, in what order, what could go wrong, and how we prove it works.

---

## 1. Files that change

Everything below is new unless marked (edit). The app does not exist yet; `docs/STATUS.md` says the next step is repo scaffolding.

### Root
- `package.json` (new) — npm workspaces (`frontend/`), scripts `dev`, `test`, `seed`; identical on Mac/Linux/Windows.
- `pyproject.toml` (new, repo root) — Python project metadata and backend dependencies (FastAPI, SQLAlchemy, etc.).
- `uv.lock` (new, repo root) — pinned Python dependencies.
- `.gitignore` (edit) — ignore SQLite data files, `node_modules/`, `.venv/`, build outputs.
- `README.md` — left as-is (per `docs/TECH_STACK.md`, it is the course's own guide).

### Backend (`backend/`)
- `main.py` (new) — FastAPI app, mounts all API routers.
- `database.py` (new) — SQLAlchemy Core engine + SQLite file path; dev DB path from env with a default, separate test DB path for `npm test` (never touches the user's data file); test databases are created per run and removed after execution where possible.
- Money: SQLite has no native `DECIMAL` type (it uses type affinity only). Store deal amounts as `deals.value_cents` INTEGER (cents); never use float; always format with `Intl.NumberFormat` and currency.
- `models.py` (new) — table definitions: `organizations`, `contacts`, `deals`, `activities`; all with `id`, `created_at`, `updated_at`, `deleted_at`; `deals.value_cents` INTEGER (deal amount in cents, not float); foreign keys defined with `ON DELETE NO ACTION` / `ON UPDATE NO ACTION` (verify SQLite enforcement via `PRAGMA foreign_keys=ON` during Phase 1; shout if it cannot be done); soft-delete remains app-level, no `ON DELETE CASCADE` anywhere; `deals.position` per-stage ordering column.
- `seed.py` (new) — inserts fixed sample data: 2 organizations, 2 contacts each (4 total), 3 deals for org 1 and 4 deals for org 2 (7 total), and 1 activity per contact and per deal (11 total); used by first start and by `npm run seed`. Sample-data counts are fixed for the MVP, not configurable.
- `api/` (new directory)
  - `organizations.py` — GET/POST list, GET/PATCH/DELETE one; DELETE returns affected linked records for the confirmation message.
  - `contacts.py` — GET/POST list (`?status=`), GET/PATCH/DELETE one.
  - `deals.py` — GET/POST list, GET/PATCH/DELETE one; stage change stores the probability provided by the frontend (prompted after the drag) and writes a `Moved from X to Y` activity note; a PATCH that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (dense 1..N per stage), so the board's drop order persists across refresh; a created deal without an explicit position joins the end of its column.
  - `activities.py` — GET/POST list (`?contact_id=` / `?deal_id=`), GET/PATCH/DELETE one.
  - `dashboard.py` — GET aggregates: won revenue by month, open pipeline expected revenue (excludes won/lost), funnel value by stage, recent activity, upcoming/overdue follow-ups.
  - `pipeline.py` — GET deals grouped by stage with `position` (board payload).
  - `recycle_bin.py` — GET soft-deleted organizations, contacts and deals (activities do not appear); POST restore (organization restore cascades to linked contacts, deals and activities; contact/deal restore restores their activities; a contact or deal can only be restored when its organization is active); DELETE purge (plain child-first delete cascade, no 409 guards; activities cannot be restored or purged individually).
- `tests/` (new) — pytest unit tests: soft-delete cascade, stage-change probability defaults, pipeline position reindexing, dashboard aggregates; runs against the test database.

### Frontend (`frontend/`)
- `index.html` (new) — brand fonts preloaded/preconnected from Google Fonts with `font-display: swap`, `<meta name="theme-color">` matching `#F0F4F5`, `color-scheme: light`.
- `main.tsx` (new) — React entry.
- `App.tsx` (new) — routing: `/`, `/organizations` (+ `:id`), `/contacts` (+ `:id`), `/deals` (+ `:id`), `/pipeline`, `/recycle-bin`; skip link; layout shell.
- `lib/api.ts` (new) — same-origin `/api` JSON client; error responses include the fix/next step.
- `components/` (new) — shared table (search box, sortable headings, add button, edit/delete row actions, delete confirmation dialog stating linked-record impact), record forms, confirm dialog, charts (line, bar, pipeline visual), empty states, toasts with `aria-live="polite"`.
- `components/pipeline/` (new) — board, columns, deal cards with value/probability/late flag, board + column totals, drag-and-drop between/within columns with position reindex, add-deal-in-column, keyboard fallback for reordering; each card has a “next stage” button with a right arrow as a mouse/keyboard alternative to drag-and-drop.
- `pages/` (new) — Dashboard, Organizations list + detail, Contacts list + detail (status filter), Deals list + detail (late-deal highlight), Pipeline, Recycle Bin.
- `types.ts` (new) — shared TypeScript types matching the backend model.
- `tests/` (new) — Vitest unit tests: components, charts, DnD behavior, formatting (`Intl.NumberFormat` / `Intl.DateTimeFormat`).

### End-to-end (`e2e/`)
- `tests/` (new) — Playwright Test suites in installed Google Chrome (Chrome is a documented prerequisite); each suite starts the backend + frontend itself against the test database, so `npm test` needs nothing else running.
- `playwright.config.ts` (new) — Chrome only, desktop viewport.

---

## 2. Order of work (phases)

### Phase 0 — Scaffolding (no features yet)
Root `package.json` with workspaces and `dev` / `test` / `seed` scripts; `pyproject.toml` + `uv.lock`; backend FastAPI skeleton; frontend Vite + React + TS skeleton; Playwright e2e skeleton; dev DB vs test DB separation wired up; `npm run dev`, `npm test`, `npm run seed` all run on Mac/Linux/Windows. Nothing is user-visible yet.

### Phase 1 — Backend data layer
SQLite file via SQLAlchemy Core; the four tables with `deleted_at` soft-delete; soft-delete helpers; `seed.py` with fixed sample data (2 organizations, 4 contacts, 7 deals, 11 activities); on first start / new database, sample data is inserted. Backend unit tests for the data layer begin here.

### Phase 2 — Backend API
CRUD endpoints for organizations, contacts, deals, activities; dashboard aggregates; pipeline board payload; recycle bin (list / restore / purge); soft-delete cascade implemented in application code (deleting an organization explicitly soft-deletes its contacts, deals and activities); error responses include a fix/next step; DELETE returns linked-record impact. Backend unit tests for each endpoint and for probability handling / cascade / position reindexing. Verify SQLite `ON DELETE NO ACTION` / `ON UPDATE NO ACTION` enforcement via `PRAGMA foreign_keys=ON`; shout if it cannot be done.

### Phase 3 — Frontend core
Routing shell, API client, shared table component (search, sortable headings, add, edit, delete per row with confirmation dialog), record forms, brand fonts/colors/surfaces per `docs/BRAND.md`, offline font fallback, accessibility basics (labels, `aria-label` on icon buttons, `<button>` vs `<a>`, focus rings, `Intl` formatting). Frontend unit tests for components and formatting begin here.

### Phase 4 — Record pages
Organizations, Contacts, Deals list + detail pages; contact status filter (lead / qualified / customer); open a record to see linked records; activity log (note / call / email with optional follow-up date) from any contact or deal; timeline per contact and per deal, newest first, including `Moved from X to Y` stage-change entries; deal open-after-expected-close-date stands out in the table.

### Phase 5 — Pipeline board
One column per stage (New, Qualified, Proposal, Negotiation, Won, Lost); deal cards; drag a card between columns (stage change) or within a column (reorder); card dropped anywhere stays where dropped after refresh (`position` reindexed on every drop); add a new deal straight into a column at that stage; board total value + expected revenue, and per-column totals, updating immediately on move; dragging to another column prompts for the new probability (the chosen value is stored and kept until the next stage change); each card has a “next stage” button with a right arrow as a mouse/keyboard alternative to drag-and-drop; late deals stand out on cards. Pipeline card-order persistence: every drop is reindexed server-side — a PATCH that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (dense 1..N per stage; the source column's gap is closed), new deals join the end of their column, and restored deals rejoin at the end, so drop order survives refresh and restart. The Add-deal form's main-contact dropdown lists the chosen organization's contacts (the board loads contacts from the API). Frontend DnD unit tests here.

### Phase 6 — Dashboard (landing page)
Line chart: deals won and revenue won month by month. Bar chart: funnel value by stage (and/or open pipeline expected revenue). Pipeline visual (board summary). Recent activity list. Follow-ups shown as upcoming or overdue tasks until marked done. All figures recompute when a deal is marked won/lost or a follow-up is added/done; open pipeline excludes won and lost deals; won revenue tracked separately month by month.

### Phase 7 — Recycle bin
View soft-deleted organizations, contacts and deals; restore (organization restore restores linked contacts/deals/activities; contact/deal restore restores their activities; a contact or deal can only be restored when its organization is active); optional purge; confirmation states what will happen to linked records. Activities do not appear in the bin and cannot be restored or purged individually — they are restored with their contact or deal.

### Phase 8 — Frontend unit tests (Vitest)
Complete component, chart and DnD test coverage; run as part of `npm test`.

### Phase 9 — Backend unit tests (pytest)
Complete API and data-layer coverage; run as part of `npm test` against the test database.

### Phase 10 — End-to-end tests (Playwright, Chrome)
Every success criterion in `docs/changes/mvp/intent.md`: start with `npm run dev`, land on dashboard with sample data on every screen; full CRUD on all four record types (search, sort, edit, delete with confirmation, survives refresh and restart); contact status filter; linked records on detail pages; pipeline drag between and within columns with probability change shown in the deals list; dashboard figures updating; follow-ups upcoming/overdue; recycle bin restore; `npm run seed` reset; no console errors in Chrome.

### Phase 11 — Polish and sign-off
Brand review (fonts, colors, surfaces, tone, no exclamation marks, money always with currency), accessibility checklist from `docs/spec.md` section 2.7, empty states on every screen, `prefers-reduced-motion` honored. Two-person sign-off walkthrough is deferred: you will test manually end to end at the end.

---

## 3. Risks

| Risk | Mitigation |
|------|------------|
| Sample-data counts fixed (2 orgs, 4 contacts, 7 deals, 11 activities) | Seed script inserts the fixed counts; tests assert against these fixed numbers; no configurability needed for MVP. |
| Soft-delete cascade is app-level logic, not DB logic; SQLite `ON DELETE NO ACTION` / `ON UPDATE NO ACTION` enforcement to be verified via `PRAGMA foreign_keys=ON` | No `ON DELETE CASCADE` anywhere; all deletes set `deleted_at`; deleting an organization explicitly soft-deletes its contacts, deals and their activities in application code; tests assert linked records are soft-deleted, not gone. Shout during Phase 1 if SQLite FK enforcement cannot be done. |
| Pipeline card order lost on refresh | Fixed: every drop is reindexed server-side — a PATCH that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (dense 1..N per stage; the source column's gap is closed), new deals join the end of their column, and restored deals rejoin at the end. The board passes the drop target's index explicitly to the move (never a stale hover state). Covered by backend pytest (`test_pipeline.py`) and the e2e suite. |
| Probability semantics violated (manual probability overwritten on every render) | Dragging to another column prompts for the new probability; the chosen value is stored and kept until the next stage change; backend stores the probability provided by the frontend. |
| Dashboard "open pipeline" accidentally includes won/lost deals | Confirmed: open pipeline excludes stage `won` and `lost`; won revenue tracked separately month by month. |
| Tests touch the user's data file | Dev and test use separate SQLite database paths; test databases are created per run and removed after execution where possible; `npm test` never writes to the user's SQLite file. |
| E2E requires Google Chrome and nothing else running | Chrome is a documented prerequisite; Playwright launches the installed Chrome; e2e tests start backend + frontend themselves; nothing else needs to be running. |
| Offline use looks broken because brand fonts come from Google Fonts | `<link rel="preconnect">` + `preload` with `font-display: swap`; system font stack fallback when offline; "no internet" means local-only, not unavailability of the app. |
| Money represented as float | SQLite has no native `DECIMAL` type (type affinity only); store `deals.value_cents` INTEGER (cents); never use float; always format with `Intl.NumberFormat` and currency. |
| Hardcoded date/number formats break brand and localization rules | Not worried for MVP; defer to a later phase. |
| Drag-and-drop library lacks keyboard fallback | Each pipeline card has a “next stage” button with a right arrow as a mouse/keyboard alternative to drag-and-drop. |
| Both people don't sign off | Deferred for now; you will test manually end to end at the end. |

---

## 4. Proof

Proof is tests plus the final two-person browser walkthrough. Tests are necessary but not enough on their own.

### Unit tests — frontend (Vitest, `frontend/tests/`)
- Shared table: search filtering, sortable headings, add/edit/delete row actions, delete confirmation dialog text states linked-record impact.
- Record forms: validation, labels on form controls, `aria-label` on icon buttons, `Intl.NumberFormat` currency output, `Intl.DateTimeFormat` date output.
- Charts: line chart renders won revenue by month; bar chart renders funnel value by stage; figures recompute when underlying data changes.
- Pipeline DnD: dragging between columns changes stage and prompts for the new probability (stored until next stage change); dragging within a column changes `position`; card dropped anywhere stays after reindex; board and column totals update immediately on move; add-deal-in-column starts at that stage; “next stage” right-arrow button works as fallback.
- Brand: fonts, colors and surfaces applied per `docs/BRAND.md`; light mode only.

### Unit tests — backend (pytest, `backend/tests/`, test database only)
- Soft-delete: deleted rows keep `deleted_at`, are hidden from normal list queries; restore sets `deleted_at = NULL`; purge hard-removes.
- Cascade: soft-deleting an organization soft-deletes its contacts, deals and their activities; no hard deletes executed.
- Probability: backend stores the probability provided by the frontend after a stage change (prompted); manual probability kept until the next stage change.
- Pipeline ordering: `position` per stage; reindex on every drop; dropped card stays after refresh (simulated via API payload).
- Dashboard aggregates: open pipeline expected revenue = sum(value_cents × probability / 100) excluding won/lost; won revenue by month; funnel by stage; upcoming vs overdue follow-ups.
- Sample data: seed inserts fixed counts (2 orgs, 4 contacts, 7 deals, 11 activities); running `npm run seed` resets to sample data.

### End-to-end tests — Playwright in Chrome (`e2e/tests/`)
Each suite starts the app itself (backend + frontend) against the test database; nothing else needs to be running. Covers every success criterion in `docs/changes/mvp/intent.md`:
1. Start with `npm run dev`, land on dashboard, sample data on every screen.
2. Organizations, contacts and deals: add, search, sort, edit, delete; delete asks first; changes survive refresh and restart; `npm run seed` brings back sample data.
3. Contacts filtered by status (lead / qualified / customer); each record page shows linked records (organization ↔ contacts ↔ deals).
4. Pipeline: drag deal between columns changes stage + probability and shows both in the deals list; card dropped anywhere (including within its own column) stays after refresh; board and column totals change immediately; deal added in a column starts at that stage; late deals stand out.
5. Activity / follow-up on a contact or deal appears in its timeline newest first; stage-change entry "Moved from X to Y" appears in deal timeline and dashboard recent activity; follow-ups show on dashboard as upcoming or overdue until marked done.
6. Dashboard figures match the data and reflect a deal marked won/lost and a follow-up added/done.
7. Every screen sharp, modern, professional, brand-followed; dashboard has line chart, bar chart, pipeline visual.
8. No errors in the browser console throughout.

`npm test` runs frontend Vitest, backend pytest, and Playwright e2e, and fails if any suite fails.

### Final sign-off
Deferred: you will test manually end to end in a real Chrome browser at the end, every section and every action, each screen checked by eye, no console errors.
