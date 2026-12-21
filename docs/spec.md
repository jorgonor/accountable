# Spec: Accountable MVP (local sales CRM)

The whole product, as it stands today: the problem Accountable solves, what it must do, and how it is built. Read this first, before any change. Then read only the area files in `docs/specs/` that the current change touches, and keep the files a change affects up to date in the same change.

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

## Areas

The detail lives in one file per area in `docs/specs/`. A change reads only the area files it touches, and keeps them up to date in the same change.

| Area | File | What it covers |
|---|---|---|
| Dashboard | [dashboard.md](specs/dashboard.md) | Landing page: won revenue, open pipeline, funnel, recent activity, follow-ups |
| Organizations | [organizations.md](specs/organizations.md) | Organization table, detail view, delete cascade |
| Contacts | [contacts.md](specs/contacts.md) | Contact table, status filter, timeline, activity logging |
| Deals | [deals.md](specs/deals.md) | Deal fields, stage probabilities, expected revenue |
| Pipeline board | [pipeline.md](specs/pipeline.md) | Drag-and-drop board, card order, stage changes |
| Activities & follow-ups | [activities.md](specs/activities.md) | Activity log, timelines, follow-ups |
| Delete & recycle bin | [recycle-bin.md](specs/recycle-bin.md) | Soft-delete, restore, purge |
| Sample data | [sample-data.md](specs/sample-data.md) | Seed data, `npm run seed` |
| Architecture | [architecture.md](specs/architecture.md) | Monorepo workspaces and communication |
| Data model | [data-model.md](specs/data-model.md) | Tables, soft-delete, stage-change log, recycle bin |
| Backend API | [api.md](specs/api.md) | REST endpoints |
| Frontend | [frontend.md](specs/frontend.md) | Pages, charts, drag-and-drop, state, formatting |
| UI & brand | [ui.md](specs/ui.md) | Fonts, colors, tone, chosen mockup |
| Accessibility | [accessibility.md](specs/accessibility.md) | Accessibility checklist |
| Testing | [testing.md](specs/testing.md) | Unit and e2e suites |

## Commands (root `package.json`, npm workspaces)

- `npm run dev` — starts backend + frontend together; user opens the browser themselves.
- `npm test` — Vitest (frontend), pytest (backend), Playwright e2e in Chrome; app started by the tests; uses its own database.
- `npm run seed` — resets the database to sample data.

## Non-functional

| Area | Requirement |
|---|---|
| Tech stack | Node 26 / TypeScript + React + Vite (`frontend/`); Python 3.12 + uv + FastAPI + SQLAlchemy Core + SQLite (`backend/`); Playwright e2e in `e2e/`; `pyproject.toml` + `uv.lock` at repo root. |
| Platform | One documented command works on Mac, Linux, Windows. No internet needed to use. |
| Browser | Google Chrome on desktop only for MVP. No auto browser launch. |
| Persistence | Every change survives refresh and restart (SQLite file). |
| Data safety | Tests use their own database; never changes user data. |
| Currency | US dollars only; always shown with currency; `Intl.NumberFormat` for numbers/currency. |
| Dates | `Intl.DateTimeFormat`; no hardcoded date formats. |
| Accessibility | Icon buttons need `aria-label`; form controls need labels; `<button>` for actions, `<a>` for navigation; focus-visible rings; `aria-live="polite"` for async updates; semantic HTML; hierarchical headings; skip link; empty states handled. See [accessibility.md](specs/accessibility.md). |
| Brand | Fonts: Instrument Sans (headings/body), Instrument Serif (accent), JetBrains Mono (code/numbers/identifiers), loaded from Google Fonts with fallback when offline. Colors per brand ([ui.md](specs/ui.md)). Light mode is the default; a toggle remembers the user's choice (light or dark). Plain business English tone, no jargon, no exclamation marks. |
| Out of scope | Sign-in / multiple users / phone layout / AI / email/calendar/phone integrations / other currencies / reports beyond dashboard / tags / custom fields / changing pipeline stages / import / export. |

## Future (not MVP)

Sign-in, multiple users, audit trail, phone layout, AI, integrations, other currencies, advanced reports, tags/custom fields, editable pipeline stages, import/export, multi-user deployment (later: Supabase + Render).

---

Acceptance: both walk through every section and action in a real Chrome browser, end to end, with no console errors, before the MVP is called done.
