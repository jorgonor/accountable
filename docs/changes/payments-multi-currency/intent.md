# Intent: Payment methods and multi currency

## Problem

Accountable team is growing and some organizations need the tool to create deals in currencies different
to USD. EUR, CHF and GBP are required.
Some salespeople are also annoyed by the fact they can't add the organization's bank account details and its registered business address.
We are making deals with an ever growing number of organizations and they want to save that data in Accountable.
The growth also comes with more users, and we need a better auditory tool that also keeps track of who executes
every change in a deal, contact or organisation. We are losing control on changes and this audit tool is key for us to recover it.

## Proposed outcome

All three strands ship together in this one change: multi-currency deals with conversion,
organization bank account/address fields, and the audit log. There are no new roles or permissions:
every signed-in user can do everything, as today.

### Organizations, deals and currencies

Now in the organizations edit form the customer may select multiple currencies from the currencies available (USD, EUR, CHF and GBP). When a deal is created, the currency selected must be one of the organization's allowed currencies.
All the created organizations must automatically get USD assigned.

Organization currency rules (confirmed):

- The fixed currency list is USD, EUR, CHF and GBP.
- At least one currency is mandatory for every organization.
- USD is auto-assigned on creation and by migration, but is not mandatory afterwards: it can be removed once another currency remains.
- A currency cannot be unlinked from an organization if any deal in any state — open, won, lost, including soft-deleted deals in the recycle bin — exists for that organization in that currency. Unlinking is blocked until such deals no longer exist (e.g. are purged).
- Existing deals keep their original currency; removing a currency only affects future deal creation/editing.

organization bank details and address (confirmed):

- `business_address`: a single free-text field, optional, empty by default.
- `bank_details`: a single free-text field, optional, empty by default.
- No structured address/bank fields and no support for multiple bank accounts in this change.

### Exchange rates, dashboard and pipeline

We are going to start easy. A new page in the navbar, reachable by any signed-in user, manages exchange
rates for the four currencies. Rates are global (one shared set, not per-user or per-organization) and are
stored as **1 USD = X foreign currency** (USD itself is always 1). The dashboard and pipeline always work
from this one current set; there are no historical/effective-dated rates in this change.

Importing rates (confirmed):

- Rates are **never imported automatically** and there is no scheduled sync. Import is a manual action by a user on the rates page.
- The chosen API is **ExchangeRate-API Open Access** (https://www.exchangerate-api.com/docs/free): a free equivalent of sources like https://www.xe.com/platform/xerates/, requiring **no API key or any other authorization**. A single backend `GET https://open.er-api.com/v6/latest/USD` returns 1 USD = X for all currencies, which is exactly the stored format, and only EUR, CHF and GBP are used. Converting Accountable deliberately differs from the usual automatic import: the fetched values are only ever approved manually through the preview.
- The API refreshes its rates once a day and is rate-limited. That throttling is acceptable: the backend should request no more often than the preview action asks (hourly requests are never limited; exceeding the limit returns HTTP 429 for about 20 minutes). Rates are only for pipeline/dashboard conversion — deals always show their actual value in their original currency — so stale-by-a-day reference rates and occasional throttling do not matter.
- The fetch happens in the **backend**, only when a user requests a preview on the rates page — never automatically or on a schedule. If the API is unreachable, errors, or is throttled, the user sees a clear error and the currently stored rates are left untouched.
- Fetching rates first shows a **preview**: the fetched values compared against the currently stored rates, with the differences visible.
- The user then confirms the import **per currency** (pick which currencies to import); unconfirmed currencies keep their current stored rates.
- Manual entry/editing of a rate on the page remains possible, as originally proposed.
- Exchange rates **cannot be removed** once set: a currency that has a rate always has a rate. There is no delete/clear action for a rate.
- ExchangeRate-API's terms require attribution where the rates are shown: the rates page carries a discreet "Rates By Exchange Rate API" link to https://www.exchangerate-api.com.

Currency selection and conversion (confirmed):

- The dashboard and pipeline show USD by default.
- A currency selector on the dashboard and pipeline offers **only the currencies that already have a USD exchange rate** (USD is always offered, at 1:1). Currencies without a rate are not offered.
- Deals cannot be created in a currency without an exchange rate. The user must set/import the rate first. This is in addition to the rule that the currency must be one of the organization's allowed currencies, so a deal currency must satisfy both: allowed for the organization **and** rated. (USD always has a rate, so USD deals are never blocked by this rule.)
- Because rates cannot be removed and deals cannot be created without one, a deal in the dashboard/pipeline always has a rate available for conversion; there is no missing-rate/1:1 fallback case to handle.
- Conversions only apply to the pipeline and dashboard, and those figures are **estimates**: the dashboard and pipeline are for seeing the shape and size of the business at a glance. The accounting source of truth is always the deals data in its original currency — converting with the current rate set (which restates historical dashboard figures when a rate changes) is acceptable precisely because no dashboard or pipeline figure is an accounting record.
- Converted amounts use **round-half-up** (a remainder starting with 5 rounds up; below 5 rounds down) and are shown with **at most two decimal digits** per amount.

## Deals table list and detail page

Deals will show the value in their original currency both in the table list and detail page. Conversions only apply to the pipeline and dashboard.

### Audit Backend process

We need to add an audit log to the application. We want to save changes to organizations and deals there, identifying
who made the changes and when. We may require a new record here, saving an entry every time a change is detected in the Backend.

For example, if someone added a bank account to an organization, then we need to save:

- who did it (current user)
- when (current time)
- what (a reference to the organization)
- the entity type (type = organization)
- action type (when creating it would be create)
- field (a reference to the field of the entity that was added/updated/deleted)
- previous value (none when created)
- new value (the new value)

For the action types we may choose between add, edit or remove. Add only has the new value, edit has both the old and the new value and delete has only the old value.

We need to track changes for:

- organizations
- contacts
- deals
- exchange rates (see "Exchange-rates audit log" below — the same shared audit log, not a separate one)

Audit visibility and values (confirmed):

- Every signed-in user can see the audit log on the entity detail page; there are no restricted viewers and no new roles in this change.
- Audit entries store the **full** previous and new values for every field, and show them in full — with **one exception: bank account details are masked**. Everywhere bank details are displayed (audit entries, organization table and detail), only the last four characters are visible (e.g. `•••• 1234`); clicking to reveal makes a **second, authenticated backend API call** that returns the full value, so the full value never travels in the normal list/detail payloads. This masking applies only to bank account details. The business address is shown in full to everyone — it is public-domain data. (Masking is at the display/API level; the value is still stored in full in the database so it can be revealed and edited.)
- Every audit record indicates **which entity** changed (entity type + reference) and **which field** of that entity changed (`field` = the field whose value was added/edited/removed), alongside who, when, action type, previous value and new value.
- The audit log is **read-only for users**: entries are append-only system records. There is no editing or deleting of audit entries in the UI and no API endpoints to mutate them — this applies to the organization/contact/deal audit and to the exchange-rates audit alike. Correcting a mistaken change means making a new change, which writes a new audit entry. One system exception: when a record is **purged** from the recycle bin (completely removed), its audit entries are cascade-deleted with it in the same operation; audit survives soft-delete, where the entity and its data still exist and remain viewable.

### Audit display

Audit must be displayed in the application. In order to do so, in the detail page of the entity, all the audit logs
will be retrieved by the entity type, the entity id and sorted by creation date descending. The main focus there will be who did the change, when the change was done, the change type and the change field.
If the user wants to dig in more, it can click on the event and see what was actually changed, added or removed.

### Exchange-rates audit log

Confirmed exchange-rate changes are audited in the **same audit log** used for organizations, contacts and deals — same store, same append-only/read-only rules — distinguished by entity type (exchange rates instead of organization/contact/deal).

- One audit entry **per currency** per confirmed change, following the same field-level shape as entity audit entries: who made the change, when, the currency (e.g. EUR), the previous rate and the new rate. There is no separate "source" field: entries do not record whether a rate came from a manual edit or an API import, nor the provider's rate date.
- **Only confirmed changes are logged**: a manual rate save, and each currency the user confirms when importing from the preview. Fetching a preview that is not approved writes no audit entry and changes no rates. Because rates cannot be removed, there are no rate-removal entries.
- The log doubles as the exchange-rates **history**: it shows who last updated the current rates and every rate change before them. It is a record for users to inspect only — dashboard/pipeline conversion always uses the current stored rates, never a historical rate from the log.
- Display: on the same rates page where the current rates are shown, edited and imported, below the current rates, as a table of the exchange-rate audit entries sorted by creation date descending and paginated. Columns: when, who, currency, previous rate, new rate. Like every audit entry, the table is read-only — no edit or delete actions.

## Affected users and systems

- Accountable salespeople require creating deals in other currencies.
- Accountable salespeople need to save the business address and bank account details.
- Accountable salespeople need an audit log in the detail page, and an exchange-rates history on the rates page showing who last updated each rate.
- All signed-in users (no roles/permissions distinction) can view the audit log, edit exchange rates and import rates after preview.

## Constraints

- New columns in the schema should be created and migrated automatically, using the already existing application mechanisms. Therefore all the organizations will get a row that makes them have USD as an allowed currency. Business address and bank account will be empty by default.
- Fixed currency set only: USD, EUR, CHF, GBP. No other currencies in this change.
- One global, current set of exchange rates (1 USD = X foreign), shared by all users. No historical/effective-dated rates for conversion (the rates audit log is history to inspect, not rates to convert with), no automatic/scheduled import, no paid API dependency and no API key: the source is ExchangeRate-API Open Access (`GET https://open.er-api.com/v6/latest/USD`, daily rates, throttling acceptable), fetched by the backend only on a user's preview request, with the required "Rates By Exchange Rate API" attribution link on the rates page. On fetch error/throttling the stored rates stay untouched.
- Exchange rates cannot be removed once set.
- Deals cannot be created in a currency that has no exchange rate, nor in a currency not allowed for the linked organization.
- A currency cannot be unlinked from an organization while any deal (any state, including soft-deleted) exists for that organization in that currency, and an organization must always keep at least one currency.
- Audit log stores full previous/new values and is visible to every signed-in user, with bank account details masked (last four characters only) in normal payloads and revealed only through a second authenticated backend call; business address is always shown in full. The audit log is shared by organizations, contacts, deals and exchange rates, and is read-only for users: append-only, with no edit/delete UI and no mutation API endpoints (system exception: purging a record from the recycle bin cascade-deletes its audit entries). Exchange-rate entries are written per currency for confirmed manual saves and confirmed imports only (never for unapproved previews), carry no source field, and are never used for conversion. Dashboard/pipeline conversions are estimates using current rates (round-half-up, at most two decimal digits shown); accounting truth is the deals data in original currency.

## Success criteria

- In the organizations table a new column shows up with the available currencies, the business address and the bank account details.
- In the organizations edit form it is allowed to define the business address and the bank account details (both single free-text, optional fields).
- In the organizations edit form a multi-select lets the user define the organization's currencies from USD, EUR, CHF and GBP; at least one must remain selected, USD is pre-assigned for new and migrated organizations but may be removed afterwards, and unlinking a currency used by any deal for that organization (including soft-deleted deals) is blocked with a clear reason.
- Creating a deal requires a currency that is both allowed for its organization and has an exchange rate; otherwise creation is blocked. Deals in the list and detail page show the value in their original currency.
- A new exchange-rates page in the navbar shows the four currencies as 1 USD = X, allows manual editing by any signed-in user, and offers a manual import from ExchangeRate-API Open Access (no API key/authorization): the backend fetches `https://open.er-api.com/v6/latest/USD` only when the user asks for a preview, the preview compares fetched vs stored rates, and the user imports per currency. There is no automatic import, rates cannot be removed once set, a failed/throttled fetch shows an error and leaves stored rates untouched, and the page carries the required "Rates By Exchange Rate API" attribution link.
- The dashboard and pipeline default to USD, offer a currency selector only for currencies that have a rate (USD always), and convert deal values using the stored rates.
- Every create/edit/delete change to an organization, contact or deal writes an audit entry identifying the entity and the changed field (who, when, entity type/id, action type, field, previous value, new value), shown on the entity detail page sorted by creation date descending, with who/when/change type/field at a glance and the actual change visible by clicking the event. Bank account values in entries are masked to their last four characters, revealable only via a second authenticated backend call; business address values show in full. Audit entries survive soft-delete and are cascade-deleted only when the entity is purged from the recycle bin.
- Every confirmed exchange-rate change (manual save, and each currency confirmed in an import) writes a per-currency entry to the same shared audit log (who, when, currency, previous rate, new rate; no source field), while an unapproved preview writes nothing. On the rates page, below the current rates, a read-only history table lists these entries newest first, paginated (when, who, currency, previous, new), showing who last updated each rate.
- No audit entry — entity or exchange-rate — can be edited or deleted by users: there are no edit/delete controls in the UI and no mutation endpoints in the API.
- All three strands ship together in this change, and it is done when `npm test` (backend, frontend and e2e suites) passes — keeping `npm run check` green — and each flow has been walked through manually in a real browser.

## Open questions

- None remaining for the exchange-rate API: ExchangeRate-API Open Access is chosen (free, no authorization, backend-fetched on preview, attribution link on the rates page), and the exchange-rates audit history shares the same read-only audit log as the other entities.
