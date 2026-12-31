# Frontend

Part of the Accountable spec. The index is in `docs/spec.md`.

**Pages:**
- `/` Dashboard
- `/organizations` (+ `/organizations/:id`)
- `/contacts` (+ `/contacts/:id`)
- `/deals` (+ `/deals/:id`)
- `/pipeline`
- `/exchange-rates`
- `/recycle-bin`

**Shared Header & Navigation:**
- Top bar includes navigation links, a **global search box** finding any organization, contact, or deal instantly, and a **user menu** under the user's initials (holding theme selection: Light, Dark, System, and Sign out).
- Signed-out state displays the Supabase sign-in screen.

**Shared Table & CRUD:**
- Search box on every table, sortable headings, add button, edit/delete row actions, delete confirmation dialog stating linked-record impact. Each table row displays only its entity's creator email (never the last updater).

**User Attribution Display (shown as the user's email; the `users` table has no other name):**
- Organization, contact, and deal detail pages: the entity's creator email and last updater email, both always shown.
- Activities — contact and deal timelines, dashboard Recent activity, and dashboard Follow-ups: the creator email, plus the last updater email only when it differs from the creator. This collapse rule applies only to activities (see [activities.md](activities.md)).
- Nowhere else: no attribution in forms, on the pipeline board or its cards, or in any other dashboard section (metric cards, charts, Pipeline at a glance). The two intentional exceptions are audit displays: the Audit section on organization/contact/deal detail pages and the rates-history table on the Exchange Rates page each show the acting user's email per entry (see [audit-log.md](audit-log.md)) — that is the audit trail speaking, not record attribution.

**Exchange Rates page (`/exchange-rates`, linked in the top bar):**
- Current rates as 1 USD = X in a table (JetBrains Mono, tabular figures); USD fixed at 1 and not editable. EUR/CHF/GBP have labelled numeric inputs for manual entry (positive values only, inline error with the fix). No delete/clear control exists.
- **Import rates** button asks the backend for a preview (nothing fetches on page load). The preview is a table — currency, current rate, fetched rate, change — with a labelled checkbox per currency. **Confirm import** (specific button label, per brand tone) saves only the ticked currencies; cancelling/closing saves nothing. Fetch failure or throttling shows an error with the next step in an `aria-live="polite"` region and leaves the page's current rates untouched.
- The required **Rates By Exchange Rate API** attribution link sits discreetly with the rates (muted text in the current theme tokens, still a real followable link; see [ui.md](ui.md)).
- Below the current rates, the read-only rates-history table (when, who, currency, previous, new) is paginated, newest first. No edit/delete controls anywhere on it.
- Dashboard and pipeline each carry a labelled display-currency selector offering only rated currencies (USD always), defaulting to USD and mirrored in the URL query.

**Audit display (detail pages):**
- An **Audit** section at the bottom of the organization, contact and deal detail pages (below the timeline on contact/deal pages, below the Contacts and Deals sub-tables on organization pages) lists entries newest first: who (email), when, action type, entity and field; each row is a `<button>` with `aria-expanded` that reveals the values — for `edit` entries as plain `previous_value → new_value` with no "Previous:"/"New:" labels. There are no edit/delete controls. Bank-detail values show masked (last four characters, e.g. `•••• 1234`, in JetBrains Mono) with a **Show** button that makes the second backend reveal call and swaps the full value in for that row only; the reveal result is announced via `aria-live="polite"`. Business-address values always show in full. Bank details on the organization detail page get the same masked-with-Show treatment (Show exists only there, plus on bank audit entries on that page); in the organizations **table** bank details are masked text only, with no Show button (the edit form loads the full value through the reveal call).

**Organization and deal forms:**
- Organization form: labelled text areas for business address and bank details; currencies as a labelled checkbox group (USD/EUR/CHF/GBP). Client-side refusal to submit with none ticked, and the server's unlink refusal is shown verbatim with its fix.
- Deal form: currency dropdown limited to currencies that are both allowed for the chosen organization and have a rate; when none qualify, helper text names the fix (set a rate first / allow a currency). Money inputs are labelled with the selected currency.

**Charts:** line chart (won revenue by month), bar chart (open pipeline expected revenue and/or funnel by stage), pipeline visual. At least a line chart, a bar chart, and a pipeline visual on the dashboard.

**Drag-and-drop:** cards draggable between and within columns; drop index persisted as `position`; reindex on every drop; visual feedback on hover/drag; keyboard alternative for reordering (tap/click fallback since DnD is essential to the board).

**State:** filters, sort, expanded panels reflected in URL query params. Optimistic UI where appropriate; loading and error states; empty states that don't render broken UI.

**Formatting:** money with currency via `Intl.NumberFormat` using the relevant currency code (a deal's own currency for deal values; the display currency for dashboard/pipeline totals); exchange rates as plain decimal numbers in JetBrains Mono; dates via `Intl.DateTimeFormat`; numerals for counts; tabular numbers for number columns; curly quotes and `…` ellipsis per brand/typography rules.
