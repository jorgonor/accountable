# RV ticket: display user attribution in the UI

Handoff for the implementing agent. Read this first, then the sources of truth it points to. The docs below are already updated with the decisions summarized here — implement to match them, and do not re-litigate the decisions. If implementation reveals a contradiction with `docs/spec.md`, stop and flag it rather than silently changing the rules.

## Why this exists

A review found that multi-user attribution was fully *tracked* (backend records `created_by_id` / `updated_by_id` on every organization, contact, deal, and activity) but never *displayed*: `docs/changes/multi-user/plan.md` Phase 2 step 3 ("verify … display user attribution properly") was never done, and the E2E proof only checked API IDs. This ticket is the missing display work. The display agreement has since been decided with the user and written into:

- `docs/spec.md` — "User attribution" concern bullet (canonical summary)
- `docs/specs/auth.md` — "User Attribution" (canonical display rules)
- `docs/specs/activities.md` — the activity collapse rule
- `docs/specs/frontend.md` — "User Attribution Display"
- `docs/specs/dashboard.md`, `organizations.md`, `contacts.md`, `deals.md`, `pipeline.md` — per-area statements
- `docs/changes/multi-user/intent.md` criterion 3 and `plan.md` Phase 2 step 3 + Proof

## Current state (verified when this handoff was written)

- Backend routers (`backend/api/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `dashboard.py`) return `dict(row)` payloads containing `created_by_id` / `updated_by_id` **IDs only — no emails**. Tracking itself is done and tested (`backend/tests/test_attribution.py`): creates set both fields, updates/soft-delete/restore set `updated_by_id`, stage moves write an attributed "Moved from X to Y" activity.
- Frontend types (`frontend/src/types.ts`) carry only the two ID fields on `Organization`, `Contact`, `Deal`, `Activity`. There is no `/api/users` lookup to resolve IDs to emails.
- Nothing in the UI renders attribution today.

## The agreement (do not change)

Users are identified by **email** — the local `users` table stores no other name. Show attribution **only** in these places:

| Surface | What to show |
|---|---|
| Tables: `/organizations`, `/contacts`, `/deals` lists, and the Contacts + Deals sub-tables on organization detail | Each row: **creator email only** (never the last updater, even when different) |
| Organization, contact, deal **detail pages** | The entity's **creator email and last updater email, both always** (even when they are the same person) |
| **Activities** in contact timeline, deal timeline, dashboard Recent activity, dashboard Follow-ups | Creator email; plus last updater email **only when it differs** from the creator. Same person → "Created by \<email\>" only. Different → "Created by \<alice\> and updated by \<bob\>". **This collapse rule applies only to activities.** |
| Everywhere else | **Nothing**: no tags in any form, none on the pipeline board/cards, none in other dashboard sections (metric cards, charts, Pipeline at a glance), none in recycle bin or global-search results |

Notes:

- Stage-change entries are activities (type `note`, "Moved from X to Y", attributed to the user who moved the deal) — the activity rule covers them in deal timelines and dashboard Recent activity automatically.
- Activities are editable (and marking done is an update), so an activity edited/marked by a second user legitimately gains "and updated by …". There is no edit history/audit trail — only the latest updater.
- Legacy rows may have `null` attribution (nullable columns, pre-migration data). Never render "null" or fabricate a user: omit the missing segment gracefully. (For the activity collapse, compare identity — ids when present — not just email strings.)

## Work to do

### 1. Backend: expose emails in payloads

- Add `created_by_email` and `updated_by_email` (`string | null`) alongside the existing ID fields for organizations, contacts, deals, and activities — list, get-one, create, and update responses — and for the activity rows in the dashboard payload (`recent_activities`, `upcoming_follow_ups`, `overdue_follow_ups` in `backend/api/dashboard.py`).
- Resolve id → email with **one** users query per request (build an id→email map), not a query per row. A small shared helper used by the routers beats copying the logic five times; keep the existing `dict(row)` shape and add the two keys.
- Keep returning the IDs (existing backend tests assert on them). Do not accept attribution from request payloads — it always comes from the authenticated user, as today.
- Pipeline payload and recycle-bin payloads do not need emails (nothing displays them there).
- Backend tests: extend `backend/tests/test_attribution.py` (or add cases) asserting the email fields are present and correct on create, change on update by a second user, and appear on dashboard recent-activity and follow-up rows.

### 2. Frontend: types + one shared activity formatter

- `frontend/src/types.ts`: add `created_by_email: string | null` and `updated_by_email: string | null` to `Organization`, `Contact`, `Deal`, `Activity` (match the existing required-but-nullable style; fix test fixtures/mocks accordingly).
- Add a single shared helper/component for the activity rule (e.g. `formatActivityAttribution(activity)` in `frontend/src/lib/`, or a small component used by both Timeline and Dashboard) so the collapse logic exists exactly once. Unit-test it directly: same person → creator only; different → both segments; null handling per the note above.
- Entity details/tables do not need the collapse logic — format them inline ("Created by \<email\>" / "Last updated by \<email\>" as detail fields; creator-only in tables).

### 3. Frontend: render in the specified places only

- **Tables** — `OrganizationsPage.tsx`, `ContactsPage.tsx`, `DealsPage.tsx` (their `ColumnDef` arrays), and the contact/deal column sets in `OrganizationDetailPage.tsx`: show the creator email per row. Placement is your call within brand rules (dedicated "Created by" column vs muted email under the name); it must be plain visible text (not hover/title-only) and must not break sort/search. Creator only — do not add an updater column.
- **Detail pages** — add "Created by" and "Last updated by" entries to the existing `<dl className="detail-grid">` in `OrganizationDetailPage.tsx` (~line 200), `ContactDetailPage.tsx` (~line 189), `DealDetailPage.tsx` (~line 171). Both always shown for the entity itself.
- **Timelines** — `frontend/src/components/Timeline.tsx` (shared by contact and deal detail): render the activity attribution via the shared helper, in the existing meta area. This automatically covers stage-change entries.
- **Dashboard** — `frontend/src/pages/DashboardPage.tsx`: render the same helper in `RecentActivity` (~line 167) **and** `FollowUps` (~line 227). Follow-ups are activities and *do* show attribution under the activity rule — this was an explicit user decision. Add nothing to metric cards, `DashboardCharts`, or `PipelineVisual` ("Pipeline at a glance").
- **Do not touch for attribution**: `frontend/src/components/forms/*.tsx`, `PipelinePage.tsx` / `components/pipeline/*` (board and `DealCard` stay tag-free), `RecycleBinPage.tsx`, global search components, `Layout`/user menu.
- Styling: reuse existing muted meta/detail styles (e.g. `.timeline-meta`, `.detail-grid`); check `docs/BRAND.md` (and load the `brand` skill) before adding any new style. Attribution text is plain content — no icon-only buttons, keep it screen-reader readable.

### 4. Tests and proof (UI-visible, per `plan.md` Proof)

- Vitest: helper unit tests (same/different/null). Update page/dashboard fixtures for the new type fields. Page-level assertions welcome but the E2E below is the real proof.
- Playwright (extend `e2e/tests/07-auth-search-menu.spec.ts` attribution test or add a focused spec): with test auth, Alice creates an organization/contact/deal and logs an activity; Bob edits the entity and edits the activity (edit, don't mark done, so it stays visible in Follow-ups). Assert **visible UI text**:
  - tables show Alice's email as creator and do **not** show Bob's as updater;
  - each detail page shows both Alice (created) and Bob (last updated);
  - contact + deal timelines show "Created by alice… and updated by bob…" for the edited activity, and creator-only for an activity only Alice touched;
  - dashboard Recent activity and Follow-ups show the same activity wording;
  - pipeline page and an open create/edit form contain no "Created by"/"Last updated by" attribution text.
  API `created_by_id`/`updated_by_id` assertions alone do **not** satisfy this ticket.
- Run `npm test` and `npm run check` (see `AGENTS.md`). Every unit test must run in under a second. Test auth only — never touch Supabase or the dev database.

## Acceptance checklist

- [ ] Every table row (3 list pages + 2 organization sub-tables) visibly shows its entity's creator email, never the updater.
- [ ] Organization/contact/deal detail pages visibly show both creator and last-updater emails for the entity.
- [ ] Activities in contact timeline, deal timeline, dashboard Recent activity, and dashboard Follow-ups follow the collapse rule (creator-only when same person; both when different).
- [ ] No attribution in forms, on the pipeline board/cards, other dashboard sections, recycle bin, or search results.
- [ ] Backend payloads carry `created_by_email`/`updated_by_email`; IDs unchanged; attribution still server-derived from the token.
- [ ] `npm test` and `npm run check` pass.
- [ ] `docs/STATUS.md` updated with a short entry when done (repo convention). The spec/intent/plan docs are already correct — only edit them if implementation forces a wording fix, and flag any such change to the user.

## Out of scope

Display names/usernames (emails only for now), audit trail or edit history, showing attribution anywhere beyond the table above, and any change to how attribution is recorded.
