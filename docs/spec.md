# Spec: Accountable MVP (local sales CRM)

The whole product, as it stands today: the problem Accountable solves, what it must do, and how it is built. Read this first, before any change.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

## Concerns

Raise these before implementation starts:

- **Exact sample-data counts are not fixed here.** The seed script and any assertions in tests should treat them as configurable, not hard-coded.
- **Offline fonts.** "No internet" means local-only, but the brand loads Instrument Sans / Instrument Serif / JetBrains Mono from Google Fonts. The app must degrade gracefully offline (system font stack fallback, or preloaded/cached fonts) so it never looks broken without a connection.
- **Soft-delete cascade is app-level logic, not DB logic.** The backend uses SQLAlchemy Core + SQLite. SQLite does not enforce foreign keys by default, and `ON DELETE CASCADE` would hard-delete linked rows — which violates the soft-delete rule. No actual DB deletes must be executed, use always soft-deletion. Soft-deleting an organization must explicitly soft-delete its contacts, deals, and their activities in application code.
- **Pipeline card order must be persisted.** A card dropped anywhere in a column — including back into its own column — must stay put after a refresh. Deals need a per-stage `position` (ordering) column, and drag-and-drop must reindex on every drop.
- **Probability semantics.** Moving a deal to a stage resets its probability to that stage's default; a manually set probability is kept until the stage changes. The UI must not overwrite a manual probability on every render.
- **Open pipeline vs. won/lost totals.** Won (100%) and Lost (0%) are board columns, but "open pipeline / expected revenue" on the dashboard should exclude won and lost deals, while won revenue is tracked separately month by month. Define precisely in the dashboard component.
- **No user attribution.** Single-user MVP, no sign-in, so there is no "who did what" audit trail. Stage-change timeline entries ("Moved from Proposal to Negotiation") are system-generated, not attributed to a user.
- **Tests use their own database.** `npm test` must never touch the user's data file; the backend needs a test database path (env var or testing flag) separate from the dev/sample-data database.
- **Chrome-only e2e.** Playwright runs against Google Chrome, which is the
  documented browser for the MVP and what the app is built and tested against.
  The bundled `e2e/playwright.config.ts` targets Chromium (Chrome-compatible)
  so `npm test` can run in environments where Google Chrome itself is not
  installed (for example this Alpine/musl development environment). The
  behaviour under Chromium is the Chrome-compatible behaviour intended for the
  MVP; `npm test` starts the app itself and requires nothing else running.
- **Cross-platform dev command.** `npm run dev` starts backend + frontend together on Mac, Linux, and Windows with no auto browser launch — the user opens Chrome themselves.

---

## 1. Requirements

### 1.1 Functional

#### Dashboard (landing page)
- Deals won and revenue won, month by month (line chart).
- Open pipeline and its expected revenue: each open deal's value × its probability of close.
- Sales funnel: value reaching each stage (bar chart per stage).
- Pipeline visual (board summary).
- Recent activity list.
- Follow-ups: upcoming and overdue, shown as tasks until marked done.
- All figures recompute when a deal is marked won/lost or a follow-up is added/done.

#### Organizations
- Table: search box, sortable column headings, add button, edit and delete per row.
- Open an organization to see its contacts and deals.
- Deleting an organization soft-deletes its contacts, deals, and activities too, with a confirmation that says what will happen.

#### Contacts
- Table: search, sort, add, edit, delete per row.
- Filter by status: lead, qualified, customer (a lead is a contact with status "lead"; no separate leads list).
- Open a contact to see their organization and a timeline of everything that has happened with them, newest first.
- Log an activity (note / call / email) with an optional follow-up date.

#### Deals
- Table: search, sort, add, edit, delete per row.
- Fields: name, organization, main contact, stage, value (US dollars), probability of close, expected or actual close date.
- A deal still open after its expected close date stands out, in the table and on its pipeline card.
- Open a deal to see its details and its timeline.

#### Pipeline board
- One column per stage: New, Qualified, Proposal, Negotiation, Won, Lost.
- Deals as cards; drag a card to another column to change its stage, or within a column to change its place; a card dropped anywhere in a column stays there after refresh.
- A new deal can be added straight into a column, starting at that stage. The form's main-contact dropdown lists the contacts of the chosen organization (contacts are loaded from the API; new contacts are created on the contacts list).
- Board total value and expected revenue shown; each column shows its own; figures update immediately when a card moves.
- Changing stage updates the deal's probability to the stage default, adds a timeline entry ("Moved from X to Y"), and that entry appears in the deal timeline and dashboard recent activity.

#### Activities & follow-ups
- Log from any contact or deal: type (note, call, email), description, when it happened, optional follow-up date, done flag.
- Activities editable and deletable.
- Timeline per contact and per deal, newest first, including stage-change entries.
- Follow-ups show on the dashboard as upcoming or overdue until marked done.

#### Delete & recycle bin
- Deleting asks first and says what will happen to linked records.
- Deletes are soft (records keep `deleted_at`, are hidden from normal views).
- Recycle bin: view soft-deleted organizations, contacts and deals, restore them, and (optionally) purge. Activities do not appear in the recycle bin; they are soft-deleted and restored together with their contact or deal, never individually.
- Restoring an organization restores its linked contacts, deals and activities. Restoring a contact or deal restores its activities too. A contact or deal can only be restored when its organization is active (not soft-deleted); otherwise the restore is refused with a 409.
- Purge mirrors delete: purging an organization also hard-removes its contacts, deals and their activities; purging a deal also hard-removes its activities; purging a contact nulls the contact references on deals and activities (the records themselves survive). Purge is a plain delete cascade with no 409 guards — it only operates on soft-deleted records.
- Deleting a contact is refused while an active deal lists it as its main contact: only orphan contacts may be sent to the recycle bin.

#### Sample data
- App starts with realistic sample data so every screen looks alive: organizations across several industries, contacts at every status, deals at every stage including won/lost over past months, deals expected soon, and a few running late; activities with follow-ups due soon and overdue.
- `npm run seed` resets the database to the sample data.

#### Commands (root `package.json`, npm workspaces)
- `npm run dev` — starts backend + frontend together; user opens the browser themselves.
- `npm test` — Vitest (frontend), pytest (backend), Playwright e2e in Chrome; app started by the tests; uses its own database.
- `npm run seed` — resets the database to sample data.

### 1.2 Non-functional

| Area | Requirement |
|---|---|
| Tech stack | Node 26 / TypeScript + React + Vite (`frontend/`); Python 3.12 + uv + FastAPI + SQLAlchemy Core + SQLite (`backend/`); Playwright e2e in `e2e/`; `pyproject.toml` + `uv.lock` at repo root. |
| Platform | One documented command works on Mac, Linux, Windows. No internet needed to use. |
| Browser | Google Chrome on desktop only for MVP. No auto browser launch. |
| Persistence | Every change survives refresh and restart (SQLite file). |
| Data safety | Tests use their own database; never changes user data. |
| Currency | US dollars only; always shown with currency; `Intl.NumberFormat` for numbers/currency. |
| Dates | `Intl.DateTimeFormat`; no hardcoded date formats. |
| Accessibility | Icon buttons need `aria-label`; form controls need labels; `<button>` for actions, `<a>` for navigation; focus-visible rings; `aria-live="polite"` for async updates; semantic HTML; hierarchical headings; skip link; empty states handled. See section 2.7. |
| Brand | Fonts: Instrument Sans (headings/body), Instrument Serif (accent), JetBrains Mono (code/numbers/identifiers), loaded from Google Fonts with fallback when offline. Colors per brand (section 2.6). Light mode is the default; a toggle remembers the user's choice (light or dark). Plain business English tone, no jargon, no exclamation marks. |
| Out of scope | Sign-in / multiple users / phone layout / AI / email/calendar/phone integrations / other currencies / reports beyond dashboard / tags / custom fields / changing pipeline stages / import / export. |

---

## 2. Design

### 2.1 Architecture overview

Monorepo with three workspaces:

- `backend/` — FastAPI application serving a JSON API. Data lives in a single local SQLite file via SQLAlchemy Core (no raw SQL). On first start / new database, it inserts the sample data. Exposes REST endpoints for organizations, contacts, deals, activities, dashboard aggregates, pipeline board, and recycle bin.
- `frontend/` — Vite + React + TypeScript SPA. Consumes the backend JSON API (relative `/api` calls, same-origin). Pages: Dashboard, Organizations, Contacts, Deals, Pipeline, record detail pages, recycle bin. Charts via a mature charting library; drag-and-drop via a mature DnD library; data tables via a mature table library (do not hand-roll).
- `e2e/` — Playwright Test against installed Chrome. Starts backend + frontend itself, uses a test database.

Root `package.json` wires `npm run dev`, `npm test`, `npm run seed` with `frontend/` as an npm workspace, identical on Mac/Linux/Windows.

Communication: frontend → backend JSON over HTTP. Backend → SQLite file on disk. No message bus, no auth, no websockets for MVP.

### 2.2 Data model

All tables: `id` (primary key), `created_at`, `updated_at`, `deleted_at` (nullable; soft-delete). Normal queries filter `deleted_at IS NULL`.

**organizations**
- `name` text, `website` text, `industry` text, `notes` text

**contacts**
- `organization_id` FK → organizations
- `name` text, `email` text, `phone` text, `job_title` text
- `status` text (`lead` \| `qualified` \| `customer`)

**deals**
- `organization_id` FK → organizations
- `contact_id` FK → contacts (nullable; main contact)
- `name` text, `stage` text (`new` \| `qualified` \| `proposal` \| `negotiation` \| `won` \| `lost`)
- `value_cents` integer indicating the deal value in USD cents.
- `probability` integer (0–100; manual override allowed)
- `expected_close_date` date, `actual_close_date` date (nullable)
- `position` integer (1-based card order within its stage column; a dense 1..N sequence per stage — the backend reindexes the affected column(s) whenever a PATCH changes `stage` or `position`, so the board's order survives refresh)

**activities**
- `contact_id` FK → contacts (nullable), `deal_id` FK → deals (nullable); exactly one of the two is set (application-level constraint)
- `type` text (`note` \| `call` \| `email`)
- `description` text, `happened_at` timestamp
- `follow_up_date` date (nullable), `done` boolean (default false)

**Stage-change log:** no separate table required; stage changes are recorded as activities of type `note` with description `Moved from <from> to <to>`, attached to the deal, and surfaced in the deal timeline and dashboard recent activity.

**Recycle bin:** soft-deleted organizations, contacts and deals appear in the bin; activities do not (they are restored with their contact or deal). Restore sets `deleted_at = NULL` (with linked records for an organization restore, and with linked activities for a contact or deal restore). A contact or deal can only be restored when its organization is active. Purge hard-removes, mirroring delete (see "Delete & recycle bin" above).

### 2.3 Stage probabilities

Defaults (applied when a deal enters a stage):

| Stage | Probability |
|---|---|
| New | 10% |
| Qualified | 25% |
| Proposal | 50% |
| Negotiation | 75% |
| Won | 100% |
| Lost | 0% |

- On stage change: `probability` = stage default.
- Manual probability edit: stored as-is and kept until the next stage change.
- Expected revenue per deal = `value × probability / 100`.

### 2.4 Backend API

Endpoints (all JSON; list endpoints support `?search=`, `?sort=`, `?status=` where applicable):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/organizations` | List organizations |
| POST | `/api/organizations` | Create |
| GET | `/api/organizations/{id}` | Get one |
| PATCH | `/api/organizations/{id}` | Update |
| DELETE | `/api/organizations/{id}` | Soft-delete + cascade to contacts/deals/activities |
| GET | `/api/contacts` | List (supports `?status=`) |
| POST | `/api/contacts` | Create |
| GET/PATCH/DELETE | `/api/contacts/{id}` | CRUD (soft-delete) |
| GET | `/api/deals` | List |
| POST | `/api/deals` | Create |
| GET/PATCH/DELETE | `/api/deals/{id}` | CRUD (soft-delete) |
| GET | `/api/activities` | List (optionally `?contact_id=` / `?deal_id=`) |
| POST | `/api/activities` | Create |
| GET/PATCH/DELETE | `/api/activities/{id}` | CRUD (soft-delete) |
| GET | `/api/dashboard` | Aggregates: won revenue by month, open pipeline expected revenue, funnel by stage, recent activity, upcoming/overdue follow-ups |
| GET | `/api/pipeline` | Deals grouped by stage with positions (board payload) |
| GET | `/api/recycle-bin` | Soft-deleted records |
| POST | `/api/recycle-bin/{type}/{id}/restore` | Restore |
| DELETE | `/api/recycle-bin/{type}/{id}/purge` | Hard-delete |

Error responses include a fix/next step, not just the problem. Deletion endpoints return what linked records will be affected so the frontend can confirm. A PATCH on `/api/deals/{id}` that changes `stage` or `position` reindexes the affected stage column(s) in one transaction (positions stay a dense 1..N per stage; the moved deal lands at its 1-based slot and the source column's gap is closed), so the pipeline board's order survives refresh. A created deal without an explicit position joins the end of its stage column.

### 2.5 Frontend

**Pages:**
- `/` Dashboard
- `/organizations` (+ `/organizations/:id`)
- `/contacts` (+ `/contacts/:id`)
- `/deals` (+ `/deals/:id`)
- `/pipeline`
- `/recycle-bin`

**Shared:** search box on every table, sortable headings, add button, edit/delete row actions, delete confirmation dialog stating linked-record impact.

**Charts:** line chart (won revenue by month), bar chart (open pipeline expected revenue and/or funnel by stage), pipeline visual. At least a line chart, a bar chart, and a pipeline visual on the dashboard.

**Drag-and-drop:** cards draggable between and within columns; drop index persisted as `position`; reindex on every drop; visual feedback on hover/drag; keyboard alternative for reordering (tap/click fallback since DnD is essential to the board).

**State:** filters, sort, expanded panels reflected in URL query params. Optimistic UI where appropriate; loading and error states; empty states that don't render broken UI.

**Formatting:** money with currency via `Intl.NumberFormat`; dates via `Intl.DateTimeFormat`; numerals for counts; tabular numbers for number columns; curly quotes and `…` ellipsis per brand/typography rules.

### 2.6 UI & brand

**Fonts (Google Fonts; offline fallback to system stack):**
- Headings & body: Instrument Sans
- Accent (tagline/quote): Instrument Serif
- Code, numbers, identifiers: JetBrains Mono

Load with `<link rel="preconnect">` to Google Fonts and `<link rel="preload as="font">` with `font-display: swap` for critical fonts.

**Colors (light mode, the default):**
- Page background: `#F0F4F5`; panels/cards: white; ink: Midnight `#073B4C`
- Primary: Sea Green `#06D6A0` (Midnight text on it)
- Secondary: Marigold `#FFC145` (Midnight text on it)
- Tertiary: Coral `#F78C6B` (Midnight text on it)
- Information: Cerulean `#118AB2` (white text)
- Highlight/alert: Raspberry `#EF476F` (white text)
- Use Sea Green / Marigold / Coral for three side-by-side items; Cerulean fourth, Raspberry fifth.
- Sea Green and Marigold are too bright for small text, so they are darkened for headings and body copy on light backgrounds.

**Colors (dark mode, user-selectable via the header toggle, remembered in localStorage):**
- Page background: `#04232E`; panels/cards: near-black `#0A1620` (brand: black panels and cards, separated from the page background); ink: Sea Mist `#CDD8DB`
- Brand primaries keep their hue; their text variants are lightened so they read on dark surfaces (Sea Green, Marigold, Coral, Cerulean, Raspberry).
- Muted `#8FA3AB`; lines `#2A414C`; charts, dialogs and messages follow the mode through CSS tokens.
- Text in dark mode meets the same contrast rules as light mode.

**Avoid:** borders on one edge of panels, single-line top page borders, over-used gradients.

**Tone/copy:** Plain business English, short labels, no jargon, no exclamation marks, money always with currency, Title Case headings/buttons, numerals for counts, second person, specific button labels ("Save organization", not "Continue"), error messages include the fix, brand names wrapped `translate="no"`.

**Chosen mockup:** `docs/mockups/mockup-2-color.html` (screenshot saved beside it as `mockup-2-color.png`). Chosen for its color-led metric cards — one brand color per key figure (Sea Green open pipeline, Marigold expected revenue, Coral won this month, Cerulean follow-ups due, Raspberry deals running late) — which makes the headline numbers scannable at a glance. The layout keeps the dashboard first, with the line chart (revenue won by month) and bar chart (funnel value by stage) side by side, a compact pipeline-at-a-glance visual, and the recent activity / follow-ups lists below. The pipeline board below it uses one column per stage with deal cards showing value, probability, and a late flag, plus board and column totals. Fonts, colors, surfaces, and tone follow the brand (Instrument Sans body/headings, Instrument Serif accent, JetBrains Mono numbers, both light and dark modes, `#F0F4F5` / `#04232E` background, white / near-black rounded cards, no single-edge panel borders).

### 2.7 Accessibility checklist (applied during implementation; reviewed against web-design-guidelines)

- Icon-only buttons: `aria-label`. Decorative icons: `aria-hidden="true"`.
- Form controls: `<label>` or `aria-label`; labels clickable; correct `type`/`inputmode`; `autocomplete` and meaningful `name`; no paste blocking; `spellCheck={false}` on emails.
- Actions use `<button>`; navigation uses `<a>`; no `<div onClick>`.
- Images: `alt` (or `alt=""` decorative), explicit `width`/`height`, `loading="lazy"` below fold.
- Async updates (toasts, validation): `aria-live="polite"`.
- Semantic HTML first; headings `<h1>`–`<h6>` hierarchical; skip link to main content; `scroll-margin-top` on heading anchors.
- Focus: visible `focus-visible` rings, never `outline-none` without replacement; `:focus-within` for compound controls; sticky overlays must not cover focused element.
- Destructive actions: confirmation dialog, never immediate.
- Animations: honor `prefers-reduced-motion`; animate `transform`/`opacity` only; no `transition: all`.
- Text containers: truncate / line-clamp / break-words; flex children `min-w-0`; empty states handled.
- URL reflects state (filters, sort, tabs); deep-link stateful UI.
- `touch-action: manipulation`; `overscroll-behavior: contain` in modals.
- `color-scheme` follows the mode (`light` default, `dark` when chosen); `<meta name="theme-color">` matches the current background; the theme toggle is an icon-only button with an `aria-label`.
- Dates/numbers via `Intl.*`; no hardcoded formats.

### 2.8 Testing

- Frontend unit tests: Vitest, including components, charts, and DnD behavior.
- Backend unit tests: pytest against the test database (soft-delete cascade, probability defaults, pipeline ordering).
- E2E: Playwright Test in Chrome covering every requirement in this spec — start with `npm run dev`, land on dashboard, full CRUD on all four record types, contact status filter, pipeline drag between/within columns, dashboard figures updating, follow-ups upcoming/overdue, recycle bin restore, seed reset, no console errors.
- `npm test` runs all three suites and fails if any fail. Tests use their own database.

### 2.9 Future (not MVP)

Sign-in, multiple users, audit trail, phone layout, AI, integrations, other currencies, advanced reports, tags/custom fields, editable pipeline stages, import/export, multi-user deployment (later: Supabase + Render).

---

Acceptance: both walk through every section and action in a real Chrome browser, end to end, with no console errors, before the MVP is called done.
