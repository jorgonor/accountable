# Plan: dark mode

Implements docs/changes/dark-mode/intent.md. Light mode stays the default; the app remembers the choice in localStorage; no new unit or end-to-end tests (per decision, this feature is not key and the suite is already large). Proof is `npm run check` plus manual verification.

## Decisions (from interview)

- Toggle: icon-only sun/moon button at the top right of the Layout app header, on every page, with `aria-label` ("Switch to dark mode" / "Switch to light mode").
- Persistence: `localStorage` key `accountable-theme` (`light` | `dark`), default light, no `prefers-color-scheme` following.
- Application: `data-theme="dark"` on `<html>`, read by an inline script in index.html before React renders (no flash of light mode on reload); `<meta name="theme-color">` and `color-scheme` switch with the mode.
- Tokens: a dark-mode block in styles.css keyed on `[data-theme="dark"]` (or `.dark`), values per BRAND.md dark surfaces plus a complete token set suggested below.
- Charts: hardcoded SVG colors in LineChart / BarChart / PipelineVisual get dark-mode overrides so line, dots, axes, baseline and legend read in both modes.
- No new dependencies.
- spec.md is updated so light mode is no longer "only" and dark mode is removed from the future/out-of-scope list.
- No new unit test and no new e2e test for this change (per interview: feature not key, test suite already large); proof is `npm run check` passing plus the existing screenshot artifacts if regenerated.

## Dark token block (suggested values)

Light values stay as today. Dark block keyed on `html[data-theme="dark"]`:

```css
--bg: #04232E;        /* page background, per BRAND.md */
--ink: #CDD8DB;       /* Sea Mist, per BRAND.md */
--muted: #8FA3AB;
--line: #2A414C;
--card: #0A1620;      /* near-black cards, distinct from page bg */

## Files that change

- `frontend/src/styles.css` — add a `[data-theme="dark"]` token override block plus dark variants for every surface that currently hardcodes light colors (row hover, row-late highlight, search input background, form input background, modal overlay, toasts, pipeline column header/dragover, empty states, chip borders, link/button text, metric/delta colors, timeline done text, follow-up overdue background, badges where needed). Light-mode token values are unchanged.
- `frontend/src/lib/theme.ts` (new) — theme module: reads `localStorage` key `accountable-theme` (`light` | `dark`, default `light`), sets `data-theme` on `<html>`, exposes a setter the toggle calls, writes the choice back to `localStorage` on change. No `prefers-color-scheme` following.
- `frontend/src/components/layout/Layout.tsx` — add the icon-only theme toggle at the top right of the app header featuring clean SVG sun/moon icons, with `aria-label` ("Switch to dark mode" / "Switch to light mode"), on every page.
- `frontend/index.html` — inline script that applies the saved theme before React mounts (no flash of light mode on reload); switch `color-scheme` and `<meta name="theme-color">` with the mode.
- `frontend/src/components/charts/LineChart.tsx` — dark-mode overrides for dots (`--ink`), axis labels (`--muted`), baseline (`--line`); brand stroke/gradient keep their hue.
- `frontend/src/components/charts/BarChart.tsx` — dark-mode overrides for axis labels (`--muted`) and baseline (`--line`).
- `frontend/src/components/charts/PipelineVisual.tsx` — dark-mode override for `pv-col` background (`#f4f8f9` → dark surface).
- `docs/spec.md` — already updated: Brand row says light mode is the default with a remembered toggle; §2.6 has light and dark color subsections; §2.7 `color-scheme` follows the mode; dark mode removed from the future/out-of-scope list.

## Order of work

Phase 1 — Tokens (light mode unchanged)
- Add the `[data-theme="dark"]` token block to styles.css with dark values per BRAND.md/spec.md (page bg `#04232E`, cards `#0A1620`, ink `#CDD8DB`, muted `#8FA3AB`, lines `#2A414C`, lightened brand text variants).
- Add dark variants for every surface that currently hardcodes a light color.
- Verify light mode is visually identical.

Phase 2 — Theme state and toggle
- Create `frontend/src/lib/theme.ts`: read `localStorage`, apply `data-theme` to `<html>`, expose setter, persist changes.
- Add inline script in `frontend/index.html` to apply the saved theme before React mounts; switch `color-scheme` / `theme-color` meta.
- Add the icon-only toggle button to the top right of `Layout.tsx` app header with `aria-label`.

Phase 3 — Charts follow the mode
- Add dark overrides in LineChart.tsx, BarChart.tsx, PipelineVisual.tsx so SVG elements read in both modes.

Phase 4 — Verification (no new tests)
- Run `npm run check` (lint, `tsc --noEmit`, secrets, prettier, existing Vitest suites).
- Manual click-through: toggle switches every page to dark and back, choice remembered after a reload, charts/pipeline/modals/toasts follow the mode, light mode unchanged apart from the toggle.

## Risks

- Flash of light theme on reload — mitigated by the inline script in index.html running before React mounts.
- Contrast in dark mode — ink `#CDD8DB` on `#04232E` is ≈ 11:1; brand text variants are lightened per BRAND.md so they read on dark surfaces; meets the same contrast rules as spec.md.
- Colors stay in one place — every color used by a component references a CSS token; no scattered hex overrides are introduced.
- Light mode must look exactly as today apart from the toggle — light token values are unchanged; the dark block only activates with `data-theme="dark"`.

## Proof

- `npm run check` passes (lint, `tsc --noEmit`, secrets, prettier, existing Vitest unit tests). No new unit or end-to-end tests are added for this change.
- Manual verification: toggle works on every page, choice is remembered after a reload, charts/pipeline/modals/toasts follow the mode, light mode is unchanged apart from the toggle.
