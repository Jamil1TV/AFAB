# AFAB Design System v2 ("Ledger") — Phased Implementation Plan

> **Branch:** `rebuild_design_system_afab` (strictly isolated from `master` / `main`)
> **Scope:** Web Frontend (`project/frontend`) complete UI/UX rebuild
> **Deferred:** Flutter Mobile (`project/mobile/lib/core/theme/*`) — scheduled only after Web is approved
> **Status:** Awaiting owner sign-off on `MASTER.md`, `pages/*.md`, and `prototypes/dashboard-prototype.html`

---

## 1. Non-Negotiable Guardrails

1. **Git Isolation & Rollback Safety**
   - Work exclusively on `rebuild_design_system_afab`.
   - Never merge, rebase into, commit to, or push `master` / `main` without explicit owner authorization.
   - Commit at the end of every verified phase so any step is recoverable and deleting `rebuild_design_system_afab` restores the original app cleanly.
2. **Zero Functional Regressions**
   - Do **not** alter Spring Boot API contracts (`lib/api/*`), authentication storage/middleware (`lib/auth-store.ts`, `proxy.ts`), Stripe checkout/billing webhooks, plan entitlement limits, or business calculations.
   - Preserve every existing route path, query parameter, i18n message key structure (`messages/en/*.json`, `messages/ar/*.json`), and user action handler.
3. **Zero Hardcoded Palette / Purple Leftovers**
   - Burn down all **597 styling hotspots** identified in the pre-rebuild scan across `project/frontend/{app,components}` down to **0**.
   - Disallow `#8b5cf6`, `#7c3aed`, `#0c101c`, `#080c18`, `#060813`, `purple-*`, `violet-*`, `indigo-*`, decorative `bg-gradient-*`, `font-black`, and `AnimatedStars` anywhere in the rebuilt UI.

---

## 2. Phase Breakdown

### Phase 0 — Owner Sign-Off & Baseline Verification
- **Goal:** Lock open design questions (`MASTER.md §16`) and record a clean build/lint baseline before touching `project/frontend`.
- **Checks:**
  - Verify `git branch --show-current` === `rebuild_design_system_afab`.
  - Run `npm run lint` and `npm run build` in `project/frontend/` to confirm clean pre-rebuild baseline.
- **Gate:** Explicit owner approval of `MASTER.md`, `pages/*.md`, and `prototypes/dashboard-prototype.html`.

---

### Phase 1 — Foundations, Typography, Semantic Tokens & Simplified Appearance
- **Goal:** Establish the *Ledger* token layer, bilingual `IBM Plex` typography, and simplified Appearance engine with zero FOUC.
- **Files Touched:**
  - `project/frontend/app/[locale]/layout.tsx` (replace `Inter`/`Poppins`/`Geist_Mono` + external Google Fonts `<link>` with `next/font/google`: `IBM_Plex_Sans`, `IBM_Plex_Sans_Arabic`, `IBM_Plex_Mono`, `Instrument_Serif`; simplify inline `<head>` appearance bootstrapper)
  - `project/frontend/app/globals.css` (61 hotspots → 0: rewrite `:root` alabaster/forest/petrol/gold tokens, `.dark` warm charcoal tokens, `@theme inline` bridges, `tabular-nums`, RTL rules without uppercase/letter-spacing, hairline `afab-*` compatibility aliases, remove `ai-shimmer-text`, `data-glow`, and font-archetype `!important` overrides)
  - `project/frontend/lib/design-tokens.ts` (update `lightPalette`, `darkPalette`, `CHART_SERIES`, `chartSemantic`, `chartTooltipStyle` to *Ledger* tokens)
  - `project/frontend/lib/appearance.ts` & `project/frontend/components/AppearanceInitializer.tsx` (simplify to Theme + Language + Forest/Petrol/Graphite accent + Comfortable/Compact density + Standard/Large text scale; add schema migration for existing `localStorage["afab_appearance_settings"]` users)
- **Hotspot Burn-Down:** 597 → ~520 (`globals.css` 61 cleared).
- **Verification Gate:** `npm run build` passes; Light/Dark tokens switch cleanly; EN LTR and AR RTL render `IBM Plex Sans` / `IBM Plex Sans Arabic`; zero console errors or FOUC on hard reload.
- **Commit:** `feat(design-system): implement Ledger semantic tokens, IBM Plex fonts, and appearance core`

---

### Phase 2 — Core UI Primitives & App Shell
- **Goal:** Re-skin shared UI primitives and rebuild the persistent dashboard frame (Sidebar, Top Bar, BusinessSwitcher, Banners) per `pages/dashboard.md`.
- **Files Touched:**
  - Active `project/frontend/components/ui/*`: `button.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `dialog.tsx`, `sheet.tsx`, `dropdown-menu.tsx`, `tooltip.tsx`, `separator.tsx`, `avatar.tsx`, `switch.tsx`, `label.tsx`, `skeleton.tsx`, `sonner.tsx`, `chart-container.tsx`, `afab-loader.tsx` (minimal hairline Forest spinner), plus activate `badge.tsx`, `card.tsx`, `tabs.tsx`, `table.tsx`, `kbd.tsx` where helpful
  - `project/frontend/components/dashboard/Sidebar.tsx` (grouped nav, persisted collapse state, `2px` Forest active bar, flat gold-edge upgrade card removing `crystal-cube.jpg`, user footer popover)
  - `project/frontend/components/dashboard/DashboardHeader.tsx` (56px hairline bar, petrol `Ask Copilot ⌘K`, notifications popover, language/theme toggles, gold-outline Upgrade CTA)
  - `project/frontend/components/dashboard/BusinessSwitcher.tsx` (hairline trigger & modal/popover restyle)
  - `project/frontend/components/dashboard/LifecycleBanners.tsx`
  - Shared dashboard composites: `PageHeader.tsx`, `PeriodSelector.tsx`, `KpiCard.tsx`, `StatCard.tsx`, `EmptyState.tsx`, `UpgradeBanner.tsx`
- **Hotspot Burn-Down:** ~520 → ~440.
- **Verification Gate:** Navigate every `/dashboard/*` route in EN & AR, Light & Dark, desktop (`1440px`) + tablet (`768px`) + mobile (`375px` off-canvas drawer); verify `⌘K` opens Copilot drawer and BusinessSwitcher switches active business.
- **Commit:** `feat(shell): rebuild dashboard sidebar, header, KPI primitives, and UI controls`

---

### Phase 3 — Dashboard Overview & Core Financial Ledgers
- **Goal:** Rebuild the Dashboard home page and all 5 primary financial operation modules per `pages/dashboard.md` and `pages/financial-ledgers.md`.
- **Files Touched:**
  - Dashboard home: `app/[locale]/(dashboard)/dashboard/page.tsx`, `RevenueChart.tsx`, `AIInsightsCard.tsx`, `RecentTransactions.tsx`, `ExpenseCategories.tsx`, `ReminderCard.tsx`, `TopCustomers.tsx` (including unified 4-cell KPI band and skeleton loading state)
  - Financial ledgers:
    - `app/[locale]/(dashboard)/dashboard/transactions/page.tsx` (16 hotspots) + `QuickAddBar.tsx` + `AddTransactionModal.tsx` (12 hotspots) + `DeleteTransactionModal.tsx` + `ManageCategoriesModal.tsx` + `SplitTransactionModal.tsx` + `TransactionDetailDrawer.tsx`
    - `app/[locale]/(dashboard)/dashboard/expenses/page.tsx`
    - `app/[locale]/(dashboard)/dashboard/revenue/page.tsx` (12 hotspots)
    - `app/[locale]/(dashboard)/dashboard/invoices/page.tsx` (36 hotspots; strict status tokens + crisp white document preview)
    - `app/[locale]/(dashboard)/dashboard/customers/page.tsx` (directory table + mobile cards + 8/4 analytics + modals/drawer)
- **Hotspot Burn-Down:** ~440 → ~310.
- **Verification Gate:** Test CRUD flows (add/edit/split/delete transaction, create/preview invoice, add customer & order, CSV export) in EN & AR, Light & Dark; confirm zero horizontal overflow on 375px mobile; `npm run lint` & `npm run build` pass.
- **Commit:** `feat(ledgers): rebuild dashboard overview, transactions, expenses, revenue, invoices, and customers`

---

### Phase 4 — Reports, Financial Calendar & Currencies FX Desk
- **Goal:** Rebuild financial statements, calendar ledger, and institutional FX workspace per `pages/reports-and-calendar.md` and `pages/currencies.md`.
- **Files Touched:**
  - `app/[locale]/(dashboard)/dashboard/reports/page.tsx` (P&L statement hierarchy, Cash Flow grouped bar chart, Period Comparison, CSV/PDF triggers)
  - `app/[locale]/(dashboard)/dashboard/calendar/page.tsx` (hairline grid + sticky selected-date ledger)
  - `app/[locale]/(dashboard)/dashboard/currencies/page.tsx` + `components/currencies/*` (9 files: `LiveMarketTicker` with pause/reduced-motion controls, `FeaturedPairCard`, `FxTrajectoryChart`, `FxConverterWidget`, `BinanceLiveChart`, `BusinessPortfolioImpactCard`, `CurrencyIntelligenceDeck`, `FxInvoiceRiskSimulator`, `FxRateAlerts`) + `components/settings/CurrencyMigrationModal.tsx`
- **Hotspot Burn-Down:** ~310 → ~250.
- **Verification Gate:** Verify Reports tabs + PDF/CSV download, Calendar date selection in LTR & RTL, FX converter calculations, Pause/Play on ticker, and Candlestick chart tooltips in Light & Dark.
- **Commit:** `feat(analytics-fx): rebuild reports, calendar, and institutional currencies desk`

---

### Phase 5 — AI Copilot, Pulse Health & Decision Lab Studio
- **Goal:** Replace neon/purple AI aesthetics with the calm Petrol institutional analyst language across all AI and React Flow surfaces per `pages/ai-and-studio.md`.
- **Files Touched:**
  - `app/[locale]/(dashboard)/dashboard/ai/page.tsx` + `components/ai/*` (14 files including `GlobalCopilotDrawer`, `CopilotWelcome`, `CopilotMessageBubble`, `CopilotThinkingCard`, `CopilotMarkdown`, `CopilotChartCard`, `CopilotActionDraftCard`, `BusinessMemoryDrawer`, `AiModelStatusBadge`)
  - `app/[locale]/(dashboard)/dashboard/pulse/page.tsx` (weekly briefing, 6-dimension Financial Health Guardian meters, semantic insight cards)
  - `app/[locale]/(dashboard)/dashboard/decision-lab/page.tsx` + `components/ai/studio/studio-theme.ts` (26 hotspots → 0) + `FinancialStudioNode.tsx` + `StudioWorkspace.tsx` + remaining 8 studio panels/modals + `.afab-studio-canvas` in `globals.css`
- **Hotspot Burn-Down:** ~250 → ~180.
- **Verification Gate:** Verify Copilot chat streaming/markdown/action cards + `Ctrl+K` drawer, Pulse filtering & dismiss/snooze, Decision Lab Scenario sliders/charts, and Visual Studio React Flow canvas in both Light & Dark modes.
- **Commit:** `feat(ai-studio): rebuild copilot, pulse health, and decision lab studio in Ledger theme`

---

### Phase 6 — Settings, Simplified Appearance & Subscription Plans
- **Goal:** Rebuild all settings screens, ship the simplified Appearance customizer, clean up high-hotspot PDF/Signature screens, and restyle Plans per `pages/settings-and-plans.md`.
- **Files Touched:**
  - `app/[locale]/(dashboard)/dashboard/settings/layout.tsx` & `[...slug]/page.tsx`
  - `components/settings/AppearanceSettings.tsx` (20 hotspots → 0; remove custom hex/fonts/radius/glow, keep Light/Dark/System + Language + Forest/Petrol/Graphite + Density + Text Scale)
  - `components/settings/SignatureSettings.tsx` (39 hotspots → 0; crisp white paper canvas)
  - `components/settings/DataExportSettings.tsx` (37 hotspots → 0) + `ExportPeriodModal.tsx` (21 hotspots → 0)
  - `components/settings/GeneralSettings.tsx`, `BusinessProfile.tsx`, `SecuritySettings.tsx` (12 hotspots → 0), `EditProfileModal.tsx`, `DeleteAccountModal.tsx`
  - `components/plans/PlansScreen.tsx` (15 hotspots → 0; flat Pro gold-edge tier card) + `BusinessAllocationModal.tsx` + `CancelSubscriptionModal.tsx`
- **Hotspot Burn-Down:** ~180 → ~65.
- **Verification Gate:** Verify Appearance switches persist across reload without FOUC; test signature drawing & Excel/PDF export; verify Plans trial/tier UI & modals.
- **Commit:** `feat(settings-plans): simplify appearance customizer and rebuild settings, export, signature, and plans`

---

### Phase 7 — Public Landing, Auth, Onboarding & System States
- **Goal:** Deliver the spacious Density 3/10 editorial experience on public, authentication, and fallback routes, retiring `AnimatedStars` per `pages/landing-and-auth.md`.
- **Files Touched:**
  - `app/[locale]/page.tsx` + `components/home/*` (`navbar.tsx`, `hero-section.tsx`, `dashboard-mockup.tsx` 12 hotspots → 0, `logos-section.tsx`, `features-section.tsx`, `how-it-works-section.tsx`, `stats-testimonial-section.tsx`, `cta-section.tsx`)
  - `app/[locale]/(auth)/layout.tsx`, `login/page.tsx`, `signup/page.tsx`, `forgot-password/page.tsx`, `reset-password/page.tsx`, `verify-email/page.tsx`, `onboarding/page.tsx` + `components/auth/*` (`auth-hero-graphic.tsx` 16 hotspots → 0, `PasswordStrengthIndicator.tsx`, `GoogleAuthButton.tsx`, etc.)
  - `app/[locale]/not-found.tsx` (25 hotspots → 0), `app/[locale]/error.tsx`, `app/[locale]/loading.tsx`, `app/[locale]/(dashboard)/maintenance/page.tsx`
  - Delete `components/animated-stars.tsx` (after confirming zero remaining imports) and remove unused legacy `LoginCard`/`SignupCard`/`HeroSection` if confirmed unreferenced
- **Hotspot Burn-Down:** ~65 → **0**.
- **Verification Gate:** Verify Landing hero/mockup in EN (with `Instrument Serif`) & AR (`IBM Plex Sans Arabic`); test login/2FA OTP/signup/onboarding flows (password paste allowed); verify 404/maintenance pages.
- **Commit:** `feat(public-auth): rebuild landing, auth split layout, onboarding, and system pages`

---

### Phase 8 — Full QA, Automated Token Audit & Final Review
- **Goal:** Guarantee zero regressions, zero forbidden colors/gradients, full accessibility/RTL/responsive compliance, and prepare clean branch for owner inspection.
- **Automated Audit Commands (`project/frontend/`):**
  1. Confirm **0 matches** for `#8b5cf6|#7c3aed|#0c101c|#080c18|#060813|purple-|violet-|indigo-|bg-gradient|from-purple|font-black` across `app/` and `components/`.
  2. Confirm **0 raw hex colors** (`#[0-9a-fA-F]{6}`) inside `app/` and `components/` (excluding paper-white `#FFFFFF` invoice/signature canvas if explicitly documented or tokenized as `--paper`).
  3. Run `npm run lint` and `npm run build` — both must pass with 0 errors.
- **Manual Matrix Check:**
  - Routes spot-checked across **Light / Dark**, **EN (LTR) / AR (RTL)**, and **375px / 768px / 1024px / 1440px** viewports.
  - Keyboard navigation, visible focus rings, `Esc` modal closing, `prefers-reduced-motion`, and contrast spot checks.
- **Final Owner Review:** Present branch summary + before/after notes. Wait for owner approval before merging `rebuild_design_system_afab` into `master`.

---

## 3. Future Phase (Out of Scope for Current Branch)

- **Mobile Design Parity (`project/mobile`):** Once Web *Ledger* v2 is approved and merged, port the exact Stone/Forest/Petrol/Gold palette tokens, `IBM Plex Sans` + `IBM Plex Sans Arabic` + `IBM Plex Mono` typography, and flat hairline card/KPI patterns into `project/mobile/lib/core/theme/afab_colors.dart`, `appearance_settings.dart`, `appearance_theme_builder.dart`, and `shared/widgets/*`.
