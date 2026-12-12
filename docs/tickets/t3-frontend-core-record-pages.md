# Ticket T3 — Frontend core & record pages

**Status:** todo  
**Phases:** 3 (frontend core), 4 (record pages), 8 (frontend unit tests)  
**Depends on:** T1, T2  
**Goal:** A working React SPA shell with shared table component, record forms, brand styling, accessibility basics, and full CRUD detail pages for organizations, contacts, and deals — including activity logs and timelines.

## Files to create / modify

| File | Action | Contents |
|------|--------|----------|
| `frontend/App.tsx` | create/edit | Routing: `/`, `/organizations` (+ `:id`), `/contacts` (+ `:id`), `/deals` (+ `:id`), `/pipeline`, `/recycle-bin`; skip link to main content; layout shell |
| `frontend/lib/api.ts` | create | Same-origin `/api` JSON client; error responses include the fix/next step |
| `frontend/components/` | create | Shared table: search box, sortable column headings, add button, edit/delete per row, delete confirmation dialog stating linked-record impact; record forms; confirm dialog; empty states; toasts with `aria-live="polite"` |
| `frontend/components/pipeline/` | create | Placeholder / stub for board (implemented in T4) |
| `frontend/pages/` | create | Organizations list + detail (open org to see its contacts and deals); Contacts list + detail (status filter: lead / qualified / customer; open contact to see organization and timeline); Deals list + detail (fields: name, organization, main contact, stage, value, probability, expected/actual close date; late-deal highlight in table) |
| `frontend/types.ts` | create | Shared TypeScript types matching backend model (including `value_cents`) |
| `frontend/tests/` | create | Vitest unit tests: components, charts (stub), DnD behavior (stub), formatting (`Intl.NumberFormat` currency, `Intl.DateTimeFormat` dates) |

## Frontend details (all pages)
- Every table: search box, sortable headings, add button, edit/delete per row; delete asks first and says what will happen to linked records
- Formatting: money with currency via `Intl.NumberFormat`; dates via `Intl.DateTimeFormat`; numerals for counts; tabular numbers for number columns; curly quotes and `…` ellipsis per brand
- Brand: fonts Instrument Sans (headings/body), Instrument Serif (accent), JetBrains Mono (code/numbers/identifiers) from Google Fonts with offline fallback; colors per BRAND.md (Sea Green `#06D6A0`, Marigold `#FFC145`, Coral `#F78C6B`, Cerulean `#118AB2`, Raspberry `#EF476F`, Midnight `#073B4C`, bg `#F0F4F5`, white cards); light mode only
- Accessibility: icon-only buttons `aria-label`; decorative icons `aria-hidden="true"`; form controls have `<label>` or `aria-label`; actions use `<button>`, navigation uses `<a>`; visible `focus-visible` rings; destructive actions need confirmation dialog; `color-scheme: light`; no hardcoded date/number formats (deferred concern)
- Filters/sort reflected in URL query params

## Record page specifics
- **Organization detail:** lists its contacts and deals
- **Contact detail:** shows organization + timeline of everything that happened with them (newest first), including stage-change entries; log activity (note/call/email, description, when it happened, optional follow-up date, done flag)
- **Deal detail:** shows details + timeline (newest first), including `Moved from X to Y` stage-change entries; deal still open after expected close date stands out
- Activities editable and deletable

## Acceptance criteria
- All routes render without console errors
- CRUD works for organizations, contacts, deals (search, sort, add, edit, delete with confirmation)
- Changes persist (backend API connected)
- Contact status filter works
- Each record page shows linked records
- Activity log + timeline (newest first) works per contact and deal
- Frontend Vitest tests pass

## How to verify
- `cd frontend && npm run test` (Vitest) — all pass
- Start frontend + backend; click through every record page; confirm linked records, timelines, status filter, delete confirmations
