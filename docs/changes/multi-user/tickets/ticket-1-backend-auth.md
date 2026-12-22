# Ticket 1: Backend Database, Authentication, and Attribution

## Objective
Implement multi-user schema changes (`users` table and attribution foreign keys), Supabase JWT verification with test auth fallback, seed data updates, and backend API recording/filtering and search support.

## Scope of Work
- **Database & Models (`backend/database.py`, `backend/models.py`)**:
  - Add `users` table (`id` autoincrement integer PK, `email` string, `created_at` timestamp).
  - Add `created_by_id` and `updated_by_id` foreign keys (referencing `users.id`) to core tables (`organizations`, `contacts`, `deals`, `activities`).
- **Authentication (`backend/main.py`)**:
  - Implement Supabase JWT verification middleware / FastAPI dependency.
  - Provide robust local test auth fallback for offline/test environments (`TESTING` or test DB flag).
- **Seed Data (`backend/seed.py`)**:
  - Update seed script to populate initial users and attribute seeded sample records.
- **API Endpoints & Search (`backend/api/**/*.py`)**:
  - Update organizations, contacts, deals, activities, recycle bin, pipeline, and dashboard routers to record and filter by user attribution.
  - Implement backend search query support (case-insensitive matching across organizations, contacts, and deals).
- **Tests (`backend/tests/**/*.py`)**:
  - Update pytest tests for authentication, user attribution, and search queries.

## Acceptance Criteria
- All pytest backend unit tests pass successfully.
- JWT verification correctly identifies authenticated users in production and test auth in test environments.
- All core records correctly track `created_by_id` and `updated_by_id`.
