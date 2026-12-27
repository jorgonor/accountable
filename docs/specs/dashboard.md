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
- The won-revenue month bucket must work on both databases: SQLite `strftime('%Y-%m', …)` in tests/dev and Postgres `to_char(…, 'YYYY-MM')` in production — a SQLite-only function 500s the dashboard on Postgres.
