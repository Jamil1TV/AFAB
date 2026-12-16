"use client";

import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Link, useRouter } from "@/i18n/routing";
import { useLocale } from "next-intl";
import { BusinessService } from "@/lib/api/business";
import { SubscriptionService } from "@/lib/api/subscription";
import { AuthStore } from "@/lib/auth-store";
import {
  Building2,
  Plus,
  Check,
  Crown,
  Zap,
  Lock,
  Settings,
  ChevronsUpDown,
  CreditCard,
  ArrowRight,
  ShieldCheck,
  Briefcase,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface BusinessItem {
  id: string;
  name: string;
  currency: string;
  plan: string;
  isActive: boolean;
  editable: boolean;
  primary: boolean;
  country?: string;
}

interface BusinessSwitcherProps {
  collapsed: boolean;
  profile: any;
}

export function BusinessSwitcher({ collapsed, profile }: BusinessSwitcherProps) {
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [lockedBusinessTarget, setLockedBusinessTarget] = useState<BusinessItem | null>(null);
  const [currentPlanSlug, setCurrentPlanSlug] = useState<string | null>(null);
  const [newBusinessName, setNewBusinessName] = useState("");
  const [newBusinessCurrency, setNewBusinessCurrency] = useState("USD");
  const switcherRef = useRef<HTMLDivElement>(null);

  // Active plan & business limits (FREE: 1, PLUS: 3, PRO: 5)
  const planTier = (
    currentPlanSlug ||
    profile?.planTier ||
    profile?.planType ||
    "FREE"
  ).toUpperCase();
  const maxBusinesses = planTier.includes("PRO") ? 5 : planTier.includes("PLUS") ? 3 : 1;
  const resolvedBadgeSlug =
    currentPlanSlug ||
    (profile?.planTier || profile?.planType || "").toLowerCase() ||
    null;
  const showPlanBadge = resolvedBadgeSlug === "plus" || resolvedBadgeSlug === "pro";
  const isProPlan = resolvedBadgeSlug === "pro";

  // Multi-business storage with primary business default
  const primaryBusinessName = profile?.businessName || profile?.workspaceName || "My Business";

  const [businesses, setBusinesses] = useState<BusinessItem[]>([
    {
      id: "primary",
      name: primaryBusinessName,
      currency: "USD",
      plan: planTier,
      isActive: true,
      editable: true,
      primary: true,
    },
  ]);

  const fetchBusinesses = useCallback(async (force: boolean = false) => {
    try {
      const list = await BusinessService.list(force);
      if (list && list.length > 0) {
        const activeFromApi = list.find((b) => Boolean(b.active) && b.editable !== false);
        const currentStoredId = AuthStore.getActiveBusinessId();
        if (currentStoredId) {
          const storedBiz = list.find((b) => b.id === currentStoredId);
          if (storedBiz && storedBiz.editable === false) {
            const unlocked = activeFromApi || list.find((b) => b.editable !== false);
            AuthStore.setActiveBusinessId(unlocked ? unlocked.id : null);
          }
        } else if (activeFromApi) {
          AuthStore.setActiveBusinessId(activeFromApi.id);
        }

        setBusinesses(
          list.map((b) => ({
            id: b.id,
            name: b.name,
            currency: b.currency,
            plan: b.userRole || "",
            isActive: Boolean(b.active),
            editable: b.editable !== false,
            primary: Boolean(b.primary),
            country: b.country,
          }))
        );
      }
    } catch {
      console.warn("Failed to load businesses");
    }
  }, []);

  const fetchPlan = useCallback(async (force: boolean = false) => {
    const cachedTier = AuthStore.getUser()?.planTier;
    if (cachedTier) {
      setCurrentPlanSlug(cachedTier.toLowerCase());
    }
    try {
      const sub = await SubscriptionService.getMySubscription(force);
      const slug = sub?.planSlug?.toLowerCase() || "free";
      setCurrentPlanSlug(slug);
      AuthStore.updateUser({ planTier: slug.toUpperCase() });
    } catch {
      // Fall back silently to profile/cached tier
    }
  }, []);

  useEffect(() => {
    fetchBusinesses(false);
    fetchPlan(false);
    const handleSubUpdated = () => {
      fetchBusinesses(true);
      fetchPlan(true);
    };
    const handleProfileUpdated = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      const nextTier = detail?.planTier || AuthStore.getUser()?.planTier;
      if (nextTier) {
        setCurrentPlanSlug(String(nextTier).toLowerCase());
      }
    };
    window.addEventListener("afab:subscription-updated", handleSubUpdated);
    window.addEventListener("afab_profile_updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("afab:subscription-updated", handleSubUpdated);
      window.removeEventListener("afab_profile_updated", handleProfileUpdated);
    };
  }, [fetchBusinesses, fetchPlan]);

  const editableBusinessesCount = useMemo(
    () => businesses.filter((b) => b.editable).length,
    [businesses]
  );
  const isAtLimit = editableBusinessesCount >= maxBusinesses;

  const activeBusiness = useMemo(() => {
    return (
      businesses.find((b) => b.isActive && b.editable) ||
      businesses.find((b) => b.editable) ||
      businesses[0]
    );
  }, [businesses]);

  // Click outside to close switcher popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectBusiness = async (biz: BusinessItem) => {
    if (!biz.editable) {
      setIsOpen(false);
      setLockedBusinessTarget(biz);
      return;
    }
    try {
      await BusinessService.switchActive(biz.id);
      AuthStore.setActiveBusinessId(biz.id);
      setIsOpen(false);
      window.location.reload();
    } catch (err) {
      console.error("Failed to switch business:", err);
    }
  };

  const handleAddBusinessClick = () => {
    setIsOpen(false);
    if (isAtLimit) {
      setIsUpgradeModalOpen(true);
    } else {
      setIsCreateModalOpen(true);
    }
  };

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBusinessName.trim()) return;

    try {
      const created = await BusinessService.create({
        name: newBusinessName.trim(),
        currency: newBusinessCurrency,
      });
      if (created?.id) {
        AuthStore.setActiveBusinessId(created.id);
      }
      setIsCreateModalOpen(false);
      setNewBusinessName("");
      window.location.reload();
    } catch (err) {
      console.error("Failed to create business:", err);
    }
  };

  return (
    <div className="relative w-full" ref={switcherRef}>
      {/* ── Brand Button Trigger ── */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        aria-label="Workspace & Business Selector"
        className={`group flex w-full cursor-pointer select-none items-center rounded-lg border border-transparent transition-colors hover:border-border hover:bg-surface ${
          collapsed ? "justify-center p-1" : "justify-between p-1.5"
        }`}
      >
        <div className={`flex min-w-0 items-center overflow-hidden ${collapsed ? "justify-center" : "gap-2.5"}`}>
          {/* Official AFAB Logo (Light & Dark variants) */}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-[#F7F9F8] dark:bg-[#111514]">
            <img
              src="/assets/afab-mark-light.png"
              alt="AFAB Logo"
              className="h-full w-full object-cover dark:hidden"
            />
            <img
              src="/assets/afab-mark-dark.png"
              alt="AFAB Logo Dark"
              className="hidden h-full w-full object-cover dark:block"
            />
          </div>

          {!collapsed && (
            <div className="flex min-w-0 flex-col overflow-hidden text-start">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[13px] font-semibold text-foreground transition-colors group-hover:text-primary-text">
                  {activeBusiness.name}
                </span>
                {showPlanBadge && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                      isProPlan
                        ? "bg-premium-soft text-premium"
                        : "bg-accent-2-soft text-accent-2"
                    }`}
                  >
                    {isProPlan ? (
                      <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                    ) : (
                      <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    <span>{isProPlan ? "Pro" : "Plus"}</span>
                  </span>
                )}
                {!activeBusiness.editable && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-warning-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-warning">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    {isArabic ? "مقفلة" : "Locked"}
                  </span>
                )}
              </div>
              <span className="truncate font-mono text-[10px] text-muted-foreground uppercase rtl:normal-case">
                {activeBusiness.plan || planTier}
              </span>
            </div>
          )}
        </div>

        {!collapsed && (
          <ChevronsUpDown
            aria-hidden="true"
            className={`ms-1 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground ${
              isOpen ? "text-primary-text" : ""
            }`}
          />
        )}
      </div>

      {/* ── Dropdown Switcher Popover ── */}
      {isOpen && (
        <div
          className={`absolute top-full z-50 mt-1.5 ${
            collapsed ? "start-full -top-1 ms-2 w-64" : "start-0 end-0 w-full"
          } rounded-2xl border border-border bg-surface-raised p-2 shadow-[var(--elevation-2)]`}
        >
          {/* Header & Plan Limit Status */}
          <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1.5">
            <p className="afab-overline truncate text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground rtl:text-xs rtl:normal-case rtl:tracking-normal">
              {isArabic ? "مساحات العمل" : "Workspaces"}
            </p>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                isAtLimit
                  ? "bg-primary-soft text-primary-text"
                  : "bg-positive-soft text-positive"
              }`}
            >
              {isAtLimit ? (
                <>
                  <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>{editableBusinessesCount} / {maxBusinesses} {isArabic ? "الحد الأقصى" : "Max"}</span>
                </>
              ) : (
                <>
                  <Crown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>{editableBusinessesCount} / {maxBusinesses} {isArabic ? "نشطة" : "Active"}</span>
                </>
              )}
            </span>
          </div>

          {/* Businesses List */}
          <div className="custom-scrollbar max-h-56 space-y-1 overflow-y-auto py-1.5">
            {businesses.map((biz) => {
              const isSelected = biz.isActive && biz.editable;
              const isLocked = !biz.editable;
              return (
                <div
                  key={biz.id}
                  onClick={() => handleSelectBusiness(biz)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectBusiness(biz);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border p-2 text-start transition-colors ${
                    isSelected
                      ? "border-primary/30 bg-primary-soft"
                      : isLocked
                      ? "border-warning/25 bg-warning-soft/50 opacity-85 hover:bg-warning-soft"
                      : "border-transparent hover:bg-surface-subtle"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : isLocked
                          ? "bg-warning-soft text-warning"
                          : "bg-surface-subtle text-text-secondary"
                      }`}
                    >
                      {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0 flex-1 truncate">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {biz.name}
                        </p>
                        {biz.editable ? (
                          <span className="shrink-0 rounded-md bg-positive-soft px-1.5 py-0.5 text-[9.5px] font-medium text-positive">
                            {isArabic ? "نشطة" : "Active"}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-warning-soft px-1.5 py-0.5 text-[9.5px] font-medium text-warning">
                            <Lock className="h-2 w-2" aria-hidden="true" />
                            {isArabic ? "مقفلة" : "Locked"}
                          </span>
                        )}
                      </div>
                      <p className="truncate font-mono text-[10.5px] text-muted-foreground">
                        <bdi dir="ltr">{biz.currency}</bdi> · {isLocked ? (isArabic ? "البيانات محفوظة" : "Data Saved") : (biz.plan || planTier)}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <div className="ms-1.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Business Action Button */}
          <div className="border-t border-border pt-1.5">
            <button
              type="button"
              onClick={handleAddBusinessClick}
              className="group flex w-full cursor-pointer items-center justify-between rounded-lg p-2 text-xs font-medium text-text-secondary transition-colors hover:bg-primary-soft hover:text-primary-text"
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-border-strong text-muted-foreground transition-colors group-hover:border-primary group-hover:text-primary-text">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <span className="truncate">{isArabic ? "إضافة عمل جديد" : "Add Business"}</span>
              </div>
              {isAtLimit ? (
                <span className="ms-1.5 flex shrink-0 items-center gap-1 rounded-md bg-premium-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-premium">
                  <Crown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  UPGRADE
                </span>
              ) : (
                <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary-text" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Quick Management Shortcuts */}
          <div className="mt-1 space-y-0.5 border-t border-border pt-1">
            <Link
              href="/dashboard/settings"
              onClick={() => setIsOpen(false)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{isArabic ? "إعدادات الشركة" : "Business Settings"}</span>
            </Link>

            <Link
              href="/dashboard/settings/subscription"
              onClick={() => setIsOpen(false)}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-primary-text transition-colors hover:bg-primary-soft"
            >
              <span className="flex items-center gap-2 truncate">
                <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{isArabic ? "الترقية والاشتراكات" : "Plans & Upgrades"}</span>
              </span>
              <ArrowRight className="ms-1 h-3 w-3 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {/* ── Free Plan Limit / Upgrade Dialog ── */}
      <Dialog open={isUpgradeModalOpen} onOpenChange={setIsUpgradeModalOpen}>
        <DialogContent className="max-w-md rounded-2xl border border-border bg-surface-raised p-6 shadow-[var(--elevation-2)]">
          <DialogHeader className="space-y-3 text-start">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-premium/30 bg-premium-soft text-premium">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-foreground">
                {isArabic ? "حد الباقة الحالية للأعمال" : "Workspace Plan Limit Reached"}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs text-muted-foreground">
                {isArabic
                  ? `باقتك الحالية (${planTier}) تدعم حتى ${maxBusinesses} مساحة عمل (${businesses.length}/${maxBusinesses} مستخدمة). باقة Plus تدعم حتى 3 شركات، وباقة Pro تدعم حتى 5 شركات.`
                  : `Your current ${planTier} plan allows up to ${maxBusinesses} workspace(s) (${businesses.length}/${maxBusinesses} used). Upgrade to Plus for up to 3 businesses or Pro for up to 5 businesses.`}
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Features Highlights */}
          <div className="my-4 space-y-2.5 rounded-xl border border-border bg-surface-subtle p-4">
            <p className="afab-overline text-[11px] font-semibold uppercase tracking-wider text-primary-text rtl:text-xs rtl:normal-case rtl:tracking-normal">
              {isArabic ? "ميزات الخطة المدفوعة:" : "What you get with Pro:"}
            </p>
            <div className="space-y-2 text-xs text-text-secondary">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
                <span>{isArabic ? "شركات ومساحات عمل متعددة وغير محدودة" : "Multiple independent businesses & workspaces"}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
                <span>{isArabic ? "محفظة مالية موحدة وتحويل مباشر للعملات" : "Consolidated multi-currency portfolio analytics"}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
                <span>{isArabic ? "مساعد الذكاء الاصطناعي بلا حدود للتقارير والفواتير" : "Unlimited AI Assistant queries & automated insights"}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsUpgradeModalOpen(false)}
            >
              {isArabic ? "لاحقاً" : "Maybe Later"}
            </Button>
            <Button
              type="button"
              variant="premium"
              onClick={() => {
                setIsUpgradeModalOpen(false);
                router.push("/dashboard/settings/subscription");
              }}
            >
              <Crown className="h-4 w-4" aria-hidden="true" />
              {isArabic ? "ترقية إلى برو الآن" : "Upgrade to Pro"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Create New Business Modal ── */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-w-md rounded-2xl border border-border bg-surface-raised p-6 shadow-[var(--elevation-2)]">
          <DialogHeader className="space-y-2 text-start">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-foreground">
                {isArabic ? "إنشاء شركة / مساحة عمل جديدة" : "Create New Business Workspace"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {isArabic
                  ? "أدخل اسم الشركة وعملتها الأساسية لإعداد مساحة العمل الجديدة."
                  : "Enter business details to launch an independent workspace."}
              </DialogDescription>
            </div>
          </DialogHeader>

          <form onSubmit={handleCreateBusiness} className="my-2 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-text-secondary">
                {isArabic ? "اسم الشركة" : "Business Name"}
              </Label>
              <Input
                required
                value={newBusinessName}
                onChange={(e) => setNewBusinessName(e.target.value)}
                placeholder="e.g. Acme Global Ltd."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-text-secondary">
                {isArabic ? "العملة الأساسية" : "Base Currency"}
              </Label>
              <select
                value={newBusinessCurrency}
                onChange={(e) => setNewBusinessCurrency(e.target.value)}
                className="afab-select w-full text-sm"
              >
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="AED">AED (د.إ) — UAE Dirham</option>
                <option value="SAR">SAR (﷼) — Saudi Riyal</option>
                <option value="QAR">QAR (﷼) — Qatari Riyal</option>
                <option value="GBP">GBP (£) — British Pound</option>
                <option value="TND">TND (DT) — Tunisian Dinar</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateModalOpen(false)}
              >
                {isArabic ? "إلغاء" : "Cancel"}
              </Button>
              <Button type="submit">
                {isArabic ? "إنشاء الشركة" : "Create Business"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Locked Business Modal ── */}
      <Dialog
        open={Boolean(lockedBusinessTarget)}
        onOpenChange={(open) => {
          if (!open) setLockedBusinessTarget(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl border border-border bg-surface-raised p-6 shadow-[var(--elevation-2)]">
          <DialogHeader className="space-y-3 text-start">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-warning/30 bg-warning-soft text-warning">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-foreground">
                {isArabic
                  ? `شركة "${lockedBusinessTarget?.name || ""}" مقفلة`
                  : `"${lockedBusinessTarget?.name || "Business"}" is Locked`}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {isArabic
                  ? `تتيح باقتك الحالية (${planTier}) فتح ${maxBusinesses} شركة نشطة فقط في نفس الوقت. تم قفل هذه الشركة ولا يمكن فتحها أو قراءة بياناتها حالياً، ولكن جميع بياناتها المالية (المعاملات والفواتير والعملاء والتقارير) محفوظة بالكامل بأمان.`
                  : `Your current ${planTier} plan allows ${maxBusinesses} active unlocked business(es). This business is locked and cannot be opened or viewed right now, while all of its transactions, invoices, customers, and reports remain safely stored inside it.`}
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="my-3 space-y-2 rounded-xl border border-border bg-surface-subtle p-4 text-xs text-text-secondary">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
              <span>
                {isArabic
                  ? "ترقية الباقة إلى Plus (3 شركات) أو Pro (5 شركات) تعيد فتح الوصول فوراً إلى شركاتك وبياناتها."
                  : "Upgrade to Plus (3 businesses) or Pro (5 businesses) to immediately unlock simultaneous access and restore all saved data."}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" />
              <span>
                {isArabic
                  ? "أو يمكنك تبديل الشركة النشطة في إعدادات الاشتراك لقفل شركة أخرى وفتح هذه الشركة بدلاً منها."
                  : "Or swap your active business allocation in Subscription Settings to lock another business and unlock this one instead."}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLockedBusinessTarget(null);
                router.push("/dashboard/settings/subscription");
              }}
            >
              {isArabic ? "تبديل الشركة النشطة" : "Swap Active Business"}
            </Button>
            <Button
              type="button"
              variant="premium"
              size="sm"
              onClick={() => {
                setLockedBusinessTarget(null);
                router.push("/dashboard/settings/subscription");
              }}
            >
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              {isArabic ? "ترقية الباقة لفتح الشركة" : "Upgrade to Unlock"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
