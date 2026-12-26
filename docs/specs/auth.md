# Authentication & Users

Part of the Accountable spec. The index is in `docs/spec.md`.

- **Supabase Auth**: Users sign in with email and password via Supabase Auth. The browser holds only the publishable key.
- **Backend Token Validation**: The backend checks the Supabase JWT token on every request and identifies the user from it (never from request body/params).
- **Backend Configuration**: The backend loads the repo-root `.env` — the same file Vite loads for the frontend (`envDir: '../'` in `frontend/vite.config.ts`) — via `load_dotenv` in `backend/__init__.py`, so `SUPABASE_URL` reaches `_supabase_configured()` under `npm run dev` and tokens are verified (JWKS ES256/RS256, or HS256 with `SUPABASE_JWT_SECRET`) instead of falling back to test auth. Variables already set in the process environment take precedence over the file, so tests/CI keep their own values; a missing `.env` is a no-op.
- **Users Table**: A dedicated local `users` table with an integer autoincrement ID, the user's email, and a `created_at` timestamp recording the first time the Supabase user was seen in our system.
- **User Attribution**: Every organization, contact, deal, and activity records who added it (`created_by_id`) and who last changed it (`updated_by_id`).
- **Test Auth Mechanism**: E2E tests and `ui-check` sign in without real passwords and never touch Supabase, relying solely on SQLite and a test auth mechanism requiring no CI secrets.
- **Sign-In Screen & Session (frontend)**: signed out, the whole app is the sign-in screen (email + password). The session — the Supabase access token, or in test mode the user's email as the Bearer token — lives in localStorage and rides on every API request; a 401 clears it and the sign-in screen returns. The frontend picks its mode the same way the backend does: Supabase when `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are set, test auth otherwise.
