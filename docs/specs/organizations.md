# Organizations

Part of the Accountable spec. The index is in `docs/spec.md`.

- Table: search box, sortable column headings, add button, edit and delete per row. Each row shows the creator's email for that organization only (never the last updater).
- Open an organization to see its creator and last updater emails, and its contacts and deals. The Contacts and Deals sub-tables on this page follow the table rule above: each row shows that contact's or deal's creator email only.
- Deleting an organization soft-deletes its contacts, deals, and activities too, with a confirmation that says what will happen.
