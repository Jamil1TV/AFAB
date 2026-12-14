"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import {
  AlertTriangle,
  Lock,
  CreditCard,
  ArrowRight,
  Building2,
  Loader2,
  Crown,
} from "lucide-react";
import { SubscriptionService, SubscriptionSnapshot } from "@/lib/api/subscription";
import { BusinessService, BusinessData } from "@/lib/api/business";
import { toast } from "sonner";

export function LifecycleBanners() {
  const locale = useLocale();
  const isAr = locale === "ar";
  const pathname = usePathname();

  const [subscription, setSubscription] = useState<SubscriptionSnapshot | null>(null);
  const [activeBusiness, setActiveBusiness] = useState<BusinessData | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);

  const loadLifecycleState = useCallback(async (force: boolean = false) => {
    try {
      const [sub, biz] = await Promise.all([
        SubscriptionService.getMySubscription(force).catch(() => null),
        BusinessService.getMine(force).catch(() => null),
      ]);
      if (sub) setSubscription(sub);
      if (biz) setActiveBusiness(biz);
    } catch {
      // Non-blocking banner fetch
    }
  }, []);

  useEffect(() => {
    loadLifecycleState(false);
  }, [loadLifecycleState]);

  useEffect(() => {
    const handleReadOnlyBlocked = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      toast.error(
        detail?.message ||
          (isAr
            ? "هذه الشركة مقفلة حالياً. قم بترقية باقتك أو تبديل الشركة النشطة من إعدادات الاشتراك."
            : "This business is locked under your current plan. Upgrade your plan or swap your active business in Subscription Settings.")
      );
      loadLifecycleState(true);
    };

    const handleSubUpdated = () => {
      loadLifecycleState(true);
    };

    window.addEventListener("afab:business-read-only", handleReadOnlyBlocked);
    window.addEventListener("afab:subscription-updated", handleSubUpdated);
    return () => {
      window.removeEventListener("afab:business-read-only", handleReadOnlyBlocked);
      window.removeEventListener("afab:subscription-updated", handleSubUpdated);
    };
  }, [isAr, loadLifecycleState]);

  const handleUpdatePaymentMethod = async () => {
    if (openingPortal) return;
    setOpeningPortal(true);
    try {
      const res = await SubscriptionService.createPortalSession(
        locale,
        pathname?.startsWith("/dashboard") ? pathname : "/dashboard/settings/subscription"
      );
      if (res?.url) {
        window.location.assign(res.url);
        return;
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
          ? "تعذر فتح بوابة تحديث الدفع"
          : "Could not open Stripe Payment Portal"
      );
    } finally {
      setOpeningPortal(false);
    }
  };

  const isPastDue = subscription?.status === "PAST_DUE";
  const isReadOnlyBusiness = activeBusiness && activeBusiness.editable === false;
  const needsAllocationAttention = Boolean(subscription?.allocationAttentionRequired);

  if (!isPastDue && !isReadOnlyBusiness && !needsAllocationAttention) {
    return null;
  }

  const graceHours = subscription?.gracePeriodHoursRemaining ?? 72;
  const graceDays = Math.max(1, Math.ceil(graceHours / 24));
  const graceEndFormatted = subscription?.gracePeriodEndsAt
    ? new Date(subscription.gracePeriodEndsAt).toLocaleDateString(isAr ? "ar" : "en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div className="shrink-0 space-y-2 px-4 pt-3 sm:px-6">
      {/* 1. Payment Failure & 3-Day Grace Period Warning Banner */}
      {isPastDue && (
        <div className="flex flex-col gap-3 rounded-xl border border-negative/30 bg-negative-soft p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-negative/25 bg-surface text-negative">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-negative">
                  {isAr
                    ? "تعذر تحصيل دفعة الاشتراك — فترة سماح لمدة 3 أيام نشطة"
                    : "Subscription Payment Failed — 3-Day Grace Period Active"}
                </span>
                <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-[10.5px] font-medium text-negative">
                  {isAr
                    ? `متبقي حوالي ${graceDays} أيام (${graceHours} ساعة)`
                    : `~${graceDays}d / ${graceHours}h remaining`}
                </span>
              </div>
              <p className="text-text-secondary">
                {isAr
                  ? `تستمر مزايا باقة ${subscription?.planName} الحالية خلال فترة السماح${
                      graceEndFormatted ? ` حتى ${graceEndFormatted}` : ""
                    }. إذا لم ينجح الدفع بعد 3 أيام، سيتم تحويل الحساب إلى الخطة المجانية (شركة واحدة قابلة للتعديل وباقي الشركات قراءة فقط مع حفظ كافة البيانات).`
                  : `Your ${subscription?.planName} entitlements remain active during the grace period${
                      graceEndFormatted ? ` until ${graceEndFormatted}` : ""
                    }. If payment remains unsuccessful after 3 days, your account will downgrade to Free (1 editable business, remaining businesses preserved as read-only).`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={openingPortal}
              onClick={handleUpdatePaymentMethod}
              className="afab-btn-danger"
            >
              {openingPortal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isAr ? "تحديث وسيلة الدفع" : "Update Payment Method"}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Read-Only Active Business Banner */}
      {isReadOnlyBusiness && (
        <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-start gap-3 sm:items-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-surface text-warning">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="text-xs">
              <p className="font-semibold text-foreground">
                {isAr
                  ? `شركة "${activeBusiness.name}" مقفلة (Locked)`
                  : `"${activeBusiness.name}" is Locked`}
              </p>
              <p className="text-text-secondary">
                {isAr
                  ? "جميع بيانات هذه الشركة محفوظة بأمان، ولا يمكن فتحها أو عرضها في الباقة الحالية. يمكنك تبديل الشركة النشطة أو ترقية باقتك لإعادة فتحها."
                  : "All data in this business is safely saved, and access is locked under your current plan limits. Swap your active business allocation or upgrade your plan to unlock it."}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href="/dashboard/settings/subscription"
              className="afab-btn-secondary"
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isAr ? "تغيير تخصيص الشركات" : "Manage Allocation"}</span>
            </Link>
            <Link
              href="/dashboard/settings/subscription"
              className="afab-btn-premium"
            >
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isAr ? "ترقية الباقة" : "Upgrade Plan"}</span>
            </Link>
          </div>
        </div>
      )}

      {/* 3. Business Allocation Attention Required Banner */}
      {needsAllocationAttention && !isReadOnlyBusiness && (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary-soft p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-center gap-3 text-xs">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-surface text-primary-text">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold text-foreground">
                {isAr
                  ? "يرجى مراجعة تخصيص الشركات القابلة للتعديل"
                  : "Business Allocation Needs Your Attention"}
              </p>
              <p className="text-text-secondary">
                {isAr
                  ? "تم الإبقاء على شركتك الرئيسية قابلة للتعديل تلقائياً. يمكنك اختيار الشركات التي تفضل إدارتها من إعدادات الاشتراك."
                  : "We kept your designated primary business editable by default. Choose which businesses you prefer to actively manage in Subscription Settings."}
              </p>
            </div>
          </div>

          <Link
            href="/dashboard/settings/subscription"
            className="afab-btn-primary shrink-0"
          >
            <span>{isAr ? "اختيار الشركات" : "Choose Businesses"}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
