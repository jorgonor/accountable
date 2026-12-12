# Ticket T5 — Dashboard & recycle bin

**Status:** todo  
**Phases:** 6 (dashboard), 7 (recycle bin)  
**Depends on:** T1, T3  
**Goal:** The landing dashboard with charts and follow-ups, plus the recycle bin for soft-deleted records.

## Files to create / modify

| File | Action | Contents |
|------|--------|----------|
| `frontend/pages/dashboard` | create | Dashboard landing page (`/`): line chart (deals won and revenue won month by month), bar chart (funnel value by stage), pipeline visual (board summary), recent activity list, follow-ups shown as upcoming or overdue tasks until marked done; all figures recompute when a deal is marked won/lost or a follow-up is added/done; **open pipeline excludes won/lost deals**; won revenue tracked separately month by month |
| `frontend/pages/recycle-bin` | create | Recycle bin page (`/recycle-bin`): view soft-deleted records, restore them (organization restore restores its linked contacts/deals/activities), optionally purge; confirmation states what will happen to linked records |
| `frontend/components/` | edit (from T3) | Charts (line, bar, pipeline visual) if not already abstracted; empty states handled on every screen |

## Behavior details
- Dashboard is visually stunning: at least a line chart, a bar chart, and a pipeline visual
- Figures match the data and reflect a deal marked won/lost and a follow-up added/done
- Follow-ups show on the dashboard as upcoming or overdue until marked done
- Recent activity list includes stage-change entries (“Moved from X to Y”) and logged activities
- Recycle bin: restore sets `deleted_at = NULL` (with linked records for an org restore); purge hard-removes
- Empty states handled (no broken UI)

## Acceptance criteria
- Dashboard renders line chart + bar chart + pipeline visual
- Open pipeline expected revenue excludes won/lost deals
- Won revenue tracked separately month by month
- Follow-ups show as upcoming/overdue until done
- Recycle bin restore + purge work; org restore cascades to linked records
- No broken empty states

## How to verify
- `cd frontend && npm run test` (Vitest dashboard/chart tests) — all pass
- Open dashboard; confirm charts match data, follow-ups listed, figures update after marking a deal won or completing a follow-up
- Open recycle bin; restore and purge a record; confirm linked-record behavior
