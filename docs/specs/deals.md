# Deals

Part of the Accountable spec. The index is in `docs/spec.md`.

- Table: search, sort, add, edit, delete per row. Each row shows the creator's email for that deal only (never the last updater).
- Fields: name, organization, main contact, stage, value (US dollars), probability of close, expected or actual close date.
- A deal still open after its expected close date stands out, in the table and on its pipeline card.
- Open a deal to see its details, its creator and last updater emails, and its timeline. Timeline activities follow the activity attribution rule in [activities.md](activities.md).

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
