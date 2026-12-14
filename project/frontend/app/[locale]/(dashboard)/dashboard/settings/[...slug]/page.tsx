"use client";

import { usePathname } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { 
  Settings, Building2, CreditCard, Users, Bell, 
  ShieldCheck, Webhook, Download, Palette, Globe,
  FileSignature 
} from "lucide-react";

export default function SettingsCatchAllPage() {
  const pathname = usePathname();
  const t = useTranslations("settings");
  
  // Extract the slug from the pathname (e.g. /dashboard/settings/notifications -> notifications)
  const parts = pathname.split("/");
  const activeTab = parts[parts.length - 1];

  const tabs = [
    { id: "general", label: t("tabs.general"), icon: <Settings className="w-4 h-4" /> },
    { id: "business-profile", label: t("tabs.businessProfile"), icon: <Building2 className="w-4 h-4" /> },
    { id: "signature", label: t("tabs.signature"), icon: <FileSignature className="w-4 h-4" /> },
    { id: "subscription", label: t("tabs.subscription"), icon: <CreditCard className="w-4 h-4" /> },
    { id: "users-permissions", label: t("tabs.usersPermissions"), icon: <Users className="w-4 h-4" /> },
    { id: "notifications", label: t("tabs.notifications"), icon: <Bell className="w-4 h-4" /> },
    { id: "security", label: t("tabs.security"), icon: <ShieldCheck className="w-4 h-4" /> },
    { id: "integrations", label: t("tabs.integrations"), icon: <Webhook className="w-4 h-4" /> },
    { id: "data-export", label: t("tabs.dataExport"), icon: <Download className="w-4 h-4" /> },
    { id: "appearance", label: t("tabs.appearance"), icon: <Palette className="w-4 h-4" /> },
    { id: "language", label: t("tabs.language"), icon: <Globe className="w-4 h-4" /> },
  ];

  const currentTab = tabs.find(t => t.id === activeTab);

  return (
    <div className="afab-card p-12 text-center max-w-2xl mx-auto">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary-text border border-primary/20">
        {currentTab?.icon || <Settings className="w-5 h-5" />}
      </div>
      <div className="mb-3">
        <span className="afab-badge afab-badge-neutral">Planned</span>
      </div>
      <h3 className="afab-card-title mb-2 text-ink">
        {currentTab?.label || t("comingSoon") || "Coming Soon"}
      </h3>
      <p className="afab-card-subtitle text-ink-muted max-w-md mx-auto">
        {t("comingSoonDesc") || "This section is coming soon."}
      </p>
    </div>
  );
}
