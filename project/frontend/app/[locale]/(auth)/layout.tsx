import type { Metadata } from "next";
import { ReactNode } from "react";
import { useTranslations, useLocale } from "next-intl";
import { AuthHeroGraphic } from "@/components/auth/auth-hero-graphic";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Link } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "Login — AFAB",
  description: "Sign in to your AFAB account. AI-powered financial management for your business.",
};

export default function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";

  return (
    <div className="flex min-h-[100dvh] lg:h-[100dvh] w-full font-sans bg-background relative overflow-hidden">
      {/* ── Top End Utility Strip (Theme & Language) ── */}
      <div className={`absolute top-4 sm:top-6 z-50 flex items-center gap-2 sm:gap-3 ${isArabic ? "left-4 sm:left-6" : "right-4 sm:right-6"}`}>
        <LanguageSwitcher />
        <ThemeToggle />
      </div>

      {/* ── Main Split Container ── */}
      <div className="flex h-full w-full flex-col lg:flex-row">

        {/* ── Left Panel: Deep Forest Institutional Ledger ── */}
        <div className="relative hidden h-full w-full flex-col justify-between p-10 xl:p-12 lg:flex lg:w-[46%] xl:w-[46%] bg-[#143627] dark:bg-[#161E19] text-[#FAF9F6] border-e border-border overflow-hidden">
          {/* Static architectural ledger gridlines */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern id="afab-ledger-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#FAF9F6" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#afab-ledger-grid)" />
          </svg>

          {/* Top Logo */}
          <Link href="/" className="flex items-center gap-3.5 relative z-20 shrink-0 w-fit">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#F7F9F8] dark:bg-[#111514] overflow-hidden">
              <img src="/assets/afab-mark-light.png" alt="AFAB Logo" className="h-full w-full object-cover dark:hidden" />
              <img src="/assets/afab-mark-dark.png" alt="AFAB Logo Dark" className="hidden h-full w-full object-cover dark:block" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#FAF9F6] tracking-tight leading-none">AFAB</h2>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FAF9F6]/60">
                Institutional Ledger
              </p>
            </div>
          </Link>

          {/* Editorial Headline */}
          <div className="relative z-20 my-6 flex flex-col shrink-0">
            <h1 className="font-display font-normal text-[2.4rem] xl:text-[2.9rem] leading-[1.08] tracking-[-0.015em] text-[#FAF9F6] flex flex-col gap-0.5">
              <span>{t("heroTitlePart1")}</span>
              <span className="italic text-[#A7E3C1]">{t("heroTitlePart2")}</span>
            </h1>
            <p className="mt-3 text-[14px] leading-relaxed text-[#FAF9F6]/75 max-w-[440px]">
              {t("heroSubtitle")}
            </p>
          </div>

          {/* Crisp Financial Statement Preview */}
          <div className="relative flex-1 min-h-0 w-full flex items-center justify-start pointer-events-none z-10">
            <AuthHeroGraphic />
          </div>

          {/* Bottom Editorial Quote */}
          <div className="relative z-20 pt-4 border-t border-white/10 shrink-0">
            <p className="font-display italic text-[15px] leading-relaxed text-[#FAF9F6]/85 max-w-[340px]">
              &ldquo;{t("testimonialPart1")} {t("testimonialPart2")}&rdquo;
            </p>
          </div>
        </div>

        {/* ── Right Panel: Clean Stone Form Canvas ── */}
        <div className="relative z-20 flex h-full w-full flex-1 flex-col items-center overflow-y-auto px-4 py-20 sm:px-8 sm:py-12 bg-background">
          <div className="my-auto w-full flex flex-col items-center justify-center gap-6">
            {/* Mobile Logo */}
            <Link href="/" className="flex lg:hidden items-center gap-3 shrink-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-[#F7F9F8] dark:bg-[#111514] overflow-hidden">
                <img src="/assets/afab-mark-light.png" alt="AFAB Logo" className="h-full w-full object-cover dark:hidden" />
                <img src="/assets/afab-mark-dark.png" alt="AFAB Logo Dark" className="h-full w-full object-cover hidden dark:block" />
              </div>
              <h2 className="text-2xl font-bold text-foreground tracking-tight leading-none">AFAB</h2>
            </Link>

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
