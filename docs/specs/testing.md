# Testing

Part of the Accountable spec. The index is in `docs/spec.md`.

- Frontend unit tests: Vitest, including components, charts, and DnD behavior.
- Backend unit tests: pytest against the test database (soft-delete cascade, probability defaults, pipeline ordering).
- E2E: Playwright Test in Chrome covering every requirement in this spec — start with `npm run dev`, land on dashboard, full CRUD on all four record types, contact status filter, pipeline drag between/within columns, dashboard figures updating, follow-ups upcoming/overdue, recycle bin restore, seed reset, no console errors.
- `npm test` runs all three suites and fails if any fail. Tests use their own database.
