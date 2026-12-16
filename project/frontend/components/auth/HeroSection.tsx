"use client";

import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/routing";
import { Globe } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { DashboardMockup } from "@/components/home/dashboard-mockup";

export function HeroSection() {
  const t = useTranslations("Home.hero");
  const tLang = useTranslations("Common.language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const toggleLanguage = () => {
    const nextLocale = locale === "en" ? "ar" : "en";
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-background">
      {/* ═══════════════════════════════════════════════════
         TOP BAR — Logo + Controls
         ═══════════════════════════════════════════════════ */}
      <div className="relative z-20 flex items-center justify-between px-8 pt-6 pb-2 xl:px-10">
        <Link href="/" className="inline-flex items-center gap-3 group">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-[#F7F9F8] dark:bg-[#111514]">
            <img
              src="/assets/afab-mark-light.png"
              alt="AFAB Logo"
              className="h-full w-full object-cover dark:hidden"
            />
            <img
              src="/assets/afab-mark-dark.png"
              alt="AFAB Logo Dark"
              className="h-full w-full object-cover hidden dark:block"
            />
          </div>
          <span className="text-[22px] font-bold tracking-tight text-foreground">
            AFAB
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            <Globe className="h-4 w-4" />
            {tLang("switchTo")}
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
         MAIN CONTENT
         ═══════════════════════════════════════════════════ */}
      <div className="relative z-10 flex flex-1 items-center px-8 py-6 xl:px-10">
        <div className="flex w-full items-center gap-8 xl:gap-10">

          {/* ── LEFT: Text content ── */}
          <div className="flex flex-col shrink-0 w-[46%] xl:w-[42%]">
            <div className="mb-8 inline-flex self-start items-center gap-3">
              <span className="h-px w-5 bg-primary" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary-text font-medium">
                {t("badge")}
              </span>
            </div>

            <h2 className="font-display font-normal text-[2.25rem] xl:text-[2.75rem] tracking-tight text-foreground leading-[1.08]">
              {t("title_line1")}
              <br />
              <span className="text-primary-text italic">
                {t("title_line2")}
              </span>
            </h2>

            <p className="mt-5 max-w-[380px] text-[15px] leading-[1.65] text-text-secondary">
              {t("subtitle")}
            </p>

            <div className="mt-10 flex items-center gap-4">
              <div className="flex -space-x-3 rtl:space-x-reverse">
                {[
                  "https://i.pravatar.cc/80?u=afab1",
                  "https://i.pravatar.cc/80?u=afab2",
                  "https://i.pravatar.cc/80?u=afab3",
                  "https://i.pravatar.cc/80?u=afab4",
                ].map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt=""
                    className="h-9 w-9 rounded-full border-2 border-background object-cover"
                  />
                ))}
              </div>
              <div className="text-[12px] text-text-secondary leading-tight font-medium">
                <span className="font-semibold text-foreground">
                  Trusted by 12,000+
                </span>
                <br />
                business owners
              </div>
            </div>
          </div>

          {/* ── RIGHT: Dashboard Mockup ── */}
          <div className="relative flex-1 min-w-0">
            <div className="relative mx-auto w-full max-w-[560px] xl:max-w-[620px]">
              <DashboardMockup />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
