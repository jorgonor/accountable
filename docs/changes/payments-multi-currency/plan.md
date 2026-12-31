# Plan: Payment methods and multi-currency

Implementation plan for `docs/changes/payments-multi-currency/intent.md`, against `docs/spec.md` and the area files it touches (`organizations`, `deals`, `dashboard`, `pipeline`, `exchange-rates`, `audit-log`, `contacts`, `recycle-bin`, `data-model`, `api`, `frontend`, `testing`, `sample-data`). All three strands ship together: multi-currency deals with conversion, organization bank/address fields, and the shared audit log. No new roles or permissions.

## Files that change

### Backend — schema, migration, seed, dependencies

- `backend/models.py` — `business_address` and `bank_details` on organizations; `currency` on deals; new `organization_currencies` (composite PK `(organization_id, currency)`, no soft-delete), `exchange_rates` (`EUR`/`CHF`/`GBP` only, `rate` numeric(12, 8); USD is implicit 1 and never stored), and `audit_log` (append-only: no `updated_at`/`deleted_at`) tables. Add the new tables to `ALL_TABLES`, `DELETE_ORDER` and `TABLES_BY_NAME` where applicable.
- `backend/database.py` — extend the existing `init_db` mechanism (the `migrate_attribution_columns` pattern): `create_all` for new tables, idempotent column additions for existing organizations/deals, and backfills — every existing organization gains a USD row in `organization_currencies`, every existing deal gains `currency = USD`. Works on SQLite (tests) and Postgres (production) from `init_db` on start.
- `backend/seed.py` — seed organizations get the default USD allowed currency; sample deals stay USD (no sample rates are seeded); seed reset also clears `organization_currencies`, `exchange_rates` and `audit_log`. Sample-data counts stay configurable via `seed.toml`.
- `pyproject.toml` / `uv.lock` — promote `httpx` from the dev group to runtime dependencies: the backend makes the outbound provider call in production, not only in tests.

### Backend — new modules

- `backend/api/currencies.py` (new) — the single source for the fixed set `USD, EUR, CHF, GBP`; the current rate map (USD always 1); `Decimal` conversion (`amount / rate[deal] × rate[display]`, `ROUND_HALF_UP`); rate/allowed-currency validation helpers shared by deals, dashboard and pipeline.
- `backend/api/audit.py` (new) — the audit writer and serializer: per-field diffing (`add` skips empty/omitted fields on create, `edit` per changed field, soft-delete `remove`, restore `add`), stable text form per field, bank masking on serialization (stored in full, masked in normal payloads), and the purge cascade helper. Writes happen in the same transaction as the mutation; refused requests write nothing.
- `backend/api/exchange_rates.py` (new) — `GET /api/exchange-rates`, `PUT /api/exchange-rates/{currency}` (positive only, USD not editable, no DELETE), `POST /api/exchange-rates/preview-import`, `POST /api/exchange-rates/import`. The provider call (`GET https://open.er-api.com/v6/latest/USD`, no key) sits behind one injectable function with a timeout so tests mock it and never touch the network; the response is validated (`result: success`, present positive EUR/CHF/GBP) before anything is previewed or stored. Confirmed saves/imports write one `exchange_rate` audit entry per currency through `audit.py`.
- `backend/api/audit_log.py` (new) — read-only `GET /api/audit-log` (`?entity_type=&entity_ref=`, newest first; `?entity_type=exchange_rate` with `?page=&per_page=` for the rates history) and `GET /api/audit-log/{id}/bank-details` (bank entries only, full previous/new values). No mutation endpoints.

### Backend — existing routers

- `backend/api/organizations.py` — `business_address`/`bank_details` fields; `currencies` on every organization payload (through one shared serializer so list, detail, search, recycle-bin and delete-confirm payloads all mask bank details identically); currency multi-select semantics (at least one currency, USD auto-assigned on create but removable afterwards); unlink refused with 409 while any deal for the organization in that currency exists in any state **including soft-deleted** (deliberate exception to the `deleted_at IS NULL` filter); `GET /api/organizations/{id}/bank-details` authenticated reveal for the detail-page Show action and for loading the edit form.
- `backend/api/deals.py` — `currency` on payloads and `_UPDATABLE_FIELDS`; create/edit refused (422, with fix) in a currency that is not allowed for the organization or has no exchange rate, checked whenever organization or currency changes; stage-change probability overwrite stays, and audits as `stage` plus `probability` when overwritten.
- `backend/api/contacts.py` — audit wiring only (create/edit/soft-delete per field).
- `backend/api/dashboard.py` — optional `?currency=` display parameter (default USD; unrated currency refused); won revenue by month, open-pipeline expected revenue and funnel converted per deal from its own currency. Aggregate per currency first, then convert and sum unrounded values — never sum `value_cents` across currencies in SQL.
- `backend/api/pipeline.py` — same `?currency=` display parameter for board/column totals; each deal still carries its own currency and original value.
- `backend/api/recycle_bin.py` — restore writes `add` audit entries (including the organization cascade to contacts/deals); purge cascade-deletes the purged entity's audit entries in the purge transaction (organization purge includes its contacts' and deals' entries), in child-first order alongside the existing purge.
- `backend/api/search.py` — organization results go through the masking serializer above (no full bank value in search payloads).
- `backend/main.py` — register the exchange-rates and audit-log routers.

### Frontend

- `frontend/src/types.ts` — `Currency` type; `currencies`, `business_address`, masked `bank_details` on `Organization` (plus input shapes); `currency` on `Deal`/`DealInput`; `ExchangeRate`, import-preview and `AuditEntry` types.
- `frontend/src/lib/constants.ts` — the fixed currency list and labels.
- `frontend/src/lib/format.ts` — `formatCurrency(cents, currency)` via `Intl.NumberFormat` with the deal's or display currency and at most two decimal digits (replacing the hard-coded USD formatter); rate formatting for the rates page.
- `frontend/src/lib/api.ts` — client methods for exchange rates (list, manual save, preview-import, confirm import), audit log (entity trail, paginated rates history), and both bank-reveal reads; `?currency=` on dashboard/pipeline requests.
- `frontend/src/App.tsx` — `/exchange-rates` route.
- `frontend/src/components/layout/MainNavigation.tsx` — "Exchange Rates" nav link (any signed-in user).
- `frontend/src/components/forms/OrganizationForm.tsx` — labelled text areas for business address and bank details (edit form loads the bank value through the reveal call, so the normal payload never carries it); labelled currency checkbox group with client-side at-least-one refusal; server unlink refusal shown verbatim with its fix.
- `frontend/src/components/forms/DealForm.tsx` — currency dropdown limited to the intersection (organization's allowed currencies that have a rate); helper text naming the fix when the intersection is empty; value labelled with the selected currency.
- `frontend/src/pages/OrganizationsPage.tsx` — currencies, business-address (full) and bank-details (masked text only, no reveal control) columns.
- `frontend/src/pages/OrganizationDetailPage.tsx` — address in full; bank details masked with a Show action (detail page only) via the reveal call; Audit section.
- `frontend/src/pages/DealsPage.tsx`, `frontend/src/pages/DealDetailPage.tsx` — value always in the deal's original currency.
- `frontend/src/pages/ContactDetailPage.tsx` — Audit section only (no contact field changes).
- `frontend/src/components/AuditSection.tsx` (new, shared) — newest-first entries (`<button aria-expanded>` rows: who, when, action type, entity, field); expand shows `previous_value → new_value` for edits with no "Previous:"/"New:" labels; bank entries masked with a Show action per row (second authenticated call, result in an `aria-live` region); business address always in full. No edit/delete controls.
- `frontend/src/components/CurrencySelector.tsx` (new, shared) — labelled display-currency `<select>` offering only rated currencies (USD always), selection in the URL query; used by dashboard and pipeline.
- `frontend/src/pages/ExchangeRatesPage.tsx` (new) — current rates as 1 USD = X (USD fixed at 1, not editable; unset shown distinctly from 0); manual entry (positive only, inline error with fix, no delete/clear); Import Rates preview table (currency, current, fetched, change) with a labelled checkbox per currency and Confirm Import saving only the ticked currencies; fetch failure/throttle shown in an `aria-live="polite"` region with stored rates untouched; discreet "Rates By Exchange Rate API" attribution link; paginated read-only rates-history table (when, who, currency, previous, new) below the current rates.
- `frontend/src/pages/DashboardPage.tsx`, `frontend/src/pages/PipelinePage.tsx`, `frontend/src/components/pipeline/PipelineBoard.tsx`, `frontend/src/components/pipeline/PipelineColumn.tsx`, `frontend/src/components/pipeline/DealCard.tsx`, `frontend/src/components/charts/LineChart.tsx`, `BarChart.tsx`, `PipelineVisual.tsx` — display-currency selector and converted totals/figures labelled with the display currency; deal cards and single-deal values keep their original currency.
- `frontend/src/styles.css` — rates/audit/history tables, currency checkbox group, masked-bank and muted attribution styling, using the existing light/dark tokens (JetBrains Mono tabular figures for rates and money).

### Tests

- `backend/tests/test_exchange_rates.py` (new), `backend/tests/test_audit_log.py` (new); extend `test_database.py`, `test_organizations.py`, `test_deals.py`, `test_contacts.py`, `test_dashboard.py`, `test_pipeline.py`, `test_recycle_bin.py`, `test_seed.py`. `backend/tests/conftest.py` needs no change beyond `DELETE_ORDER` covering the new tables.
- `frontend/tests/` — extend `format.test.ts`, `forms.test.tsx`, `pages.test.tsx`, `dashboard.test.tsx`, `api.test.ts`, `layout.test.tsx`/`App.test.tsx`; add `frontend/tests/exchange-rates.test.tsx` for the rates page, preview and history.
- `e2e/tests/08-multi-currency-audit.spec.ts` (new); extend `02-crud.spec.ts`, `04-pipeline.spec.ts`, `05-dashboard-activities.spec.ts`, `06-recycle-bin.spec.ts` only where flows change. `e2e/helpers/app.ts` passes a test-only provider stub setting (env) to the backend under test so the preview/import e2e flow runs against a mocked provider, not the live API.

### Docs

- `docs/specs/*` and `docs/spec.md` already describe this target state (staged on this branch) — verify against the implementation and correct any drift in the same change; update `docs/STATUS.md` at the end. Mockups under `docs/mockups/payments-multi-currency/` are visual reference only.

## Order of work

Phases are ordered by dependency; each phase ends green on the suites it touches before the next starts. Tests for a phase land with that phase, not after it.

### Phase 1: Schema, migration and seed

1. Add the columns and tables in `backend/models.py`; extend `init_db` in `backend/database.py` with the idempotent migration (following `migrate_attribution_columns`) and the USD backfills.
2. Update `backend/seed.py` (USD currency rows for seeded organizations, USD deals, full-reset clearing of the new tables) and `DELETE_ORDER`.
3. Extend `backend/tests/test_database.py` and `test_seed.py`: migration on a pre-change database shape, USD backfill, idempotent re-run of `init_db`.

### Phase 2: Currency core, exchange rates and the audit writer

1. Add `backend/api/currencies.py`: fixed set, rate map, `Decimal` half-up conversion, validation helpers. Add `backend/api/audit.py`: the per-field writer/serializer from Phase 1's schema (masking on serialization, full values stored).
2. Add `backend/api/exchange_rates.py` with the injectable provider boundary; promote `httpx` to runtime deps. Manual save writes a per-currency audit entry; preview persists nothing and audits nothing; confirm writes one entry per confirmed currency; provider error/timeout/429 returns 502 with the fix and stored rates untouched.
3. Add `backend/tests/test_exchange_rates.py` and the audit-writer parts of `test_audit_log.py` (mocked provider for success, error, timeout and 429; per-currency confirm; preview writes nothing).

### Phase 3: Organizations and deals backend

1. Organizations: fields, shared masking serializer, currency rules (at least one; USD default on create; unlink blocked by any deal including soft-deleted), bank reveal read. Wire audit entries for create/edit/soft-delete, including the per-field `currencies` change.
2. Deals: `currency` end to end, both-rules validation on create and on organization/currency change, audit wiring (including stage + overwritten probability). Contacts: audit wiring only.
3. Extend `test_organizations.py`, `test_deals.py`, `test_contacts.py`: unlink blocked/unblocked after purge, USD removable once another currency remains, deal refused without allowed currency or without a rate, masking in list/detail/search payloads, reveal reads return full values to authenticated users and refuse unauthenticated/non-bank requests.

### Phase 4: Audit completion and conversion endpoints

1. `backend/api/audit_log.py`: entity trail and paginated exchange-rate history reads, bank reveal for an entry. Recycle bin: restore writes `add` entries; purge cascade-deletes audit entries (organization purge includes contacts'/deals' entries, child-first in the purge transaction).
2. Dashboard and pipeline: `?currency=` display conversion per the math above, unrated display currency refused; converted aggregates sum unrounded values.
3. Complete `test_audit_log.py`, `test_recycle_bin.py`, `test_dashboard.py`, `test_pipeline.py`: entries per field naming entity + field, none for refused requests or unapproved previews, retained across soft-delete/restore, gone after purge; conversion including round-half-up at exactly-half and just-below-half.

### Phase 5: Frontend foundation

1. Types, constants, `formatCurrency(cents, currency)`, api client methods (exchange rates, audit, reveals, `?currency=`), the `/exchange-rates` route and nav link, shared `CurrencySelector` and `AuditSection` components.
2. Extend `frontend/tests/format.test.ts`, `api.test.ts`, `layout.test.tsx`, `App.test.tsx` for the new plumbing.

### Phase 6: Frontend organizations, deals and audit display

1. Organization table/detail/form (currencies, address in full, bank masked with detail-page-only Show, edit-form reveal load, verbatim unlink refusal); deals list/detail/form (original currency, intersection dropdown with fix helper text); Audit sections on organization, contact and deal detail pages.
2. Extend `frontend/tests/forms.test.tsx` and `pages.test.tsx`: checkbox group rules, reveal flow (full value only after the second call), audit expand behaviour, masked-before-reveal payloads.

### Phase 7: Frontend exchange-rates page, dashboard and pipeline

1. `ExchangeRatesPage`: manual edit, preview → per-currency confirm, failure state, attribution link, paginated history table. Dashboard and pipeline: display-currency selector in the URL, converted totals; cards keep original currency.
2. Add `frontend/tests/exchange-rates.test.tsx`; extend `dashboard.test.tsx` and the pipeline/DnD tests.

### Phase 8: End-to-end, full checks and manual walk

1. Add `e2e/tests/08-multi-currency-audit.spec.ts` (provider stubbed via `e2e/helpers/app.ts`); adjust the existing CRUD/pipeline/dashboard/recycle-bin specs where flows changed.
2. Run `npm test` (all three suites) and `npm run check`; walk every affected flow manually in a real browser (per the intent's success criteria) with no console errors.
3. Update `docs/STATUS.md`; confirm the area spec files still match what shipped.

## Risks

1. **Migration on existing databases.** `metadata.create_all` never alters existing tables, so a pre-change SQLite or Postgres database would miss the new columns and miscount backfills. Mitigation: follow the proven `migrate_attribution_columns` pattern in `init_db` (inspect, add missing columns, backfill USD rows), idempotent on re-run, and test it against an old-shape database (Phase 1).
2. **Bank details leaking through a non-obvious payload.** The organizations router is not the only place organization dicts leave the backend: search results, recycle-bin lists and delete-confirm responses all serialize organizations. Mitigation: one shared masking serializer used by every path that returns an organization (and by the audit serializer), with tests asserting the full value appears in none of them — only in the two authenticated reveal reads.
3. **Audit gaps in cascades and stage changes.** An organization soft-delete also deletes its contacts and deals; a stage change also overwrites probability. Missing or double-counted entries are easy here. Mitigation: diff-based writer called inside each mutation's transaction (including cascade loops and the stage-change path), with tests for cascade delete/restore and for the `stage` + `probability` pair; refused requests must write nothing.
4. **Rounding placed in the wrong layer.** Python's `round()` is banker's rounding and floats misrepresent halves; converting per-deal and then rounding would also break "sum unrounded" aggregates. Mitigation: `Decimal` with `ROUND_HALF_UP` in `currencies.py`, aggregates converted from unrounded per-currency sums, frontend only formats (`maximumFractionDigits: 2`); boundary tests at exactly-half and just-below-half.
5. **Provider failure modes and confirm integrity.** The live API can throttle (429), time out or return malformed JSON; a preview can also go stale before confirmation. Mitigation: validate the payload before previewing, 502 with the fix on any failure leaving stored rates untouched, and re-validate (fixed currency set, positive rates) on confirm rather than trusting the client payload blindly. Tests mock the provider boundary — the suite must stay offline, including e2e (backend-side stub via env, since Playwright route interception cannot see backend egress).
6. **Soft-deleted deals blocking currency unlink.** The check deliberately ignores the usual `deleted_at IS NULL` filter, which is counter-intuitive for future maintainers and easy to "fix" by mistake. Mitigation: isolate it in one clearly commented query in the organizations router, covered by a dedicated test (blocked while a soft-deleted deal uses the currency, allowed after purge).
7. **Purge ordering with the audit cascade.** Audit rows reference no FK cascade (soft-delete rules forbid DB cascades), so purge must delete audit entries explicitly, child-first alongside contacts/deals/activities, or FK-abiding orderings break. Mitigation: purge helpers delete audit entries for the entity and its children inside the same transaction, before the entity rows, with a test for the organization purge.
8. **Cross-database aggregation.** Won-by-month already needed dialect-specific month expressions; currency conversion must not reintroduce SQLite-only SQL. Mitigation: group by currency (and month/stage) in SQL, do the `Decimal` conversion in Python, so SQLite and Postgres behave identically.

## Proof

Done means `npm test` passes (all three suites) and `npm run check` stays green, per `docs/specs/testing.md`. Each bullet below names the new or extended coverage; backend unit tests run against the test database and stay under a second each.

### Backend unit tests (pytest)

- `test_database.py` / `test_seed.py` — migration from a pre-change shape (new columns/tables, USD backfill for organizations and deals, USD rows for seeded organizations, idempotent `init_db` re-run, seed reset clears the new tables).
- `test_exchange_rates.py` — manual save (positive only, USD not editable, no DELETE endpoint); preview against the mocked provider returns stored-vs-fetched without persisting or auditing; provider error/timeout/429 returns 502 and leaves rates untouched; confirmed import changes only the named currencies and writes one audit entry per currency; unapproved preview writes nothing; rates cannot be removed.
- `test_organizations.py` — USD auto-assigned on create and by migration but removable once another currency remains; at-least-one-currency refusal; unlink refused (409 with fix) while any deal uses the currency in any state including soft-deleted, allowed after purge; `business_address`/`bank_details` persisted; normal list/detail/search payloads carry only the last four bank characters; reveal read returns the full value authenticated and refuses unauthenticated.
- `test_deals.py` — create/edit refused (422 with fix) for a currency not allowed for the organization or without a rate; USD never blocked by the rate rule; stage change audits `stage` and the overwritten `probability`.
- `test_contacts.py` — create/edit/soft-delete each write per-field audit entries.
- `test_audit_log.py` — one entry per changed field naming entity type/ref + field + action + previous/new text; empty fields skipped on create; retained across soft-delete and restore; cascade-deleted on purge including the organization→contacts/deals cascade; no POST/PATCH/PUT/DELETE for audit entries; bank values masked in list/detail/audit payloads and revealed only via `GET /api/audit-log/{id}/bank-details` (non-bank entries refused); business address never masked; exchange-rate history query is paginated, newest first.
- `test_dashboard.py` / `test_pipeline.py` — conversion into each display currency (default USD, unrated refused), aggregates sum unrounded converted values, round-half-up at exactly-half and just-below-half, each deal's own currency/value unchanged in pipeline payloads.
- `test_recycle_bin.py` — restore writes `add` entries; purge removes the entity's audit trail with it.

### Frontend unit tests (Vitest)

- `format.test.ts` — `formatCurrency` honours the passed currency with at most two decimal digits; rate formatting.
- `forms.test.tsx` — organization form currency checkbox group (none ticked refused client-side, server unlink refusal shown), address/bank fields, edit form loads bank value via the reveal call; deal form currency dropdown limited to allowed-and-rated currencies with the fix helper text when empty.
- `pages.test.tsx` — organizations table shows currencies, full address, masked bank (no Show control in the table); organization detail Show reveals via the second call; audit sections on organization/contact/deal details expand to `previous → new`, bank entries masked until Show.
- `exchange-rates.test.tsx` — unset vs 0, USD fixed at 1, manual-entry validation, preview table with per-currency checkboxes, confirm saves only ticked currencies, failure state leaves current rates shown, attribution link present, history table newest-first and read-only.
- `dashboard.test.tsx` / pipeline tests — selector offers only rated currencies (USD always), selection in the URL, converted totals labelled with the display currency, deal cards unchanged in original currency.
- `api.test.ts`, `layout.test.tsx`, `App.test.tsx` — new client methods and the nav link/route.

### End-to-end tests (Playwright)

- New `e2e/tests/08-multi-currency-audit.spec.ts` — set a rate manually; create a non-USD deal for an organization allowing that currency (and refusal without a rate or without allowance); switch display currency on dashboard and pipeline with original deal values unchanged on cards/lists; import preview → per-currency confirm against the mocked provider, plus a throttled-fetch error state leaving rates untouched; audit section expand on detail pages including masked bank → Show → full value, asserting the pre-reveal network payload contains no full bank value; paginated rates-history table showing who last updated each rate.
- Extended `02-crud.spec.ts`, `04-pipeline.spec.ts`, `05-dashboard-activities.spec.ts`, `06-recycle-bin.spec.ts` where flows changed (organization currencies/address/bank columns and form, recycle-bin purge removing the audit trail and unblocking currency unlink).
- Existing guarantees still hold: test-auth sign-in, no console errors (the `consoleErrors` fixture fails any test that logs one), tests run against their own database and the mocked provider only — never the live API or the user's data file.

### Manual walk

- Walk every success criterion in `docs/changes/payments-multi-currency/intent.md` through a real browser (organizations table/form, deal creation refusals, rates page import preview and history, dashboard/pipeline currency switch, audit expand/reveal on all three detail pages, recycle-bin purge cascade) with no console errors, then run `npm test` and `npm run check` one final time.
