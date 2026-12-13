Intent finalized (docs/intent.md updated with interview decisions). Implementation not yet started.

Design: three dashboard + pipeline mockups created in docs/mockups/ (mockup-1-clean, mockup-2-color chosen, mockup-3-compact), each with a Playwright screenshot saved beside it. Chosen mockup recorded in docs/spec.md section 2.6.1.

Plan written (docs/plan.md): files that change, work in phases, risks addressed with decisions (fixed sample-data counts: 2 orgs / 4 contacts / 7 deals / 11 activities; FK `ON DELETE NO ACTION` to be verified in Phase 1; probability prompted after drag; open pipeline excludes won/lost; separate dev/test SQLite DBs with test DB cleanup; Chrome documented as e2e prerequisite; SQLite has no native DECIMAL — store money as INTEGER cents (`deals.value_cents`); pipeline card order and hardcoded formats deferred; two-person sign-off deferred to manual end-to-end test), and proof (Vitest, pytest, Playwright in Chrome).

Tickets split into 6 isolated agent sessions under `docs/tickets/`: T1 repo scaffolding, T2 backend complete, T3 frontend core & record pages, T4 pipeline board, T5 dashboard & recycle bin, T6 end-to-end tests.

T1 done (committed on branch `t1-repo-scaffolding`): root package.json with workspaces, backend (FastAPI + SQLAlchemy Core + SQLite), frontend (Vite + React + TS), and Playwright e2e; `npm run dev`, `npm test` and `npm run seed` all run on Mac/Linux/Windows. Verified manually.

Next: T2 backend complete.
