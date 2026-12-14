"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { SettingsProvider } from "@/components/settings/SettingsProvider";
import { 
  Settings, Building2, CreditCard, Users, Bell, 
  ShieldCheck, Webhook, Download, Palette, Globe,
  ChevronDown, PanelLeftClose, PanelLeftOpen, FileSignature
} from "lucide-react";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
  params?: Promise<any>;
}) {
  const t = useTranslations("settings");
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const devSafePrefetch = process.env.NODE_ENV === "production" ? undefined : false;
  
  const tabs = [
    { id: "general", path: "/dashboard/settings/general", label: t("tabs.general"), icon: <Settings className="w-4 h-4" /> },
    { id: "business-profile", path: "/dashboard/settings/business-profile", label: t("tabs.businessProfile"), icon: <Building2 className="w-4 h-4" /> },
    { id: "signature", path: "/dashboard/settings/signature", label: t("tabs.signature"), icon: <FileSignature className="w-4 h-4" /> },
    { id: "subscription", path: "/dashboard/settings/subscription", label: t("tabs.subscription"), icon: <CreditCard className="w-4 h-4" /> },
    { id: "users-permissions", path: "/dashboard/settings/users-permissions", label: t("tabs.usersPermissions"), icon: <Users className="w-4 h-4" /> },
    { id: "notifications", path: "/dashboard/settings/notifications", label: t("tabs.notifications"), icon: <Bell className="w-4 h-4" /> },
    { id: "security", path: "/dashboard/settings/security", label: t("tabs.security"), icon: <ShieldCheck className="w-4 h-4" /> },
    { id: "integrations", path: "/dashboard/settings/integrations", label: t("tabs.integrations"), icon: <Webhook className="w-4 h-4" /> },
    { id: "data-export", path: "/dashboard/settings/data-export", label: t("tabs.dataExport"), icon: <Download className="w-4 h-4" /> },
    { id: "appearance", path: "/dashboard/settings/appearance", label: t("tabs.appearance"), icon: <Palette className="w-4 h-4" /> },
    { id: "language", path: "/dashboard/settings/language", label: t("tabs.language"), icon: <Globe className="w-4 h-4" /> },
  ];

  const activeTab = tabs.find(tab => pathname === tab.path) || tabs[0];

  return (
    <SettingsProvider>
      <div className="flex h-full">
        
        {/* ── Desktop Settings Sidebar (fixed, scrolls independently) ── */}
        <aside className={`hidden lg:flex flex-col shrink-0 border-e border-border bg-surface transition-all duration-300 ease-in-out overflow-x-hidden ${
          collapsed ? "w-[56px]" : "w-[224px]"
        }`}>
          
          {/* Settings Header */}
          <div className={`shrink-0 p-4 border-b border-border ${collapsed ? "px-2" : ""}`}>
            {!collapsed && (
              <div className="min-w-0 text-start">
                <h2 className="text-lg font-bold text-ink truncate">
                  {t("title")}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5 truncate">
                  {t("subtitle")}
                </p>
              </div>
            )}
            {collapsed && (
              <div className="flex justify-center">
                <Settings className="w-5 h-5 text-ink-subtle" />
              </div>
            )}
          </div>

          {/* Nav Items (scrollable) */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-0.5 custom-scrollbar">
            {tabs.map((tab) => {
              const isActive = pathname === tab.path;
              return (
                <Link
                  key={tab.id}
                  href={tab.path}
                  prefetch={devSafePrefetch}
                  title={collapsed ? tab.label : undefined}
                  className={`group flex items-center ${collapsed ? "justify-center" : "gap-3"} px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 relative
                    ${isActive 
                      ? "bg-primary-soft text-primary-text font-medium" 
                      : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                    }`}
                >
                  {/* Active indicator bar */}
                  {isActive && (
                    <div className="absolute start-0 top-1/2 -translate-y-1/2 w-[2px] h-5 bg-primary rounded-full" />
                  )}
                  <span className={`shrink-0 ${isActive ? "text-primary-text" : "text-ink-subtle group-hover:text-ink-muted"}`}>
                    {tab.icon}
                  </span>
                  {!collapsed && <span className="truncate">{tab.label}</span>}
                </Link>
              );
            })}
          </nav>

          {/* Collapse Toggle */}
          <div className="shrink-0 border-t border-border p-2">
            <button
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? (t("expand") || "Expand") : (t("collapse") || "Collapse")}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" /> : <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />}
              {!collapsed && <span>{t("collapse") || "Collapse"}</span>}
            </button>
          </div>
        </aside>

        {/* ── Main Content Column ── */}
        <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar">
          <div className="afab-page">

            {/* Mobile Navigation (horizontally scrollable tab strip + dropdown, visible < lg) */}
            <div className="lg:hidden space-y-3">
              <div>
                <h2 className="text-lg font-bold text-ink">
                  {t("title")}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {t("subtitle")}
                </p>
              </div>
              <nav className="flex items-center gap-1 overflow-x-auto scrollbar-none border-b border-border">
                {tabs.map((tab) => {
                  const isActive = pathname === tab.path;
                  return (
                    <Link
                      key={tab.id}
                      href={tab.path}
                      className={`inline-flex items-center gap-2 whitespace-nowrap px-3 py-2.5 text-xs transition-colors border-b-2 -mb-px ${
                        isActive
                          ? "border-primary text-primary-text font-semibold"
                          : "border-transparent text-ink-muted hover:text-ink font-medium"
                      }`}
                    >
                      <span className={isActive ? "text-primary-text" : "text-ink-subtle"}>
                        {tab.icon}
                      </span>
                      {tab.label}
                    </Link>
                  );
                })}
              </nav>

              <button
                onClick={() => setMobileNavOpen(!mobileNavOpen)}
                className="afab-card flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-ink"
              >
                <div className="flex items-center gap-3">
                  <span className="text-primary-text">{activeTab.icon}</span>
                  {activeTab.label}
                </div>
                <ChevronDown className={`w-4 h-4 text-ink-subtle transition-transform duration-200 ${mobileNavOpen ? "rotate-180" : ""}`} />
              </button>
              
              {mobileNavOpen && (
                <div className="afab-popover overflow-hidden p-1.5">
                  {tabs.map((tab) => {
                    const isActive = pathname === tab.path;
                    return (
                      <Link
                        key={tab.id}
                        href={tab.path}
                        prefetch={devSafePrefetch}
                        onClick={() => setMobileNavOpen(false)}
                        className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors
                          ${isActive 
                            ? "bg-primary-soft text-primary-text" 
                            : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                          }`}
                      >
                        <span className={isActive ? "text-primary-text" : "text-ink-subtle"}>
                          {tab.icon}
                        </span>
                        {tab.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Page Content */}
            {children}
          </div>
        </div>

      </div>
    </SettingsProvider>
  );
}
