import Link from "next/link";
import { Home, LayoutGrid, ArrowRight } from "lucide-react";
import { useLocale } from "next-intl";

export default function NotFound() {
  const locale = useLocale();
  const isArabic = locale === "ar";

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background px-4 py-12 font-sans">
      <div className="afab-card w-full max-w-md p-8 sm:p-10 text-center shadow-[var(--elevation-1)]">
        <span className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          404 · NOT FOUND
        </span>

        <h1 className="mt-4 font-display text-6xl font-normal tracking-tight text-foreground tabular-nums">
          404
        </h1>
        <h2 className="mt-2 text-lg font-semibold text-foreground">
          {isArabic ? "الصفحة غير موجودة" : "Page Not Found"}
        </h2>
        <p className="mt-2.5 text-sm text-text-secondary max-w-sm mx-auto leading-relaxed">
          {isArabic
            ? "عذراً، الصفحة التي تبحث عنها غير موجودة أو تم نقلها."
            : "Sorry, the page you are looking for does not exist or has been moved."}
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href={`/${locale}`}
            className="afab-btn-primary h-10 px-5 text-xs sm:text-sm w-full sm:w-auto"
          >
            <Home className="w-4 h-4" strokeWidth={2} />
            <span>{isArabic ? "العودة للرئيسية" : "Go Back Home"}</span>
          </Link>
          <Link
            href={`/${locale}/dashboard`}
            className="afab-btn-secondary h-10 px-5 text-xs sm:text-sm w-full sm:w-auto"
          >
            <LayoutGrid className="w-4 h-4" strokeWidth={2} />
            <span>{isArabic ? "الذهاب للوحة القيادة" : "Go to Dashboard"}</span>
          </Link>
        </div>

        <div className="mt-8 pt-5 border-t border-border">
          <Link
            href={`/${locale}/support`}
            className="text-xs text-text-secondary hover:text-foreground inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>{isArabic ? "تحتاج مساعدة؟" : "Need help?"}</span>
            <span className="text-primary-text font-semibold">
              {isArabic ? "اتصل بالدعم" : "Contact Support"}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-primary-text rtl:rotate-180" />
          </Link>
        </div>
      </div>
    </div>
  );
}
