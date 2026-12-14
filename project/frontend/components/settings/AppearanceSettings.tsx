"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useTheme } from "next-themes";
import { useRouter, usePathname } from "@/i18n/routing";
import { PageHeader } from "@/components/dashboard/PageHeader";
import {
  Sun,
  Moon,
  Monitor,
  Check,
  RotateCcw,
  Globe,
  CheckCircle2,
  AlertCircle,
  Lock,
} from "lucide-react";
import {
  AppearanceSettings as IAppearanceSettings,
  ThemeMode,
  AccentPresetId,
  DensityId,
  FontSizeId,
  ACCENT_PRESETS,
  FONT_SIZE_PRESETS,
  DEFAULT_APPEARANCE_SETTINGS,
  getStoredAppearance,
  applyAppearance,
  resetAppearance,
} from "@/lib/appearance";
import { lightPalette, darkPalette } from "@/lib/design-tokens";
import { SettingsService } from "@/lib/api/settings";

interface AppearanceSettingsProps {
  profile?: unknown;
  onRefresh?: () => Promise<void>;
}

export function AppearanceSettings({ onRefresh }: AppearanceSettingsProps) {
  const t = useTranslations("settings");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();

  const [settings, setSettings] = useState<IAppearanceSettings>(
    DEFAULT_APPEARANCE_SETTINGS
  );
  const [mounted, setMounted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewPeriod, setPreviewPeriod] = useState<"week" | "month" | "year">(
    "month"
  );

  useEffect(() => {
    const stored = getStoredAppearance();
    const activeTheme: ThemeMode =
      theme === "light" || theme === "dark" || theme === "system"
        ? theme
        : stored.themeMode;
    setSettings({ ...stored, themeMode: activeTheme });
    setMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      mounted &&
      (theme === "light" || theme === "dark" || theme === "system") &&
      theme !== settings.themeMode
    ) {
      setSettings((prev) => ({ ...prev, themeMode: theme }));
    }
  }, [theme, mounted, settings.themeMode]);

  const updateSetting = <K extends keyof IAppearanceSettings>(
    key: K,
    value: IAppearanceSettings[K]
  ) => {
    const nextSettings: IAppearanceSettings = {
      ...settings,
      [key]: value,
    };
    setSettings(nextSettings);
    applyAppearance(nextSettings, setTheme);
  };

  const handleLanguageChange = (nextLocale: "en" | "ar") => {
    if (nextLocale !== locale) {
      router.replace(pathname, { locale: nextLocale });
    }
  };

  const handleReset = () => {
    const defaultSettings = resetAppearance(setTheme);
    setSettings(defaultSettings);
    setSuccessMessage(t("appearance.resetSuccess"));
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      applyAppearance(settings, setTheme);

      try {
        await SettingsService.updateProfile({
          appearanceSettings: settings,
          compactMode: settings.density === "compact",
        });
        if (onRefresh) {
          await onRefresh();
        }
      } catch (backendErr) {
        console.warn("Backend profile appearance sync optional notice:", backendErr);
      }

      setSuccessMessage(t("appearance.saveSuccess"));
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save appearance settings"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const themeOptions: Array<{
    id: ThemeMode;
    label: string;
    desc: string;
    icon: typeof Sun;
  }> = [
    {
      id: "light",
      label: t("appearance.themeMode.light"),
      desc: isArabic
        ? "سطح مرمر دافئ بوضوح عالٍ"
        : "Warm alabaster paper with crisp hairlines",
      icon: Sun,
    },
    {
      id: "dark",
      label: t("appearance.themeMode.dark"),
      desc: isArabic
        ? "فحمي دافئ مريح للعين"
        : "Warm charcoal workspace for low light",
      icon: Moon,
    },
    {
      id: "system",
      label: t("appearance.themeMode.system"),
      desc: isArabic
        ? "يطابق إعدادات نظام التشغيل تلقائياً"
        : "Follows your operating system preference",
      icon: Monitor,
    },
  ];

  const densityOptions: Array<{
    id: DensityId;
    label: string;
    desc: string;
    meta: string;
  }> = [
    {
      id: "comfortable",
      label: t("appearance.density.comfortable"),
      desc: t("appearance.density.comfortableDesc"),
      meta: isArabic ? "صفوف 44px" : "44px rows",
    },
    {
      id: "compact",
      label: t("appearance.density.compact"),
      desc: t("appearance.density.compactDesc"),
      meta: isArabic ? "صفوف 36px" : "36px rows",
    },
  ];

  const selectedAccent =
    ACCENT_PRESETS.find((p) => p.id === settings.accentPreset) ||
    ACCENT_PRESETS[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("appearance.title")}
        subtitle={
          isArabic
            ? "تخصيص المظهر واللغة والكثافة ضمن هوية Ledger المالية المعتمدة."
            : "Configure theme mode, language, curated brand accent, density, and text scale."
        }
        actions={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={handleReset}
              className="afab-btn-secondary flex-1 sm:flex-initial"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("appearance.resetDefaults")}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="afab-btn-primary flex-1 sm:flex-initial"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isSaving
                  ? isArabic
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : t("appearance.savePreferences")}
              </span>
            </button>
          </div>
        }
      />

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-positive/30 bg-positive-soft px-4 py-3 text-sm font-medium text-positive"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-negative/30 bg-negative-soft px-4 py-3 text-sm font-medium text-negative"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* ── Left Column: 5 Curated Settings Sections ── */}
        <div className="space-y-5 lg:col-span-7">
          {/* 1. Theme Mode */}
          <section className="afab-card p-5">
            <div className="mb-4">
              <h2 className="afab-card-title">{t("appearance.themeMode.title")}</h2>
              <p className="afab-card-subtitle mt-0.5">
                {t("appearance.themeMode.subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = settings.themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSetting("themeMode", opt.id)}
                    aria-pressed={active}
                    className={`flex flex-col rounded-xl border p-3 text-start transition-colors ${
                      active
                        ? "border-primary bg-primary-soft/50"
                        : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    {/* Miniature Architecture Preview */}
                    <div className="mb-3 h-14 w-full overflow-hidden rounded-lg border border-border">
                      {opt.id === "light" && (
                        <div
                          className="flex h-full w-full p-1.5 gap-1.5"
                          style={{ backgroundColor: lightPalette.background }}
                        >
                          <div
                            className="h-full w-1/4 rounded-sm"
                            style={{ backgroundColor: lightPalette.sidebar }}
                          />
                          <div className="flex-1 space-y-1.5">
                            <div
                              className="h-2.5 w-2/3 rounded-sm"
                              style={{ backgroundColor: lightPalette.primary }}
                            />
                            <div
                              className="h-6 w-full rounded-sm border"
                              style={{
                                backgroundColor: lightPalette.surface,
                                borderColor: lightPalette.outline,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      {opt.id === "dark" && (
                        <div
                          className="flex h-full w-full p-1.5 gap-1.5"
                          style={{ backgroundColor: darkPalette.background }}
                        >
                          <div
                            className="h-full w-1/4 rounded-sm"
                            style={{ backgroundColor: darkPalette.sidebar }}
                          />
                          <div className="flex-1 space-y-1.5">
                            <div
                              className="h-2.5 w-2/3 rounded-sm"
                              style={{ backgroundColor: darkPalette.primary }}
                            />
                            <div
                              className="h-6 w-full rounded-sm border"
                              style={{
                                backgroundColor: darkPalette.surface,
                                borderColor: darkPalette.outline,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      {opt.id === "system" && (
                        <div className="grid h-full w-full grid-cols-2">
                          <div
                            className="flex flex-col justify-center gap-1 p-1.5"
                            style={{ backgroundColor: lightPalette.background }}
                          >
                            <div
                              className="h-2 w-3/4 rounded-sm"
                              style={{ backgroundColor: lightPalette.primary }}
                            />
                            <div
                              className="h-4 w-full rounded-sm border"
                              style={{
                                backgroundColor: lightPalette.surface,
                                borderColor: lightPalette.outline,
                              }}
                            />
                          </div>
                          <div
                            className="flex flex-col justify-center gap-1 p-1.5"
                            style={{ backgroundColor: darkPalette.background }}
                          >
                            <div
                              className="h-2 w-3/4 rounded-sm"
                              style={{ backgroundColor: darkPalette.primary }}
                            />
                            <div
                              className="h-4 w-full rounded-sm border"
                              style={{
                                backgroundColor: darkPalette.surface,
                                borderColor: darkPalette.outline,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>{opt.label}</span>
                      </span>
                      {active && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Language & Region */}
          <section className="afab-card p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="afab-card-title">
                  {isArabic ? "اللغة والاتجاه" : "Language & Direction"}
                </h2>
                <p className="afab-card-subtitle mt-0.5">
                  {isArabic
                    ? "تبديل لغة الواجهة بين العربية (RTL) والإنجليزية (LTR) مع الحفاظ على الأرقام اللاتينية."
                    : "Switch interface language between English (LTR) and Arabic (RTL) with tabular Latin figures."}
                </p>
              </div>
              <Globe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleLanguageChange("en")}
                aria-pressed={locale === "en"}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-start transition-colors ${
                  locale === "en"
                    ? "border-primary bg-primary-soft/50"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-foreground">English</div>
                  <div className="text-xs text-muted-foreground">
                    IBM Plex Sans · Left-to-Right
                  </div>
                </div>
                {locale === "en" && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleLanguageChange("ar")}
                aria-pressed={locale === "ar"}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-start transition-colors ${
                  locale === "ar"
                    ? "border-primary bg-primary-soft/50"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-foreground">العربية</div>
                  <div className="text-xs text-muted-foreground">
                    IBM Plex Sans Arabic · من اليمين لليسار
                  </div>
                </div>
                {locale === "ar" && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            </div>
          </section>

          {/* 3. Brand Accent (Curated 3-Preset Set) */}
          <section className="afab-card p-5">
            <div className="mb-4">
              <h2 className="afab-card-title">{t("appearance.accentColor.title")}</h2>
              <p className="afab-card-subtitle mt-0.5">
                {isArabic
                  ? "ثلاثة ألوان مؤسسية مختارة تحافظ على اتساق العلامة التجارية."
                  : "Three curated institutional accents designed for warm stone and charcoal surfaces."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {ACCENT_PRESETS.map((preset) => {
                const active = settings.accentPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      updateSetting("accentPreset", preset.id as AccentPresetId)
                    }
                    aria-pressed={active}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 text-start transition-colors ${
                      active
                        ? "border-primary bg-primary-soft/50"
                        : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-4 w-4 rounded-full border border-border-strong"
                          style={{ backgroundColor: preset.lightPrimary }}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-foreground">
                          {isArabic ? preset.nameAr : preset.nameEn}
                        </span>
                      </div>
                      {active && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {isArabic ? preset.descAr : preset.descEn}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5 flex items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs text-text-secondary">
              <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>
                {isArabic
                  ? "تبقى ألوان الأرباح والخسائر والتحذيرات والذهب المخصص لباقة برو ثابتة دائماً لوضوح القراءة المالية."
                  : "Profit, loss, warning, and Pro gold colors remain locked across presets for financial clarity."}
              </span>
            </div>
          </section>

          {/* 4. Interface Density */}
          <section className="afab-card p-5">
            <div className="mb-4">
              <h2 className="afab-card-title">{t("appearance.density.title")}</h2>
              <p className="afab-card-subtitle mt-0.5">
                {t("appearance.density.subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {densityOptions.map((opt) => {
                const active = settings.density === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSetting("density", opt.id)}
                    aria-pressed={active}
                    className={`flex flex-col rounded-xl border p-3.5 text-start transition-colors ${
                      active
                        ? "border-primary bg-primary-soft/50"
                        : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {opt.label}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        <bdi dir="ltr">{opt.meta}</bdi>
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Text Scale (Accessibility) */}
          <section className="afab-card p-5">
            <div className="mb-4">
              <h2 className="afab-card-title">{t("appearance.fontSize.title")}</h2>
              <p className="afab-card-subtitle mt-0.5">
                {isArabic
                  ? "تكبير نسبي لقراءة أكثر راحة عبر جميع الجداول والنماذج."
                  : "Proportionally scale interface typography across ledgers, charts, and forms."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FONT_SIZE_PRESETS.map((preset) => {
                const active = settings.fontSize === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      updateSetting("fontSize", preset.id as FontSizeId)
                    }
                    aria-pressed={active}
                    className={`flex flex-col rounded-xl border p-3.5 text-start transition-colors ${
                      active
                        ? "border-primary bg-primary-soft/50"
                        : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {isArabic ? preset.nameAr : preset.nameEn}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        <bdi dir="ltr">{preset.basePx}px</bdi>
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {isArabic ? preset.descAr : preset.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* ── Right Column: Sticky Live Preview ── */}
        <aside className="lg:col-span-5">
          <div className="afab-card sticky top-20 overflow-hidden">
            <div className="border-b border-border bg-surface-subtle px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("appearance.livePreview.title")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isArabic ? selectedAccent.nameAr : selectedAccent.nameEn} ·{" "}
                    {settings.density === "compact"
                      ? t("appearance.density.compact")
                      : t("appearance.density.comfortable")}
                  </p>
                </div>
                <span className="afab-badge afab-badge-primary font-mono">
                  <bdi dir="ltr">IBM Plex</bdi>
                </span>
              </div>
            </div>

            <div className="space-y-4 p-5">
              {/* Mini Segmented Control */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("appearance.livePreview.netWorth")}
                </span>
                <div className="afab-segmented" role="tablist">
                  {(["week", "month", "year"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPreviewPeriod(p)}
                      className={`afab-segment ${
                        previewPeriod === p ? "afab-segment-active" : ""
                      }`}
                    >
                      {p === "week"
                        ? isArabic
                          ? "أسبوع"
                          : "W"
                        : p === "month"
                        ? isArabic
                          ? "شهر"
                          : "M"
                        : isArabic
                        ? "سنة"
                        : "Y"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hairline KPI Strip Preview */}
              <div className="grid grid-cols-2 divide-x divide-border rounded-xl border border-border bg-surface rtl:divide-x-reverse">
                <div className="p-3.5">
                  <div className="text-xs text-muted-foreground">
                    {isArabic ? "الإيرادات" : "Revenue"}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-foreground">
                    <bdi dir="ltr">$148,920.00</bdi>
                  </div>
                  <span className="mt-1.5 inline-flex items-center rounded-md bg-positive-soft px-1.5 py-0.5 text-[11px] font-semibold text-positive">
                    <bdi dir="ltr">▲ +12.4%</bdi>
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-muted-foreground">
                    {isArabic ? "المصروفات" : "Expenses"}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-foreground">
                    <bdi dir="ltr">$61,480.00</bdi>
                  </div>
                  <span className="mt-1.5 inline-flex items-center rounded-md bg-negative-soft px-1.5 py-0.5 text-[11px] font-semibold text-negative">
                    <bdi dir="ltr">▼ −3.8%</bdi>
                  </span>
                </div>
              </div>

              {/* Mini Ledger Row */}
              <div className="rounded-xl border border-border">
                <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-3.5 py-2 text-[11px] font-semibold text-muted-foreground">
                  <span>{isArabic ? "المرجع" : "REFERENCE"}</span>
                  <span>{isArabic ? "المبلغ" : "AMOUNT"}</span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-text-secondary">
                      <bdi dir="ltr">INV-2026-0142</bdi>
                    </span>
                    <span className="afab-badge afab-badge-premium">PRO</span>
                  </div>
                  <span className="font-semibold text-positive">
                    <bdi dir="ltr">+$24,500.00</bdi>
                  </span>
                </div>
              </div>

              {/* Controls Preview */}
              <div className="space-y-2">
                <label className="afab-label">
                  {t("appearance.livePreview.inputLabel")}
                </label>
                <input
                  type="text"
                  readOnly
                  value={isArabic ? "شركة النور للتجارة — 1,240.50 USD" : "Al-Noor Trading — 1,240.50 USD"}
                  className="afab-input"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" className="afab-btn-primary">
                  {t("appearance.livePreview.primaryBtn")}
                </button>
                <button type="button" className="afab-btn-secondary">
                  {t("appearance.livePreview.softBtn")}
                </button>
                <button type="button" className="afab-btn-premium">
                  Pro
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
