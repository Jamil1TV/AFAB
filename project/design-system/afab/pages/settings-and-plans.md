# Page Override: Settings & Subscription Plans

> **Routes:** `/dashboard/settings/*` (`general`, `business-profile`, `signature`, `subscription`, `security`, `data-export`, `appearance`, `[...slug]`) + redirects `/dashboard/plans`, `/dashboard/upgrade`
> **Components:** `settings/layout.tsx`, `GeneralSettings`, `BusinessProfile`, `SignatureSettings`, `SecuritySettings`, `DataExportSettings`, `AppearanceSettings`, `PlansScreen`, plus modals (`EditProfileModal`, `DeleteAccountModal`, `ExportPeriodModal`, `BusinessAllocationModal`, `CancelSubscriptionModal`)
> **Inherits:** `../MASTER.md`

---

## 1. Settings Shell (`app/[locale]/(dashboard)/dashboard/settings/layout.tsx`)

- **Inner Settings Rail:** `224px` expanded / `56px` collapsed, `bg-surface border-e border-border` (replaces `dark:bg-[#0c101c]`).
- **Active item:** `bg-primary-soft text-primary-text font-medium` with `2px` start-edge Forest indicator.
- **Mobile (`< md`):** Horizontal scrollable underline tab bar (`border-b border-border`) — replaces pill strip.
- **Content Column:** `max-w-3xl` for form-heavy tabs (`general`, `business-profile`, `security`, `appearance`) so form controls keep a comfortable reading measure; `max-w-5xl` for `subscription` (`PlansScreen`), `data-export`, and `signature`.
- **Placeholder tabs (`[...slug]`):** Clean editorial `EmptyState` card with subtle `"Planned"` neutral badge (no gradients).

---

## 2. Appearance Settings — Redesigned & Simplified (`AppearanceSettings.tsx` & `lib/appearance.ts`)

Per owner brief §4, strip away arbitrary theme fragmentation while keeping meaningful user preferences:

### Keep & Refine (5 clean sections, single column `max-w-3xl` or clean `7/5` with live preview)
1. **Theme Mode:** 3 architectural miniature cards — **Light (Alabaster)** · **Dark (Charcoal)** · **System**. Each miniature accurately renders warm stone/forest tokens.
2. **Language & Region:** Direct link / inline switcher for **English (LTR)** and **العربية (RTL)** (preserving `next-intl` locale routing).
3. **Brand Accent (Curated 3-Preset Set — Financial Semantics Locked):**
   - **Forest** (`#1F5A3F` / `#2F7351`) — Default institutional signature
   - **Petrol** (`#1F5560` / `#2A6A75`) — Cool institutional slate-teal
   - **Graphite** (`#2B2925` / `#E7E3DB`) — Monochrome Swiss mode
   - Helper caption explicitly notes: *"Profit, loss, warning, and Pro gold colors remain constant for financial clarity."*
4. **Interface Density:** **Comfortable** (default, 44px rows) vs **Compact** (36px rows, tighter card padding).
5. **Text Scale (Accessibility):** **Standard (100%)** vs **Large (112.5%)**.

### Remove Explicitly
- ❌ Custom hex color picker & the old 8 rainbow/neon accent presets (Electric Violet, Neon Magenta, Cyber Cyan, etc.).
- ❌ 6 arbitrary font family archetypes (`serif`, `mono`, `geometric`, `kufi`, `system`) — typography is locked to `IBM Plex Sans` + `IBM Plex Sans Arabic` + `IBM Plex Mono`.
- ❌ Corner radius switcher (`sm/md/lg`) — shape geometry is locked to Master §6.
- ❌ Dark surface selector (`midnight`, `oled`, `slate`) — dark mode is locked to Warm Charcoal `#131210`.
- ❌ Ambient Neon Glow (`data-glow`) and Smooth Transitions toggles (motion respects OS `prefers-reduced-motion` automatically).

### Migration Safety (`lib/appearance.ts` + `app/[locale]/layout.tsx` bootstrapper)
- Bump schema version in `localStorage["afab_appearance_settings"]`.
- Existing users with legacy settings migrate cleanly: `theme` preserved; unknown `accent` → `forest`; `density` preserved; `fontSize` `sm|md` → `default`, `lg|xl` → `large`; `fontFamily`/`radius`/`glow`/`darkSurface` dropped. Backend `SettingsService.updateProfile` payload stays backward-compatible.

---

## 3. Other Settings Subpages

- **General (`GeneralSettings.tsx`) & Business Profile (`BusinessProfile.tsx`):** Grouped hairline form cards (`Section Title` + description on top/start, structured 2-column grid of `36px` inputs, sticky/bottom footer with "Save Changes" `primary` button). Danger Zone card (Delete Account) uses `border-negative/30` with `destructive` button.
- **Security (`SecuritySettings.tsx`):** Clean 2FA status card (positive/warning badge), mono backup codes inside `bg-surface-subtle` copyable block, active sessions table with device + timestamp + revoke ghost button.
- **Wet Signature (`SignatureSettings.tsx` — 39 color hotspots):** Drawing canvas always renders on crisp white `#FFFFFF` paper frame with dark ink preview and clean hairline toolbar (Clear, Upload PNG/JPEG, Transparency toggle). Signatory name/title fields align beside live invoice stamp preview.
- **Data & Export (`DataExportSettings.tsx` — 37 hotspots, `ExportPeriodModal` — 21 hotspots):** Structured export cards for Excel (`.xlsx`) and Branded PDF (`.pdf`), clear period filter bar, live record counts in `tabular-nums`, and crisp modal confirmation.
- **Subscription & Plans (`PlansScreen.tsx` — 1,727 lines):**
  - Current Plan banner: flat `bg-surface border border-border`, usage progress meters (`6px` height, warning ≥80%, negative ≥100%), trial countdown badge in `premium-soft`.
  - Tier Comparison Grid (Free · Plus · Pro): Equal-height hairline cards. **Pro card** distinguished cleanly by a `1.5px` `border-premium/60` border, `bg-premium-soft text-premium` `"Recommended"` tag, and `primary` Forest CTA (or `premium` gold-accented CTA). **Zero purple gradients, zero glowing halos.**
  - Feature matrix table below uses clean hairline rows with Forest checkmarks and muted dashes.
