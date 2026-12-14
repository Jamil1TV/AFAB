# Page Override: Dashboard Overview & App Shell

> **Routes:** `/dashboard`, plus shared shell `app/[locale]/(dashboard)/layout.tsx`
> **Primary components:** `Sidebar.tsx`, `DashboardHeader.tsx`, `BusinessSwitcher.tsx`, `LifecycleBanners.tsx`, `KpiCard.tsx`, `PeriodSelector.tsx`, `RevenueChart.tsx`, `AIInsightsCard.tsx`, `RecentTransactions.tsx`, `ExpenseCategories.tsx`, `ReminderCard.tsx`, `TopCustomers.tsx`, `UpgradeBanner.tsx`
> **Inherits:** `../MASTER.md` (Density 6/10, Variance 4/10, Motion 3/10)

---

## 1. Shell overrides

### Sidebar (`components/dashboard/Sidebar.tsx`)
- **Width:** `248px` expanded / `64px` collapsed (persist collapsed state in `localStorage`).
- **Surface:** `bg-sidebar` (`#F2EFE9` light / `#161513` dark), `border-e border-border`, zero shadow.
- **Top (`h-14`):** `BusinessSwitcher` trigger — clean AFAB mark + workspace name + chevron (`border-b border-border`). Remove `backdrop-blur` and dark-navy hardcoded backgrounds.
- **Navigation groups (routes unchanged, visual hierarchy improved):**
  1. *(Primary)* **Overview** (`/dashboard`)
  2. **Money** — Transactions · Revenue · Expenses · Invoices · Customers
  3. **Insights** — Reports · Pulse Health · Currencies (`FX` neutral mono tag)
  4. **Intelligence** — AI Assistant (`AI` petrol-soft tag, replacing `Sparkles` + `"new"` purple pill) · Decision Lab (`AI` petrol-soft tag)
  5. **Workspace** — Calendar · Settings
- **Active item:** `bg-primary-soft text-primary-text font-medium` with a `2px` start-edge forest bar (`start-0 inset-y-1.5 bg-primary rounded-full`). Inactive icons `text-muted-foreground`.
- **Upgrade card (Free/Plus only, expanded):** Flat `bg-surface` card with `border border-border` and a subtle `2px` start-edge `bg-premium` gold strip. **Remove** the `crystal-cube.jpg` raster image and purple gradient fill.
- **User footer:** Crisp avatar initials on `bg-surface-subtle`, name + email truncated, upward popover (`elevation-2`). Collapse button at bottom with `rtl:rotate-180`.
- **Mobile (`< lg`):** Off-canvas sheet (`w-[280px]`, `bg-sidebar`, scrim `rgba(20,19,17,0.48)`).

### Top Header (`components/dashboard/DashboardHeader.tsx`)
- **Height:** `56px` (`h-14`), sticky `top-0 z-30`, `bg-surface/95 backdrop-blur-xs border-b border-border`.
- **Start edge:** Mobile menu button (`lg:hidden`) + subtle current route breadcrumb / workspace context on desktop (`hidden lg:flex`).
- **End edge (clean, low-noise utility cluster):**
  1. **Ask Copilot trigger:** Subtle `bg-surface-subtle border border-border-strong` button with `MessageSquareText` icon (petrol accent) + `<kbd>⌘K</kbd>` in `IBM Plex Mono`. Hidden on `/dashboard/ai`.
  2. **Notifications bell:** Ghost icon button + subtle dot indicator (no oversized pulsing badge). Popover `w-80 sm:w-96`, `bg-surface-raised`, hairline item dividers.
  3. **Language switcher (`EN / العربية`) & Theme toggle:** Compact ghost/outline icon buttons with clear tooltips.
  4. **Upgrade CTA (Free/Plus):** `premium` outline button (`border-premium/40 bg-premium-soft text-premium`) — replaces the purple-to-indigo gradient button.

### Lifecycle Banners (`components/dashboard/LifecycleBanners.tsx`)
- Full-width hairline strip directly beneath the header (`border-b border-border`), using semantic `-soft` backgrounds (`warning-soft`, `negative-soft`, `premium-soft`) with 16px Lucide icon + concise copy + single text action link.

---

## 2. Dashboard Page Layout (`app/[locale]/(dashboard)/dashboard/page.tsx`)

Container: `mx-auto max-w-[1280px] px-4 py-6 sm:px-6 space-y-6`. Remove `animate-in fade-in duration-700`.

### Band 1 — Welcome Header
- **Start:** Greeting (`page-title`, 24px/32px, weight 600) + concise subtitle (`small`, `text-muted-foreground`).
- **End:** `PeriodSelector` segmented control (`WEEKLY | MONTHLY | YEARLY`) in `bg-surface-subtle` track (`p-0.5 rounded-lg`) with active white/surface pill.

### Band 2 — Unified KPI Strip (4 Metrics)
- **Architectural shift:** Instead of 4 floating `rounded-2xl` cards with drop shadows and hover lifts, use a **single Swiss-grid KPI band card** (`bg-surface border border-border rounded-xl`) divided internally into 4 equal columns (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:divide-x-reverse divide-border`).
- Each cell (`p-5`):
  - **Top row:** Metric label (`caption`, `text-muted-foreground`) + subtle `16px` icon or ghost "Ask AI" trigger (`opacity-70 hover:opacity-100`, `aria-label="Ask AI about ..."`).
  - **Middle:** Full numeric value (`kpi-value`, 26–28px, weight 600, `tabular-nums`, never truncated with `...`) wrapped in `<bdi>`.
  - **Bottom row:** Delta chip (`▲ +12.4%` in `positive-soft`/`positive` or `▼ −4.2%` in `negative-soft`/`negative`; for **Total Expenses**, down is positive / up is negative) + mini 1.5px sparkline (`48×20px`, `stroke: var(--primary-text)` or semantic hue, zero gradient fill).

### Band 3 — Primary Analytics (`grid-cols-1 lg:grid-cols-12 gap-4`)
- **`RevenueChart` (`lg:col-span-8`):**
  - Header: Title ("Cash Flow & Revenue"), compact inline legend with solid dots (`Revenue` Forest `#1F5A3F` / `#5FAE85`, `Expenses` Petrol `#2A6A75` / `#6FB3BE`), plus subtle "Table" toggle for accessibility.
  - Chart: Recharts `AreaChart` or grouped `BarChart` + net trend line. Horizontal 1px solid `--border` gridlines only. Area fill flat `10%` opacity (no vertical neon gradient).
  - Tooltip: `bg-surface-raised`, `elevation-2`, radius 10, tabular aligned currency values.
- **`AIInsightsCard` (`lg:col-span-4`):**
  - Header: Petrol `AI` mono badge + "Executive Pulse" + link to `/dashboard/pulse`.
  - Body: 3 concise insight rows separated by hairlines (`divide-y divide-border`). Each row shows severity dot + title + 1-line quantified impact + crisp text CTA ("Review →"). Zero purple borders or glowing frames.

### Band 4 — Ledger & Breakdown (`grid-cols-1 lg:grid-cols-12 gap-4`)
- **`RecentTransactions` (`lg:col-span-8`):**
  - Header: "Recent Transactions" + "View all →" link.
  - Compact 44px ledger table: Date (`small`, muted), Description + Category pill, Reference ID (`IBM Plex Mono`, `text-muted-foreground`, optional), Status dot+label, Amount (end-aligned `tabular-nums`, `+` positive / `−` negative).
- **`ExpenseCategories` (`lg:col-span-4`):**
  - **UX upgrade:** Prefer a **horizontal proportional bar + ranked list** (or clean thin donut when ≤5 categories with center total) showing category name, percentage share (`tabular-nums`), and exact currency total. Uses `CHART_SERIES` (Forest, Petrol, Sand, Clay, Slate).

### Band 5 — Action & Relationship Row (`grid-cols-1 lg:grid-cols-2 gap-4`)
- **`ReminderCard`:** Upcoming bills / recurring commitments / due invoices with clear due-date badges (`warning` if ≤3 days, `negative` if overdue) and tabular amounts.
- **`TopCustomers`:** Ranked list with monogram avatar (`bg-surface-subtle`), customer code (`CST-1001` in `IBM Plex Mono`), order count, and end-aligned lifetime revenue.

### Band 6 — Upgrade Banner (Non-Pro only)
- Restrained editorial callout strip (`bg-surface border border-border` with `border-s-2 border-s-premium`), Pro gold tag, concise value statement, and `premium` outline CTA. Never a loud full-bleed purple gradient banner.

---

## 3. States
- **Loading:** Structural skeleton mirroring the 4-cell KPI band + 8/4 analytics cards + ledger rows (replaces full-viewport `AfabLoader` spinner on initial dashboard load).
- **Error:** Centered card inside page container (`border-negative/30 bg-surface`), `AlertCircle` icon in `negative-soft` tile, clear message, and `primary` Retry button.
- **Empty (new workspace):** Calm editorial onboarding card inside the ledger slot prompting first transaction or invoice.
