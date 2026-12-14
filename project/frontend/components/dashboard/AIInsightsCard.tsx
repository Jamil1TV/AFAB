"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  TrendingUp,
  AlertCircle,
  AlertTriangle,
  PieChart,
  Info,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { DashboardSummaryResponse } from "@/lib/api/dashboard";
import { AiPulseAlert, AiPulseResponse, AiService } from "@/lib/api/ai";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { formatCurrency } from "@/lib/currency";

function alertBadgeClass(severity: string): string {
  switch (severity) {
    case "HIGH":
      return "afab-badge afab-badge-danger";
    case "MEDIUM":
      return "afab-badge afab-badge-warning";
    default:
      return "afab-badge afab-badge-info";
  }
}

function AlertIcon({ severity }: { severity: string }) {
  if (severity === "HIGH") {
    return (
      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-negative" aria-hidden="true" />
    );
  }
  if (severity === "MEDIUM") {
    return (
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
    );
  }
  return (
    <Info className="h-3.5 w-3.5 shrink-0 text-accent-2" aria-hidden="true" />
  );
}

export function AIInsightsCard({
  summary,
  currency = "USD",
}: {
  summary?: DashboardSummaryResponse | null;
  currency?: string;
}) {
  const tAi = useTranslations("Dashboard.ai");
  const tPulse = useTranslations("AI.pulse");
  const locale = useLocale();
  const isAr = locale === "ar";
  const { openCopilot } = useCopilot();

  const [pulse, setPulse] = useState<AiPulseResponse | null>(null);

  useEffect(() => {
    let active = true;
    AiService.getPulse(false, locale)
      .then((res) => {
        if (active) setPulse(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [locale]);

  const rawRev = summary?.kpiData?.revenue?.rawValue ?? 0;
  const rawExp = summary?.kpiData?.expenses?.rawValue ?? 0;
  const rawProfit = summary?.kpiData?.profit?.rawValue ?? rawRev - rawExp;
  const txCount = summary?.transactions?.length ?? 0;
  const topCat = summary?.expenseCategories?.[0];
  const hasRealActivity = rawRev > 0 || rawExp > 0 || txCount > 0;
  const profitMarginPct =
    rawRev > 0 ? Math.round((rawProfit / rawRev) * 1000) / 10 : 0;

  const liveAlerts: AiPulseAlert[] = pulse?.alerts?.slice(0, 2) || [];

  return (
    <div className="afab-card flex h-full flex-col justify-between overflow-hidden">
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="rounded-md bg-accent-2-soft px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-accent-2">
              AI
            </span>
            <div className="min-w-0">
              <h3 className="afab-card-title truncate">{tAi("title")}</h3>
              {pulse && (pulse.highCount > 0 || pulse.mediumCount > 0) && (
                <p className="text-[11px] font-medium text-warning">
                  {pulse.highCount + pulse.mediumCount}{" "}
                  {isAr ? "تنبيهات نشطة" : "live pulse alerts"}
                </p>
              )}
            </div>
          </div>
          <span className="afab-badge afab-badge-info shrink-0">
            {tAi("premium")}
          </span>
        </div>

        {liveAlerts.length > 0 ? (
          <div className="divide-y divide-border">
            {liveAlerts.map((al) => (
              <div key={al.id} className="space-y-1.5 px-5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <AlertIcon severity={al.severity} />
                    <h4 className="truncate text-xs font-semibold text-foreground">
                      {al.title}
                    </h4>
                  </div>
                  <span className={alertBadgeClass(al.severity)}>
                    {tPulse.has(`severityLabels.${al.severity}`)
                      ? tPulse(`severityLabels.${al.severity}`)
                      : al.severity}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-text-secondary">
                  {al.description}
                </p>
                <div className="flex items-center justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      openCopilot({
                        prompt: al.copilotPrompt,
                        autoSend: true,
                        screenContext: {
                          source: "AIInsightsCard",
                          alertType: al.type,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline"
                  >
                    <span>{tPulse("investigate")}</span>
                    <ArrowRight
                      className="h-3 w-3 shrink-0 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : !hasRealActivity ? (
          <div className="px-5 py-10 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface-subtle text-accent-2">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h4 className="text-xs font-semibold text-foreground">
              {isAr ? "في انتظار النشاط المالي" : "Awaiting Financial Activity"}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isAr
                ? "يلزم تسجيل المزيد من المعاملات المالية الفعلية قبل إنشاء رؤى وتوصيات ذكية دقيقة."
                : "More financial activity is required before generating meaningful AI insights from your ledger."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            <div className="px-5 py-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <TrendingUp
                  className="h-3.5 w-3.5 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                <span>
                  {isAr ? "هامش صافي التدفق النقدي" : "Net Cash Flow & Margin"}
                </span>
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                {rawRev > 0
                  ? isAr
                    ? `صافي الربح الحالي هو ${formatCurrency(rawProfit, currency)} بهامش تشغيلي قدره ${profitMarginPct}% من إجمالي الإيرادات (${formatCurrency(rawRev, currency)}).`
                    : `Net operating profit stands at ${formatCurrency(rawProfit, currency)} (${profitMarginPct}% margin on ${formatCurrency(rawRev, currency)} revenue).`
                  : isAr
                    ? `تم تسجيل مصروفات بقيمة ${formatCurrency(rawExp, currency)} دون إيرادات مكتملة في هذه الفترة.`
                    : `Recorded ${formatCurrency(rawExp, currency)} in expenses with no completed revenue in this period.`}
              </p>
            </div>

            <div className="px-5 py-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <PieChart
                  className="h-3.5 w-3.5 shrink-0 text-accent-2"
                  aria-hidden="true"
                />
                <span>
                  {topCat
                    ? isAr
                      ? `أعلى فئة إنفاق: ${topCat.name}`
                      : `Top Spend Driver: ${topCat.name}`
                    : isAr
                      ? "توزيع المصروفات"
                      : "Expense Distribution"}
                </span>
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                {topCat
                  ? isAr
                    ? `تمثل فئة "${topCat.name}" ما نسبته ${topCat.percentage}% (${formatCurrency(topCat.value, currency)}) من إجمالي المصروفات المسجلة.`
                    : `${topCat.name} accounts for ${topCat.percentage}% (${formatCurrency(topCat.value, currency)}) of your recorded expenses.`
                  : isAr
                    ? "لا توجد مصروفات مصنفة في هذه الفترة الزمنية."
                    : "No categorized expenses recorded for the selected period."}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-4">
        <Link href="/dashboard/pulse" className="afab-btn-secondary flex-1">
          <span>{tAi("openPulseHub")}</span>
        </Link>
        <Link href="/dashboard/ai" className="afab-btn-primary flex-1">
          <span>{tAi("askBtn")}</span>
          <ArrowRight
            className="h-3.5 w-3.5 rtl:rotate-180"
            aria-hidden="true"
          />
        </Link>
      </div>
    </div>
  );
}
