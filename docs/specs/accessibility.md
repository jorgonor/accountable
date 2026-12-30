# Accessibility checklist (applied during implementation; reviewed against web-design-guidelines)

Part of the Accountable spec. The index is in `docs/spec.md`.

- Icon-only buttons: `aria-label`. Decorative icons: `aria-hidden="true"`.
- Form controls: `<label>` or `aria-label`; labels clickable; correct `type`/`inputmode`; `autocomplete` and meaningful `name`; no paste blocking; `spellCheck={false}` on emails.
- Actions use `<button>`; navigation uses `<a>`; no `<div onClick>`.
- Images: `alt` (or `alt=""` decorative), explicit `width`/`height`, `loading="lazy"` below fold.
- Async updates (toasts, validation): `aria-live="polite"`.
- Semantic HTML first; headings `<h1>`–`<h6>` hierarchical; skip link to main content; `scroll-margin-top` on heading anchors.
- Focus: visible `focus-visible` rings, never `outline-none` without replacement; `:focus-within` for compound controls; sticky overlays must not cover focused element.
- Destructive actions: confirmation dialog, never immediate.
- Modals: Enter/Space closes from the backdrop only when the backdrop itself is the event target; keystrokes in controls inside the dialog (typing a space in a field, activating a button) never close it. Escape and the Close button always work.
- Animations: honor `prefers-reduced-motion`; animate `transform`/`opacity` only; no `transition: all`.
- Text containers: truncate / line-clamp / break-words; flex children `min-w-0`; empty states handled.
- URL reflects state (filters, sort, tabs); deep-link stateful UI.
- `touch-action: manipulation`; `overscroll-behavior: contain` in modals.
- `color-scheme` follows the mode (`light` default, `dark` when chosen); `<meta name="theme-color">` matches the current background; the theme choice lives in the user menu under the initials (a button with an `aria-label`, `aria-haspopup="menu"` and `aria-expanded`; Light/Dark/System are `menuitemradio` options with `aria-checked`, and Escape closes the menu).
- Dates/numbers via `Intl.*`; no hardcoded formats.
- Checkbox groups (organization currencies, import-preview currency picks): each box has its own `<label>`; the group is a `fieldset`/`legend` or `role="group"` with an accessible name. Currency selectors are labelled `<select>`s.
- Expandable audit rows and history/preview tables: rows that reveal values are `<button aria-expanded>`; preview and history tables use real `<table>` semantics with header cells. Fetch errors and rate-save refusals are announced via `aria-live="polite"` and tied to their field where one is at fault.
