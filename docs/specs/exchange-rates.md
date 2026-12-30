# Exchange rates

Part of the Accountable spec. The index is in `docs/spec.md`. Audit entries for rates follow [audit-log.md](audit-log.md).

## Rates page

- A **Exchange Rates** page is linked from the top-bar navigation, reachable by any signed-in user (no roles). Route: `/exchange-rates` (see [frontend.md](frontend.md)).
- It shows the one global, current rate set for the four currencies as **1 USD = X**: USD (always 1, not editable, never removable), EUR, CHF, GBP. A currency with no rate yet shows as unset; unset is distinct from 0.
- Any signed-in user can type a rate directly (manual edit) and save. Rates must be positive numbers; there is no delete/clear action — once a currency has a rate it always has one.
- Numbers on this page (current, fetched, previous/new in the history) use JetBrains Mono with tabular figures, per [ui.md](ui.md). Headings/buttons follow the brand tone: plain business English, Title Case, no exclamation marks. A discreet **Rates By Exchange Rate API** attribution link (to https://www.exchangerate-api.com) is shown on this page, as the provider's terms require, styled muted in the current light/dark tokens — visible, followable, not a banner.

## Import preview (manual approval, never automatic)

- Import is manual only: no scheduled sync, no automatic fetch on page load, and no background job. The **backend** fetches, and only when a user clicks the import/preview action on the rates page.
- Provider: **ExchangeRate-API Open Access** — free, **no API key or any authorization**. Endpoint: `GET https://open.er-api.com/v6/latest/USD`. Only EUR, CHF and GBP are read from the response; the backend validates the response (`result: success`, present and positive rates for the currencies it will preview) before anything is shown.
- Fetching opens a **preview** comparing, per currency, the currently stored rate against the fetched rate, with the difference visible (fetched value and change from current). Nothing is persisted by a preview and nothing is written to the audit log.
- The user approves **per currency** (select which currencies to import) and confirms. Only the confirmed currencies are saved, at the previewed values; unconfirmed currencies keep their current rates. Confirming is the approval step — rates only ever change through a manual save or this confirmed import.
- Failure handling: if the provider is unreachable, times out, returns an error, or throttles (HTTP 429; the provider rate-limits, and hourly requests are never limited), the preview shows a clear error with the next step (try again later) via an `aria-live` region, and the stored rates are left exactly as they were. Tests and offline runs must mock this outbound call — the test suite never depends on the live provider (see [testing.md](testing.md)).

## Conversion (dashboard and pipeline only)

- One current set is used for every conversion; there are no historical/effective-dated rates, so changing a rate restates converted history. That is accepted: dashboard and pipeline figures are **estimates** for judging the shape and size of the pipeline, while the accounting source of truth is always the deals data in original currency.
- The dashboard and pipeline default to USD. Each has a **display-currency selector offering only currencies that have a rate** (USD always, at 1). The selection is reflected in the URL (see [frontend.md](frontend.md)).
- Conversion math, with `rate[c]` = units of c per 1 USD (`rate[USD] = 1`): `amount_in_display = amount_in_deal_currency / rate[deal_currency] × rate[display]`. Aggregates sum unrounded converted values. Displayed amounts round **half-up** (a remainder below 5 rounds down, 5 or above rounds up) and show **at most two decimal digits** (`Intl.NumberFormat` with the display currency, maximumFractionDigits 2).
- Deals themselves are never converted: a deal's own value always shows in its original currency on the deals list, the deal detail page, and its pipeline card. Conversion affects only dashboard figures and pipeline board/column totals.

## Rates history

- Below the current rates on the same page, a history table lists the exchange-rate entries from the shared audit log (see [audit-log.md](audit-log.md)): when, who (email), currency, previous rate, new rate — newest first, paginated.
- The table is read-only: no edit or delete actions. It answers "who last updated each rate" and shows every confirmed change before it; it is never used as a source of conversion rates.
