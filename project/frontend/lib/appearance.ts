"use client";

export type ThemeMode = "light" | "dark" | "system";

export type AccentPresetId = "forest" | "petrol" | "graphite";

export type DensityId = "comfortable" | "compact";

export type FontSizeId = "default" | "large";

export interface AccentPreset {
  id: AccentPresetId;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  lightPrimary: string;
  darkPrimary: string;
  lightSoft: string;
  darkSoft: string;
}

export interface FontSizePreset {
  id: FontSizeId;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  basePx: number;
  scalePercent: string;
}

export interface AppearanceSettings {
  version: 2;
  themeMode: ThemeMode;
  accentPreset: AccentPresetId;
  density: DensityId;
  fontSize: FontSizeId;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: "forest",
    nameEn: "Forest",
    nameAr: "أخضر غابي",
    descEn: "Signature institutional forest green with warm stone surfaces.",
    descAr: "الهوية المؤسسية المعتمدة بالأخضر الغابي مع أسطح حجرية دافئة.",
    lightPrimary: "#1F5A3F",
    darkPrimary: "#2F7351",
    lightSoft: "#E7F0EA",
    darkSoft: "#1C2B23",
  },
  {
    id: "petrol",
    nameEn: "Petrol",
    nameAr: "أزرق بترولي",
    descEn: "Cool slate-petrol primary action with forest secondary highlights.",
    descAr: "لون بترولي هادئ للإجراءات الأساسية مع إبراز ثانوي بالأخضر الغابي.",
    lightPrimary: "#1F5560",
    darkPrimary: "#2A6A75",
    lightSoft: "#E3EEF0",
    darkSoft: "#18282B",
  },
  {
    id: "graphite",
    nameEn: "Graphite",
    nameAr: "جرافيت أحادي",
    descEn: "Swiss monochrome precision with high-contrast ink controls.",
    descAr: "دقة سويسرية أحادية اللون بأزرار حبرية عالية التباين.",
    lightPrimary: "#2B2925",
    darkPrimary: "#E7E3DB",
    lightSoft: "#ECE8E0",
    darkSoft: "#2A2824",
  },
];

export const FONT_SIZE_PRESETS: FontSizePreset[] = [
  {
    id: "default",
    nameEn: "Standard (100%)",
    nameAr: "قياسي (100%)",
    descEn: "Balanced institutional scale (16px root, 14px ledger body).",
    descAr: "المقاس المتوازن الافتراضي لوضوح الأرقام والجداول المالية.",
    basePx: 16,
    scalePercent: "100%",
  },
  {
    id: "large",
    nameEn: "Large (112.5%)",
    nameAr: "كبير مريح (112.5%)",
    descEn: "Relaxed readability scale across all headings, tables, and forms.",
    descAr: "مقاس أكبر لراحة القراءة في الجداول والتقارير الطويلة.",
    basePx: 18,
    scalePercent: "112.5%",
  },
];

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  version: 2,
  themeMode: "system",
  accentPreset: "forest",
  density: "comfortable",
  fontSize: "default",
};

export const APPEARANCE_STORAGE_KEY = "afab_appearance_settings";

/**
 * Migrates legacy v1 appearance objects (or partial inputs) safely to v2 Ledger schema.
 */
export function migrateAppearanceSettings(raw: unknown): AppearanceSettings {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_APPEARANCE_SETTINGS;
  }

  const input = raw as Record<string, unknown>;

  const themeMode: ThemeMode =
    input.themeMode === "light" ||
    input.themeMode === "dark" ||
    input.themeMode === "system"
      ? input.themeMode
      : DEFAULT_APPEARANCE_SETTINGS.themeMode;

  const accentPreset: AccentPresetId =
    input.accentPreset === "forest" ||
    input.accentPreset === "petrol" ||
    input.accentPreset === "graphite"
      ? input.accentPreset
      : DEFAULT_APPEARANCE_SETTINGS.accentPreset;

  const density: DensityId =
    input.density === "comfortable" || input.density === "compact"
      ? input.density
      : DEFAULT_APPEARANCE_SETTINGS.density;

  let fontSize: FontSizeId = DEFAULT_APPEARANCE_SETTINGS.fontSize;
  if (
    input.fontSize === "large" ||
    input.fontSize === "lg" ||
    input.fontSize === "xl"
  ) {
    fontSize = "large";
  } else if (
    input.fontSize === "default" ||
    input.fontSize === "sm" ||
    input.fontSize === "md"
  ) {
    fontSize = "default";
  }

  return {
    version: 2,
    themeMode,
    accentPreset,
    density,
    fontSize,
  };
}

/**
 * Reads and migrates stored appearance from localStorage safely.
 */
export function getStoredAppearance(): AppearanceSettings {
  if (typeof window === "undefined") return DEFAULT_APPEARANCE_SETTINGS;
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE_SETTINGS;
    return migrateAppearanceSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_APPEARANCE_SETTINGS;
  }
}

/**
 * Applies Ledger appearance settings via root data attributes and font scale.
 */
export function applyAppearance(
  settings: AppearanceSettings,
  setThemeFn?: (theme: string) => void,
  options: { persist?: boolean; broadcast?: boolean } = {}
): void {
  if (typeof window === "undefined") return;

  const normalized = migrateAppearanceSettings(settings);

  if (setThemeFn && normalized.themeMode) {
    setThemeFn(normalized.themeMode);
  }

  // Clean up any legacy v1 inline style sheet
  const legacyStyle = document.getElementById("afab-appearance-theme");
  if (legacyStyle?.parentNode) {
    legacyStyle.parentNode.removeChild(legacyStyle);
  }

  const sizeObj =
    FONT_SIZE_PRESETS.find((s) => s.id === normalized.fontSize) ||
    FONT_SIZE_PRESETS[0];

  const root = document.documentElement;
  root.setAttribute("data-accent", normalized.accentPreset);
  root.setAttribute("data-density", normalized.density);
  root.setAttribute("data-font-size", normalized.fontSize);
  root.removeAttribute("data-glow");
  root.removeAttribute("data-transitions");
  root.removeAttribute("data-font");
  root.style.fontSize = sizeObj.scalePercent;

  if (options.persist !== false) {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(normalized));
    } catch (err) {
      console.error("Failed to save appearance settings to localStorage:", err);
    }
  }

  if (options.broadcast !== false) {
    window.dispatchEvent(
      new CustomEvent("afab_appearance_changed", { detail: normalized })
    );
  }
}

/**
 * Resets appearance to AFAB Ledger defaults.
 */
export function resetAppearance(
  setThemeFn?: (theme: string) => void
): AppearanceSettings {
  applyAppearance(DEFAULT_APPEARANCE_SETTINGS, setThemeFn);
  return DEFAULT_APPEARANCE_SETTINGS;
}
