# Pipeline board

Part of the Accountable spec. The index is in `docs/spec.md`.

- One column per stage: New, Qualified, Proposal, Negotiation, Won, Lost.
- Deals as cards; drag a card to another column to change its stage, or within a column to change its place; a card dropped anywhere in a column stays there after refresh.
- A new deal can be added straight into a column, starting at that stage. The form's main-contact dropdown lists the contacts of the chosen organization (contacts are loaded from the API; new contacts are created on the contacts list).
- Board total value and expected revenue shown; each column shows its own; figures update immediately when a card moves.
- Changing stage updates the deal's probability to the stage default, adds a timeline entry ("Moved from X to Y"), and that entry appears in the deal timeline and dashboard recent activity.
