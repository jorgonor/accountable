# Sample data

Part of the Accountable spec. The index is in `docs/spec.md`.

- App starts with realistic sample data so every screen looks alive: organizations across several industries, contacts at every status, deals at every stage including won/lost over past months, deals expected soon, and a few running late; activities with follow-ups due soon and overdue.
- `npm run seed` resets the database to the sample data.
- Seeded organizations get the default USD allowed currency (as migrated/created organizations do), and sample deals are USD deals unless the seed deliberately sets an exchange rate first — a sample deal in another currency would violate the rated-currency rule. Sample-data counts stay configurable per `docs/spec.md`; no sample exchange rates are required for the app to look right (the Exchange Rates page shows USD 1 with the other currencies unset).
