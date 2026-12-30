# Pipeline board

Part of the Accountable spec. The index is in `docs/spec.md`.

- One column per stage: New, Qualified, Proposal, Negotiation, Won, Lost.
- Deals as cards; drag a card to another column to change its stage, or within a column to change its place; a card dropped anywhere in a column stays there after refresh.
- Drop separators: each column has a 12px-high drop zone before the first card, between each pair of cards, and after the last card, so aiming between two cards lands on the separator at that position rather than on a neighbouring card. Dropping on a separator inserts at that position; dropping on a card inserts before it; dropping on the column background appends to the end. While dragging, the separators show as faint lines and the hovered insertion point is highlighted.
- A new deal can be added straight into a column, starting at that stage. The form's main-contact dropdown lists the contacts of the chosen organization (contacts are loaded from the API; new contacts are created on the contacts list).
- Board total value and expected revenue shown; each column shows its own; figures update immediately when a card moves.
- Display currency: board and column totals (value and expected revenue) are converted into the selected display currency — USD by default, selector offering only currencies that have a rate, selection in the URL — using the one current rate set (see [exchange-rates.md](exchange-rates.md)). Totals carry their currency code. Individual cards always show the deal's value in its original currency, so a USD deal's card amount does not change when the display currency changes; only the totals convert. The Add Deal form follows the currency rules in [deals.md](deals.md).
- Changing stage updates the deal's probability to the stage default, adds a timeline entry ("Moved from X to Y"), and that entry appears in the deal timeline and dashboard recent activity.
- User attribution is not shown on the pipeline board or its cards: no creator or last-updater email appears anywhere on this page. Attribution for a stage change is shown only on the resulting timeline activity, in the deal timeline and in dashboard Recent activity (see [activities.md](activities.md)).
