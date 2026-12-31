# Data model

Part of the Accountable spec. The index is in `docs/spec.md`.

All main tables: `id` (primary key), `created_at`, `updated_at`, `deleted_at` (nullable; soft-delete), `created_by_id` (FK → users), `updated_by_id` (FK → users). Normal queries filter `deleted_at IS NULL`. Exceptions, by design: `organization_currencies` and `exchange_rates` are small reference/set tables with no soft-delete, and `audit_log` is append-only with no `updated_at`/`deleted_at` (see below). Migrations run through the existing `init_db` mechanism and backfill: every existing organization gains a USD row in `organization_currencies`, and every existing deal gains `currency = USD`.

**users**
- `id` integer autoincrement primary key, `email` text unique, `created_at` timestamp (records the first time the Supabase user was seen in our system).

**organizations**
- `name` text, `website` text, `industry` text, `notes` text
- `business_address` text (nullable; single free-text registered address, public-domain data shown in full everywhere), `bank_details` text (nullable; single free-text bank account details, stored in full but **masked to the last four characters in normal API payloads/displays** and revealed only via a dedicated authenticated read call — see [audit-log.md](audit-log.md))
- `created_by_id`, `updated_by_id` FK → users

**organization_currencies**
- `organization_id` FK → organizations, `currency` text (`USD` | `EUR` | `CHF` | `GBP`); composite primary key `(organization_id, currency)`, no duplicates, no soft-delete
- `created_at` timestamp (metadata recording when the currency row was added to the organization; handy for possible future uses such as ordering/reporting, but **not required or used by the current plan** — nothing in this change orders by or displays it)
- One row per allowed currency of an organization; an organization always has at least one row (USD by default on create/migration). Application-level rule, not a DB constraint: a currency row cannot be removed while any deal in that currency exists for the organization, soft-deleted deals included

**exchange_rates**
- `currency` text primary key (`EUR` | `CHF` | `GBP` rows only; USD is implicitly 1 and never stored), `rate` numeric(12, 8) (units of the currency per 1 USD, strictly positive)
- One global current set, shared by all users; no effective-dating and no deletion of rows once present. Rows are written only by a confirmed manual save or a confirmed import approval (see [exchange-rates.md](exchange-rates.md))

**contacts**
- `organization_id` FK → organizations
- `name` text, `email` text, `phone` text, `job_title` text
- `status` text (`lead` \| `qualified` \| `customer`)
- `created_by_id`, `updated_by_id` FK → users

**deals**
- `organization_id` FK → organizations
- `contact_id` FK → contacts (nullable; main contact)
- `name` text, `stage` text (`new` \| `qualified` \| `proposal` \| `negotiation` \| `won` \| `lost`)
- `currency` text (`USD` | `EUR` | `CHF` | `GBP`; existing deals migrate to `USD`)
- `value_cents` integer indicating the deal value in minor units **of the deal's currency** (column name retained from the USD-only era; meaning generalizes — it is no longer necessarily USD cents)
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

**Stage-change log:** no separate table required; stage changes are recorded as activities of type `note` with description `Moved from <from> to <to>`, attached to the deal, attributed to the current user, and surfaced in the deal timeline and dashboard recent activity. (Stage changes are also audit-logged as field changes — see **audit_log** below; the activity remains the timeline entry.)

**audit_log**
- `id` integer autoincrement primary key, `created_at` timestamp — append-only: no `updated_at`, no `deleted_at`, never updated or deleted by users (see [audit-log.md](audit-log.md))
- `entity_type` text (`organization` | `contact` | `deal` | `exchange_rate`), `entity_ref` text (the record id as text; the currency code for exchange rates) — together the **entity** the entry describes
- `action` text (`add` | `edit` | `remove`), `field` text (required on every entry: the entity field that was added/edited/removed), `previous_value` text (nullable; null for `add`), `new_value` text (nullable; null for `remove`) — values stored in full as their stable display text (including bank details and currency lists). Masking of bank values happens when values are serialized for normal responses, never in storage
- `actor_id` FK → users (who made the change); no source/provenance field (manual vs imported is not recorded for exchange rates)
- Lifecycle: entries survive soft-delete/restore of the entity; **purging an entity cascade-deletes its entries** in application code within the purge transaction (this — not DB cascade — is the mechanism, consistent with the soft-delete-cascade rule)

**Recycle bin:** soft-deleted organizations, contacts and deals appear in the bin; activities do not (they are restored with their contact or deal). Restore sets `deleted_at = NULL` (with linked records for an organization restore, and with linked activities for a contact or deal restore). A contact or deal can only be restored when its organization is active. Purge hard-removes, mirroring delete, and cascade-deletes the purged entity's audit_log entries (see [Delete & recycle bin](recycle-bin.md) and [audit-log.md](audit-log.md)).
