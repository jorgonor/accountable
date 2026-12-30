# Delete & recycle bin

Part of the Accountable spec. The index is in `docs/spec.md`.

- Deleting asks first and says what will happen to linked records.
- Deletes are soft (records keep `deleted_at`, are hidden from normal views).
- Recycle bin: view soft-deleted organizations, contacts and deals, restore them, and (optionally) purge. Activities do not appear in the recycle bin; they are soft-deleted and restored together with their contact or deal, never individually.
- Restoring an organization restores its linked contacts, deals and activities. Restoring a contact or deal restores its activities too. A contact or deal can only be restored when its organization is active (not soft-deleted); otherwise the restore is refused with a 409.
- Purge mirrors delete: purging an organization also hard-removes its contacts, deals and their activities; purging a deal also hard-removes its activities; purging a contact nulls the contact references on deals and activities (the records themselves survive). Purge is a plain delete cascade with no 409 guards — it only operates on soft-deleted records.
- Deleting a contact is refused while an active deal lists it as its main contact: only orphan contacts may be sent to the recycle bin.
- Soft-deleted deals still block unlinking their currency from their organization (see [organizations.md](organizations.md)); purging the last such deal is what unblocks it. Purging a record also **cascade-deletes its audit log entries** (purging an organization removes its contacts' and deals' entries too) in the same operation — purge removes the record and its trail together (see [audit-log.md](audit-log.md)).
