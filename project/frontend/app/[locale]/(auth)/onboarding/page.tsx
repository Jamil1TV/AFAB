"use client";

import { useState, useEffect } from "react";
import { 
  Building2, 
  Globe2, 
  Coins, 
  CheckCircle2, 
  ArrowRight, 
  ArrowLeft, 
  Sparkles, 
  AlertCircle,
  Briefcase,
  Clock,
  Calendar,
  FileBadge,
  FileText,
  MapPin,
  Image as ImageIcon
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { motion, AnimatePresence } from "framer-motion";
import { BusinessService } from "@/lib/api/business";
import { AuthStore } from "@/lib/auth-store";
import { AfabLoader } from "@/components/ui/afab-loader";
import { Input } from "@/components/ui/input";
import {
  COUNTRIES,
  INDUSTRIES,
  BUSINESS_TYPES,
  CURRENCIES,
  TIMEZONES,
  MONTHS,
  getLocalizedCountry,
  getLocalizedCurrencyOption,
  getLocalizedTimezone,
} from "@/lib/constants/business-data";

export default function OnboardingPage() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();
  const user = AuthStore.getUser();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Business Identity & Legal
  const [businessName, setBusinessName] = useState(
    () => (typeof window !== "undefined" ? localStorage.getItem("afab_business_name") || "" : "")
  );
  const [businessPurpose, setBusinessPurpose] = useState(
    () => (typeof window !== "undefined" ? localStorage.getItem("afab_business_purpose") || "" : "")
  );
  const [taxId, setTaxId] = useState(
    () => (typeof window !== "undefined" ? localStorage.getItem("afab_fiscal_matricule") || "" : "")
  );
  const [businessLogo, setBusinessLogo] = useState(
    () => (typeof window !== "undefined" ? localStorage.getItem("afab_business_logo") || "" : "")
  );

  // Step 2: Location & Address
  const [country, setCountry] = useState("United Arab Emirates");
  const [addressLine, setAddressLine] = useState(
    () => (typeof window !== "undefined" ? localStorage.getItem("afab_business_address") || "" : "")
  );
  const [city, setCity] = useState("");

  // Step 3: Financial & Scope
  const [industry, setIndustry] = useState("Technology & Software");
  const [businessType, setBusinessType] = useState("Limited Liability Company (LLC)");
  const [currency, setCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("Asia/Dubai");
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState(1);

  // Pre-load any existing business data
  useEffect(() => {
    if (user?.businessId) {
      BusinessService.list()
        .then((businesses) => {
          const current = businesses.find((b) => b.id === user.businessId) || businesses[0];
          if (current) {
            if (current.name && !businessName) setBusinessName(current.name);
            if (current.taxId && !taxId) setTaxId(current.taxId);
            if (current.description && !businessPurpose) setBusinessPurpose(current.description);
            if (current.addressLine && !addressLine) setAddressLine(current.addressLine);
            if (current.city && !city) setCity(current.city);
            if (current.logoUrl && !businessLogo) setBusinessLogo(current.logoUrl);
            if (current.currency) setCurrency(current.currency);
            if (current.country) setCountry(current.country);
            if (current.timezone) setTimezone(current.timezone);
            if (current.industry) setIndustry(current.industry);
            if (current.businessType) setBusinessType(current.businessType);
          }
        })
        .catch(() => {});
    }
  }, [user?.businessId]);

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!businessName.trim()) {
        return setError(isArabic ? "يرجى إدخال اسم المؤسسة الرسمي" : "Please enter your official business name");
      }
      setStep(2);
    } else if (step === 2) {
      if (!country) {
        return setError(isArabic ? "يرجى اختيار دولة النشاط" : "Please select your country of operation");
      }
      setStep(3);
    } else if (step === 3) {
      if (!currency || !timezone) {
        return setError(
          isArabic ? "يرجى تحديد العملة والمنطقة الزمنية" : "Please configure currency and timezone"
        );
      }
      setStep(4);
    }
  };

  const handleBack = () => {
    setError(null);
    if (step > 1) setStep(step - 1);
  };

  const handleSubmit = async () => {
    if (!user?.businessId) {
      setError(
        isArabic
          ? "لم يتم العثور على ملف الشركة. يرجى تسجيل الدخول مرة أخرى."
          : "No business profile found. Please log in again."
      );
      return;
    }

    setLoading(true);
    setError(null);

    const cleanName = businessName.trim();
    const cleanTaxId = taxId.trim();
    const cleanAddr = addressLine.trim();
    const cleanCity = city.trim();
    const cleanPurp = businessPurpose.trim();

    try {
      await BusinessService.update(user.businessId, {
        name: cleanName || undefined,
        country,
        currency,
        timezone,
        fiscalYearStartMonth,
        industry,
        businessType,
        taxId: cleanTaxId || undefined,
        addressLine: cleanAddr || undefined,
        city: cleanCity || undefined,
        description: cleanPurp || undefined,
        logoUrl: businessLogo || undefined,
      });

      // Synchronize with localStorage for PDF and export generation
      if (typeof window !== "undefined") {
        if (cleanName) localStorage.setItem("afab_business_name", cleanName);
        if (cleanTaxId) localStorage.setItem("afab_fiscal_matricule", cleanTaxId);
        if (cleanAddr) localStorage.setItem("afab_business_address", cleanAddr);
        if (cleanPurp) localStorage.setItem("afab_business_purpose", cleanPurp);
        if (businessLogo) localStorage.setItem("afab_business_logo", businessLogo);
      }

      // Update cached user onboarding status
      AuthStore.updateUser({ onboardingComplete: true });

      // Redirect to Dashboard after brief success display
      setTimeout(() => {
        router.push("/dashboard");
      }, 900);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : isArabic
            ? "فشل حفظ إعدادات الشركة. يرجى المحاولة مرة أخرى."
            : "Failed to save business settings. Please try again.";

      setError(message);
      setLoading(false);
    }
  };

  const slideVariants = {
    enter: (direction: number) => ({
      x: direction > 0 ? (isArabic ? -40 : 40) : (isArabic ? 40 : -40),
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      x: direction < 0 ? (isArabic ? -40 : 40) : (isArabic ? 40 : -40),
      opacity: 0,
    }),
  };

  const stepTabText = step === 1 
    ? t("onboardingStep1Tab")
    : step === 2 
    ? t("onboardingStep2Tab")
    : step === 3
    ? t("onboardingStep3Tab")
    : t("onboardingStep4Tab");

  const progressPercent = step === 1 ? 25 : step === 2 ? 50 : step === 3 ? 75 : 100;

  return (
    <div className="afab-card w-full max-w-[580px] p-5 sm:p-8">
      {/* Step Indicator Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--primary-hover)] dark:text-[var(--primary)] mb-3">
          <span>{t("onboardingStep", { step })}</span>
          <span className="font-bold">{stepTabText}</span>
        </div>

        {/* Progress Bar */}
        <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-[#080c18] overflow-hidden">
          <motion.div
            className="h-full bg-[var(--primary)]"
            initial={{ width: "25%" }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs font-medium text-red-700 border border-red-200 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </motion.div>
      )}

      {/* Steps Container */}
      <div className="relative overflow-hidden min-h-[360px]">
        <AnimatePresence mode="wait" custom={step}>
          {/* ── STEP 1: Business Identity & Legal ── */}
          {step === 1 && (
            <motion.div
              key="step1"
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white flex items-center gap-2">
                  <Building2 className="h-6 w-6 text-[var(--primary-hover)] dark:text-[var(--primary)]" />
                  <span>{t("onboardingStep1Title")}</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                  {t("onboardingStep1Subtitle")}
                </p>
              </div>

              {/* Business Name */}
              <div>
                <label className="afab-label flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Building2 className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("businessNameLabel")} *</span>
                  </span>
                </label>
                <Input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t("businessNamePlaceholder")}
                  className="h-10 text-xs sm:text-sm rounded-xl bg-gray-50 dark:bg-white/[0.03]"
                />
              </div>

              {/* Purpose & Activity */}
              <div>
                <label className="afab-label flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold">
                    <FileText className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("businessPurposeLabel")}</span>
                  </span>
                  <span className="text-[10px] text-gray-400">{t("businessPurposeHint")}</span>
                </label>
                <Input
                  type="text"
                  value={businessPurpose}
                  onChange={(e) => setBusinessPurpose(e.target.value)}
                  placeholder={t("businessPurposePlaceholder")}
                  className="h-10 text-xs sm:text-sm rounded-xl bg-gray-50 dark:bg-white/[0.03]"
                />
              </div>

              {/* Fiscal Matricule / Tax ID */}
              <div>
                <label className="afab-label flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold">
                    <FileBadge className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("taxIdLabel")}</span>
                  </span>
                  <span className="text-[10px] text-gray-400">{t("taxIdHint")}</span>
                </label>
                <Input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder={t("taxIdPlaceholder")}
                  className="h-10 text-xs sm:text-sm rounded-xl bg-gray-50 dark:bg-white/[0.03]"
                />
              </div>

              {/* Business Logo Upload */}
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-gray-800">
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-gray-400" />
                  <span>{t("businessLogoLabel")}</span>
                </label>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="h-9 w-9 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-black/40 flex items-center justify-center p-1 overflow-hidden shrink-0">
                      <img
                        src={businessLogo || "/assets/afab-logo-light.png"}
                        alt="Logo Preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <span className="text-xs text-gray-600 dark:text-gray-400 truncate">
                      {businessLogo
                        ? (isArabic ? "شعار مخصص تم اختياره" : "Custom logo selected")
                        : (isArabic ? "شعار المنظومة الافتراضي" : "Default AFAB logo")}
                    </span>
                  </div>

                  <div>
                    <input
                      type="file"
                      id="onboarding-logo-file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            if (typeof reader.result === "string") {
                              setBusinessLogo(reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => document.getElementById("onboarding-logo-file")?.click()}
                      className="px-3 py-1.5 text-xs font-semibold text-[var(--primary)] border border-purple-200 dark:border-purple-800/80 rounded-xl hover:bg-purple-50 dark:hover:bg-purple-950/30 transition-colors cursor-pointer"
                    >
                      {businessLogo ? t("changeLogo") : t("uploadLogo")}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── STEP 2: Location & Address ── */}
          {step === 2 && (
            <motion.div
              key="step2"
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white flex items-center gap-2">
                  <MapPin className="h-6 w-6 text-[var(--primary-hover)] dark:text-[var(--primary)]" />
                  <span>{t("onboardingStep2Title")}</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                  {t("onboardingStep2Subtitle")}
                </p>
              </div>

              {/* Country */}
              <div>
                <label className="afab-label flex items-center gap-1.5 font-bold">
                  <Globe2 className="h-4 w-4 text-gray-400" />
                  <span>{t("countryLabel")} *</span>
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="afab-select w-full py-2.5 px-3.5 text-xs sm:text-sm rounded-xl cursor-pointer"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.nameEn}>
                      {isArabic ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              {/* Official Business Address */}
              <div>
                <label className="afab-label flex items-center gap-1.5 font-bold">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  <span>{t("businessAddressLabel")}</span>
                </label>
                <Input
                  type="text"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder={t("businessAddressPlaceholder")}
                  className="h-10 text-xs sm:text-sm rounded-xl bg-gray-50 dark:bg-white/[0.03]"
                />
              </div>

              {/* City */}
              <div>
                <label className="afab-label flex items-center gap-1.5 font-bold">
                  <Building2 className="h-4 w-4 text-gray-400" />
                  <span>{t("cityLabel")}</span>
                </label>
                <Input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={t("cityPlaceholder")}
                  className="h-10 text-xs sm:text-sm rounded-xl bg-gray-50 dark:bg-white/[0.03]"
                />
              </div>
            </motion.div>
          )}

          {/* ── STEP 3: Financial Setup ── */}
          {step === 3 && (
            <motion.div
              key="step3"
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white flex items-center gap-2">
                  <Coins className="h-6 w-6 text-[var(--primary-hover)] dark:text-[var(--primary)]" />
                  <span>{t("onboardingStep3Title")}</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                  {t("onboardingStep3Subtitle")}
                </p>
              </div>

              {/* Currency & Timezone in 2 Columns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Currency */}
                <div>
                  <label className="afab-label flex items-center gap-1.5 font-bold">
                    <Coins className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("currencyLabel")} *</span>
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="afab-select w-full py-2.5 px-3 text-xs rounded-xl cursor-pointer"
                  >
                    {CURRENCIES.map((curr) => (
                      <option key={curr.code} value={curr.code}>
                        {getLocalizedCurrencyOption(curr, locale)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Timezone */}
                <div>
                  <label className="afab-label flex items-center gap-1.5 font-bold">
                    <Clock className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("timezoneLabel")} *</span>
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="afab-select w-full py-2.5 px-3 text-xs rounded-xl cursor-pointer"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {isArabic ? tz.labelAr : tz.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Industry & Entity Type in 2 Columns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Industry */}
                <div>
                  <label className="afab-label flex items-center gap-1.5 font-bold">
                    <Briefcase className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("industryLabel")}</span>
                  </label>
                  <select
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="afab-select w-full py-2.5 px-3 text-xs rounded-xl cursor-pointer"
                  >
                    {INDUSTRIES.map((ind) => (
                      <option key={ind.id} value={ind.nameEn}>
                        {isArabic ? ind.nameAr : ind.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Business Type */}
                <div>
                  <label className="afab-label flex items-center gap-1.5 font-bold">
                    <Building2 className="h-3.5 w-3.5 text-gray-400" />
                    <span>{t("businessTypeLabel")}</span>
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="afab-select w-full py-2.5 px-3 text-xs rounded-xl cursor-pointer"
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt.id} value={bt.nameEn}>
                        {isArabic ? bt.nameAr : bt.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fiscal Year Start */}
              <div>
                <label className="afab-label flex items-center gap-1.5 font-bold">
                  <Calendar className="h-3.5 w-3.5 text-gray-400" />
                  <span>{t("fiscalYearLabel")}</span>
                </label>
                <select
                  value={fiscalYearStartMonth}
                  onChange={(e) => setFiscalYearStartMonth(Number(e.target.value))}
                  className="afab-select w-full py-2.5 px-3 text-xs rounded-xl cursor-pointer"
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {isArabic ? m.nameAr : m.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </motion.div>
          )}

          {/* ── STEP 4: Review & Launch ── */}
          {step === 4 && (
            <motion.div
              key="step4"
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-5 text-center"
            >
              <div>
                <div className="mx-auto mb-3 flex h-13 w-13 items-center justify-center rounded-2xl bg-[var(--primary)] text-white shadow-lg shadow-purple-500/25">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white">
                  {t("onboardingStep4Title")}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                  {t("onboardingStep4Subtitle")}
                </p>
              </div>

              {/* Summary Card */}
              <div className="afab-inset p-4 sm:p-5 text-start space-y-2.5 text-xs sm:text-sm rounded-2xl">
                {/* Business Name & Logo */}
                <div className="flex items-center justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                  <span className="text-gray-500 dark:text-gray-400">{t("summaryBusinessName")}</span>
                  <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
                    {businessLogo && (
                      <img src={businessLogo} alt="Logo" className="h-5 w-5 object-contain rounded-md" />
                    )}
                    <span>{businessName}</span>
                  </div>
                </div>

                {/* Purpose */}
                {businessPurpose && (
                  <div className="flex justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                    <span className="text-gray-500 dark:text-gray-400">{t("summaryPurpose")}</span>
                    <span className="font-semibold text-gray-900 dark:text-white text-end">{businessPurpose}</span>
                  </div>
                )}

                {/* Fiscal Matricule */}
                {taxId && (
                  <div className="flex justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                    <span className="text-gray-500 dark:text-gray-400">{t("summaryTaxId")}</span>
                    <span className="font-mono font-bold text-[var(--primary)] text-end">{taxId}</span>
                  </div>
                )}

                {/* Country & Address */}
                <div className="flex justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                  <span className="text-gray-500 dark:text-gray-400">{t("summaryCountry")}</span>
                  <span className="font-semibold text-gray-900 dark:text-white text-end">
                    {getLocalizedCountry(country, locale)} {city ? `(${city})` : ""}
                  </span>
                </div>

                {addressLine && (
                  <div className="flex justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                    <span className="text-gray-500 dark:text-gray-400">{t("summaryAddress")}</span>
                    <span className="font-medium text-gray-700 dark:text-gray-300 text-end truncate max-w-[240px]">
                      {addressLine}
                    </span>
                  </div>
                )}

                {/* Currency */}
                <div className="flex justify-between gap-2 py-1 border-b border-gray-200/60 dark:border-gray-800/60">
                  <span className="text-gray-500 dark:text-gray-400">{t("summaryCurrency")}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-end">{currency}</span>
                </div>

                {/* Timezone */}
                <div className="flex justify-between gap-2 py-1">
                  <span className="text-gray-500 dark:text-gray-400">{t("summaryTimezone")}</span>
                  <span className="font-semibold text-gray-900 dark:text-white text-end">
                    {getLocalizedTimezone(timezone, locale)}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation Controls */}
      <div className="mt-6 sm:mt-8 flex items-center justify-between gap-3 pt-4 border-t border-gray-100 dark:border-gray-800/60">
        {step > 1 ? (
          <button
            type="button"
            onClick={handleBack}
            disabled={loading}
            className="afab-btn-secondary py-2.5 px-4 text-xs sm:text-sm rounded-xl cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t("back")}</span>
          </button>
        ) : (
          <div />
        )}

        {step < 4 ? (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleNext}
            className="afab-btn-primary py-2.5 px-6 text-xs sm:text-sm rounded-xl cursor-pointer flex items-center gap-2"
          >
            <span>{t("next")}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </motion.button>
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="afab-btn-primary flex-1 py-3 px-6 text-xs sm:text-sm rounded-xl cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? (
              <AfabLoader size="xs" />
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>{t("launchDashboard")}</span>
              </>
            )}
          </motion.button>
        )}
      </div>
    </div>
  );
}
