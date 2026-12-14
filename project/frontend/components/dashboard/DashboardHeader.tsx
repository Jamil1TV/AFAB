"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
  type PointerEvent,
} from "react";
import {
  Bell,
  Menu,
  Globe,
  MessageSquareText,
  CheckCheck,
  AlertTriangle,
  CheckCircle2,
  Info,
  AlertCircle,
  Trash2,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/routing";
import { useSidebar } from "@/components/dashboard/Sidebar";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { NotificationService, NotificationItem } from "@/lib/api/notifications";
import { SubscriptionService } from "@/lib/api/subscription";
import { AuthStore } from "@/lib/auth-store";

function resolveSectionLabel(pathname: string, isAr: boolean): string {
  if (!pathname || pathname === "/dashboard") {
    return isAr ? "نظرة عامة" : "Overview";
  }
  const map: Array<[string, string, string]> = [
    ["/dashboard/transactions", "Transactions", "المعاملات"],
    ["/dashboard/revenue", "Revenue", "الإيرادات"],
    ["/dashboard/expenses", "Expenses", "المصروفات"],
    ["/dashboard/invoices", "Invoices", "الفواتير"],
    ["/dashboard/customers", "Customers", "العملاء"],
    ["/dashboard/reports", "Reports", "التقارير"],
    ["/dashboard/currencies", "Currencies", "العملات"],
    ["/dashboard/pulse", "Pulse Health", "نبض الصحة المالية"],
    ["/dashboard/ai", "AI Assistant", "المساعد الذكي"],
    ["/dashboard/decision-lab", "Decision Lab", "مختبر القرارات"],
    ["/dashboard/calendar", "Calendar", "التقويم"],
    ["/dashboard/settings", "Settings", "الإعدادات"],
  ];
  const found = map.find(([prefix]) => pathname.startsWith(prefix));
  if (found) return isAr ? found[2] : found[1];
  return isAr ? "لوحة التحكم" : "Dashboard";
}

export function DashboardHeader() {
  const locale = useLocale();
  const isAr = locale === "ar";
  const tLang = useTranslations("Common.language");
  const tHeader = useTranslations("Dashboard.header");
  const router = useRouter();
  const pathname = usePathname();
  const { setMobileOpen } = useSidebar();
  const { openCopilot } = useCopilot();

  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [currentPlanSlug, setCurrentPlanSlug] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadSubscriptionPlan = useCallback(async (force: boolean = false) => {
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
      if (!cachedTier) {
        setCurrentPlanSlug("free");
      }
    }
  }, []);

  const loadNotifications = useCallback(
    async (force: boolean = false) => {
      try {
        const res = await NotificationService.list(force, locale);
        if (res) {
          setUnreadCount(res.unreadCount ?? 0);
          setNotifications(res.notifications ?? []);
        }
      } catch {
        // Non-blocking notification fetch
      }
    },
    [locale]
  );

  useEffect(() => {
    loadNotifications(false);
    loadSubscriptionPlan(false);
  }, [loadNotifications, loadSubscriptionPlan]);

  useEffect(() => {
    const handleSubUpdated = () => {
      loadNotifications(true);
      loadSubscriptionPlan(true);
    };
    const handleNotifUpdated = () => {
      loadNotifications(true);
    };
    const handleProfileUpdated = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      const nextTier = detail?.planTier || AuthStore.getUser()?.planTier;
      if (nextTier) {
        setCurrentPlanSlug(String(nextTier).toLowerCase());
      }
    };
    window.addEventListener("afab:subscription-updated", handleSubUpdated);
    window.addEventListener("afab:notifications-updated", handleNotifUpdated);
    window.addEventListener("afab_profile_updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("afab:subscription-updated", handleSubUpdated);
      window.removeEventListener("afab:notifications-updated", handleNotifUpdated);
      window.removeEventListener("afab_profile_updated", handleProfileUpdated);
    };
  }, [loadNotifications, loadSubscriptionPlan]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [notifOpen]);

  const handleMarkAsRead = async (item: NotificationItem) => {
    try {
      if (!item.read) {
        const res = await NotificationService.markAsRead(item.id, locale);
        setUnreadCount(res.unreadCount ?? 0);
        setNotifications(res.notifications ?? []);
      }
      if (item.actionUrl) {
        setNotifOpen(false);
        router.push(item.actionUrl);
      }
    } catch {
      // Ignore error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await NotificationService.markAllAsRead(locale);
      setUnreadCount(res.unreadCount ?? 0);
      setNotifications(res.notifications ?? []);
    } catch {
      // Ignore error
    }
  };

  const handleDismissNotification = async (id: string) => {
    const snapshot = notifications;
    setNotifications((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await NotificationService.dismiss(id, locale);
      setUnreadCount(res.unreadCount ?? 0);
      setNotifications(res.notifications ?? []);
    } catch {
      setNotifications(snapshot);
    }
  };

  const handleClearRead = async () => {
    try {
      const res = await NotificationService.clearRead(locale);
      setUnreadCount(res.unreadCount ?? 0);
      setNotifications(res.notifications ?? []);
    } catch {
      // Ignore error
    }
  };

  const toggleLanguage = () => {
    const nextLocale = locale === "en" ? "ar" : "en";
    router.replace(pathname, { locale: nextLocale });
  };

  const renderSeverityIcon = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case "ERROR":
      case "HIGH":
        return <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-negative" aria-hidden="true" />;
      case "WARNING":
      case "MEDIUM":
        return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />;
      case "SUCCESS":
        return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden="true" />;
      default:
        return <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-2" aria-hidden="true" />;
    }
  };

  const showUpgradeToPro = currentPlanSlug === "free" || currentPlanSlug === "plus";
  const sectionLabel = resolveSectionLabel(pathname, isAr);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 shadow-[var(--elevation-1)] backdrop-blur-xs sm:px-6">
      {/* Start Edge: Mobile menu button + Subtle Desktop Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label={isAr ? "فتح القائمة" : "Open navigation"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-surface text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="hidden items-center gap-2 text-xs text-muted-foreground lg:flex"
        >
          <span className="font-mono font-medium text-muted-foreground">AFAB</span>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-foreground">{sectionLabel}</span>
        </nav>
      </div>

      {/* End Edge Utility Cluster */}
      <div className="ms-auto flex shrink-0 items-center gap-2">
        {!pathname?.startsWith("/dashboard/ai") && (
          <button
            type="button"
            onClick={() => openCopilot()}
            className="hidden h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface-subtle px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-surface sm:inline-flex"
            title={isAr ? "اسأل المساعد الذكي (Ctrl+K)" : "Ask AFAB Copilot (Ctrl+K)"}
          >
            <MessageSquareText className="h-3.5 w-3.5 text-accent-2" aria-hidden="true" />
            <span>{isAr ? "اسأل المساعد" : "Ask Copilot"}</span>
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              <bdi dir="ltr">Ctrl+K</bdi>
            </kbd>
          </button>
        )}

        <ThemeToggle />

        <button
          type="button"
          onClick={toggleLanguage}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline-block">{tLang("switchTo")}</span>
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => {
              const next = !notifOpen;
              setNotifOpen(next);
              if (next) loadNotifications(true);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-surface text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-medium text-primary-foreground">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute end-0 z-50 mt-2 w-80 rounded-2xl border border-border bg-surface-raised p-3 shadow-[var(--elevation-2)] sm:w-96">
              <div className="flex items-center justify-between gap-2 border-b border-border px-1 pb-2.5">
                <span className="text-xs font-semibold text-foreground">
                  {tHeader("notifications.title")}
                </span>
                <div className="flex items-center gap-3">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-primary-text hover:underline"
                    >
                      <CheckCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tHeader("notifications.markAllRead")}</span>
                    </button>
                  )}
                  {notifications.some((n) => n.read) && (
                    <button
                      type="button"
                      onClick={handleClearRead}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-muted-foreground hover:text-negative"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tHeader("notifications.clearRead")}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="custom-scrollbar max-h-80 divide-y divide-border overflow-x-hidden overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    {tHeader("notifications.empty")}
                  </div>
                ) : (
                  notifications.map((n) => (
                    <SwipeableNotificationItem
                      key={n.id}
                      item={n}
                      isAr={isAr}
                      dismissLabel={tHeader("notifications.dismiss")}
                      severityIcon={renderSeverityIcon(n.severity)}
                      onPress={handleMarkAsRead}
                      onDismiss={handleDismissNotification}
                    />
                  ))
                )}
              </div>
              {notifications.length > 0 && (
                <p className="px-1 pt-2 text-center text-[10px] text-muted-foreground">
                  {tHeader("notifications.swipeHint")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Upgrade to Pro CTA (gold outline, non-Pro only) */}
        {showUpgradeToPro && (
          <Link
            href={
              currentPlanSlug === "plus"
                ? "/dashboard/settings/subscription?changePlan=true"
                : "/dashboard/settings/subscription"
            }
            className="afab-btn-premium"
          >
            <span>
              {isAr
                ? "الترقية إلى برو"
                : tHeader("upgradeToPro") || "Upgrade to Pro"}
            </span>
          </Link>
        )}
      </div>
    </header>
  );
}

interface SwipeableNotificationItemProps {
  item: NotificationItem;
  isAr: boolean;
  dismissLabel: string;
  severityIcon: ReactNode;
  onPress: (item: NotificationItem) => void;
  onDismiss: (id: string) => void;
}

function SwipeableNotificationItem({
  item,
  isAr,
  dismissLabel,
  severityIcon,
  onPress,
  onDismiss,
}: SwipeableNotificationItemProps) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const movedRef = useRef(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button")) return;
    startXRef.current = e.clientX;
    movedRef.current = false;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore environments without pointer capture
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startXRef.current === null) return;
    const delta = e.clientX - startXRef.current;
    if (Math.abs(delta) > 6) {
      movedRef.current = true;
      setDragX(delta);
    }
  };

  const finishDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (startXRef.current === null) return;
    const finalDelta = e.clientX - startXRef.current;
    startXRef.current = null;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (Math.abs(finalDelta) >= 72) {
      setDragX(finalDelta > 0 ? 280 : -280);
      setTimeout(() => onDismiss(item.id), 140);
      return;
    }
    setDragX(0);
  };

  const opacity = Math.max(0.25, 1 - Math.abs(dragX) / 160);

  return (
    <div className="relative my-0.5 touch-pan-y select-none overflow-hidden rounded-lg">
      <div
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-between rounded-lg bg-negative-soft px-4 text-negative transition-opacity ${
          Math.abs(dragX) > 12 ? "opacity-100" : "opacity-0"
        }`}
      >
        <Trash2 className="h-4 w-4" />
        <Trash2 className="h-4 w-4" />
      </div>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={() => {
          if (movedRef.current) {
            movedRef.current = false;
            return;
          }
          onPress(item);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPress(item);
          }
        }}
        role="button"
        tabIndex={0}
        style={{
          transform: `translateX(${dragX}px)`,
          opacity,
          transition: dragging
            ? "none"
            : "transform 180ms ease-out, opacity 180ms ease-out",
        }}
        className={`group relative flex cursor-pointer items-start gap-2.5 rounded-lg p-2.5 transition-colors ${
          item.read
            ? "bg-surface-raised opacity-80 hover:bg-surface-subtle"
            : "bg-primary-soft/45 hover:bg-primary-soft/75"
        }`}
      >
        {severityIcon}
        <div className="min-w-0 flex-1 text-start">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-foreground">
              {item.title}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              {!item.read && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
              )}
              <button
                type="button"
                aria-label={dismissLabel}
                title={dismissLabel}
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(item.id);
                }}
                className="rounded p-0.5 text-muted-foreground opacity-75 transition-colors hover:bg-negative-soft hover:text-negative group-hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-text-secondary">
            {item.message}
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {new Date(item.createdAt).toLocaleDateString(isAr ? "ar" : "en-US", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
      </div>
    </div>
  );
}
