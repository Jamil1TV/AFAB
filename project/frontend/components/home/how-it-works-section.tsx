import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Briefcase, Upload, Globe, Activity } from "lucide-react";

const stepKeys = [
  { title: "step1Title", desc: "step1Desc", Icon: Briefcase },
  { title: "step2Title", desc: "step2Desc", Icon: Upload },
  { title: "step3Title", desc: "step3Desc", Icon: Globe },
  { title: "step4Title", desc: "step4Desc", Icon: Activity },
];

export function HowItWorksSection() {
  const t = useTranslations("Home.howItWorks");

  return (
    <section id="how-it-works" className="py-20 lg:py-24 border-t border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

        {/* ── Section Title ── */}
        <h2 className="font-display font-normal text-3xl sm:text-4xl tracking-tight text-foreground mb-14">
          {t("title")}{" "}
          <span className="italic text-primary-text">{t("titleHighlight")}</span>
        </h2>

        {/* ── Steps Row ── */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-[1fr_40px_1fr_40px_1fr_40px_1fr] lg:gap-0 items-stretch">

          {stepKeys.map((step, i) => (
            <Fragment key={step.title}>

              {/* ── Card ── */}
              <div className="relative flex flex-col h-full rounded-xl border border-border bg-surface p-7 sm:p-8 transition-colors hover:border-primary/40">

                {/* Mono Step Number */}
                <div className="mb-10 flex items-center justify-between">
                  <span className="inline-flex items-center justify-center rounded-md bg-primary-soft text-primary-text border border-primary/25 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-subtle border border-border text-text-secondary">
                    <step.Icon className="h-4 w-4" />
                  </div>
                </div>

                {/* Content pushed to bottom */}
                <div className="mt-auto">
                  <h3 className="mb-2 text-[15px] font-semibold text-foreground leading-snug">
                    {t(step.title)}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-text-secondary">
                    {t(step.desc)}
                  </p>
                </div>
              </div>

              {/* ── Hairline Connector ── */}
              {i < stepKeys.length - 1 && (
                <div className="hidden lg:flex items-center justify-center self-center">
                  <div className="flex items-center w-full px-1">
                    <div className="flex-1 h-0 border-t border-dashed border-border-strong" />
                    <svg width="7" height="10" viewBox="0 0 7 10" className="text-muted-foreground shrink-0 -ms-px rtl:rotate-180">
                      <path d="M0 0L7 5L0 10Z" fill="currentColor" />
                    </svg>
                  </div>
                </div>
              )}

            </Fragment>
          ))}

        </div>
      </div>
    </section>
  );
}
