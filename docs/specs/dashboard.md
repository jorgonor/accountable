# Dashboard (landing page)

Part of the Accountable spec. The index is in `docs/spec.md`.

- Deals won and revenue won, month by month (line chart).
- Open pipeline and its expected revenue: each open deal's value × its probability of close.
- Sales funnel: value reaching each stage (bar chart per stage).
- Pipeline visual (board summary).
- Recent activity list.
- Follow-ups: upcoming and overdue, shown as tasks until marked done.
- User attribution on the dashboard appears only in Recent activity and Follow-ups, following the activity rule in [activities.md](activities.md): each item shows its creator's email, plus its last updater's email only when that person is different. No attribution is shown in the metric cards, charts, or Pipeline at a glance.
- All figures recompute when a deal is marked won/lost or a follow-up is added/done.
- Display currency: figures are shown in a chosen display currency, USD by default. A labelled selector offers only currencies that have an exchange rate (USD always); currencies without a rate are not offered (the fix is on the Exchange Rates page, see [exchange-rates.md](exchange-rates.md)). The selection lives in the URL query.
- Conversion: won revenue, open-pipeline/expected revenue and funnel values convert each deal from its own currency into the display currency using the one current rate set (see [exchange-rates.md](exchange-rates.md) for the math and rounding). Changing a rate restates these figures, including past months' won revenue — there are no historical rates. These figures are estimates; accounting truth is always the deals data in original currency. Every converted figure is labelled with the display currency via `Intl.NumberFormat` (at most two decimal digits); deal values themselves are never converted here (they keep their original currency wherever a single deal is shown).
- The won-revenue month bucket must work on both databases: SQLite `strftime('%Y-%m', …)` in tests/dev and Postgres `to_char(…, 'YYYY-MM')` in production — a SQLite-only function 500s the dashboard on Postgres.
