"use client";

import {
  useState,
  useEffect,
  useCallback,
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { UserService } from "@/lib/api/dashboard";
import { AuthStore, UserDto } from "@/lib/auth-store";
import { AuthService } from "@/lib/api/auth";
import { Link, usePathname } from "@/i18n/routing";
import {
  LayoutDashboard,
  ArrowRightLeft,
  TrendingDown,
  TrendingUp,
  FileText,
  Users,
  BarChart3,
  MessageSquareText,
  Activity,
  FlaskConical,
  CalendarDays,
  Settings,
  Coins,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
  ArrowRight,
  ChevronDown,
  Building2,
} from "lucide-react";

import { useTranslations, useLocale } from "next-intl";
import { BusinessSwitcher } from "./BusinessSwitcher";
import { SubscriptionService } from "@/lib/api/subscription";

interface UserProfile {
  id: number | string;
  firstName: string;
  lastName: string;
  email: string;
  businessName?: string;
  workspaceName?: string;
  planType?: string;
  planTier?: string;
  avatarUrl?: string;
}

type NavItem = {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
  badgeTone?: "neutral" | "ai";
};

const SIDEBAR_COLLAPSE_KEY = "afab_sidebar_collapsed";

export const SidebarContext = createContext<{
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}>({
  collapsed: false,
  setCollapsed: () => {},
  mobileOpen: false,
  setMobileOpen: () => {},
});

export function useSidebar() {
  return useContext(SidebarContext);
}

const subscribeSidebarStorage = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("afab_sidebar_changed", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("afab_sidebar_changed", callback);
  };
};

const getStoredCollapsed = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "true";
  } catch {
    return false;
  }
};

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(
    subscribeSidebarStorage,
    getStoredCollapsed,
    () => false
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const setCollapsed = useCallback((value: boolean) => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(value));
      window.dispatchEvent(new Event("afab_sidebar_changed"));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  return (
    <SidebarContext.Provider
      value={{ collapsed, setCollapsed, mobileOpen, setMobileOpen }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

const subscribeToStorage = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("afab_profile_updated", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("afab_profile_updated", callback);
  };
};

const getStoredUserRaw = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem("afab_user");
  } catch {
    return null;
  }
};

const getServerUserRaw = (): null => null;

export function Sidebar() {
  const tSidebar = useTranslations("Dashboard.sidebar");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const pathname = usePathname();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const storedUserRaw = useSyncExternalStore(
    subscribeToStorage,
    getStoredUserRaw,
    getServerUserRaw
  );
  const cachedUser = useMemo<UserDto | null>(() => {
    if (!storedUserRaw) return null;
    try {
      return JSON.parse(storedUserRaw) as UserDto;
    } catch {
      return null;
    }
  }, [storedUserRaw]);
  const { collapsed, setCollapsed, mobileOpen, setMobileOpen } = useSidebar();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [planSlug, setPlanSlug] = useState<string | null>(null);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await AuthService.logout();
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      AuthStore.clearAuth();
      window.location.href = `/${locale}/login`;
    }
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest("[data-user-menu]")) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    async function fetchProfileAndPlan(force: boolean = false) {
      const cachedTier = AuthStore.getUser()?.planTier;
      if (cachedTier) {
        setPlanSlug(cachedTier.toLowerCase());
      }
      try {
        const [data, sub] = await Promise.all([
          UserService.getProfile(force),
          SubscriptionService.getMySubscription(force).catch(() => null),
        ]);
        setProfile(data);
        const resolvedSlug = (
          sub?.planSlug ||
          data?.planTier ||
          data?.planType ||
          cachedTier ||
          "free"
        ).toLowerCase();
        setPlanSlug(resolvedSlug);
        AuthStore.updateUser({ planTier: resolvedSlug.toUpperCase() });
      } catch {
        console.warn("Sidebar profile sync deferred");
        if (!cachedTier) {
          setPlanSlug("free");
        }
      }
    }
    fetchProfileAndPlan(false);

    const handleProfileUpdated = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail) {
        setProfile((prev) => (prev ? { ...prev, ...detail } : prev));
        if (detail.planTier) {
          setPlanSlug(String(detail.planTier).toLowerCase());
        }
      }
    };

    const handleSubUpdated = () => {
      fetchProfileAndPlan(true);
    };

    window.addEventListener("afab_profile_updated", handleProfileUpdated);
    window.addEventListener("afab:subscription-updated", handleSubUpdated);
    return () => {
      window.removeEventListener("afab_profile_updated", handleProfileUpdated);
      window.removeEventListener("afab:subscription-updated", handleSubUpdated);
    };
  }, []);

  const navGroups: Array<{ label?: string; items: NavItem[] }> = [
    {
      items: [
        { name: tSidebar("overview"), href: "/dashboard", icon: LayoutDashboard },
      ],
    },
    {
      label: isArabic ? "المالية" : "Money",
      items: [
        { name: tSidebar("transactions"), href: "/dashboard/transactions", icon: ArrowRightLeft },
        { name: tSidebar("revenue"), href: "/dashboard/revenue", icon: TrendingUp },
        { name: tSidebar("expenses"), href: "/dashboard/expenses", icon: TrendingDown },
        { name: tSidebar("invoices"), href: "/dashboard/invoices", icon: FileText },
        { name: tSidebar("customers"), href: "/dashboard/customers", icon: Users },
      ],
    },
    {
      label: isArabic ? "التحليلات" : "Insights",
      items: [
        { name: tSidebar("reports"), href: "/dashboard/reports", icon: BarChart3 },
        { name: tSidebar("pulseHealth"), href: "/dashboard/pulse", icon: Activity },
        {
          name: tSidebar("currencies") || "Currencies",
          href: "/dashboard/currencies",
          icon: Coins,
          badge: "FX",
          badgeTone: "neutral",
        },
      ],
    },
    {
      label: isArabic ? "الذكاء المالي" : "Intelligence",
      items: [
        {
          name: tSidebar("aiAssistant"),
          href: "/dashboard/ai",
          icon: MessageSquareText,
          badge: "AI",
          badgeTone: "ai",
        },
        {
          name: tSidebar("decisionLab"),
          href: "/dashboard/decision-lab",
          icon: FlaskConical,
          badge: "AI",
          badgeTone: "ai",
        },
      ],
    },
    {
      label: tSidebar("workspace"),
      items: [
        { name: tSidebar("calendar"), href: "/dashboard/calendar", icon: CalendarDays },
        { name: tSidebar("settings"), href: "/dashboard/settings", icon: Settings },
      ],
    },
  ];

  const devSafePrefetch = process.env.NODE_ENV === "production" ? undefined : false;

  const renderNavItems = (items: NavItem[]) => {
    return items.map((item) => {
      const isActive =
        pathname === item.href ||
        (item.href !== "/dashboard" && pathname.startsWith(item.href));

      return (
        <Link
          key={item.href}
          href={item.href}
          prefetch={devSafePrefetch}
          onClick={() => setMobileOpen(false)}
          title={collapsed ? item.name : undefined}
          className={`group relative flex items-center ${
            collapsed ? "justify-center px-2" : "justify-between px-2.5"
          } rounded-lg py-2 text-[13.5px] font-medium transition-colors ${
            isActive
              ? "bg-primary-soft text-primary-text"
              : "text-sidebar-foreground hover:bg-surface-subtle hover:text-foreground"
          }`}
        >
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute start-0 inset-y-1.5 w-[2.5px] rounded-full bg-primary"
            />
          )}
          <div
            className={`flex items-center ${
              collapsed ? "w-full justify-center" : "min-w-0 gap-2.5"
            }`}
          >
            <item.icon
              aria-hidden="true"
              className={`h-[18px] w-[18px] shrink-0 ${
                isActive
                  ? "text-primary-text"
                  : "text-muted-foreground group-hover:text-foreground"
              }`}
            />
            {!collapsed && <span className="truncate">{item.name}</span>}
          </div>
          {item.badge && !collapsed && (
            <span
              className={`ms-2 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium ${
                item.badgeTone === "ai"
                  ? "bg-accent-2-soft text-accent-2"
                  : "border border-border bg-surface text-muted-foreground"
              }`}
            >
              {item.badge}
            </span>
          )}
        </Link>
      );
    });
  };

  const displayName = profile?.firstName
    ? `${profile.firstName} ${profile.lastName}`
    : cachedUser?.firstName
      ? `${cachedUser.firstName} ${cachedUser.lastName}`
      : isArabic
        ? "حسابي"
        : "My Account";

  const initials = profile?.firstName
    ? `${profile.firstName[0]}${profile?.lastName?.[0] || ""}`
    : cachedUser?.firstName?.[0] || "U";

  const sidebarContent = (
    <>
      {/* ── Brand / Workspace Selector ── */}
      <div className="relative z-30 flex h-14 shrink-0 items-center border-b border-border px-2.5">
        <BusinessSwitcher collapsed={collapsed} profile={profile} />
      </div>

      {/* ── Grouped Navigation ── */}
      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        {navGroups.map((group, idx) => (
          <div
            key={group.label || `group-${idx}`}
            className={
              collapsed && idx > 0 ? "border-t border-border pt-3" : ""
            }
          >
            {group.label && !collapsed && (
              <div className="mb-1 px-2.5">
                <h4 className="afab-overline truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase rtl:text-xs rtl:normal-case rtl:tracking-normal">
                  {group.label}
                </h4>
              </div>
            )}
            <nav className="space-y-0.5">{renderNavItems(group.items)}</nav>
          </div>
        ))}
      </div>

      {/* ── Restrained Gold-Edge Upgrade Card (Free plan, expanded only) ── */}
      {!collapsed && planSlug === "free" && (
        <div className="shrink-0 px-2.5 pb-2.5">
          <div className="rounded-xl border border-border border-s-[2.5px] border-s-premium bg-surface p-3">
            <span className="afab-badge afab-badge-premium font-mono text-[10px]">
              PRO
            </span>
            <h4 className="mt-2 text-xs font-semibold text-foreground">
              {isArabic
                ? "افتح المزيد مع برو"
                : tSidebar("upgradeCardTitle") || "Unlock more with Pro"}
            </h4>
            <p className="mt-1 text-xs leading-snug text-text-secondary">
              {isArabic
                ? "أدر حتى 5 منشآت مع التقارير المتقدمة ومختبر القرارات."
                : tSidebar("upgradeCardDesc") ||
                  "Manage multiple businesses, PDF statements, and Decision Lab."}
            </p>
            <Link
              href="/dashboard/settings/subscription"
              prefetch={devSafePrefetch}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-premium hover:underline"
            >
              <span>
                {isArabic
                  ? "الترقية الآن"
                  : tSidebar("upgradeBtn") || "Upgrade to Pro"}
              </span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {/* ── User Profile & Dropdown ── */}
      <div
        data-user-menu="true"
        className={`relative z-30 shrink-0 border-t border-border ${
          collapsed ? "p-2" : "p-2.5"
        }`}
      >
        <div
          onClick={() => setUserMenuOpen(!userMenuOpen)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setUserMenuOpen(!userMenuOpen);
            }
          }}
          role="button"
          tabIndex={0}
          aria-expanded={userMenuOpen}
          className={`flex cursor-pointer items-center transition-colors ${
            collapsed
              ? "justify-center rounded-lg p-1 hover:bg-surface-subtle"
              : "w-full gap-2.5 rounded-lg border border-border bg-surface p-2 hover:border-border-strong"
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-strong bg-surface-subtle text-xs font-semibold text-foreground">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          {!collapsed && (
            <div className="flex min-w-0 flex-1 items-center justify-between text-start">
              <div className="min-w-0 overflow-hidden">
                <p className="truncate text-xs font-semibold text-foreground">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {profile?.businessName ||
                    tSidebar("businessOwner") ||
                    (isArabic ? "مالك العمل" : "Business Owner")}
                </p>
              </div>
              <ChevronDown
                aria-hidden="true"
                className={`ms-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                  userMenuOpen ? "rotate-180 text-primary-text" : ""
                }`}
              />
            </div>
          )}
        </div>

        {/* Dropdown Menu Popup */}
        {userMenuOpen && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className={`absolute bottom-full z-50 ${
              collapsed ? "start-full ms-2 mb-0 w-56" : "start-2.5 end-2.5 mb-2"
            } rounded-2xl border border-border bg-surface-raised p-2 shadow-[var(--elevation-2)]`}
          >
            <div className="border-b border-border px-2.5 py-2">
              <p className="truncate text-xs font-semibold text-foreground">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {profile?.email || cachedUser?.email || ""}
              </p>
            </div>

            <div className="space-y-0.5 py-1">
              <Link
                href="/dashboard/settings/general"
                prefetch={devSafePrefetch}
                onClick={() => setUserMenuOpen(false)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
              >
                <Settings className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {isArabic
                    ? "إعدادات الحساب"
                    : tSidebar("accountSettings") || "Account Settings"}
                </span>
              </Link>
              <Link
                href="/dashboard/settings/business-profile"
                prefetch={devSafePrefetch}
                onClick={() => setUserMenuOpen(false)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
              >
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {isArabic
                    ? "الملف التجاري"
                    : tSidebar("businessProfile") || "Business Profile"}
                </span>
              </Link>
            </div>

            <div className="border-t border-border pt-1">
              <button
                type="button"
                disabled={loggingOut}
                onClick={async (e) => {
                  e.stopPropagation();
                  await handleLogout();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-negative transition-colors hover:bg-negative-soft disabled:opacity-50"
              >
                {loggingOut ? (
                  <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-negative border-t-transparent" />
                ) : (
                  <LogOut className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
                )}
                <span>
                  {loggingOut
                    ? isArabic
                      ? "جاري تسجيل الخروج..."
                      : "Logging out..."
                    : isArabic
                      ? "تسجيل الخروج"
                      : tSidebar("logout") || "Logout"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Collapse Toggle (desktop only) ── */}
      <div className="hidden shrink-0 border-t border-border p-2 lg:flex">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          title={
            collapsed
              ? tSidebar("expand") || "Expand"
              : tSidebar("collapse") || "Collapse"
          }
          aria-label={
            collapsed
              ? tSidebar("expand") || "Expand"
              : tSidebar("collapse") || "Collapse"
          }
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          )}
          {!collapsed && <span>{tSidebar("collapse") || "Collapse"}</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-e border-border bg-sidebar transition-[width] duration-200 lg:flex ${
          collapsed ? "w-16" : "w-[248px]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[var(--scrim)] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <aside className="fixed inset-y-0 start-0 z-50 flex w-72 flex-col border-e border-border bg-sidebar lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="absolute top-3 end-3 z-40 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
          {sidebarContent}
        </aside>
      )}
    </>
  );
}
