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
  Sparkles,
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

  const loadNotifications = useCallback(async (force: boolean = false) => {
    try {
      const res = await NotificationService.list(force, locale);
      if (res) {
        setUnreadCount(res.unreadCount ?? 0);
        setNotifications(res.notifications ?? []);
      }
    } catch {
      // Non-blocking notification fetch
    }
  }, [locale]);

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
        return <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />;
      case "WARNING":
      case "MEDIUM":
        return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />;
      case "SUCCESS":
        return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />;
    }
  };

  const showUpgradeToPro = currentPlanSlug === "free" || currentPlanSlug === "plus";

  return (
    <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800/60 bg-white/80 dark:bg-[#080c18]/80 px-4 backdrop-blur-md sm:gap-6 sm:px-6">
      {/* Mobile menu trigger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/[0.05] lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Right side actions */}
      <div className="ms-auto flex items-center gap-2 sm:gap-3 shrink-0">
        {!pathname?.startsWith("/dashboard/ai") && (
          <button
            type="button"
            onClick={() => openCopilot()}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20 transition-colors"
            title="Ask AFAB Copilot (Ctrl+K)"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isAr ? "اسأل المساعد" : "Ask Copilot"}</span>
            <kbd className="rounded bg-[var(--card)] px-1.5 py-0.5 font-mono text-[10px] text-gray-500 border border-gray-200 dark:border-gray-700">
              Ctrl+K
            </kbd>
          </button>
        )}

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Language Switcher */}
        <button
          onClick={toggleLanguage}
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0c101c] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 transition-all duration-200 hover:bg-gray-50 dark:hover:bg-white/[0.06]"
        >
          <Globe className="h-4 w-4" />
          <span className="hidden sm:inline-block">{tLang("switchTo")}</span>
        </button>

        {/* Real Persisted Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => {
              const next = !notifOpen;
              setNotifOpen(next);
              if (next) loadNotifications(true);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/[0.05] transition-colors"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute end-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#0c101c] border border-gray-200 dark:border-gray-800 shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between gap-2 px-1 pb-2.5 border-b border-gray-100 dark:border-gray-800">
                <span className="text-xs font-bold text-gray-900 dark:text-white">
                  {tHeader("notifications.title")}
                </span>
                <div className="flex items-center gap-3">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)] hover:underline whitespace-nowrap"
                    >
                      <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{tHeader("notifications.markAllRead")}</span>
                    </button>
                  )}
                  {notifications.some((n) => n.read) && (
                    <button
                      type="button"
                      onClick={handleClearRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400 hover:text-rose-500 dark:hover:text-rose-400 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{tHeader("notifications.clearRead")}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-gray-100 dark:divide-gray-800/60 max-h-80 overflow-y-auto overflow-x-hidden custom-scrollbar">
                {notifications.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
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
                <p className="pt-2 px-1 text-[10px] text-center text-gray-400 dark:text-gray-500">
                  {tHeader("notifications.swipeHint")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Upgrade to Pro Button (shown for Free and Plus plans; hidden for Pro) */}
        {showUpgradeToPro && (
          <Link
            href={
              currentPlanSlug === "plus"
                ? "/dashboard/settings/subscription?changePlan=true"
                : "/dashboard/settings/subscription"
            }
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--primary)] to-[var(--primary-hover)] hover:opacity-95 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-md shadow-[var(--glow-color)] transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5" />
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
    <div className="relative overflow-hidden rounded-xl my-0.5 select-none touch-pan-y">
      <div
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-between px-4 rounded-xl transition-opacity ${
          Math.abs(dragX) > 12 ? "opacity-100" : "opacity-0"
        } bg-rose-500/15 text-rose-500`}
      >
        <Trash2 className="w-4 h-4" />
        <Trash2 className="w-4 h-4" />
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
        className={`group relative p-2.5 rounded-xl cursor-pointer flex items-start gap-2.5 ${
          item.read
            ? "bg-white/95 dark:bg-[#0c101c] opacity-80 hover:bg-gray-50 dark:hover:bg-white/[0.03]"
            : "bg-[var(--card)] border border-[var(--primary)]/20 hover:bg-[var(--primary)]/10"
        }`}
      >
        {severityIcon}
        <div className="min-w-0 flex-1 text-start">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
              {item.title}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {!item.read && (
                <span className="h-2 w-2 rounded-full bg-[var(--primary)] shrink-0" />
              )}
              <button
                type="button"
                aria-label={dismissLabel}
                title={dismissLabel}
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(item.id);
                }}
                className="rounded p-0.5 text-gray-400 hover:text-rose-500 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-snug mt-0.5">
            {item.message}
          </p>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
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
