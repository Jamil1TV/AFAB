import { useTranslations } from "next-intl";
import {
  Cpu,
  PiggyBank,
  Receipt,
  FileText,
  TrendingUp,
  BarChart3,
} from "lucide-react";

const featureIcons = [Cpu, PiggyBank, Receipt, FileText, TrendingUp, BarChart3];

const featureKeys = [
  { title: "aiInsights", desc: "aiInsightsDesc" },
  { title: "smartBudget", desc: "smartBudgetDesc" },
  { title: "expenseTracking", desc: "expenseTrackingDesc" },
  { title: "invoiceGenerator", desc: "invoiceGeneratorDesc" },
  { title: "profitPrediction", desc: "profitPredictionDesc" },
  { title: "cashFlow", desc: "cashFlowDesc" },
];

const iconColors = [
  "text-accent-2 bg-accent-2-soft border border-accent-2/25",
  "text-primary-text bg-primary-soft border border-primary/20",
  "text-foreground bg-surface-subtle border border-border",
  "text-primary-text bg-primary-soft border border-primary/20",
  "text-positive bg-positive-soft border border-positive/25",
  "text-accent-2 bg-accent-2-soft border border-accent-2/25",
];

export function FeaturesSection() {
  const t = useTranslations("Home.features");

  return (
    <section id="features" className="py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-12">
          <h2 className="font-display font-normal text-3xl sm:text-4xl tracking-tight text-foreground">
            {t("title")}{" "}
            <span className="italic text-primary-text">{t("titleHighlight")}</span>
          </h2>
          <button
            type="button"
            className="afab-btn-secondary rounded-xl px-5 h-10 text-sm"
          >
            {t("viewAll")}
          </button>
        </div>

        {/* Features Grid */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featureKeys.map((feature, i) => {
            const Icon = featureIcons[i];
            return (
              <div
                key={feature.title}
                className="group rounded-xl border border-border bg-surface p-8 transition-colors hover:border-primary/40"
              >
                <div
                  className={`mb-6 inline-flex h-11 w-11 items-center justify-center rounded-xl ${iconColors[i]}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mb-2 text-base font-semibold text-foreground">
                  {t(feature.title)}
                </h3>
                <p className="text-[14px] leading-relaxed text-text-secondary">
                  {t(feature.desc)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
