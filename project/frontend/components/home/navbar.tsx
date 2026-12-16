"use client";

import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter, usePathname } from "@/i18n/routing";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Menu, X, ChevronDown, Globe } from "lucide-react";

export function Navbar() {
  const t = useTranslations("Common.nav");
  const tLang = useTranslations("Common.language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleLanguage = () => {
    const nextLocale = locale === "en" ? "ar" : "en";
    router.replace(pathname, { locale: nextLocale });
  };

  const navLinks = [
    { label: t("features"), href: "#features" },
    { label: t("pricing"), href: "#pricing" },
    { label: t("howItWorks"), href: "#how-it-works" },
    { label: t("about"), href: "#about" },
  ];

  return (
    <nav className="fixed top-0 inset-x-0 z-50 border-b border-border bg-background/95">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-[#F7F9F8] dark:bg-[#111514]">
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
            <span className="text-[22px] font-bold tracking-tight text-foreground">AFAB</span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden items-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
            <button className="flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:text-foreground">
              {t("resources")}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Desktop Actions */}
          <div className="hidden items-center gap-3 lg:flex">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLanguage}
              className="gap-1.5 text-sm rounded-xl px-3 text-text-secondary hover:text-foreground hover:bg-surface-subtle"
            >
              <Globe className="h-4 w-4" />
              {tLang("switchTo")}
            </Button>
            <Link href="/login">
              <Button variant="outline" size="sm" className="rounded-xl px-5 border-border bg-transparent text-foreground hover:bg-surface-subtle hover:border-primary/40">
                {t("login")}
              </Button>
            </Link>
            <Link href="/signup">
              <Button size="sm" className="rounded-xl bg-primary hover:bg-primary-hover px-5 text-primary-foreground font-medium border-0">
                {t("getStarted")}
              </Button>
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="rounded-md p-2 lg:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={t("menu")}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="absolute top-full left-0 right-0 border-b border-border bg-surface shadow-[var(--elevation-2)] lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto z-50">
          <div className="flex flex-col px-6 py-6">
            <div className="space-y-6">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="block text-[16px] font-semibold text-text-secondary hover:text-foreground"
                  onClick={() => setMobileOpen(false)}
                >
                  {link.label}
                </a>
              ))}
              <a
                href="#resources"
                className="block text-[16px] font-semibold text-text-secondary hover:text-foreground"
                onClick={() => setMobileOpen(false)}
              >
                {t("resources")}
              </a>
            </div>
            
            <div className="mt-8 border-t border-border pt-6">
              {/* Theme & Language */}
              <div className="flex items-center gap-6 mb-6">
                <div className="flex items-center justify-center rounded-xl border border-border w-10 h-10">
                  <ThemeToggle />
                </div>
                <button 
                  onClick={toggleLanguage} 
                  className="flex items-center gap-2 text-[15px] font-bold text-foreground"
                >
                  <Globe className="h-4 w-4" />
                  {tLang("switchTo")}
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-3">
                <Link href="/login" className="w-full" onClick={() => setMobileOpen(false)}>
                  <Button 
                    variant="outline" 
                    className="w-full h-11 rounded-xl text-[15px] font-semibold border-border bg-transparent text-foreground hover:bg-surface-subtle"
                  >
                    {t("login")}
                  </Button>
                </Link>
                <Link href="/signup" className="w-full" onClick={() => setMobileOpen(false)}>
                  <Button 
                    className="w-full h-11 rounded-xl text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground"
                  >
                    {t("getStarted")}
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
