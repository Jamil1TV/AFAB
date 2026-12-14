# Page Override: AI Copilot, Pulse Health & Decision Lab Studio

> **Routes:** `/dashboard/ai`, `/dashboard/pulse`, `/dashboard/decision-lab`
> **Components:** `components/ai/*` (14 files) + `components/ai/studio/*` (11 files including `studio-theme.ts` & `StudioWorkspace.tsx`)
> **Inherits:** `../MASTER.md`

---

## 1. Redesign Philosophy for AI Surfaces

AFAB's AI features are its differentiator, yet historically AI screens are the biggest source of purple gradients, shimmering text, and neon borders. Under *Ledger*:
- **AI identity color is Petrol (`--secondary-accent` `#1F5560` / `#6FB3BE`)** paired with neutral warm stone surfaces — **zero purple, zero violet, zero `ai-shimmer-text` rainbow gradients, zero `Sparkles` icon**.
- Every AI output feels like an **institutional analyst memo**: structured, calm, verifiable, with clear citations and deterministic action cards.

---

## 2. AI Copilot (`/dashboard/ai` & `GlobalCopilotDrawer`)

- **Layout (`/dashboard/ai`):**
  - Full-height workspace inside dashboard shell: collapsible Conversation History rail (`260px`, `bg-sidebar border-e border-border`, mobile drawer `< lg`) + main thread canvas (`bg-background`).
  - Top studio bar (`h-12 border-b border-border bg-surface`): active conversation title, `AiModelStatusBadge` (neutral pill with green/amber/red status dot + mono model label), and `BusinessMemoryDrawer` trigger button.
- **Empty / Welcome State (`CopilotWelcome`):**
  - Centered `max-w-2xl` editorial header ("Financial Copilot") + 2×2 grid of structured prompt cards (`bg-surface border border-border rounded-xl p-4 hover:border-border-strong`), each with a concise category eyebrow (`CASH FLOW`, `VARIANCE`, `INVOICES`, `FORECAST`) in petrol overline text.
- **Message Thread (`CopilotMessageBubble`, `CopilotThinkingCard`):**
  - **User messages:** Subtle warm tint bubble (`bg-surface-subtle border border-border rounded-xl px-4 py-3`), end-aligned max-w-prose.
  - **Assistant messages:** Flat editorial prose directly on canvas (or `bg-surface border border-border` structured card) with petrol `AI` monogram mark — readable typography (`14px/22px`), crisp markdown tables (`CopilotMarkdown`) using the same hairline table style as ledgers, and mono inline numbers/IDs.
  - **`CopilotThinkingCard`:** Calm collapsible accordion (`bg-surface-subtle border border-border`) with subtle static/low-motion indicator (no neon wave bars).
  - **Action/Draft/Memory/Reminder/Chart Cards:** Distinct `bg-surface border border-border rounded-xl` cards with petrol start-edge indicator (`border-s-2 border-s-accent-2`), clear Preview → Confirm (`primary` forest) / Cancel (`secondary`) buttons. `CopilotChartCard` uses `CHART_SERIES` tokens.
- **Composer:** Docked bottom bar (`max-w-3xl mx-auto`), `bg-surface border border-border-strong rounded-xl shadow-sm` with slash-command popover (`elevation-2`), `AttachmentPreviewChip`s, `VoiceDictationButton`, and Forest submit button.
- **`GlobalCopilotDrawer` (`Ctrl+K`):** End-edge `440px` slide-over (`bg-surface-raised border-s border-border elevation-2`) sharing the exact same bubble, card, and composer styling.

---

## 3. Pulse Health (`/dashboard/pulse`)

- **Weekly Executive Briefing:** Reads like a printed partner briefing — `bg-surface border border-border rounded-xl p-6`, clear date range eyebrow, 6-dimension Financial Health Guardian score summary (clean horizontal meter bars or structured 6-tile hairline grid using semantic score colors, never glowing radial gauges).
- **Status Filter Strip:** Segmented filter (`All · Action Needed · Monitoring · Dismissed`) + category tabs.
- **Insight Cards:** Left/start `2px` semantic edge (`negative` critical, `warning` watch, `positive` opportunity, `accent-2` advisory), quantified metric callout in `tabular-nums`, collapsible evidence block (`bg-surface-subtle`), and crisp action/snooze/dismiss strip.

---

## 4. Decision Lab & Visual Flow Studio (`/dashboard/decision-lab`)

- **Hotspot note:** `components/ai/studio/studio-theme.ts` currently holds **26 hardcoded dark-navy/purple color hits** and `globals.css` L975-1033 styles `.afab-studio-canvas`. Both must be refactored to read CSS semantic variables so Light and Dark modes work identically.
- **Mode / View Tabs:** Underline tabs (`Scenario Builder · Visual Studio · Saved Vault · Compare Arena`).
- **Scenario Builder (`4/8` split):**
  - Left `4 cols`: Baseline summary + interactive lever sliders (`bg-surface border border-border`) with Forest active track, tabular numeric readout, and reset button.
  - Right `8 cols`: 6-metric hairline KPI band + Fan `ComposedChart` (median line in Forest `#1F5A3F`/`#5FAE85`, optimistic/pessimistic band in muted `12%` Petrol/Sand fill — zero purple) + Sensitivity `BarChart` (`positive`/`negative` bars from zero baseline) + Variance table + AI Executive Brief card.
- **Visual Flow Studio (`StudioWorkspace.tsx`, React Flow):**
  - **Canvas background:** `--background` (`#F7F5F0` light / `#131210` dark) with subtle `--border-strong` dot grid (`gap=20`, `size=1`).
  - **Financial Nodes (`FinancialStudioNode.tsx`):** Crisp `bg-surface border border-border rounded-xl` architectural cards with a `3px` top/start semantic accent strip by node type:
    - Revenue / Inflow → Forest (`--primary`)
    - Expense / Outflow → Clay/Negative (`--negative`)
    - Driver / Assumption / Lever → Petrol (`--secondary-accent`)
    - Output / Net / KPI → Ink / Gold (`--foreground` or `--premium`)
  - **Edges:** `1.5px` `--border-strong` (selected `--primary`), smooth step/bezier curves, crisp pill labels in `--surface-raised` + mono values.
  - **Panels (`StudioLibrarySidebar`, `StudioInspectorAndAiPanel`, `StudioResultsDrawer`, `StudioNavigatorMap`, Modals, Guided Tour):** Standard `--surface` / `--surface-raised` panels with hairline borders, preserving every existing React Flow / ELKjs / Goal-Seek interaction unchanged.
