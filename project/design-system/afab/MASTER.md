# AFAB Design System — MASTER (v2 "Ledger")

> **Status:** DRAFT — awaiting owner approval. No application code has been changed.
> **Branch:** `rebuild_design_system_afab` (isolated from `master`).
> **Pattern:** ui-ux-pro-max *Master + Overrides*. This file is the global source of truth.
> When building a page, read this file, then `pages/<page>.md`. If a page file exists, its rules **override** this file; otherwise this file applies unchanged.

---

## 0. How this spec was produced

Generated with the `ui-ux-pro-max` skill (`.agents/skills/ui-ux-pro-max`, `search.py`) and then curated against the owner's brief.

| Skill query | Result used | Owner decision applied |
|---|---|---|
| `--design-system "fintech accounting saas warm editorial" --variance 4 --motion 3 --density 6` | Dials, pattern, motion tier, checklist | Rejected the auto-picked *Dark Mode (OLED)* navy style and Calistoga heading font — they conflict with the brief |
| `--domain style` | `minimalism-and-swiss-style` + `financial-dashboard` + `data-dense-dashboard` | Adopted as the structural base |
| `--domain color` | Banking/Traditional Finance (ink + muted gold) | Re-tinted warm: alabaster/stone surfaces, forest primary, petrol secondary, gold reserved for Pro |
| `--domain typography` / `google-fonts` | *Financial Trust* — IBM Plex Sans; IBM Plex Sans Arabic; Instrument Serif | Adopted (Plex Mono for identifiers) |
| `--stack shadcn` | Semantic variables in `:root` + `.dark`, exposed via Tailwind v4 `@theme inline`; no hard-coded palette classes | Adopted as the token architecture |
| `--stack nextjs` | `next/font` for all fonts, applied on layout | Adopted |
| `--domain ux` | Focus states, error summary, inline validation, color-not-only, reduced motion, toasts, table overflow | Adopted as rules (§11) |
| `--domain chart` | Line for trends, donut only ≤5 slices, table fallback | Adopted (§9) |

The skill's guidance is treated as a recommendation, never as an override of the owner's brief.

> **Repository Audit Baseline (pre-rebuild):** Static scan across `project/frontend/{app,components}` found **597 hardcoded styling hotspots** (`#8b5cf6`, `#7c3aed`, `#0c101c`, `#080c18`, `#060813`, `purple-`, `violet-`, `indigo-`, `bg-gradient`, `shadow-lg`, `backdrop-blur`, `font-black`), led by `globals.css` (61), `SignatureSettings.tsx` (39), `DataExportSettings.tsx` (37), `invoices/page.tsx` (36), `studio-theme.ts` (26), `not-found.tsx` (25), `ExportPeriodModal.tsx` (21), and `AppearanceSettings.tsx` (20). All 597 hotspots are scheduled for removal across Phases 1–8.

---

## 1. Identity

**Name:** *Ledger* — premium institutional financial software.
**Feeling:** calm, exact, trustworthy, quietly expensive. Like a well-made ledger book or a private-bank statement — not a crypto app.

**Design principles**
1. **Numbers first.** Money is the content. Typography, alignment and tabular figures do the work that gradients and glows used to do.
2. **Structure over decoration.** Swiss grid, hairline borders, generous but disciplined whitespace. Depth comes from surface tone, not shadow.
3. **One accent, used sparingly.** Forest green marks the primary action and the current location. Nothing else competes.
4. **Meaning is never color alone.** Every profit/loss/status carries a sign, an icon or a word.
5. **Bilingual by construction.** Every component is designed for English LTR and Arabic RTL at the same time, not mirrored after the fact.

**Banned (anti-patterns)**
- Purple / violet / indigo anywhere in the UI. Blue→purple or any decorative gradient.
- Neon glows, `text-shadow` glows, animated gradient borders, "aurora" backgrounds, starfields.
- Glassmorphism / `backdrop-blur` on content surfaces (allowed only on the sticky top bar at ≤8px and on modal scrims).
- Drop shadows on resting cards. `shadow-lg` hover lifts. `font-black` / `font-extrabold`.
- Emoji as icons. Raster icons. Mixed icon stroke weights.
- Hard-coded hex values or Tailwind palette classes (`bg-gray-50`, `text-emerald-600`, `bg-[#…]`) inside components — only semantic tokens.

---

## 2. Design dials

| Dial | App (dashboard, settings) | Landing / Auth |
|---|---|---|
| Variance | 4 / 10 — balanced, predictable grid | 4 / 10 |
| Motion | 3 / 10 — subtle state transitions only | 3 / 10 |
| Density | **6 / 10** — standard-dense, scannable | **3 / 10** — spacious, editorial |

---

## 3. Color

### 3.1 Raw palette (reference only — never use directly in components)

| Family | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Stone** (warm neutral) | `#FAF9F6` | `#F5F3EE` | `#ECE8E0` | `#DDD7CC` | `#B9B2A5` | `#8F887C` | `#6B655B` | `#504B43` | `#36332E` | `#1F1D1A` | `#141311` |
| **Forest** (brand) | `#EEF5F0` | `#D5E7DB` | `#AACFB7` | `#78B190` | `#4C8F6A` | `#2F7351` | `#225C41` | `#1C4A35` | `#173B2B` | `#112C21` | `#0A1C15` |
| **Petrol** (secondary) | `#ECF4F5` | `#D0E4E7` | `#A3C9CF` | `#6FA7B0` | `#43848F` | `#2A6A75` | `#1F5560` | `#1A4650` | `#163A42` | `#112D34` | `#0A1D22` |
| **Gold** (Pro only) | `#FBF6EA` | `#F4E7C6` | `#E8D095` | `#D9B464` | `#C99A3F` | `#AD7F29` | `#8C6420` | `#6E4E1C` | `#563D18` | `#3F2D13` | `#271C0B` |

Semantic hues (profit/loss/warning) use their own scales: **Green** `#15803D / #4ADE80`, **Red** `#B42318 / #F97066`, **Amber** `#B45309 / #F5B54A`.

### 3.2 Semantic tokens

All tokens are CSS custom properties defined in `app/globals.css` under `:root` (light) and `.dark` (dark), exposed to Tailwind with `@theme inline` (`--color-<token>: var(--<token>)`). Contrast ratios measured on the surface they normally sit on.

#### Surfaces & text

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `#F7F5F0` alabaster | `#131210` warm charcoal | Page canvas |
| `--surface` (`--card`) | `#FFFFFF` | `#1B1A17` | Cards, tables, panels |
| `--surface-subtle` | `#F2EFE8` | `#171614` | Table header, inset panels, input fill, toolbar |
| `--surface-raised` (`--popover`) | `#FFFFFF` | `#22201D` | Popovers, menus, modals, drawers |
| `--sidebar` | `#F2EFE9` | `#161513` | App sidebar |
| `--border` | `#E4DFD5` | `#2C2A26` | Default hairline (1px) |
| `--border-strong` | `#D2CBBE` | `#3B3833` | Input borders, dividers that must read at 3:1 vs fill |
| `--foreground` | `#1C1B18` (16.4:1) | `#EDEAE3` (14.8:1) | Headings, primary text, numbers |
| `--text-secondary` | `#57534B` (7.4:1) | `#B8B2A7` (8.6:1) | Body copy, table cells |
| `--muted-foreground` | `#77716A` (4.8:1) | `#8F897F` (5.1:1) | Captions, labels, helper text — never below 12px |
| `--text-disabled` | `#B1AA9E` | `#5A5650` | Disabled labels (exempt from contrast) |

#### Brand & accents

| Token | Light | Dark | Use |
|---|---|---|---|
| `--primary` | `#1F5A3F` forest (white text 7.9:1) | `#2F7351` (white text 5.3:1) | Primary button fill, selected states, active nav marker |
| `--primary-hover` | `#194A34` | `#378260` | Hover fill |
| `--primary-foreground` | `#FFFFFF` | `#FFFFFF` | Text on primary |
| `--primary-text` | `#1F5A3F` | `#7FC09C` | Links, active nav label/icon on neutral surfaces |
| `--primary-soft` | `#E7F0EA` | `#1C2B23` | Soft button, selected row, active nav background |
| `--secondary-accent` (petrol) | `#1F5560` | `#6FB3BE` | Secondary data series, info, AI/Insights labels |
| `--secondary-accent-soft` | `#E3EEF0` | `#18282B` | Info badges, AI panel tag |
| `--premium` (gold) | `#8C6420` (text 5.6:1) | `#D9B464` | **Pro / Executive only** — plan badges, upgrade card edge |
| `--premium-soft` | `#F7EEDA` | `#2A2316` | Pro badge fill |
| `--ring` | `#1F5A3F` | `#7FC09C` | Focus ring (2px + 2px offset) |

#### Financial semantics (locked — not affected by accent presets)

| Token | Light | Dark | Rule |
|---|---|---|---|
| `--positive` | `#15803D` | `#4ADE80` | Profit, inflow, increase-good. Always with `▲`/`+` |
| `--positive-soft` | `#E8F5EC` | `#15281C` | Delta chip fill |
| `--negative` | `#B42318` | `#F97066` | Loss, outflow, overdue, destructive. Always with `▼`/`−` |
| `--negative-soft` | `#FBECEA` | `#2E1A17` | |
| `--warning` | `#B45309` | `#F5B54A` | Due soon, limits near, pending |
| `--warning-soft` | `#FCF1E3` | `#2C2213` | |
| `--neutral` | `#6B655B` | `#A39D92` | Unchanged, draft, informational |
| `--neutral-soft` | `#F0EDE7` | `#24221F` | |

> **Brand-green vs profit-green.** The brand forest (`#1F5A3F`, blue-leaning, desaturated) and the profit green (`#15803D`, vivid, yellow-leaning) are intentionally distinct. Brand green is used for **actions and location**; profit green appears only **next to numbers** with a sign or arrow. A primary button is never placed inside a delta chip and a delta chip is never used as a button.

### 3.3 Data-visualization palette

Ordered, colorblind-checked, works on both themes. Charts read from `lib/design-tokens.ts` → `CHART_SERIES`.

| # | Name | Light | Dark | Default role |
|---|---|---|---|---|
| 1 | Forest | `#1F5A3F` | `#5FAE85` | Revenue / primary series |
| 2 | Petrol | `#2A6A75` | `#6FB3BE` | Expenses / comparison series |
| 3 | Sand | `#C2A878` | `#CDB68A` | Third category |
| 4 | Clay | `#A0614A` | `#C98A72` | Fourth category |
| 5 | Slate | `#6B7280` | `#9CA3AF` | Fifth category |
| 6 | Stone | `#B9B2A5` | `#5A5650` | "Other" / remainder |

Profit/loss in charts use `--positive` / `--negative` (bars above/below zero), never series colors.

### 3.4 Accent presets (Appearance settings)

Only the brand accent can change; surfaces and financial semantics stay locked.

| Preset | Light primary | Dark primary | Notes |
|---|---|---|---|
| **Forest** (default) | `#1F5A3F` | `#2F7351` | Signature |
| **Petrol** | `#1F5560` | `#2A6A75` | Secondary accent swaps to Forest |
| **Graphite** | `#2B2925` | `#E7E3DB` (dark text) | Monochrome Swiss mode |

---

## 4. Typography

### 4.1 Families (loaded with `next/font/google`, applied once in `app/[locale]/layout.tsx`)

| Role | Family | Weights | Notes |
|---|---|---|---|
| UI / body (Latin) | **IBM Plex Sans** | 400, 500, 600 | `--font-sans` |
| UI / body (Arabic) | **IBM Plex Sans Arabic** | 400, 500, 600 | Same foundry & proportions; selected via `:lang(ar)` / `[dir=rtl]` |
| Identifiers | **IBM Plex Mono** | 400, 500 | `--font-mono` — transaction IDs, invoice refs (`INV-2026-0142`), customer codes (`CST-1001`), FX rates, IBAN/account fragments, API keys |
| Marketing display (Latin only, optional) | **Instrument Serif** | 400, 400 italic | Landing hero + section headlines only. In Arabic falls back to IBM Plex Sans Arabic 600 |

```css
--font-sans: var(--font-plex-sans), var(--font-plex-arabic), ui-sans-serif, system-ui, sans-serif;
--font-arabic: var(--font-plex-arabic), var(--font-plex-sans), sans-serif;
--font-mono: var(--font-plex-mono), ui-monospace, monospace;
--font-display: var(--font-instrument-serif), var(--font-plex-sans), serif;
```

### 4.2 Numerals

- `body { font-variant-numeric: tabular-nums; }` globally — columns of money align.
- Amounts use IBM Plex **Sans** with tabular figures (not mono). Mono is reserved for identifiers.
- Currency formatting always via `Intl.NumberFormat(locale, { style: 'currency' })` (existing `lib/currency.ts`). Arabic UI uses Latin digits by default (`ar-u-nu-latn`) for financial legibility — owner to confirm (see Open Questions).
- Negative amounts: `−1,240.00` with true minus `U+2212` and `--negative` color; never parentheses-only.
- Numbers in RTL are wrapped in `<bdi>` / `dir="ltr"` spans so signs and currency codes do not flip.

### 4.3 Scale (app, density 6)

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 56 / 60 (mobile 40/44) | Instrument Serif 400 | −0.01em | Landing hero only |
| `headline` | 36 / 44 (mobile 28/36) | Plex Sans 600 or Instrument Serif | −0.015em | Landing sections, auth headline |
| `page-title` | 24 / 32 | 600 | −0.01em | One per page |
| `section-title` | 16 / 24 | 600 | 0 | Card/section headers |
| `kpi-value` | 28 / 36 (compact 24/32) | 600 | −0.01em | Headline figures |
| `body` | 14 / 22 | 400 | 0 | Default UI text |
| `body-strong` | 14 / 22 | 500 | 0 | Table primary cell, nav |
| `small` | 13 / 20 | 400 | 0 | Secondary cells, descriptions |
| `caption` | 12 / 16 | 500 | 0 | Labels, helper text, chips |
| `overline` | 11 / 16 | 600 | +0.06em, UPPERCASE | Table headers, section eyebrow (**Latin only**) |
| `mono` | 12.5 / 18 | Plex Mono 500 | 0 | Identifiers |

**Arabic adjustments** (`[dir=rtl]`): line-height +12% on body/small, **no letter-spacing, no uppercase** (overline becomes 12/18 weight 600), minimum Arabic body size 14px.

Weights allowed: 400 / 500 / 600. No 700+ in the app shell (landing display may use 700 Plex Sans for Arabic headlines only).

---

## 5. Spacing, grid, layout

### 5.1 Spacing scale (4px base)

`--space-1: 4px · 2: 8px · 3: 12px · 4: 16px · 5: 20px · 6: 24px · 8: 32px · 10: 40px · 12: 48px · 16: 64px · 24: 96px · 32: 128px`

| Context | App (density 6) | Compact mode | Landing/Auth (density 3) |
|---|---|---|---|
| Card padding | 20px | 16px | 32px |
| Grid gap | 16px | 12px | 24–32px |
| Section gap (vertical) | 24px | 20px | 96–128px |
| Table row height | 44px | 36px | — |
| Control height (input/button) | 36px (sm 32, lg 40) | 32px | 44px |

### 5.2 App shell

```
┌──────────────┬──────────────────────────────────────────────┐
│  Sidebar     │ Top bar 56px (sticky, surface, hairline)      │
│  248px       ├──────────────────────────────────────────────┤
│  (64px       │ Content  max-width 1280px, px 24 (mobile 16)  │
│  collapsed)  │ Page header → content grid (12 col, gap 16)   │
└──────────────┴──────────────────────────────────────────────┘
```

- Sidebar is on the **start** edge (left in LTR, right in RTL) — use logical properties only (`ps-`, `me-`, `start-0`, `border-e`).
- Breakpoints: `sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`. Below `lg` the sidebar becomes an off-canvas sheet; a bottom bar is **not** used on web.
- 12-column grid. Standard compositions: KPI band 4×3 cols; analytics 8 + 4; tables full or 8 + 4.

### 5.3 Navigation information architecture (routes unchanged, regrouped)

| Group | Items (existing routes) |
|---|---|
| — | Overview `/dashboard` |
| **Money** | Transactions · Revenue · Expenses · Invoices · Customers |
| **Insights** | Reports · Pulse · Currencies |
| **Intelligence** | AI Assistant · Decision Lab |
| **Workspace** | Calendar · Settings |

Top & footer of sidebar: `BusinessSwitcher` remains pinned at the sidebar top (`h-14`, hairline divider); Free/Plus upgrade card uses a flat surface with a gold start-edge (removing the `crystal-cube.jpg` raster image and purple gradient); footer holds user menu and collapse toggle.

---

## 6. Shape, elevation, borders

| Element | Radius |
|---|---|
| Badges, chips, checkboxes | 6px |
| Buttons, inputs, selects, segmented controls | 8px |
| Cards, tables, panels, toolbars | 12px |
| Modals, drawers (inner edge), popovers | 14px |
| Avatars, status dots | full |

Base `--radius: 0.5rem` (8px). The pill radius is not used for buttons.

**Elevation** (depth by tone first, shadow last):

| Level | Light | Dark | Use |
|---|---|---|---|
| 0 | border only | border only | Cards, tables (resting) |
| 1 | `0 1px 2px rgba(28,27,24,.06)` | none + `--border-strong` | Sticky top bar, selected card |
| 2 | `0 8px 24px -8px rgba(28,27,24,.18), 0 0 0 1px var(--border)` | `0 12px 32px -8px rgba(0,0,0,.6), 0 0 0 1px var(--border)` | Popovers, menus, modals, drawers |

Hover on interactive cards: border → `--border-strong`, no lift. Scrim: `rgba(20,19,17,.48)` light / `rgba(0,0,0,.64)` dark.

---

## 7. Motion (dial 3)

| Token | Duration | Easing | Use |
|---|---|---|---|
| `--motion-fast` | 120ms | `cubic-bezier(.2,0,0,1)` | Hover, press, color |
| `--motion-base` | 180ms | `cubic-bezier(.2,0,0,1)` | Popover, tab indicator, accordion |
| `--motion-slow` | 240ms (exit 180ms) | `cubic-bezier(.2,0,0,1)` | Drawer, modal |

- Animate `opacity` and `transform` only. Entrance offset ≤ 8px.
- Max 1–2 animated elements per view. No count-up on page load by default; number changes cross-fade.
- `prefers-reduced-motion: reduce` → all durations 0ms except opacity ≤ 120ms.
- Remove `animate-in fade-in duration-700` page-level fades, starfields, glow pulses and `data-glow`.

---

## 8. Iconography

- **Library: keep `lucide-react`** (already used by ~all screens). ui-ux-pro-max defaults to Phosphor, but switching icon libraries has no user-facing benefit here and would touch every file. Stroke `1.75`, sizes `16` (inline/table), `18` (nav, buttons), `20` (empty states header).
- Icons beside text: `aria-hidden="true"`. Icon-only buttons: `aria-label` + tooltip.
- Directional icons (`ChevronRight`, `ArrowRight`, `ArrowLeftRight`) flip in RTL with `rtl:-scale-x-100`; financial up/down arrows **do not** flip.
- `Sparkles` is retired as the AI symbol (cliché). AI surfaces use a neutral `Lightbulb`/`MessageSquareText` glyph with a petrol tag "AI".

---

## 9. Data visualization (Recharts)

- **Trend over time:** line or area (area fill 8–12% opacity, no gradients). ≤ 4 series.
- **Revenue vs expenses:** grouped bars (Forest / Petrol) + net line in `--foreground`.
- **Profit/loss over time:** bars above/below zero baseline in `--positive` / `--negative`.
- **Part-to-whole:** donut only when ≤ 5 slices and values are labelled; otherwise horizontal stacked bar + ranked list (preferred on Dashboard).
- **Grid:** horizontal only, `--border`, solid 1px (no dashes). Axes: no axis line, tick 12px `--muted-foreground`, tabular numbers, abbreviated (`12.4K`).
- **Tooltip:** `--surface-raised`, elevation 2, radius 10, 12px text, values right-aligned tabular; neutral border (not primary).
- **Accessibility:** every chart has a visible title, a one-sentence summary (`aria-describedby`), and a "View as table" toggle. Legends use shape + label, not color alone.
- Sparklines: 1.5px stroke, `--primary-text` for neutral metrics; no fill.

---

## 10. Component inventory (target API)

Implemented as tokens + Tailwind utilities in `components/ui/*` (shadcn/Base UI primitives re-skinned) and AFAB composites in `components/dashboard/*`. The legacy `afab-*` CSS classes are kept as thin aliases during migration, then removed.

| Component | Variants / notes |
|---|---|
| **Button** | `primary` (forest fill) · `secondary` (surface + border-strong) · `ghost` · `soft` (primary-soft) · `destructive` · `premium` (gold outline, Pro CTAs only) · `link`. Sizes sm 32 / md 36 / lg 40. Icon-only square. Loading state keeps width. |
| **Input / Select / Textarea / Combobox / DatePicker** | 36px, `--surface` fill, `--border-strong`, focus ring 2px `--ring`. Label above (12/16 500), helper below, error replaces helper with icon + text. Currency input: amount right-aligned (end-aligned in RTL), currency code prefix in mono. |
| **Card** | Header (title, description, actions) / body / footer. Border, no shadow. `interactive` variant hover border. |
| **KPI band** | Single card divided into 2–5 cells by vertical hairlines: label (caption), value (kpi-value), delta chip, comparison text ("vs. Nov"), optional sparkline, optional "Ask AI" ghost icon button. |
| **Delta chip** | `▲ 12.4%` positive / `▼ 3.1%` negative / `— 0.0%` neutral. 6px radius, soft fill. Supports "good-when-down" for expenses. |
| **Badge / Status** | neutral · positive · negative · warning · info · premium. Dot + label. Invoice statuses: Draft (neutral), Sent (info), Paid (positive), Partially paid (warning), Overdue (negative), Void (neutral strikethrough). |
| **Data table** | Header row `--surface-subtle`, overline labels, sticky header, 44px rows, hairline row separators, numeric columns end-aligned + tabular, ID column mono, row hover `--surface-subtle`, selected row `--primary-soft` + start-edge 2px forest bar. Toolbar (search, filters as chips, column toggle, export). Footer pagination. Below `md`: card list. Empty / loading (skeleton rows) / error states. |
| **Segmented control** | Period selectors, tabs within a card. Track `--surface-subtle`, active segment `--surface` + border. |
| **Tabs** | Underline style for page-level tabs (2px forest indicator). |
| **Modal / Dialog** | 480 / 640 / 800 widths, radius 14, header + scroll body + sticky footer (actions end-aligned, primary last). |
| **Drawer** | End-edge slide-over 440px (detail views: transaction, customer, invoice). |
| **Popover / Menu / Command (⌘K)** | Elevation 2. Command palette restyled, searches routes + actions. |
| **Toast (Sonner)** | Bottom-end, 4s auto-dismiss, icon + text, action link. |
| **Empty state** | Line icon in 40px `--surface-subtle` square, title, one sentence, primary action. No illustrations with gradients. |
| **Skeleton** | `--surface-subtle` blocks, 1.2s opacity shimmer (static under reduced motion). Replaces full-page `AfabLoader` spinners for content areas. |
| **Page header** | Breadcrumb (optional) · title · description · actions (secondary then primary, end-aligned). |
| **Filter bar** | Search input + filter chips + date-range + "Clear". |
| **Progress / Usage meter** | 6px track; warning ≥ 80%, negative ≥ 100%. Used for plan limits & budgets. |
| **AI Insight item** | Petrol "AI" tag, title, one-line explanation, confidence/impact text, action link. No sparkles, no gradients. |
| **Plan badge** | Free (neutral) · Plus (petrol soft) · Pro (gold soft + gold text). |

---

## 11. Interaction & accessibility rules (from ui-ux-pro-max `ux` domain)

1. Visible focus ring on every interactive control: 2px `--ring` + 2px offset (`outline` based, not box-shadow, so it survives forced-colors).
2. Color is never the only indicator (signs, icons, labels on all financial and status colors).
3. Text contrast ≥ 4.5:1 (body) in **both** themes; non-text UI and focus indicators ≥ 3:1. Each theme verified independently.
4. Forms: validate on blur; keep inline errors; after a failed submit move focus to an error summary that links to fields.
5. Touch/click targets ≥ 32×32 on desktop, ≥ 44×44 below `md`.
6. Loading: preserve layout with skeletons; announce busy state (`aria-busy`); explain waits > 2s.
7. Toasts auto-dismiss 3–5s, never carry the only copy of an error.
8. Modals trap focus, restore it on close, `Esc` closes, scrim click closes non-destructive dialogs only.
9. Tables overflow horizontally inside their card on small screens or switch to card list; the page never scrolls sideways.
10. `prefers-reduced-motion` respected everywhere.
11. Destructive actions require confirmation naming the object ("Delete invoice INV-2026-0142?").
12. Keyboard shortcuts (`N` quick add, `⌘K`) shown as `Kbd` hints and documented in a help popover.

---

## 12. Internationalization & RTL

- `dir` set on `<html>` from locale (already done by next-intl layout). Components use logical properties exclusively: `ms/me`, `ps/pe`, `start/end`, `text-start/end`, `border-s/e`, `rounded-s/e`.
- Numeric columns align to the **end** edge in both directions.
- Mixed content (IDs, amounts, emails, URLs) wrapped in `<bdi>`.
- Charts: time axis runs right→left in RTL (Recharts `reversed` on XAxis), Y axis on the start side.
- Arabic copy is often ~20–30% longer: buttons and table headers must tolerate wrapping or truncation with tooltip.
- Dates: `Intl.DateTimeFormat(locale)`; Gregorian calendar by default.

---

## 13. Theme & Appearance model

- Themes: Light · Dark · System (next-themes, class strategy — unchanged).
- Appearance settings (simplified): **Theme**, **Language**, **Accent** (Forest / Petrol / Graphite), **Density** (Comfortable / Compact), **Text size** (Default / Large, accessibility). Font archetypes, radius, glow, transitions and custom hex picker are removed.
- Storage stays `localStorage["afab_appearance_settings"]` with a versioned migration that maps old values → nearest new value (any non-preset accent → Forest; any font → Plex). The no-FOUC head bootstrapper is kept but simplified.

---

## 14. Token → Tailwind mapping (implementation contract)

```css
@theme inline {
  --color-background: var(--background);
  --color-surface: var(--surface);
  --color-surface-subtle: var(--surface-subtle);
  --color-surface-raised: var(--surface-raised);
  --color-card: var(--surface);
  --color-popover: var(--surface-raised);
  --color-border: var(--border);
  --color-border-strong: var(--border-strong);
  --color-foreground: var(--foreground);
  --color-secondary-foreground: var(--text-secondary);
  --color-muted-foreground: var(--muted-foreground);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-primary-text: var(--primary-text);
  --color-primary-soft: var(--primary-soft);
  --color-accent-2: var(--secondary-accent);
  --color-accent-2-soft: var(--secondary-accent-soft);
  --color-premium: var(--premium);
  --color-premium-soft: var(--premium-soft);
  --color-positive: var(--positive);   --color-positive-soft: var(--positive-soft);
  --color-negative: var(--negative);   --color-negative-soft: var(--negative-soft);
  --color-warning: var(--warning);     --color-warning-soft: var(--warning-soft);
  --color-neutral: var(--neutral);     --color-neutral-soft: var(--neutral-soft);
  --color-ring: var(--ring);
  /* shadcn compatibility aliases kept: --color-muted, --color-accent, --color-destructive, --color-input, --color-sidebar-* */
}
```

Usage examples: `bg-surface border border-border rounded-xl`, `text-muted-foreground`, `bg-primary hover:bg-primary-hover text-primary-foreground`, `text-positive`, `bg-premium-soft text-premium`.

Lint guard (Phase 6): ESLint rule / CI grep fails on `#[0-9a-fA-F]{6}` in `components/**` and `app/**` (except `lib/design-tokens.ts`) and on `purple-|violet-|indigo-|bg-gradient-`.

---

## 15. Pre-delivery checklist (every page)

- [ ] Only semantic tokens; no hex / palette classes; no purple/indigo; no gradients (except none — landing uses flat surfaces).
- [ ] Light and dark verified separately; contrast ≥ 4.5:1 text, ≥ 3:1 UI.
- [ ] English LTR and Arabic RTL verified: layout mirrored, numbers not flipped, Arabic font active, no uppercase/tracking in Arabic.
- [ ] Widths 375 / 768 / 1024 / 1440 — no horizontal page scroll.
- [ ] Keyboard: tab order, visible focus, `Esc` closes overlays.
- [ ] Loading (skeleton), empty, error and success states present.
- [ ] Money: tabular nums, Intl formatting, sign + color, IDs in mono.
- [ ] Reduced motion honoured.
- [ ] No functional change: same API calls, same handlers, same routes, same entitlement checks.

---

## 16. Open questions for the owner

1. **Arabic digits:** Latin digits (`1,240.50`) in Arabic UI (recommended for finance) or Arabic-Indic (`١٬٢٤٠٫٥٠`)?
2. **Default theme:** Light-first (recommended for the warm editorial identity) or follow System?
3. **Top bar start edge:** Show a subtle current-section breadcrumb on the start edge of the top bar alongside the `⌘K` Copilot trigger, or keep the start edge completely minimal?
4. **Accent presets:** Forest / Petrol / Graphite — OK, or do you want a fourth?
