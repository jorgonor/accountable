# Backend API

Part of the Accountable spec. The index is in `docs/spec.md`.

Endpoints (all JSON; authentication required via Supabase JWT, or test auth in test mode only — outside test mode an unconfigured Supabase refuses startup and every request with 401; list endpoints support `?search=`, `?sort=`, `?status=` where applicable):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/organizations` | List organizations (supports `?search=`) |
| POST | `/api/organizations` | Create (records user attribution) |
| GET | `/api/organizations/{id}` | Get one |
| PATCH | `/api/organizations/{id}` | Update (records user attribution) |
| DELETE | `/api/organizations/{id}` | Soft-delete + cascade to contacts/deals/activities |
| GET | `/api/contacts` | List (supports `?status=`, `?search=`) |
| POST | `/api/contacts` | Create (records user attribution) |
| GET/PATCH/DELETE | `/api/contacts/{id}` | CRUD (soft-delete, attribution) |
| GET | `/api/deals` | List (supports `?search=`) |
| POST | `/api/deals` | Create (records user attribution) |
| GET/PATCH/DELETE | `/api/deals/{id}` | CRUD (soft-delete, attribution) |
| GET | `/api/activities` | List (optionally `?contact_id=` / `?deal_id=` / `?search=`) |
| POST | `/api/activities` | Create (records user attribution) |
| GET/PATCH/DELETE | `/api/activities/{id}` | CRUD (soft-delete, attribution) |
| GET | `/api/search` | Global search across organizations, contacts, and deals (`?q=`) |
| GET | `/api/dashboard` | Aggregates: won revenue by month, open pipeline expected revenue, funnel by stage, recent activity, upcoming/overdue follow-ups |
| GET | `/api/pipeline` | Deals grouped by stage with positions (board payload) |
| GET | `/api/recycle-bin` | Soft-deleted records |
| POST | `/api/recycle-bin/{type}/{id}/restore` | Restore |
| DELETE | `/api/recycle-bin/{type}/{id}/purge` | Hard-delete |

Error responses include a fix/next step, not just the problem. Deletion endpoints return what linked records will be affected so the frontend can confirm. A PATCH on `/api/deals/{id}` that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (positions stay a dense 1..N per stage; the moved deal lands at its 1-based slot and the source column's gap is closed), so the pipeline board's order survives refresh. A created deal without an explicit position joins the end of its stage column.
