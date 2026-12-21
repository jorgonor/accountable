# Testing

Part of the Accountable spec. The index is in `docs/spec.md`.

- Frontend unit tests: Vitest, including components, charts, and DnD behavior.
- Backend unit tests: pytest against the test database (soft-delete cascade, probability defaults, pipeline ordering, user attribution). Every unit test runs in under 1 second.
- E2E: Playwright Test in Chrome covering every requirement in this spec — start with `npm run dev`, test auth mechanism (signing in without real passwords, bypassing Supabase), land on dashboard, full CRUD on all four record types, global search, contact status filter, pipeline drag between/within columns, dashboard figures updating, follow-ups upcoming/overdue, recycle bin restore, seed reset, no console errors.
- `npm test` runs all three suites and fails if any fail. Tests use their own database and test auth with no CI secrets required.
