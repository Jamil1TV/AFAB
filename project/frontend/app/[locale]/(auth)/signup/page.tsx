"use client";

import { useState } from "react";
import { Mail, Lock, Eye, EyeOff, ArrowRight, User, Building, AlertCircle } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { motion } from "framer-motion";
import { AuthService } from "@/lib/api/auth";
import { AfabLoader } from "@/components/ui/afab-loader";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { toast } from "sonner";

export default function SignupPage() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await AuthService.register({
        firstName,
        lastName,
        businessName,
        email,
        password,
      });

      toast.success(
        isArabic ? "تم إنشاء حسابك بنجاح!" : "Account created successfully!",
        {
          description: isArabic
            ? "تم إرسال رمز التأكيد إلى بريدك الإلكتروني."
            : "A verification code has been sent to your email address.",
          duration: 4000,
        }
      );

      // Redirect to Email Verification page
      if (res.devOtp) {
        router.push(`/verify-email?devOtp=${res.devOtp}`);
      } else {
        router.push("/verify-email");
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : t("signupFailed") || "Registration failed. Please try again.";

      setError(message);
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
      {/* Tab Switcher */}
      <motion.div variants={itemVariants} className="mb-6 relative flex justify-center">
        <div className="absolute bottom-0 w-full h-[1px] bg-gray-200 dark:bg-gray-800"></div>
        <div className="flex w-full max-w-[280px]">
          <Link
            href="/login"
            className="w-1/2 pb-3 text-center text-sm font-medium text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 transition-colors relative z-10"
          >
            {t("loginTab")}
          </Link>
          <div className="relative w-1/2 pb-3 text-center text-sm font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)]">
            {t("signupTab")}
            <motion.div 
              layoutId="activeTab" 
              className="absolute bottom-0 start-0 w-full h-[2px] bg-[var(--primary)] z-10" 
            />
          </div>
        </div>
      </motion.div>

      {/* Title */}
      <motion.div variants={itemVariants} className="mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight dark:text-white">{t("signupTitle")}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("signupSubtitle")}</p>
      </motion.div>

      {/* Error Alert */}
      {error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 flex items-center gap-2.5 rounded-xl bg-red-50 p-3.5 text-xs font-medium text-red-700 border border-red-200 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </motion.div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4">
          <div className="w-full sm:w-1/2">
            <label className="afab-label">
              {t("firstName")}
            </label>
            <div className="relative group">
              <User className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
              <input
                type="text"
                placeholder={t("firstNamePlaceholder")}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="afab-input py-2.5 ps-11 pe-4"
                required
                disabled={loading}
              />
            </div>
          </div>
          <div className="w-full sm:w-1/2">
            <label className="afab-label">
              {t("lastName")}
            </label>
            <div className="relative group">
              <input
                type="text"
                placeholder={t("lastNamePlaceholder")}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="afab-input py-2.5 px-4"
                required
                disabled={loading}
              />
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants}>
          <label className="afab-label">
            {t("businessName")}
          </label>
          <div className="relative group">
            <Building className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
            <input
              type="text"
              placeholder={t("businessNamePlaceholder")}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="afab-input py-2.5 ps-11 pe-4"
              required
              disabled={loading}
            />
          </div>
        </motion.div>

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
              className="afab-input py-2.5 ps-11 pe-4"
              required
              disabled={loading}
            />
          </div>
        </motion.div>

        <motion.div variants={itemVariants}>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="afab-label mb-0">
              {t("password")}
            </label>
          </div>
          <div className="relative group">
            <Lock className="absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400 group-focus-within:text-[var(--primary-hover)] dark:group-focus-within:text-[var(--primary)] transition-colors z-10" />
            <input
              type={showPassword ? "text" : "password"}
              placeholder={t("passwordSignupPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="afab-input py-2.5 ps-11 pe-11"
              required
              disabled={loading}
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute end-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors z-10"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </motion.div>

        <motion.div variants={itemVariants}>
          <motion.button
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.985 }}
            type="submit"
            disabled={loading}
            className="afab-btn-primary group relative w-full py-3 text-sm"
          >
            {loading ? (
              <AfabLoader size="xs" />
            ) : (
              <>
                <span>{t("signupButton")}</span>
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
        <GoogleAuthButton mode="signup" />
      </motion.div>

      {/* Bottom Link */}
      <motion.p variants={itemVariants} className="mt-8 text-center text-sm text-gray-500 dark:text-gray-400">
        {t("hasAccount")} <Link href="/login" className="font-semibold text-[var(--primary-hover)] hover:underline dark:text-[var(--primary)] transition-all">{t("loginTab")}</Link>
      </motion.p>
    </motion.div>
  );
}
