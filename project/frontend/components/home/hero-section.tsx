"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Play } from "lucide-react";
import { useEffect, useState } from "react";
import { DashboardMockup } from "./dashboard-mockup";
import { Link } from "@/i18n/routing";

export function HeroSection() {
  const t = useTranslations("Home.hero");
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <section className="relative overflow-hidden bg-background pt-28 pb-16 lg:pt-36 lg:pb-24">
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:gap-12 xl:gap-16">

          {/* ═══════════════════════════════════════════ */}
          {/* LEFT COLUMN – Editorial Hero Copy          */}
          {/* ═══════════════════════════════════════════ */}
          <div className="flex flex-col items-center text-center lg:items-start lg:text-start lg:w-[44%] xl:w-[42%] z-10 shrink-0">

            {/* Eyebrow */}
            <div className="mb-8 inline-flex items-center gap-3">
              <span className="h-px w-6 bg-primary" />
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-primary-text">
                {t("badge")}
              </span>
            </div>

            {/* Display Title */}
            <h1 className="font-display font-normal text-5xl sm:text-6xl leading-[1.05] tracking-[-0.02em] text-foreground max-w-[600px]">
              {t("title_line1")}
              <br />
              <span className="text-primary-text italic">
                {t("title_line2")}
              </span>
            </h1>

            {/* Subtitle */}
            <p className="mt-6 max-w-lg text-base sm:text-lg leading-relaxed text-text-secondary">
              {t("subtitle")}
            </p>

            {/* CTA Buttons */}
            <div className="mt-10 flex flex-wrap items-center justify-center lg:justify-start gap-3.5">
              <Link href="/signup" className="afab-btn-primary h-11 px-7 text-sm font-semibold rounded-xl">
                {t("getStartedFree")}
              </Link>
              <button
                type="button"
                className="afab-btn-secondary h-11 px-6 text-sm font-semibold rounded-xl inline-flex items-center gap-2.5"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background">
                  <Play className="h-2.5 w-2.5 fill-current ms-px" />
                </span>
                {t("watchDemo")}
              </button>
            </div>

            {/* Trust Caption */}
            <div className="mt-12 flex items-center justify-center lg:justify-start gap-4">
              <div className="flex -space-x-2.5 rtl:space-x-reverse">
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
              <div className="text-xs sm:text-sm text-text-secondary leading-tight font-medium">
                <span className="font-semibold text-foreground">Trusted by 12,000+</span>
                <br />
                business owners
              </div>
            </div>
          </div>

          {/* ═══════════════════════════════════════════ */}
          {/* RIGHT COLUMN – Crisp Ledger Preview        */}
          {/* ═══════════════════════════════════════════ */}
          <div className="relative flex-1 mt-14 lg:mt-0 min-w-0">
            {/* Mobile Preview */}
            <div className="relative z-10 flex justify-center lg:hidden">
              <div className="relative mx-auto w-full max-w-[300px]">
                <div className="rounded-[28px] overflow-hidden border border-border bg-surface shadow-[var(--elevation-2)]">
                  <img
                    src={isDark ? "/images/mobile-dark.png" : "/images/mobile-light.png"}
                    alt="AFAB Mobile App"
                    className="w-full h-auto block"
                  />
                </div>
              </div>
            </div>

            {/* Desktop Ledger Preview */}
            <div className="relative hidden lg:block mx-auto lg:ms-auto lg:me-0 w-full max-w-[740px] xl:max-w-[780px]">
              <DashboardMockup />
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
