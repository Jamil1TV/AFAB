"use client";

import { useTranslations, useLocale } from "next-intl";
import { formatCurrency } from "@/lib/currency";
import { CHART_SERIES } from "@/lib/design-tokens";

interface CategoryRow {
  name: string;
  amount?: string | number;
  value?: number;
  percentage?: number;
  color?: string;
}

export function ExpenseCategories({
  categories,
  currency = "USD",
}: {
  categories: CategoryRow[];
  currency?: string;
}) {
  const tCharts = useTranslations("Dashboard.charts");
  const locale = useLocale();
  const isAr = locale === "ar";

  const rows = (categories || []).map((cat, idx) => {
    const numeric =
      typeof cat.amount === "number"
        ? cat.amount
        : parseFloat(String(cat.amount ?? cat.value ?? 0)) || 0;
    return {
      ...cat,
      numeric,
      seriesColor: CHART_SERIES[idx % CHART_SERIES.length],
    };
  });

  const totalExpense = rows.reduce((acc, cat) => acc + cat.numeric, 0);

  return (
    <div className="afab-card flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
        <h3 className="afab-card-title">{tCharts("categoriesTitle")}</h3>
        <span className="font-mono text-xs font-medium text-foreground">
          <bdi dir="ltr">{formatCurrency(totalExpense, currency)}</bdi>
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-5 p-5">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <p className="text-xs font-medium text-muted-foreground">
              {isAr
                ? "لا توجد فئات مصروفات مسجلة بعد."
                : "No expense categories recorded yet."}
            </p>
          </div>
        ) : (
          <>
            {/* Horizontal Proportional Bar */}
            <div className="space-y-2">
              <div
                className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-md bg-surface-subtle"
                role="img"
                aria-label={tCharts("categoriesTitle")}
              >
                {rows.map((cat) => {
                  const pct =
                    totalExpense > 0 ? (cat.numeric / totalExpense) * 100 : 0;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={cat.name}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: cat.seriesColor,
                      }}
                      title={`${cat.name}: ${Math.round(pct)}%`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{tCharts("total")}</span>
                <span className="font-mono">
                  <bdi dir="ltr">{formatCurrency(totalExpense, currency)}</bdi>
                </span>
              </div>
            </div>

            {/* Ranked Category Breakdown */}
            <div className="space-y-3">
              {rows.map((cat) => {
                const pct =
                  cat.percentage != null
                    ? Math.round(cat.percentage)
                    : totalExpense > 0
                      ? Math.round((cat.numeric / totalExpense) * 100)
                      : 0;
                return (
                  <div
                    key={cat.name}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.seriesColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-foreground">
                        {cat.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        <bdi dir="ltr">{pct}%</bdi>
                      </span>
                      <span className="font-semibold text-foreground">
                        <bdi dir="ltr">
                          {formatCurrency(cat.numeric, currency)}
                        </bdi>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
