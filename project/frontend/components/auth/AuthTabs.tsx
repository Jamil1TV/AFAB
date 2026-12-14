"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";

interface AuthTabsProps {
  activeTab: "login" | "signup";
}

export function AuthTabs({ activeTab }: AuthTabsProps) {
  const t = useTranslations("Auth.login");

  return (
    <div className="flex rounded-xl border border-border bg-surface-subtle p-1 mb-8">
      <Link
        href="/login"
        className={`flex-1 py-2.5 text-center text-sm font-semibold rounded-lg transition-colors duration-150 ${
          activeTab === "login"
            ? "bg-surface text-foreground border border-border"
            : "text-text-secondary hover:text-foreground border border-transparent"
        }`}
        aria-current={activeTab === "login" ? "page" : undefined}
      >
        {t("tabLogin")}
      </Link>
      <Link
        href="/signup"
        className={`flex-1 py-2.5 text-center text-sm font-semibold rounded-lg transition-colors duration-150 ${
          activeTab === "signup"
            ? "bg-surface text-foreground border border-border"
            : "text-text-secondary hover:text-foreground border border-transparent"
        }`}
        aria-current={activeTab === "signup" ? "page" : undefined}
      >
        {t("tabSignUp")}
      </Link>
    </div>
  );
}
