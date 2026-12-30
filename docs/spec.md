# Spec: Accountable (multi-user sales CRM)

The whole product, as it stands with multi-user sign-in, global search, and deployment: the problem Accountable solves, what it must do, and how it is built. Read this first, before any change. Then read only the area files in `docs/specs/` that the current change touches, and keep the files a change affects up to date in the same change.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

Accountable is a business management system: a sales CRM sharing one instance among a small team on the web. Everyone signs in and works on the same organizations, contacts, and deals, and records show who added them and who last changed them, as described under User attribution below. Organizations carry a business address, bank account details and a set of allowed currencies (USD, EUR, CHF, GBP); deals are priced in one of their organization's currencies and always show their value in that original currency, while the dashboard and pipeline convert totals with one global set of exchange rates. A shared, read-only audit log records who changed what and when on organizations, contacts, deals and exchange rates. A search box in the top bar finds any organization, contact, or deal. A menu under your initials holds the theme (light, dark, or system) and signing out. It should feel sharp, modern and professional, and be a pleasure to use.

## Concerns

Raise these before implementation starts:

- **Exact sample-data counts are not fixed here.** The seed script and any assertions in tests should treat them as configurable, not hard-coded.
- **Offline fonts.** "No internet" means local-only for tests, but the app connects to Supabase in production and loads Instrument Sans / Instrument Serif / JetBrains Mono from Google Fonts. The app must degrade gracefully offline (system font stack fallback, or preloaded/cached fonts) so it never looks broken without a connection.
- **Soft-delete cascade is app-level logic, not DB logic.** The backend uses SQLAlchemy Core + SQLite (tests) or Postgres (production). SQLite does not enforce foreign keys by default, and `ON DELETE CASCADE` would hard-delete rows — which violates the soft-delete rule. No actual DB deletes must be executed, use always soft-deletion. Soft-deleting an organization must explicitly soft-delete its contacts, deals, and their activities in application code.
- **Pipeline card order must be persisted.** A card dropped anywhere in a column — including back into its own column — must stay put after a refresh. Deals need a per-stage `position` (ordering) column, and drag-and-drop must reindex on every drop.
- **Probability semantics.** Moving a deal to a stage resets its probability to that stage's default; a manually set probability is kept until the stage changes. The UI must not overwrite a manual probability on every render.
- **Open pipeline vs. won/lost totals.** Won (100%) and Lost (0%) are board columns, but "open pipeline / expected revenue" on the dashboard should exclude won and lost deals, while won revenue is tracked separately month by month. Define precisely in the dashboard component.
- **User attribution.** Every record (organizations, contacts, deals, activities) tracks who added it (`created_by_id`) and who last changed it (`updated_by_id`), linked to a dedicated local `users` table, and displays the responsible user's email (the `users` table stores no other name) in specific places only: tables show each row entity's creator email only; organization, contact, and deal detail pages show both the creator and last updater emails for the entity; activities — in the contact and deal timelines, dashboard Recent activity, and dashboard Follow-ups — show the creator email, plus the last updater email only when it differs from the creator ("Created by … and updated by …", collapsing to "Created by …" when they are the same person; this collapse rule applies only to activities). No attribution is shown in forms, on the pipeline board or its cards, or in other dashboard sections (metric cards, charts, Pipeline at a glance). Stage-change timeline entries are activities attributed to the user who moved the deal, shown under the activity rule.
- **Authentication & test isolation.** Production uses Supabase Auth with email and password; the browser holds only the publishable key, and the backend verifies the token on every request. E2E tests and `ui-check` sign in without anyone's real password and never touch Supabase, relying solely on SQLite and a test auth mechanism. CI needs no secrets.
- **Global search.** Search ignores case and works the same on SQLite and Postgres, matching organization names, contact names or emails, and deal names.
- **Tests use their own database.** `npm test` must never touch the user's data file; the backend needs a test database path (env var or testing flag) separate from the dev/sample-data database.
- **Chrome-only e2e.** Playwright runs against Google Chrome, which is the documented browser and what the app is built and tested against. The bundled `e2e/playwright.config.ts` targets Chromium (Chrome-compatible) so `npm test` can run in environments where Google Chrome itself is not installed.
- **Cross-platform dev command.** `npm run dev` starts backend + frontend together on Mac, Linux, and Windows with no auto browser launch — the user opens Chrome themselves.
- **Payments & multi-currency (confirmed design decisions).** (1) Audit granularity: one entry per field actually changed (empty/default fields skipped on create); every entry names the entity (type + reference) and the changed field. (2) Audit entries survive soft-delete and restore (the entity still exists and its data stays viewable), but purging a record from the recycle bin **cascade-deletes its audit entries** in the same operation — purge is complete removal. (3) Bank account details are the one masked field: normal payloads/displays show only the last four characters, and revealing the full value is a second authenticated backend API call; stored in full in the database, never in list/detail payloads. Business address is always shown in full (public-domain data). (4) Dashboard/pipeline conversion uses only the current rate set and is understood as an estimate — editing a rate restates converted history, which is acceptable because accounting truth is always the deals data in original currency. (5) Converted amounts round half-up (below 5 down, 5 and above up) and display with at most two decimal digits. (6) The exchange-rate pull is a backend outbound HTTPS call to a free no-key API, made only on a user's preview request; unit/e2e tests mock it (the suite runs offline), and any fetch failure leaves stored rates untouched — no concern. (7) The "currency still in use" unlink check includes soft-deleted deals — kept as designed, deliberately excepted from normal `deleted_at IS NULL` filtering, so a currency stays locked until its deals are purged and a later restore is always consistent.

## Areas

The detail lives in one file per area in `docs/specs/`. A change reads only the area files it touches, and keeps them up to date in the same change.

| Area | File | What it covers |
|---|---|---|
| Dashboard | [dashboard.md](specs/dashboard.md) | Landing page: won revenue, open pipeline, funnel, recent activity, follow-ups, user attribution, display-currency conversion |
| Organizations | [organizations.md](specs/organizations.md) | Organization table, detail view, delete cascade, user attribution, allowed currencies, business address, bank details |
| Contacts | [contacts.md](specs/contacts.md) | Contact table, status filter, timeline, activity logging, user attribution, audit section |
| Deals | [deals.md](specs/deals.md) | Deal fields incl. currency, stage probabilities, expected revenue, user attribution |
| Pipeline board | [pipeline.md](specs/pipeline.md) | Drag-and-drop board, card order, stage changes, converted totals (no attribution on the board; stage-change entries are attributed in timelines) |
| Exchange rates | [exchange-rates.md](specs/exchange-rates.md) | Rates page (navbar), manual edit, preview-then-import from a free no-key API, display-currency selectors, rates history table |
| Audit log | [audit-log.md](specs/audit-log.md) | Shared append-only/read-only audit for organizations, contacts, deals and exchange rates; detail-page display |
| Activities & follow-ups | [activities.md](specs/activities.md) | Activity log, timelines, follow-ups, user attribution |
| Delete & recycle bin | [recycle-bin.md](specs/recycle-bin.md) | Soft-delete, restore, purge |
| Authentication & Users | [auth.md](specs/auth.md) | Supabase Auth, local users table, attribution, sign-in screen |
| Global Search | [search.md](specs/search.md) | Top bar search across organizations, contacts, and deals |
| Sample data | [sample-data.md](specs/sample-data.md) | Seed data, `npm run seed` |
| Architecture | [architecture.md](specs/architecture.md) | Monorepo workspaces, FastAPI + SQLite/Postgres, Render deployment |
| Data model | [data-model.md](specs/data-model.md) | Tables, soft-delete, users table, attribution foreign keys |
| Backend API | [api.md](specs/api.md) | REST endpoints, authentication middleware, search parameter |
| Frontend | [frontend.md](specs/frontend.md) | Pages, charts, top bar search, user menu (theme & sign out) |
| UI & brand | [ui.md](specs/ui.md) | Fonts, colors, tone, user menu, theme toggle (light/dark/system) |
| Accessibility | [accessibility.md](specs/accessibility.md) | Accessibility checklist |
| Testing | [testing.md](specs/testing.md) | Unit and e2e suites, test auth mechanism |

## Commands (root `package.json`, npm workspaces)

- `npm run dev` — starts backend + frontend together; user opens the browser themselves.
- `npm test` — Vitest (frontend), pytest (backend), Playwright e2e in Chrome; app started by the tests; uses its own database and test auth.
- `npm run seed` — resets the database to sample data.

## Non-functional

| Area | Requirement |
|---|---|
| Tech stack | Node 26 / TypeScript + React + Vite (`frontend/`); Python 3.12 + uv + FastAPI + SQLAlchemy Core + Postgres (production/dev) or SQLite (tests); Playwright e2e in `e2e/`; `pyproject.toml` + `uv.lock` at repo root. |
| Platform | Small team shares Accountable on the web. Needs internet connection for Supabase in production; tests run offline. |
| Browser | Google Chrome on desktop only. No auto browser launch. |
| Persistence | Every change survives refresh and restart (Postgres via Supabase or SQLite file). |
| Data safety | Tests use their own database; never changes user data. |
| Currency | Fixed set USD, EUR, CHF, GBP. A deal's value is stored in minor units of its own currency and always shown in that original currency; only dashboard and pipeline totals convert, using one global current rate set (1 USD = X foreign; USD = 1). Money always shown with its currency via `Intl.NumberFormat` with the deal's or display currency code. No other currencies, no historical/effective-dated rates, no automatic rate import. |
| Dates | `Intl.DateTimeFormat`; no hardcoded date formats. |
| Accessibility | Icon buttons need `aria-label`; form controls need labels; `<button>` for actions, `<a>` for navigation; focus-visible rings; `aria-live="polite"` for async updates; semantic HTML; hierarchical headings; skip link; empty states handled. See [accessibility.md](specs/accessibility.md). |
| Brand | Fonts: Instrument Sans (headings/body), Instrument Serif (accent), JetBrains Mono (code/numbers/identifiers), loaded from Google Fonts with fallback when offline. Colors per brand ([ui.md](specs/ui.md)). Light mode is the default; theme menu supports Light, Dark, and System (following device setting). Plain business English tone, no jargon, no exclamation marks. |
| Out of scope | Roles and permissions (everyone can do everything); moving local SQLite data to Supabase (Supabase starts with sample data); signing in with Google, magic links, or password reset; phone layout / AI / email/calendar/phone integrations; currencies beyond USD/EUR/CHF/GBP; automatic or scheduled exchange-rate import; historical/effective-dated rates; structured address fields or multiple bank accounts per organization; editing or deleting audit entries; audit trail export. |

## Future (not MVP)

Roles & permissions, audit trail export, phone layout, AI, integrations, currencies beyond USD/EUR/CHF/GBP, historical exchange rates, advanced reports, tags/custom fields, editable pipeline stages, import/export.

---

Acceptance: both walk through every section and action in a real Chrome browser, end to end, with no console errors, before the MVP is called done.
