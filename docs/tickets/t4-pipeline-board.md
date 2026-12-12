# Ticket T4 — Pipeline board

**Status:** todo  
**Phase:** 5  
**Depends on:** T1, T3  
**Goal:** A Kanban-style pipeline board where deals are cards on per-stage columns; drag to change stage/reorder, add deals into columns, board and column totals update immediately, with a mouse/keyboard fallback to drag-and-drop.

## Files to create / modify

| File | Action | Contents |
|------|--------|----------|
| `frontend/components/pipeline/` | create | Board, columns, deal cards (value, probability, late flag), board total value + expected revenue, per-column totals updating immediately on move, drag-and-drop between/within columns with `position` reindex on every drop, add-deal-in-column (starts at that stage), “next stage” button with a right arrow as mouse/keyboard alternative to drag-and-drop, late deals stand out on cards |
| `frontend/pages/pipeline` | create (or wire into App.tsx route) | Pipeline page hosting the board |
| `frontend/tests/pipeline/` | create | Vitest DnD unit tests: dragging between columns changes stage; dragging within a column changes `position`; card dropped anywhere stays after reindex; board/column totals update immediately; add-deal-in-column starts at that stage; “next stage” button works |

## Behavior details
- Columns: New, Qualified, Proposal, Negotiation, Won, Lost (Won and Lost are board columns)
- Drag a card to another column → changes deal stage; dragging prompts for the new probability (value stored and kept until next stage change); backend stores the probability provided by the frontend
- Drag within a column → changes place; card dropped anywhere (including back into its own column at a different position) stays where dropped; `position` reindexed on every drop
- Board total value + expected revenue shown; each column shows its own; figures change as soon as a card moves
- Deal added straight into a column starts at that stage
- A deal still open after its expected close date stands out on its pipeline card
- Stage change adds a `Moved from X to Y` timeline entry (visible in deal timeline and dashboard recent activity — cross-ref T3/T5)
- **Pipeline card-order persistence after refresh is deferred** (per risk decision); `deals.position` column exists in the schema from T2

## Acceptance criteria
- Board renders one column per stage with deal cards
- Drag between columns changes stage + probability prompt works
- Drag within a column reorders; card stays after drop
- Board and column totals update immediately on move
- “Next stage” right-arrow button works as fallback
- Late deals stand out on cards
- DnD unit tests pass

## How to verify
- `cd frontend && npm run test` (Vitest pipeline tests) — all pass
- Open pipeline page; drag cards between/within columns; confirm stage change, probability prompt, totals, and late-deal highlight
