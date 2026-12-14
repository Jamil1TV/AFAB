# Page Override: Reports & Financial Calendar

> **Routes:** `/dashboard/reports` (`reports/page.tsx`), `/dashboard/calendar` (`calendar/page.tsx`)
> **Inherits:** `../MASTER.md`

---

## 1. Reports (`/dashboard/reports`)

Financial statements should read like an **audited executive report** — crisp typographic hierarchy, strict numerical column alignment, and zero visual clutter.

- **Page Header:** Title ("Financial Reports") + period toolbar (`Month | Quarter | Year` segmented control) + export actions (`Export CSV` `secondary`, `Download PDF` `primary`) + subtle mono quota pill (e.g., `3 / 10 exports` in `bg-surface-subtle`).
- **Report Type Navigation:** Underline page tabs (`border-b border-border`, `2px` Forest active indicator): **Profit & Loss** · **Cash Flow** · **Period Comparison**.
- **Plan-Gated Notice (when restricted):** Calm editorial banner with gold `PRO` badge (`bg-premium-soft text-premium`) and `premium` upgrade link — never a blurred lock screen with neon glow.
- **Statement Tables (P&L / Operating Inflows & Outflows):**
  - Indented category rows under bold section headers (`Revenue`, `Operating Expenses`, `Net Operating Income`).
  - Double-hairline or `border-t-2 border-foreground/20` bottom **Totals row** (`bg-surface-subtle font-semibold`) following accounting convention.
  - Variance column displays both absolute delta (`+$4,200.00`) and percentage chip (`▲ +8.4%`) in `tabular-nums`.
- **Cash Flow Trend Chart:** Grouped Recharts `BarChart` (Inflows = Forest `#1F5A3F`/`#5FAE85`, Outflows = Petrol `#2A6A75`/`#6FB3BE`, Net line = `--foreground`), horizontal solid hairlines, table fallback toggle.
- **Comparison Cards:** Clean 2-column side-by-side period comparison cards with clear base period vs comparison period labels in `caption` muted text.

---

## 2. Financial Calendar (`/dashboard/calendar`)

- **Top KPI Row (`StatCard`):** 4-cell hairline-divided strip showing scheduled inflows, scheduled outflows, net upcoming impact, and total events this month.
- **Main Layout (`lg:grid-cols-12 gap-4`):**
  - **Calendar Grid (`lg:col-span-8`):** `bg-surface border border-border rounded-xl`.
    - Crisp month switcher (`<bdi>` month/year + Previous/Next/Today controls).
    - Day cells separated by `1px` `border-border` hairlines (true grid ledger look, no individual floating rounded boxes per day).
    - Today marked with a `2px` Forest top accent or Forest circular day numeral (`bg-primary text-primary-foreground`).
    - Selected day highlighted with `bg-primary-soft border-primary/40`.
    - Event dots/pills: semantic colors (`positive` inflow, `negative` bill/expense, `warning` invoice due) always accompanied by short amount or count label on desktop.
  - **Selected-Date Ledger (`lg:col-span-4`):**
    - Sticky side card displaying the chosen date header, daily net total (`tabular-nums`), and chronological list of items with category, status badge, and quick jump to source transaction/invoice.
    - Clean `EmptyState` when no events fall on the selected date.
