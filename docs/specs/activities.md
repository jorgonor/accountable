# Activities & follow-ups

Part of the Accountable spec. The index is in `docs/spec.md`.

- Log from any contact or deal: type (note, call, email), description, when it happened, optional follow-up date, done flag.
- Activities editable and deletable.
- Timeline per contact and per deal, newest first, including stage-change entries.
- Follow-ups show on the dashboard as upcoming or overdue until marked done.
- User attribution: wherever an activity is shown with attribution — the contact and deal timelines, dashboard Recent activity, and dashboard Follow-ups — it shows the creator's email. Because activities are editable, it also shows the last updater's email when that person is different from the creator ("Created by … and updated by …"); when creator and last updater are the same person, only "Created by …" is shown. This collapse rule applies only to activities. Editing or marking an activity done updates its last updater; no edit history is kept.
