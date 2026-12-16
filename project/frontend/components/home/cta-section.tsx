import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { Link } from "@/i18n/routing";

export function CTASection() {
  const t = useTranslations("Common.footer");

  return (
    <section className="py-12 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-[#1E4D38] bg-[#143627] dark:bg-[#16271F] px-8 py-12 text-[#FAF9F6] sm:px-12 lg:px-14">

          <div className="relative z-10 flex flex-col items-center justify-between gap-8 lg:flex-row lg:gap-12">

            {/* Left — Icon + Text */}
            <div className="flex items-center gap-5 flex-1">
              <div className="shrink-0 flex h-14 w-14 items-center justify-center rounded-xl border border-white/15 bg-[#F7F9F8] dark:bg-[#111514] overflow-hidden">
                <img src="/assets/afab-mark-light.png" alt="AFAB Logo" className="h-full w-full object-cover dark:hidden" />
                <img src="/assets/afab-mark-dark.png" alt="AFAB Logo Dark" className="hidden h-full w-full object-cover dark:block" />
              </div>

              <div>
                <h2 className="font-display font-normal text-2xl sm:text-3xl text-[#FAF9F6]">
                  {t("cta_title")}
                </h2>
                <p className="mt-1.5 text-sm text-[#FAF9F6]/75 sm:text-base">
                  {t("cta_subtitle")}
                </p>
              </div>
            </div>

            {/* Right — Action Buttons */}
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-3.5 lg:justify-end">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#F7F5F0] hover:bg-white px-7 py-3 text-sm font-semibold text-[#143627] transition-colors"
              >
                {t("getStartedFree")}
              </Link>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-transparent px-7 py-3 text-sm font-semibold text-[#FAF9F6] transition-colors hover:bg-white/10"
              >
                <Play className="h-4 w-4 fill-current" />
                {t("watchDemo")}
              </button>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}
