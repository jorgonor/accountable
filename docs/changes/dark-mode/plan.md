# Plan: dark mode

Implements the intent in docs/changes/dark-mode/intent.md, decided by interview (this plan).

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

/* Brand primaries keep their hue; the "-dark" text variants are lightened
   so they read on dark surfaces (BRAND.md: lighten brand colors on dark). */
--sea-dark: #5FD9A8;
--marigold-dark: #FFD17A;
--coral-dark: #F2AE8E;
--cerulean-dark: #5FAFCC;
--raspberry-dark: #F07692;
```

The primaries (`--sea`, `--marigold`, `--coral`, `--cerulean`, `--raspberry`) and fonts/radius stay shared.

## Files that change

- `frontend/src/styles.css` — add `[data-theme="dark"]` token override block + dark variants for every surface that currently hardcodes light colors (row hover, row-late, search input bg, form input bg, modal overlay, toasts, pipeline column header/dragover, empty states, chip borders, link/button text, metric/delta colors, timeline done text, followup overdue bg, badges where needed).
- `frontend/src/components/layout/Layout.tsx` — add the theme toggle button at the top right of the app header.
- `frontend/src/main.tsx` or a small theme module — read `localStorage`, set `data-theme` on `<html>`, expose a setter the toggle calls; write back to `localStorage` on change.
- `frontend/index.html` — inline script that applies the saved theme before React hydrates; switch `color-scheme` / `theme-color` meta.
- `frontend/src/components/charts/LineChart.tsx` — dark overrides for dots (`--ink`), axis labels (`--muted`), baseline (`--line`); keep brand stroke/gradient.
- `frontend/src/components/charts/BarChart.tsx` — dark overrides for axis labels (`--muted`) and baseline (`--line`).
- `frontend/src/components/charts/PipelineVisual.tsx` — dark override for `pv-col` background (`#f4f8f9` → dark surface).
- `docs/spec.md` — §1.2 Brand row: light + dark mode, choice remembered; §2.6 Colors: add dark mode token section; §2.9 Future: remove dark mode from out-of-scope.

## Work phases

1. Token block + dark variants in styles.css; verify light mode unchanged visually.
2. Theme state module + `data-theme` application (inline script in index.html + React setter), toggle button in Layout.
3. Chart dark-mode overrides.
4. spec.md updates.
5. `npm run check` (lint, type-check, secrets, formatting, unit tests — no e2e change) and a manual click-through of dashboard + pipeline in both modes, reload persistence checked.

## Risks and decisions

- Flash of light theme on reload: mitigated by inline script in index.html running before React mounts.
- Contrast in dark mode: keep ink `#CDD8DB` on `#04232E` (≈ 11:1) and brand text variants lightened per BRAND.md; meets spec contrast rules.
- "Colors stay in one place": every color used by a component must reference a CSS token, no new scattered hex overrides.
- Light mode must look exactly as today apart from the toggle: token values for light are unchanged; dark block only activates with `data-theme="dark"`.

## Proof

- `npm run check` passes (lint, tsc, secrets, prettier, Vitest).
- Manual: toggle switches every page to dark and back, choice remembered after reload, charts/pipeline/modals/toasts follow the mode, light mode unchanged.
