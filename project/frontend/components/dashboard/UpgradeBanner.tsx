"use client";

import { useState, useEffect, useCallback } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { SubscriptionService } from "@/lib/api/subscription";
import { AuthStore } from "@/lib/auth-store";

export function UpgradeBanner() {
  const tBanner = useTranslations("Dashboard.banner");
  const [planSlug, setPlanSlug] = useState<string | null>(null);

  const loadPlan = useCallback(async (force: boolean = false) => {
    const cachedTier = AuthStore.getUser()?.planTier;
    if (cachedTier) {
      setPlanSlug(cachedTier.toLowerCase());
    }
    try {
      const sub = await SubscriptionService.getMySubscription(force);
      const slug = sub?.planSlug?.toLowerCase() || "free";
      setPlanSlug(slug);
    } catch {
      if (!cachedTier) {
        setPlanSlug("free");
      }
    }
  }, []);

  useEffect(() => {
    loadPlan(false);
    const handleSubUpdated = () => loadPlan(true);
    const handleProfileUpdated = (event: Event) => {
      const tier =
        (event as CustomEvent)?.detail?.planTier ||
        AuthStore.getUser()?.planTier;
      if (tier) {
        setPlanSlug(String(tier).toLowerCase());
      }
    };
    window.addEventListener("afab:subscription-updated", handleSubUpdated);
    window.addEventListener("afab_profile_updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("afab:subscription-updated", handleSubUpdated);
      window.removeEventListener("afab_profile_updated", handleProfileUpdated);
    };
  }, [loadPlan]);

  if (planSlug === null || planSlug === "pro") {
    return null;
  }

  return (
    <div className="pt-2">
      <div className="rounded-xl border border-border border-s-[3px] border-s-premium bg-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="afab-badge afab-badge-premium font-mono text-[10.5px] font-semibold">
                {tBanner("pro")}
              </span>
              <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {tBanner("title")}
              </h2>
            </div>

            <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
              {tBanner("desc")}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
              {[
                tBanner("unlimitedAI"),
                tBanner("customReports"),
                tBanner("apiAccess"),
              ].map((feature) => (
                <div
                  key={feature}
                  className="flex items-center gap-1.5 text-xs font-medium text-text-secondary"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-primary-text"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col items-start gap-2 md:w-auto md:items-end">
            <Link
              href="/dashboard/settings/subscription"
              className="afab-btn-premium h-10 w-full px-4 text-xs font-semibold md:w-auto"
            >
              <span>{tBanner("upgradeBtn")}</span>
              <ArrowRight
                className="h-3.5 w-3.5 rtl:rotate-180"
                aria-hidden="true"
              />
            </Link>
            <p className="text-xs text-muted-foreground">{tBanner("price")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
