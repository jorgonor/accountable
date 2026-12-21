# Authentication & Users

Part of the Accountable spec. The index is in `docs/spec.md`.

- **Supabase Auth**: Users sign in with email and password via Supabase Auth. The browser holds only the publishable key.
- **Backend Token Validation**: The backend checks the Supabase JWT token on every request and identifies the user from it (never from request body/params).
- **Users Table**: A dedicated local `users` table with an integer autoincrement ID, the user's email, and a `created_at` timestamp recording the first time the Supabase user was seen in our system.
- **User Attribution**: Every organization, contact, deal, and activity records who added it (`created_by_id`) and who last changed it (`updated_by_id`).
- **Test Auth Mechanism**: E2E tests and `ui-check` sign in without real passwords and never touch Supabase, relying solely on SQLite and a test auth mechanism requiring no CI secrets.
