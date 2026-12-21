# Data model

Part of the Accountable spec. The index is in `docs/spec.md`.

All main tables: `id` (primary key), `created_at`, `updated_at`, `deleted_at` (nullable; soft-delete), `created_by_id` (FK → users), `updated_by_id` (FK → users). Normal queries filter `deleted_at IS NULL`.

**users**
- `id` integer autoincrement primary key, `email` text unique, `created_at` timestamp (records the first time the Supabase user was seen in our system).

**organizations**
- `name` text, `website` text, `industry` text, `notes` text
- `created_by_id`, `updated_by_id` FK → users

**contacts**
- `organization_id` FK → organizations
- `name` text, `email` text, `phone` text, `job_title` text
- `status` text (`lead` \| `qualified` \| `customer`)
- `created_by_id`, `updated_by_id` FK → users

**deals**
- `organization_id` FK → organizations
- `contact_id` FK → contacts (nullable; main contact)
- `name` text, `stage` text (`new` \| `qualified` \| `proposal` \| `negotiation` \| `won` \| `lost`)
- `value_cents` integer indicating the deal value in USD cents.
- `probability` integer (0–100; manual override allowed)
- `expected_close_date` date, `actual_close_date` date (nullable)
- `position` integer (1-based card order within its stage column; a dense 1..N sequence per stage — the backend reindexes the affected column(s) whenever a PATCH changes `stage` or `position`, so the board's order survives refresh)
- `created_by_id`, `updated_by_id` FK → users

**activities**
- `contact_id` FK → contacts (nullable), `deal_id` FK → deals (nullable); exactly one of the two is set (application-level constraint)
- `type` text (`note` \| `call` \| `email`)
- `description` text, `happened_at` timestamp
- `follow_up_date` date (nullable), `done` boolean (default false)
- `created_by_id`, `updated_by_id` FK → users

**Stage-change log:** no separate table required; stage changes are recorded as activities of type `note` with description `Moved from <from> to <to>`, attached to the deal, attributed to the current user, and surfaced in the deal timeline and dashboard recent activity.

**Recycle bin:** soft-deleted organizations, contacts and deals appear in the bin; activities do not (they are restored with their contact or deal). Restore sets `deleted_at = NULL` (with linked records for an organization restore, and with linked activities for a contact or deal restore). A contact or deal can only be restored when its organization is active. Purge hard-removes, mirroring delete (see [Delete & recycle bin](recycle-bin.md)).
