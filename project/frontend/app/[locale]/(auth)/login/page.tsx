"use client";

import { useState } from "react";
import { Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft, ShieldCheck, KeyRound } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { motion, AnimatePresence } from "framer-motion";
import { AuthService } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { AfabLoader } from "@/components/ui/afab-loader";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { toast } from "sonner";

export default function LoginPage() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // 2FA Challenge States
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);

  /**
   * Maps backend error codes to user-friendly translated messages.
   */
  const getErrorMessage = (err: unknown): string => {
    if (err instanceof ApiError) {
      switch (err.code) {
        case "INVALID_CREDENTIALS":
          return t("errorInvalidPassword");
        case "EMAIL_NOT_FOUND":
          return t("errorEmailNotFound");
        case "INVALID_PASSWORD":
          return err.message || t("errorInvalidPassword");
        case "ACCOUNT_DISABLED":
          return t("errorAccountDisabled");
        case "ACCOUNT_LOCKED":
          return err.message || t("errorAccountLocked");
        case "RATE_LIMITED":
          return t("errorRateLimited");
        case "INVALID_2FA_CODE":
          return err.message || t("errorInvalid2FaCode");
        case "NETWORK_ERROR":
          return t("errorNetworkFailure");
        default:
          return err.message || t("errorServerFailure");
      }
    }

    return t("errorServerFailure");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await AuthService.login({ email, password, rememberMe });

      if (res.requiresTwoFactor && res.twoFactorToken) {
        setTwoFactorToken(res.twoFactorToken);
        setRequiresTwoFactor(true);
        toast.info(t("twoFactorTitle"), {
          description: t("twoFactorSubtitle"),
        });
        return;
      }

      const firstName = res.user.firstName || "";
      if (!res.user.emailVerified) {
        toast.info(isArabic ? "يرجى تأكيد بريدك الإلكتروني" : "Please verify your email", {
          description: isArabic ? "أدخل الرمز المرسل إلى بريدك لمتابعة تسجيل الدخول." : "Enter the code sent to your email to continue.",
        });
        router.push("/verify-email");
      } else if (res.user.onboardingComplete) {
        toast.success(
          isArabic ? `👋 مرحباً بعودتك${firstName ? `، ${firstName}` : ""}!` : `👋 Welcome back${firstName ? `, ${firstName}` : ""}!`,
          {
            description: isArabic ? "تم تسجيل الدخول بنجاح." : "Logged in successfully.",
            duration: 4000,
          }
        );
        router.push("/dashboard");
      } else {
        toast.info(
          isArabic ? "يرجى استكمال إعدادات شركتك" : "Complete your business setup",
          {
            description: isArabic ? "أكمل خطوات إعداد المؤسسة للوصول إلى لوحة التحكم." : "Complete the onboarding steps to enter your dashboard.",
          }
        );
        router.push("/onboarding");
      }
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message, { duration: 5000 });
    } finally {
      setLoading(false);
    }
  };

  const handleTwoFactorVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCode.trim()) return;

    setError(null);
    setLoading(true);
    try {
      const res = await AuthService.verifyTwoFactorLogin({
        twoFactorToken,
        code: twoFactorCode.trim(),
        rememberMe,
      });

      const firstName = res.user.firstName || "";
      if (!res.user.emailVerified) {
        router.push("/verify-email");
      } else if (res.user.onboardingComplete) {
        toast.success(
          isArabic ? `👋 مرحباً بعودتك${firstName ? `، ${firstName}` : ""}!` : `👋 Welcome back${firstName ? `, ${firstName}` : ""}!`,
          {
            description: isArabic ? "تم التحقق وتسجيل الدخول بنجاح." : "Two-factor verified. Logged in successfully.",
            duration: 4000,
          }
        );
        router.push("/dashboard");
      } else {
        router.push("/onboarding");
      }
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message, { duration: 5000 });
    } finally {
      setLoading(false);
    }
  };

  // Animation Variants
  const containerVariants = {
    hidden: { opacity: 0, scale: 0.98 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.4,
        ease: "easeOut" as const,
        staggerChildren: 0.08,
        delayChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { 
      opacity: 1, 
      y: 0, 
      transition: { type: "spring" as const, stiffness: 300, damping: 24 } 
    },
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="afab-card w-full max-w-[440px] p-5 sm:p-8"
    >
      <AnimatePresence mode="wait">
        {requiresTwoFactor ? (
          <motion.div
            key="two-factor-screen"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {/* 2FA Header */}
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)]/10 border border-[var(--primary)]/20 shadow-sm">
                <ShieldCheck className="h-7 w-7 text-[var(--primary-hover)] dark:text-[var(--primary)]" />
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white">
                {t("twoFactorTitle")}
              </h2>
              <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                {t("twoFactorSubtitle")}
              </p>
            </div>

            {/* 2FA Form */}
            <form onSubmit={handleTwoFactorVerify} className="space-y-5">
              {error && (
                <div className="flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs font-medium text-red-700 border border-red-200 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">
                  <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {!useBackupCode ? (
                <div className="flex flex-col items-center justify-center space-y-3">
                  <label className="afab-label mb-0">
                    {t("twoFactorEnterCode")}
                  </label>
                  <InputOTP
                    maxLength={6}
                    value={twoFactorCode}
                    onChange={(val) => setTwoFactorCode(val)}
                    disabled={loading}
                    autoFocus
                    containerClassName="justify-center"
                  >
                    <InputOTPGroup className="gap-1.5 sm:gap-2">
                      <InputOTPSlot index={0} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                      <InputOTPSlot index={1} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                      <InputOTPSlot index={2} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                      <InputOTPSlot index={3} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                      <InputOTPSlot index={4} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                      <InputOTPSlot index={5} className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl text-lg font-bold border-gray-200 bg-gray-50/50 text-gray-900 dark:border-gray-800 dark:bg-[#080c18] dark:text-white focus:border-[var(--primary)]" />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              ) : (
                <div>
                  <label className="afab-label">
                    {t("backupCodeLabel")}
                  </label>
                  <div className="relative group">
                    <KeyRound className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
                    <input
                      type="text"
                      placeholder={t("backupCodePlaceholder")}
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value.toUpperCase())}
                      required
                      disabled={loading}
                      autoFocus
                      id="login-2fa-backup"
                      className="afab-input py-2.5 ps-11 pe-4 font-mono tracking-widest text-sm uppercase"
                    />
                  </div>
                </div>
              )}

              {/* Toggle Backup Code Mode */}
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setUseBackupCode(!useBackupCode);
                    setTwoFactorCode("");
                  }}
                  className="text-xs font-semibold text-[var(--primary-hover)] hover:underline dark:text-[var(--primary)] transition-colors"
                >
                  {useBackupCode ? t("useTotpCode") : t("useBackupCode")}
                </button>
              </div>

              {/* Submit Button */}
              <motion.button
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                type="submit"
                disabled={loading || twoFactorCode.trim().length < (useBackupCode ? 8 : 6)}
                id="login-2fa-submit"
                className="afab-btn-primary group relative w-full py-3 text-sm"
              >
                {loading ? (
                  <AfabLoader size="xs" />
                ) : (
                  <>
                    <span>{t("twoFactorVerifyButton")}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </>
                )}
              </motion.button>

              {/* Back to password form */}
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRequiresTwoFactor(false);
                    setTwoFactorCode("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  <span>{t("backToLogin")}</span>
                </button>
              </div>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="login-form-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
          >
            {/* Tab Switcher */}
            <motion.div variants={itemVariants} className="mb-8 relative flex justify-center">
              <div className="absolute bottom-0 w-full h-[1px] bg-gray-200 dark:bg-gray-800"></div>
              <div className="flex w-full max-w-[280px]">
                <div className="relative w-1/2 pb-3 text-center text-sm font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)]">
                  {t("loginTab")}
                  <motion.div 
                    layoutId="activeTab" 
                    className="absolute bottom-0 start-0 w-full h-[2px] bg-[var(--primary)] z-10" 
                  />
                </div>
                <Link
                  href="/signup"
                  className="w-1/2 pb-3 text-center text-sm font-medium text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 transition-colors relative z-10"
                >
                  {t("signupTab")}
                </Link>
              </div>
            </motion.div>

            {/* Title */}
            <motion.div variants={itemVariants} className="mb-6">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white">{t("loginTitle")}</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("loginSubtitle")}</p>
            </motion.div>

            {/* Error Alert */}
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-5 flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs font-medium text-red-700 border border-red-200 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400"
              >
                <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <motion.div variants={itemVariants}>
                <label className="afab-label">
                  {t("email")}
                </label>
                <div className="relative group">
                  <Mail className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
                  <input
                    type="email"
                    placeholder={t("emailPlaceholder")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    autoComplete="email"
                    id="login-email"
                    className="afab-input py-2.5 ps-11 pe-4"
                  />
                </div>
              </motion.div>

              <motion.div variants={itemVariants}>
                <label className="afab-label">
                  {t("password")}
                </label>
                <div className="relative group">
                  <Lock className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder={t("passwordPlaceholder")}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={loading}
                    autoComplete="current-password"
                    id="login-password"
                    className="afab-input py-2.5 ps-11 pe-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute end-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors z-10"
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                  </button>
                </div>
              </motion.div>

              <motion.div variants={itemVariants} className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <div className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      id="login-remember"
                      className="peer h-[18px] w-[18px] cursor-pointer appearance-none rounded-[4px] border border-gray-300 bg-gray-50/50 checked:border-[var(--primary)] checked:bg-[var(--primary)] transition-all dark:border-gray-700 dark:bg-[#080c18] dark:checked:border-[var(--primary)] dark:checked:bg-[var(--primary)]"
                    />
                    <svg className="absolute h-3 w-3 text-white opacity-0 peer-checked:opacity-100 pointer-events-none transition-opacity duration-200" viewBox="0 0 14 10" fill="none">
                      <path d="M1 5L4.5 8.5L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <span className="text-xs font-medium text-gray-600 dark:text-gray-400 select-none transition-colors hover:text-gray-900 dark:hover:text-gray-200">
                    {t("rememberMe")}
                  </span>
                </label>
                <Link href="/forgot-password" className="text-xs font-semibold text-[var(--primary-hover)] hover:underline dark:text-[var(--primary)] transition-all">
                  {t("forgotPassword")}
                </Link>
              </motion.div>

              <motion.div variants={itemVariants}>
                <motion.button
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.985 }}
                  type="submit"
                  disabled={loading}
                  id="login-submit"
                  className="afab-btn-primary group relative w-full py-3 text-sm"
                >
                  {loading ? (
                    <AfabLoader size="xs" />
                  ) : (
                    <>
                      <span>{t("loginButton")}</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                    </>
                  )}
                </motion.button>
              </motion.div>
            </form>

            {/* Divider */}
            <motion.div variants={itemVariants} className="relative my-8">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200 dark:border-gray-800"></div>
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-4 text-gray-400 dark:bg-[#0c101c] dark:text-gray-500 rounded-full">
                  {t("orContinueWith")}
                </span>
              </div>
            </motion.div>

            {/* Social Buttons */}
            <motion.div variants={itemVariants} className="space-y-3.5">
              <GoogleAuthButton mode="login" rememberMe={rememberMe} />
            </motion.div>

            {/* Bottom Link */}
            <motion.p variants={itemVariants} className="mt-8 text-center text-sm text-gray-500 dark:text-gray-400">
              {t("noAccount")} <Link href="/signup" className="font-semibold text-[var(--primary-hover)] hover:underline dark:text-[var(--primary)] transition-all">{t("signupTab")}</Link>
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
