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
| GET | `/api/dashboard` | Aggregates: won revenue by month, open pipeline expected revenue, funnel by stage, recent activity, upcoming/overdue follow-ups. Accepts `?currency=USD\|EUR\|CHF\|GBP` (default USD) and converts money aggregates into it; a currency without a rate is refused |
| GET | `/api/pipeline` | Deals grouped by stage with positions (board payload). Accepts the same `?currency=` display parameter for its totals; each deal still carries its own currency and original value |
| GET | `/api/exchange-rates` | The current global rate set for USD/EUR/CHF/GBP as 1 USD = X (USD always 1; unset currencies report no rate) |
| PUT | `/api/exchange-rates/{currency}` | Manually set one rate (EUR/CHF/GBP only; positive). Writes a per-currency audit entry. There is no DELETE |
| POST | `/api/exchange-rates/preview-import` | Backend fetches ExchangeRate-API Open Access (no key) and returns a preview: per currency, stored rate vs fetched rate. Persists nothing and writes no audit entry; on provider error/throttle/timeout returns 502 with the fix and stored rates untouched |
| POST | `/api/exchange-rates/import` | Confirms an import for the currencies named in the body, at the previewed values; writes one audit entry per imported currency. Unnamed currencies are unchanged |
| GET | `/api/audit-log` | Read-only audit entries, newest first: `?entity_type=&entity_ref=` for an entity's trail (detail pages), `?entity_type=exchange_rate` with pagination (`?page=&per_page=`) for the rates history table. Responds with the actor's email. Bank-detail values are masked to their last four characters in this payload; full values are never included. Intentionally no POST/PATCH/PUT/DELETE |
| GET | `/api/organizations/{id}/bank-details` | Reveal one organization's full bank details (authenticated read; used by the detail-page Show action and to load the edit form). The only read that returns the full bank value for an organization |
| GET | `/api/audit-log/{id}/bank-details` | Reveal one audit entry's full previous/new bank values (authenticated read; bank entries only — other entries return an error stating the fix). List/detail audit payloads stay masked |
| GET | `/api/recycle-bin` | Soft-deleted records |
| POST | `/api/recycle-bin/{type}/{id}/restore` | Restore |
| DELETE | `/api/recycle-bin/{type}/{id}/purge` | Hard-delete |

Error responses include a fix/next step, not just the problem. Deletion endpoints return what linked records will be affected so the frontend can confirm. Organization payloads carry `currencies` (allowed set) and `business_address` in full, but **never the full `bank_details`** — normal payloads carry only the masked form (last four characters visible); the full value is returned solely by the two reveal reads above, which still require authentication like every endpoint. Audit payloads apply the same masking to bank previous/new values (business-address values in audit payloads are full). Purging a record cascade-deletes its audit entries server-side in the purge transaction; no endpoint exposes that cascade as a user action on the log; deal payloads carry `currency` alongside the value. Validation: creating/editing a deal whose currency is not allowed for its organization or has no exchange rate is refused (422, naming the missing rate/permission and the fix); removing an organization's last currency, or a currency still used by any of its deals **including soft-deleted ones**, is refused (409, naming the blocking deals/currency and the fix — purge the deals or keep the currency). Every successful organization/contact/deal mutation and every confirmed exchange-rate change appends audit entries in the same transaction (see [audit-log.md](audit-log.md)); a refused request writes none. The preview-import fetch runs server-side with a timeout, is never called automatically, and is mocked in tests so the suite stays offline. A PATCH on `/api/deals/{id}` that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (positions stay a dense 1..N per stage; the moved deal lands at its 1-based slot and the source column's gap is closed), so the pipeline board's order survives refresh. A created deal without an explicit position joins the end of its stage column.
