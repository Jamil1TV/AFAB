# Page Override: Core Financial Ledgers & CRM

> **Routes:**
> - `/dashboard/transactions` (`transactions/page.tsx`)
> - `/dashboard/expenses` (`expenses/page.tsx`)
> - `/dashboard/revenue` (`revenue/page.tsx`)
> - `/dashboard/invoices` (`invoices/page.tsx`)
> - `/dashboard/customers` (`customers/page.tsx`)
> **Shared components:** `PageHeader`, `PeriodSelector`, `KpiCard`, `QuickAddBar`, `AddTransactionModal`, `DeleteTransactionModal`, `ManageCategoriesModal`, `SplitTransactionModal`, `TransactionDetailDrawer`
> **Inherits:** `../MASTER.md`

---

## 1. Shared Ledger Architecture (All 5 Pages)

Every financial operations page follows the exact same Swiss ledger rhythm so users never re-learn controls between screens:

1. **Page Header:** Title + 1-line subtitle on start; **max 1 `primary` CTA** on end (`+ Add Transaction`, `+ New Invoice`, `+ Add Customer`). Secondary actions (`Export CSV`, `Manage Categories`, `Split`) use `secondary` or `ghost` buttons, or collapse into a `More` menu on `< md` to avoid 5-button crowding (currently an issue on `/dashboard/transactions`).
2. **KPI Band:** Single hairline-divided card (4 cells on Transactions/Revenue/Invoices; 5 cells on Expenses/Customers using `lg:grid-cols-5`). Expenses uses inverted delta semantics (spending drop = `positive`).
3. **Toolbar Strip (`bg-surface border border-border rounded-t-xl px-4 py-3`):**
   - Attached seamlessly above the table (`border-b border-border`), rather than floating as a disconnected card.
   - Start: Search input (`36px`, `<kbd>⌘K</kbd>` hint in mono) + compact filter selects (Type, Category, Status, Group).
   - End: Active filter count + "Reset" text button + view/export actions.
4. **Data Table:**
   - Sticky `thead` in `bg-surface-subtle`, overline labels (`11px` uppercase Latin / `12px` weight 600 Arabic).
   - `44px` comfortable rows (`36px` compact), `1px` `border-border` separators, subtle hover `bg-surface-subtle/60`.
   - **Typography rules inside cells:**
     - Reference / ID codes (`TXN-…`, `INV-2026-0142`, `CST-1001`, `ORD-…`): `IBM Plex Mono` `12.5px`, wrapped in `<bdi>`, with one-click copy icon button (`aria-label`).
     - Monetary columns: end-aligned (`text-end`), `IBM Plex Sans` `tabular-nums`, explicit sign (`+` / `−`).
     - Dates: locale-aware `Intl.DateTimeFormat`, `text-muted-foreground`.
   - **Mobile (`< md`):** Clean stacked ledger cards (`bg-surface border border-border rounded-xl p-4`) preserving key metadata, mono ID, status badge, and amount — zero horizontal page overflow.
5. **Slide-Over Detail Drawer (`440px`, end-edge):**
   - Used for Transaction Detail, Invoice Detail, and Customer Detail.
   - Top summary band (`bg-surface-subtle border-b border-border`): mono ID + status badge + large `tabular-nums` amount.
   - Structured key-value definition rows, notes, audit metadata, order/payment history, and sticky footer action bar.
6. **Modals (Add/Edit, Split, Categories, Delete):**
   - `bg-surface-raised`, `radius-14`, `elevation-2`, sticky header & footer.
   - Inline blur validation + focusable error summary on submit failure.
   - Destructive confirmation modals name the exact record (e.g., *"Delete invoice INV-2026-0142?"*).

---

## 2. Page-Specific Overrides

### Transactions (`/dashboard/transactions`)
- **`QuickAddBar` (NLP Quick Add, shortcut `N`):** Restyle from glowing purple AI bar to a crisp editorial command input (`bg-surface border border-border-strong focus-within:border-primary`), petrol `AI` mono tag + `N` kbd badge, clean inline parsed preview chips (amount, category, date) before confirm.
- **Header button consolidation:** Keep `PeriodSelector` + `Add Transaction` (`primary`) visible; group `Split`, `Categories`, `Export CSV` as clean `secondary` / dropdown actions so header stays balanced in both EN and AR.
- **Tax pill & split indicator:** Subtle neutral/petrol mono badges (`VAT`, `SPLIT`) instead of bright colored pills.

### Expenses & Revenue (`/dashboard/expenses`, `/dashboard/revenue`)
- **Analytics row (`lg:grid-cols-12`):** `8 cols` Area/Bar trend chart (Petrol for Expenses, Forest for Revenue; flat 10% fill, no neon gradient) + `4 cols` Category/Source breakdown (ranked bars + optional ≤5-slice donut).
- **Table + Side Rail (`lg:grid-cols-12`):** `9 cols` ledger table + `3 cols` stacked side cards (Top Categories progress bars using neutral track + Forest/Petrol fill; Recurring Subscriptions list).

### Invoices (`/dashboard/invoices`)
- **Hotspot cleanup:** Currently has **36 hardcoded color hits** (`#0c101c`, `#8b5cf6`, gradients). Migrate all invoice cards, line-item builders, status chips, and signature/seal previews to semantic tokens.
- **Strict Invoice Status Tokens:**
  - `DRAFT` → `neutral` · `SENT` → `secondary-accent` (petrol) · `PAID` → `positive` · `PARTIALLY_PAID` → `warning` · `OVERDUE` → `negative` · `VOID` → `neutral` + line-through amount.
- **Invoice Document Preview / Print:** Always renders on crisp paper-white `#FFFFFF` with dark ink `#1C1B18` (even in dark mode, framed inside a `bg-surface-subtle` container) so wet signature stamps and PDF output match 1:1.

### Customers (`/dashboard/customers`)
- **8/4 Split (`lg:grid-cols-12`):** `8 cols` directory table (or mobile cards) + `4 cols` analytics stack (Customer Status distribution, Top Customers, Live Activity timeline). On `md` tablet, analytics stack arranges in `md:grid-cols-3`.
- **Customer ID (`CST-1001`) & Order ID (`ORD-…`):** Mono pill (`bg-surface-subtle border border-border font-mono text-xs`) + copy button with brief checkmark feedback.
- **Group badges:** `Standard` (neutral), `Business` (petrol-soft), `Premium` (forest-soft), `Enterprise` (premium/gold-soft).
