# Ticket T2 — Backend complete

**Status:** done  
**Phases:** 1 (data layer), 2 (API), 9 (backend unit tests)  
**Depends on:** T1  
**Goal:** A fully working FastAPI + SQLAlchemy Core + SQLite backend with sample data, soft-delete, all API endpoints, and pytest coverage — all against a test database separate from the user's data.

## Files to create / modify

| File | Action | Contents |
|------|--------|----------|
| `backend/models.py` | create | SQLAlchemy Core table definitions: `organizations`, `contacts`, `deals`, `activities`; all with `id`, `created_at`, `updated_at`, `deleted_at` (nullable; soft-delete). `deals.value_cents` INTEGER (deal amount in cents, **not float**). `deals.position` INTEGER (per-stage card order). FKs: `contacts.organization_id → organizations.id`, `deals.organization_id → organizations.id`, `deals.contact_id → contacts.id` (nullable), `activities.contact_id → contacts.id` (nullable), `activities.deal_id → deals.id` (nullable); exactly one of `contact_id`/`deal_id` set per activity (app-level). FKs defined with `ON DELETE NO ACTION` / `ON UPDATE NO ACTION` — verify enforcement via `PRAGMA foreign_keys=ON` in Phase 1; **shout if SQLite cannot enforce this**. No `ON DELETE CASCADE` anywhere. |
| `backend/database.py` | edit (from T1) | Wire engine to `models.py` tables; `create_all` on first start / new database; dev DB path from env with default; separate test DB path (env var / testing flag); test databases created per run and removed after execution where possible |
| `backend/seed.py` | create | Inserts fixed sample data into a new/empty database: **2 organizations**, **2 contacts each** (4 total), **3 deals for org 1** and **4 deals for org 2** (7 total), **1 activity per contact and per deal** (11 total). Counts fixed for MVP, not configurable. Called on first start / new database and by `npm run seed`. |
| `backend/api/organizations.py` | create | GET/POST list, GET/PATCH/DELETE one; DELETE is soft-delete + app-level cascade to contacts/deals/activities; DELETE returns affected linked records so frontend can confirm; error responses include a fix/next step |
| `backend/api/contacts.py` | create | GET/POST list (supports `?status=`), GET/PATCH/DELETE one; soft-delete |
| `backend/api/deals.py` | create | GET/POST list, GET/PATCH/DELETE one; stage change stores the probability provided by the frontend (prompted after drag) and writes a `Moved from X to Y` activity note attached to the deal; soft-delete |
| `backend/api/activities.py` | create | GET/POST list (optionally `?contact_id=` / `?deal_id=`), GET/PATCH/DELETE one; soft-delete |
| `backend/api/dashboard.py` | create | GET aggregates: won revenue by month (line chart), open pipeline expected revenue = sum(`value_cents` × `probability` / 100) **excluding won/lost**, funnel value by stage (bar chart), recent activity list, upcoming/overdue follow-ups |
| `backend/api/pipeline.py` | create | GET deals grouped by stage with `position` (board payload); one column per stage: New, Qualified, Proposal, Negotiation, Won, Lost |
| `backend/api/recycle_bin.py` | create | GET soft-deleted records; POST restore (organization restore restores linked contacts/deals/activities); DELETE purge (hard-remove) |
| `backend/tests/` | create | pytest unit tests against the **test database only**: soft-delete (rows keep `deleted_at`, hidden from normal queries, restore sets `deleted_at = NULL`, purge hard-removes); cascade (soft-deleting an org soft-deletes its contacts/deals/activities; no hard deletes); probability handling (probability stored as provided on stage change, kept until next stage change); pipeline position reindexing; dashboard aggregates (open pipeline excludes won/lost); seed data fixed counts |
| `backend/main.py` | edit (from T1) | Mount all API routers |

## Acceptance criteria
- SQLite `PRAGMA foreign_keys=ON` verified; FKs use `ON DELETE NO ACTION` / `ON UPDATE NO ACTION`; shout if not enforceable
- All deletes are soft (`deleted_at` set); no hard deletes except explicit purge
- Soft-delete cascade: deleting an organization explicitly soft-deletes its contacts, deals, and their activities in application code
- Sample data inserted on first start / new database; counts: 2 orgs, 4 contacts, 7 deals, 11 activities
- `deals.value_cents` is INTEGER cents; never float
- `npm test` backend suite passes against test database; test database removed after run where possible

## How to verify
- `uv run pytest backend/tests/` — all backend tests pass
- Start backend against a fresh test DB; confirm seed data counts
- Hit each endpoint; confirm soft-delete behavior and cascade
