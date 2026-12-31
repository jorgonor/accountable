# UI & brand

Part of the Accountable spec. The index is in `docs/spec.md`.

**Fonts (Google Fonts; offline fallback to system stack):**
- Headings & body: Instrument Sans
- Accent (tagline/quote): Instrument Serif
- Code, numbers, identifiers: JetBrains Mono

Load with `<link rel="preconnect">` to Google Fonts and `<link rel="preload as="font">` with `font-display: swap` for critical fonts.

**Colors (light mode, the default):**
- Page background: `#F0F4F5`; panels/cards: white; ink: Midnight `#073B4C`
- Primary: Sea Green `#06D6A0` (Midnight text on it)
- Secondary: Marigold `#FFC145` (Midnight text on it)
- Tertiary: Coral `#F78C6B` (Midnight text on it)
- Information: Cerulean `#118AB2` (white text)
- Highlight/alert: Raspberry `#EF476F` (white text)
- Use Sea Green / Marigold / Coral for three side-by-side items; Cerulean fourth, Raspberry fifth.
- Sea Green and Marigold are too bright for small text, so they are darkened for headings and body copy on light backgrounds.

**Colors (dark mode and system mode, selectable via the user menu under initials, remembered in localStorage):**
- Page background: `#04232E`; panels/cards: near-black `#0A1620` (brand: black panels and cards, separated from the page background); ink: Sea Mist `#CDD8DB`
- System mode: automatically follows the device's operating system dark/light preference.
- Brand primaries keep their hue; their text variants are lightened so they read on dark surfaces (Sea Green, Marigold, Coral, Cerulean, Raspberry).
- Muted `#8FA3AB`; lines `#2A414C`; charts, dialogs and messages follow the mode through CSS tokens.
- Text in dark mode meets the same contrast rules as light mode.

**Avoid:** borders on one edge of panels, single-line top page borders, over-used gradients.

**Tone/copy:** Plain business English, short labels, no jargon, no exclamation marks, money always with currency, Title Case headings/buttons, numerals for counts, second person, specific button labels ("Save organization", not "Continue"), error messages include the fix, brand names wrapped `translate="no"`.

**Payments & multi-currency UI:** The Exchange Rates page, import preview, currency selectors, organization currency/address/bank fields, and audit/history tables use the same surfaces and tokens as the rest of the app — white/near-black rounded panels on the `#F0F4F5`/`#04232E` page backgrounds, no single-edge panel borders, no gradient fills. Rates and money figures render in JetBrains Mono (tabular) with `Intl.NumberFormat` currency formatting; the preview's change column is plain signed text, not a new chart series, so no extra brand colors are spent on it. Raspberry (alert) is used for the fetch-failure/throttle message, validation errors stating the fix, and the rates table's "No rate" status tag; Sea Green/Marigold/Coral stay reserved for the dashboard metric cards and chart series. The import preview opens in the shared modal (centered tick column, fetched rates bold), the audit sections are cards with Add/Edit/Remove tags and a soft expanded detail box, and allowed currencies render as soft chips — matching `docs/mockups/payments-multi-currency/`. The "Rates By Exchange Rate API" attribution is small muted text under the rates table (readable in light and dark modes), here because the provider's terms require it where rates are shown. Labels stay specific and plain: "Exchange Rates", "Import Rates", "Confirm Import", "Display Currency", "Audit".

**Chosen mockup:** `docs/mockups/mockup-2-color.html` (screenshot saved beside it as `mockup-2-color.png`). Chosen for its color-led metric cards — one brand color per key figure (Sea Green open pipeline, Marigold expected revenue, Coral won this month, Cerulean follow-ups due, Raspberry deals running late) — which makes the headline numbers scannable at a glance. The layout keeps the dashboard first, with the line chart (revenue won by month) and bar chart (funnel value by stage) side by side, a compact pipeline-at-a-glance visual, and the recent activity / follow-ups lists below. The pipeline board below it uses one column per stage with deal cards showing value, probability, and a late flag, plus board and column totals. Fonts, colors, surfaces, and tone follow the brand (Instrument Sans body/headings, Instrument Serif accent, JetBrains Mono numbers, light/dark/system modes via user menu under initials, `#F0F4F5` / `#04232E` background, white / near-black rounded cards, no single-edge panel borders).
