# Page Override: Currencies & FX Intelligence

> **Route:** `/dashboard/currencies` (`currencies/page.tsx`)
> **Components:** `LiveMarketTicker`, `FeaturedPairCard`, `FxTrajectoryChart`, `FxConverterWidget`, `BusinessPortfolioImpactCard`, `CurrencyIntelligenceDeck`, `BinanceLiveChart`, `FxInvoiceRiskSimulator`, `FxRateAlerts`, `CurrencyMigrationModal`
> **Inherits:** `../MASTER.md`

---

## 1. Visual Tone: Institutional FX Desk (Not Crypto Trading)

FX screens easily drift into dark-neon crypto aesthetics. Keep AFAB's currency module grounded in **institutional treasury / Bloomberg-meets-Swiss-editorial** discipline:
- Warm alabaster / warm charcoal surfaces (`--surface`, `--surface-subtle`).
- All exchange rates, spreads, pips, and pair codes (`USD/SAR`, `EUR/USD`, `AED/USD`) use **`IBM Plex Mono`** with `tabular-nums` wrapped in `<bdi>`.
- Live status pill: crisp `bg-positive-soft text-positive` dot + `"Live"` text (static dot under `prefers-reduced-motion`; subtle 2s opacity pulse otherwise — no glowing ring).

---

## 2. Layout & Component Overrides

- **Page Header:** Title + live status pill + base-currency switcher (`Base: USD` mono chip opening `CurrencyMigrationModal`).
- **`LiveMarketTicker`:**
  - Single compact `36px` horizontal hairline strip (`bg-surface-subtle border-y border-border`).
  - Pair in `IBM Plex Mono` weight 500 + rate + signed delta (`▲ +0.18%` / `▼ −0.09%`).
  - **Accessibility (ui-ux-pro-max rule):** Include a visible **Pause / Play** toggle button, pause automatically on hover/focus, and render as a static scrollable strip under `prefers-reduced-motion`.
- **Section Tabs:** Underline tabs (`Markets · Intelligence · Live Chart · FX Risk · Alerts · Rates Table`) with `2px` Forest active bar.
- **`FeaturedPairCard` (4-up grid):** Unified hairline cards showing pair code (mono), current rate (24px tabular), 24h delta chip, and thin 1.5px sparkline. Active selected pair gets `border-primary bg-primary-soft/30`.
- **Primary Workspace (`lg:grid-cols-12 gap-4`):**
  - **`FxTrajectoryChart` (`lg:col-span-7`):** Line/area trajectory in Petrol (`#2A6A75` / `#6FB3BE`) with 8% flat fill, crosshair tooltip in `--surface-raised`, timeframe segmented control (`1D · 1W · 1M · 3M · 1Y`).
  - **`FxConverterWidget` (`lg:col-span-5`):** Stacked "From / To" currency fields (`bg-surface-subtle` input boxes, right-aligned tabular numeric entry, mono currency selector), crisp circular swap button centered on the divider, transparent mid-market rate line in mono below.
- **`BinanceLiveChart` (Candlestick / Market view):**
  - Candlestick colors use muted institutional financial semantics: bullish `--positive` (`#15803D` / `#4ADE80`), bearish `--negative` (`#B42318` / `#F97066`), volume bars at 25% opacity. Never neon cyan/magenta.
  - Provide concise OHLC summary strip above chart + accessible table fallback toggle.
- **`BusinessPortfolioImpactCard`, `CurrencyIntelligenceDeck`, `FxInvoiceRiskSimulator`, `FxRateAlerts`:**
  - Standard `--surface` cards with hairline dividers; petrol `AI` tags on narrative intelligence items; interactive sliders styled with Forest track fill (`--primary`); alert threshold badges in `warning-soft` / `positive-soft`.
- **Rates Table:** Full-width Swiss ledger table with search, sticky header, mono pair & rate columns, 24h delta chips, and quick-convert action.
