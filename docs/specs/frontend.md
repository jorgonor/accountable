# Frontend

Part of the Accountable spec. The index is in `docs/spec.md`.

**Pages:**
- `/` Dashboard
- `/organizations` (+ `/organizations/:id`)
- `/contacts` (+ `/contacts/:id`)
- `/deals` (+ `/deals/:id`)
- `/pipeline`
- `/recycle-bin`

**Shared Header & Navigation:**
- Top bar includes navigation links, a **global search box** finding any organization, contact, or deal instantly, and a **user menu** under the user's initials (holding theme selection: Light, Dark, System, and Sign out).
- Signed-out state displays the Supabase sign-in screen.

**Shared Table & CRUD:**
- Search box on every table, sortable headings, add button, edit/delete row actions, delete confirmation dialog stating linked-record impact. Each table row displays only its entity's creator email (never the last updater).

**User Attribution Display (shown as the user's email; the `users` table has no other name):**
- Organization, contact, and deal detail pages: the entity's creator email and last updater email, both always shown.
- Activities — contact and deal timelines, dashboard Recent activity, and dashboard Follow-ups: the creator email, plus the last updater email only when it differs from the creator. This collapse rule applies only to activities (see [activities.md](activities.md)).
- Nowhere else: no attribution in forms, on the pipeline board or its cards, or in any other dashboard section (metric cards, charts, Pipeline at a glance).

**Charts:** line chart (won revenue by month), bar chart (open pipeline expected revenue and/or funnel by stage), pipeline visual. At least a line chart, a bar chart, and a pipeline visual on the dashboard.

**Drag-and-drop:** cards draggable between and within columns; drop index persisted as `position`; reindex on every drop; visual feedback on hover/drag; keyboard alternative for reordering (tap/click fallback since DnD is essential to the board).

**State:** filters, sort, expanded panels reflected in URL query params. Optimistic UI where appropriate; loading and error states; empty states that don't render broken UI.

**Formatting:** money with currency via `Intl.NumberFormat`; dates via `Intl.DateTimeFormat`; numerals for counts; tabular numbers for number columns; curly quotes and `…` ellipsis per brand/typography rules.
