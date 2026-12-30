# Contacts

Part of the Accountable spec. The index is in `docs/spec.md`.

- Table: search, sort, add, edit, delete per row. Each row shows the creator's email for that contact only (never the last updater).
- Filter by status: lead, qualified, customer (a lead is a contact with status "lead"; no separate leads list).
- Open a contact to see their creator and last updater emails, their organization, a timeline of everything that has happened with them, newest first, and their Audit section (see [audit-log.md](audit-log.md)). Timeline activities follow the activity attribution rule in [activities.md](activities.md).
- Log an activity (note / call / email) with an optional follow-up date.
