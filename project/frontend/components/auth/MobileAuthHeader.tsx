"use client";

import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/routing";
import { Globe } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export function MobileAuthHeader() {
  const tLang = useTranslations("Common.language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const toggleLanguage = () => {
    const nextLocale = locale === "en" ? "ar" : "en";
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <div className="mb-8 flex w-full max-w-[440px] items-center justify-between lg:hidden">
      {/* Logo */}
      <Link href="/" className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-border bg-[#F7F9F8] dark:bg-[#111514]">
          <img
            src="/assets/afab-mark-light.png"
            alt="AFAB Logo"
            className="h-full w-full object-cover dark:hidden"
          />
          <img
            src="/assets/afab-mark-dark.png"
            alt="AFAB Logo Dark"
            className="h-full w-full object-cover hidden dark:block"
          />
        </div>
        <span className="text-[22px] font-bold tracking-tight text-foreground">
          AFAB
        </span>
      </Link>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <button
          onClick={toggleLanguage}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-foreground"
        >
          <Globe className="h-4 w-4" />
          <span className="hidden sm:inline">{tLang("switchTo")}</span>
        </button>
      </div>
    </div>
  );
}
