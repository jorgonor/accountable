# Ticket T6 — End-to-end tests

**Status:** done  
**Phase:** 10  
**Depends on:** T1–T5  
**Goal:** Playwright e2e in installed Google Chrome covering every success criterion in `docs/changes/mvp/intent.md`. Tests start the app themselves; nothing else needs to be running. Chrome is a documented prerequisite.

## Files to create / modify

| File | Action | Contents |
|------|--------|----------|
| `e2e/tests/` | create | Playwright Test suites: (1) start with `npm run dev`, land on dashboard, sample data on every screen; (2) full CRUD on organizations, contacts, deals (search, sort, edit, delete with confirmation; changes survive refresh and restart; `npm run seed` brings back sample data); (3) contact status filter (lead/qualified/customer) + linked records on detail pages; (4) pipeline drag between/within columns changes stage + probability shown in deals list; card dropped anywhere stays after refresh; board/column totals change immediately; deal added in a column starts at that stage; late deals stand out; (5) dashboard figures updating when deal marked won/lost or follow-up added/done; (6) follow-ups upcoming/overdue until done; activity/timeline + stage-change entries; (7) recycle bin restore; (8) no console errors in Chrome throughout |
| `e2e/playwright.config.ts` | create (from T1) | Chrome only, desktop viewport; launches installed Google Chrome |
| `e2e/` helpers | create | Test startup: backend + frontend started by tests themselves against the **test database**; test database cleaned up after run where possible |

## Acceptance criteria (every intent success criterion)
1. Start with `npm run dev`, land on dashboard, sample data on every screen (~2 orgs, 4 contacts, 7 deals, 11 activities)
2. Organizations, contacts, deals: add, search, sort, edit, delete; delete asks first; changes survive refresh and restart; `npm run seed` resets to sample data
3. Contacts filtered by status; each record page shows linked records
4. Pipeline: drag deal between columns changes stage + probability, both show in deals list; card dropped anywhere (including within own column) stays after refresh; board/column totals change immediately; deal added in a column starts at that stage; late deals stand out
5. Activity/follow-up on a contact or deal appears in its timeline newest first; stage-change entry “Moved from X to Y” appears in deal timeline and dashboard recent activity; follow-ups show on dashboard as upcoming/overdue until marked done
6. Dashboard figures match the data and reflect a deal marked won/lost and a follow-up added/done
7. Every screen sharp/modern/professional and brand-followed; dashboard has line chart, bar chart, pipeline visual
8. No errors in the browser console throughout

## How to verify
- `npm test` runs frontend Vitest + backend pytest + Playwright e2e; fails if any suite fails
- Confirm Playwright launches installed Chrome (no other services needed running)
- Confirm test database is separate from user's data file and cleaned up after run where possible
