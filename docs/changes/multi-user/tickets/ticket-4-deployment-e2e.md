# Ticket 4: Deployment Configuration & End-to-End Tests

## Objective
Create the Render deployment configuration (`render.yaml`) and update Playwright E2E helpers and test suites for multi-user sign-in, attribution, search, and user menu/theme.

## Scope of Work
- **Deployment (`render.yaml`)**:
  - Configure Render web service to serve FastAPI backend + built frontend, run database migrations on start, and respond at its onrender.com address.
- **E2E Helpers & Tests (`e2e/helpers/app.ts`, `e2e/helpers/fixtures.ts`, `e2e/tests/**/*.spec.ts`)**:
  - Update Playwright test auth helpers and fixtures to simulate sign-in without external Supabase calls.
  - Update E2E test suites for sign-in, record attribution, global search, user menu, and theme switching.
- **Verification**:
  - Run `npm test` and `npm run check` to verify all unit, integration, and E2E test suites pass successfully.

## Acceptance Criteria
- `render.yaml` correctly defines the Render service setup.
- Playwright E2E tests pass successfully using test auth in CI without requiring Supabase secrets.
- `npm test` and `npm run check` pass cleanly.
