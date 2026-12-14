# Page Override: Public Landing, Auth, Onboarding & System States

> **Routes:** `/` (`page.tsx`), `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/onboarding`, `/maintenance`, `not-found.tsx`, `error.tsx`, `loading.tsx`
> **Components:** `components/home/*` (9 files), `components/auth/*` (12 files), `animated-stars.tsx` (to be retired)
> **Inherits:** `../MASTER.md` — **Density override: 3/10 (Spacious, Editorial)**

---

## 1. Public Landing Page (`/`, `components/home/*`)

Landing switches to **Density 3/10** (`py-24` / `96px–128px` section cadence, generous negative space) and introduces **Instrument Serif (400)** for Latin hero/section headlines (Arabic uses **IBM Plex Sans Arabic 600–700**, tight institutional rhythm).

- **Navbar (`navbar.tsx`):** `h-16` sticky `bg-background/90 backdrop-blur-xs border-b border-border`. Clean AFAB mark + 4 nav links + Language/Theme toggles + `Sign in` (`ghost`) + `Get Started` (`primary` Forest). No neon pill borders.
- **Hero (`hero-section.tsx`):**
  - Clean alabaster (`#F7F5F0`) / charcoal (`#131210`) canvas — **remove** all blurred purple radial blobs and starfields.
  - Subtle mono/overline eyebrow (`FINANCIAL INTELLIGENCE PLATFORM`) with thin horizontal rule.
  - Display headline (`56px / 60px` Instrument Serif 400 in EN; `44px / 54px` IBM Plex Sans Arabic 600 in AR) with 1 italic editorial accent word in Forest (`--primary-text`).
  - Concise 2-line subtitle (`18px`, `text-secondary`, `max-w-xl`), two clean CTAs (`Start Free` Forest `primary`, `Sign In` `secondary`), and crisp trust caption underneath.
  - **`dashboard-mockup.tsx` (12 hotspots):** Rebuild the interactive hero preview frame to match the **new Ledger Dashboard** (warm stone + Forest + Petrol chart + hairline KPI band, no `#060813` dark purple mockup).
- **Logos / Trust Strip (`logos-section.tsx`):** Hairline top/bottom rules (`border-y border-border`), monochrome muted marks (`opacity-60`). If animated, include keyboard-accessible Pause control and static state under `prefers-reduced-motion`.
- **Features (`features-section.tsx`) & How It Works (`how-it-works-section.tsx`):**
  - Crisp Swiss 3-column grid divided by hairlines or flat `bg-surface border border-border rounded-xl p-8` cards.
  - Numbered steps (`01`, `02`, `03` in `IBM Plex Mono`, `text-primary-text`) rather than gradient icon bubbles.
- **Stats & Testimonials (`stats-testimonial-section.tsx`):** Large tabular figures (`48px` weight 600) separated by vertical hairlines, paired with editorial pull-quotes (no star-emoji ratings).
- **Bottom CTA (`cta-section.tsx`) & Footer:** High-contrast dark Forest (`#143627` with crisp `#FAF9F6` text and warm alabaster button) or framed editorial surface card — authoritative, zero gradients.

---

## 2. Authentication & Onboarding (`(auth)/*`)

- **Split Layout (`(auth)/layout.tsx`):**
  - **Retire `AnimatedStars`** completely.
  - **Brand Panel (desktop `lg:w-[46%]`):** Deep institutional Forest (`#143627` in light mode, `#161E19` in dark mode) with subtle geometric architectural ledger gridlines (`opacity-10`, static SVG — replacing `auth-hero-graphic.tsx`'s 16 purple/glow hits). Features AFAB logo, editorial headline (Instrument Serif EN / Plex Arabic AR), and a minimal financial statement preview / 3 security trust points.
  - **Form Panel (`flex-1 bg-background`):** Top utility strip (Language switcher + Theme toggle), vertically centered `max-w-[420px]` form container on `bg-surface border border-border rounded-xl p-8`.
- **Auth Controls & Accessibility (`ui-ux-pro-max` Critical Rules):**
  - Never block password managers or clipboard paste on password or OTP inputs.
  - `InputOTP` (2FA & email verification): `44×48px` mono slots with `2px` Forest focus ring.
  - `PasswordStrengthIndicator`: 4-segment horizontal bar using semantic tokens (`negative` → `warning` → `positive`) + explicit checklist text (color never sole indicator).
  - `GoogleAuthButton` / `SocialButton`: Clean `secondary` surface button with official Google SVG.
  - Clean up unused legacy `LoginCard`, `SignupCard`, `HeroSection` files only during implementation if verified unreferenced.
- **Onboarding Wizard (`/onboarding`, 3 steps):**
  - Top horizontal numbered stepper (`01 Business · 02 Financials · 03 Review` in `IBM Plex Mono`) with Forest completed indicators and hairline connectors.
  - Clean 1-column / 2-column inputs (`40px` height for Density 3/10 comfort), clear Back (`secondary`) / Continue (`primary`) footer.

---

## 3. System States (`not-found.tsx`, `maintenance/page.tsx`, `error.tsx`, `loading.tsx`)

- **Retire `AnimatedStars` and all 25 hardcoded purple/navy hits in `not-found.tsx`.**
- Render a centered editorial card (`max-w-md bg-surface border border-border rounded-xl p-8`): mono status code (`404` / `503` in `text-muted-foreground`), crisp title, 1-sentence explanation, and `primary` return button.
- `loading.tsx` / `AfabLoader`: Restyle `AfabLoader` from spinning purple gradient ring to a minimal hairline Forest spinner (`border-2 border-border border-t-primary`) + calm label, and prefer structural skeletons inside dashboard pages.
