# Intent: sign-in, search and a user menu

## Problem

Accountable runs on one computer for one person. A team can't share it, nobody signs in, and there's no quick way to find a record.

## Proposed outcome

A small team shares one Accountable on the web. Everyone signs in and works on the same organizations, contacts and deals, and records show who added them and who last changed them in the places described below. A search box in the top bar finds any organization, contact or deal. A menu under your initials holds the theme (light, dark or system) and a sign out button. The sign out button is required in the Layout: signing out clears the session and returns the user to the sign-in screen.

## Constraints

- The data lives in Postgres on Supabase, still through SQLAlchemy Core. The tests keep their own SQLite databases.
- Sign-in uses Supabase Auth with an email and password. The browser holds only the publishable key. The backend checks the token on every request and takes the user from it, never from the request.
- There's no sign-up page. People are added in Supabase's dashboard.
- The settings live in .env as DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
- Each organization, contact, deal and activity records who added it and who last changed it, linked to a dedicated local `users` table with an integer autoincrement ID, the user's email, and a `created_at` timestamp recording the first time the Supabase user was seen in our system.
- Attribution is displayed as the user's email (the `users` table stores no other name), and only in these places: tables (the organization, contact, and deal lists, and the contact/deal sub-tables on organization detail) show each row entity's creator email only; organization, contact, and deal detail pages show both the creator and last updater emails for the entity; activities — in the contact and deal timelines, dashboard Recent activity, and dashboard Follow-ups — show the creator email, plus the last updater email only when it differs from the creator ("Created by … and updated by …"; when they are the same person, only "Created by …"). That collapse rule applies only to activities. No attribution is shown in forms, on the pipeline board or its cards, or in other dashboard sections (metric cards, charts, Pipeline at a glance).
- The end-to-end tests and ui-check sign in without anyone's real password and never touch Supabase, relying solely on SQLite and a test auth mechanism. CI needs no secrets.
- Search ignores case and works the same on SQLite and Postgres, matching organization names, contact names or emails, and deal names.
- The theme moves from the dark mode button into the menu. System follows the device's setting.
- Accountable now needs an internet connection, for Supabase. The tests still run without one.
- The app deploys to Render's free plan as one web service: FastAPI serves the built frontend and the API, migrations run when it starts, and it answers at its onrender.com address. A render.yaml describes it, with the Supabase settings entered in Render, not written in the file.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Roles and permissions: everyone can do everything.
- Moving the data in the local SQLite file to Supabase. Supabase starts with the sample data.
- Signing in with Google, magic links or a password reset.

## Success criteria

1. npm run check passes and never touches Supabase, with or without the settings in .env.
2. Signed out, every page shows the sign-in screen and every API route refuses. Signed in, everything works as before.
3. Attribution is visible in the UI (not only in API responses) exactly where specified above: every table row shows its entity's creator email; each organization, contact, and deal detail page shows the entity's creator and last updater emails; each activity in the contact timeline, deal timeline, dashboard Recent activity, and dashboard Follow-ups shows "Created by <email>", extended with "and updated by <email>" only when the last updater is a different person. No creator/updater tags appear in forms, on the pipeline board or its cards, or in other dashboard sections.
4. Search finds an organization, a contact and a deal by part of a name, in any case.
5. The menu's theme choice is remembered, and System follows the device's setting.
6. The built app runs on this computer the way Render runs it, signed in against Supabase.