# Deals

Part of the Accountable spec. The index is in `docs/spec.md`.

- Table: search, sort, add, edit, delete per row. Each row shows the creator's email for that deal only (never the last updater).
- Fields: name, organization, main contact, stage, value and currency, probability of close, expected or actual close date. The value is stored as integer minor units of the deal's own currency (see [data-model.md](data-model.md)) and is always shown in that original currency, with its currency code, in the deals table, the detail page, and the pipeline card — conversion never rewrites a deal's displayed value.
- Currency rules: a deal's currency must be **both** allowed for its organization **and** have an exchange rate (USD always has one, 1:1). The deal form's currency dropdown therefore offers only the intersection — the organization's allowed currencies that already have a rate; if that leaves nothing usable, the form says so and names the fix (add a rate on the Exchange Rates page, or allow a currency for the organization). The same check runs on the backend on create and whenever organization or currency changes on edit; a violation is refused, never silently coerced. A currency with no rate yet cannot be used until a rate is set or imported (see [exchange-rates.md](exchange-rates.md)).
- A deal still open after its expected close date stands out, in the table and on its pipeline card.
- Open a deal to see its details, its creator and last updater emails, its timeline, and its Audit section (see [audit-log.md](audit-log.md)). Timeline activities follow the activity attribution rule in [activities.md](activities.md).

## Stage probabilities

Defaults (applied when a deal enters a stage):

| Stage | Probability |
|---|---|
| New | 10% |
| Qualified | 25% |
| Proposal | 50% |
| Negotiation | 75% |
| Won | 100% |
| Lost | 0% |

- On stage change: `probability` = stage default.
- Manual probability edit: stored as-is and kept until the next stage change.
- Expected revenue per deal = `value × probability / 100`.
