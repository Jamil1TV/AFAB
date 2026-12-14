/**
 * AFAB Design Tokens — "Ledger" v2
 * ────────────────────────────────────────────────────
 * Mirrors the CSS semantic variables in app/globals.css and MASTER.md.
 * Use these constants in TypeScript (Recharts, SVG helpers, canvas, etc.).
 * ────────────────────────────────────────────────────
 */

/* ── Typography Scale ── */
export const typography = {
  "display-lg": {
    fontFamily: "var(--font-display)",
    fontSize: "56px",
    fontWeight: "400",
    lineHeight: "60px",
    letterSpacing: "-0.01em",
  },
  "headline-lg": {
    fontFamily: "var(--font-sans)",
    fontSize: "36px",
    fontWeight: "600",
    lineHeight: "44px",
    letterSpacing: "-0.015em",
  },
  "headline-lg-mobile": {
    fontFamily: "var(--font-sans)",
    fontSize: "28px",
    fontWeight: "600",
    lineHeight: "36px",
  },
  "headline-md": {
    fontFamily: "var(--font-sans)",
    fontSize: "24px",
    fontWeight: "600",
    lineHeight: "32px",
    letterSpacing: "-0.01em",
  },
  "body-lg": {
    fontFamily: "var(--font-sans)",
    fontSize: "16px",
    fontWeight: "400",
    lineHeight: "24px",
  },
  "body-md": {
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    fontWeight: "400",
    lineHeight: "22px",
  },
  "label-md": {
    fontFamily: "var(--font-sans)",
    fontSize: "13px",
    fontWeight: "500",
    lineHeight: "20px",
  },
  "label-sm": {
    fontFamily: "var(--font-sans)",
    fontSize: "12px",
    fontWeight: "500",
    lineHeight: "16px",
  },
} as const;

/* ── Spacing Scale (4px baseline grid) ── */
export const spacing = {
  base: "4px",
  xs: "4px",
  sm: "8px",
  md: "16px",
  lg: "24px",
  xl: "32px",
  "2xl": "48px",
  "3xl": "64px",
  containerMax: "1280px",
  gutter: "16px",
  marginMobile: "16px",
  marginDesktop: "24px",
} as const;

/* ── Border Radius (8px base — Ledger geometry) ── */
export const radii = {
  sm: "0.375rem", // 6px — badges, chips
  DEFAULT: "0.5rem", // 8px — buttons, inputs
  md: "0.5rem", // 8px
  lg: "0.75rem", // 12px — cards, tables
  xl: "0.875rem", // 14px — modals, drawers
  full: "9999px", // avatars, dots
} as const;

/* ── Breakpoints ── */
export const breakpoints = {
  mobile: "768px",
  tablet: "1024px",
  desktop: "1280px",
} as const;

/* ── Light Theme Palette (Warm Alabaster + Forest) ── */
export const lightPalette = {
  background: "#F7F5F0",
  surface: "#FFFFFF",
  surfaceSubtle: "#F2EFE8",
  surfaceInset: "#F2EFE8",
  surfaceRaised: "#FFFFFF",
  sidebar: "#F2EFE9",
  primary: "#1F5A3F",
  primaryHover: "#194A34",
  onPrimary: "#FFFFFF",
  primaryText: "#1F5A3F",
  primarySoft: "#E7F0EA",
  secondaryAccent: "#1F5560",
  secondaryAccentSoft: "#E3EEF0",
  premium: "#8C6420",
  premiumSoft: "#F7EEDA",
  secondary: "#E7F0EA",
  onSecondary: "#1F5A3F",
  muted: "#F0EDE7",
  mutedForeground: "#77716A",
  accent: "#E7F0EA",
  accentForeground: "#1F5A3F",
  error: "#B42318",
  onBackground: "#1C1B18",
  onSurface: "#1C1B18",
  outline: "#E4DFD5",
  outlineStrong: "#D2CBBE",
  success: "#15803D",
  warning: "#B45309",
  info: "#1F5560",
} as const;

/* ── Dark Theme Palette (Warm Charcoal + Forest) ── */
export const darkPalette = {
  background: "#131210",
  surface: "#1B1A17",
  surfaceSubtle: "#171614",
  surfaceInset: "#171614",
  surfaceRaised: "#22201D",
  sidebar: "#161513",
  primary: "#2F7351",
  primaryHover: "#378260",
  onPrimary: "#FFFFFF",
  primaryText: "#7FC09C",
  primarySoft: "#1C2B23",
  secondaryAccent: "#6FB3BE",
  secondaryAccentSoft: "#18282B",
  premium: "#D9B464",
  premiumSoft: "#2A2316",
  secondary: "#1C2B23",
  onSecondary: "#7FC09C",
  muted: "#24221F",
  mutedForeground: "#8F897F",
  accent: "#1C2B23",
  accentForeground: "#7FC09C",
  error: "#F97066",
  onBackground: "#EDEAE3",
  onSurface: "#EDEAE3",
  outline: "#2C2A26",
  outlineStrong: "#3B3833",
  success: "#4ADE80",
  warning: "#F5B54A",
  info: "#6FB3BE",
} as const;

/* ── Chart Color Palettes (Recharts) ── */
export const chartColors = {
  light: ["#1F5A3F", "#2A6A75", "#C2A878", "#A0614A", "#6B7280", "#B9B2A5"],
  dark: ["#5FAE85", "#6FB3BE", "#CDB68A", "#C98A72", "#9CA3AF", "#5A5650"],
} as const;

/** Ordered categorical series that resolves cleanly via CSS tokens in both themes. */
export const CHART_SERIES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

/** Alias preserved for existing chart imports. */
export const CHART_PALETTE = CHART_SERIES;

export const chartSemantic = {
  revenue: "var(--chart-1)",
  expenses: "var(--chart-2)",
  positive: "var(--positive)",
  negative: "var(--negative)",
  neutral: "var(--neutral)",
} as const;

/** Tooltip style shared across Recharts components. */
export const chartTooltipStyle = {
  contentStyle: {
    backgroundColor: "var(--surface-raised)",
    borderColor: "var(--border)",
    borderWidth: "1px",
    borderRadius: "10px",
    color: "var(--foreground)",
    fontSize: "12px",
    boxShadow: "var(--elevation-2)",
  },
  itemStyle: { color: "var(--foreground)" },
  labelStyle: { color: "var(--muted-foreground)", fontWeight: 500 },
} as const;

/* ── Elevation Shadows ── */
export const shadows = {
  level1: "var(--elevation-1)",
  level2: "var(--elevation-2)",
  hover: "var(--elevation-1)",
} as const;
