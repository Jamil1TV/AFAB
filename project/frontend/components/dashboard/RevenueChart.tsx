"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { useTranslations, useLocale } from "next-intl";
import { formatCurrency } from "@/lib/currency";
import { chartSemantic, chartTooltipStyle } from "@/lib/design-tokens";

interface RevenuePoint {
  name?: string;
  month?: string;
  revenue?: number;
  expenses?: number;
}

export function RevenueChart({
  data,
  currency = "USD",
}: {
  data: RevenuePoint[];
  currency?: string;
}) {
  const tCharts = useTranslations("Dashboard.charts");
  const locale = useLocale();
  const isAr = locale === "ar";
  const [tableView, setTableView] = useState(false);

  const chartData = (data || []).map((item) => {
    let displayName = item.name || item.month || "";
    if (item.month && item.month.includes("-")) {
      try {
        const [year, month] = item.month.split("-");
        const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
        displayName = date.toLocaleString(locale, { month: "short" });
      } catch {
        displayName = item.name || item.month;
      }
    }
    return {
      ...item,
      revenue: item.revenue ?? 0,
      expenses: item.expenses ?? 0,
      displayName,
    };
  });

  const isAllZero =
    chartData.length === 0 ||
    chartData.every((d) => d.revenue === 0 && d.expenses === 0);

  return (
    <div className="afab-card flex h-full flex-col overflow-hidden">
      <div className="flex flex-col justify-between gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="afab-card-title">{tCharts("revenueTitle")}</h3>
            {isAllZero && (
              <span className="afab-badge afab-badge-primary">
                {isAr ? "في انتظار المعاملات" : "Awaiting data"}
              </span>
            )}
          </div>
          <p className="afab-card-subtitle mt-0.5">
            {isAllZero
              ? isAr
                ? "أضف معاملتك الأولى لعرض تدفقك النقدي الحقيقي"
                : "Add your first transaction to visualize live cash flow"
              : tCharts("revenueSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full bg-chart-1"
                aria-hidden="true"
              />
              <span>{tCharts("revenueLabel")}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full bg-chart-2"
                aria-hidden="true"
              />
              <span>{tCharts("expensesLabel")}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setTableView((prev) => !prev)}
            aria-pressed={tableView}
            className="afab-btn-secondary h-7 px-2.5 text-xs"
          >
            {tableView
              ? isAr
                ? "عرض الرسم"
                : "View chart"
              : isAr
                ? "عرض كجدول"
                : "View table"}
          </button>
        </div>
      </div>

      <div className="flex-1 p-5">
        {tableView ? (
          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th">{isAr ? "الفترة" : "Period"}</th>
                  <th className="afab-th text-end">{tCharts("revenueLabel")}</th>
                  <th className="afab-th text-end">{tCharts("expensesLabel")}</th>
                  <th className="afab-th text-end">{isAr ? "الصافي" : "Net"}</th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {chartData.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="afab-td text-center text-muted-foreground"
                    >
                      {isAr ? "لا توجد بيانات بعد" : "No period data available"}
                    </td>
                  </tr>
                ) : (
                  chartData.map((row, idx) => {
                    const net = row.revenue - row.expenses;
                    return (
                      <tr key={`${row.displayName}-${idx}`} className="afab-tr">
                        <td className="afab-td font-medium text-foreground">
                          {row.displayName}
                        </td>
                        <td className="afab-td text-end">
                          <bdi dir="ltr">{formatCurrency(row.revenue, currency)}</bdi>
                        </td>
                        <td className="afab-td text-end">
                          <bdi dir="ltr">{formatCurrency(row.expenses, currency)}</bdi>
                        </td>
                        <td
                          className={`afab-td text-end font-semibold ${
                            net >= 0 ? "text-positive" : "text-negative"
                          }`}
                        >
                          <bdi dir="ltr">{formatCurrency(net, currency)}</bdi>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <ChartContainer className="h-[280px] w-full" minHeight={280}>
            <ResponsiveContainer
              width="100%"
              height="100%"
              minHeight={280}
              minWidth={1}
              initialDimension={{ width: 600, height: 280 }}
            >
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="displayName"
                  reversed={isAr}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickFormatter={(value) => formatCurrency(value, currency)}
                />
                <Tooltip
                  formatter={(value: unknown) => [
                    formatCurrency(Number(value) || 0, currency),
                    "",
                  ]}
                  contentStyle={chartTooltipStyle.contentStyle}
                  itemStyle={chartTooltipStyle.itemStyle}
                  labelStyle={chartTooltipStyle.labelStyle}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name={tCharts("revenueLabel")}
                  stroke={chartSemantic.revenue}
                  strokeWidth={2}
                  fill={chartSemantic.revenue}
                  fillOpacity={0.1}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name={tCharts("expensesLabel")}
                  stroke={chartSemantic.expenses}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fill={chartSemantic.expenses}
                  fillOpacity={0.04}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartContainer>
        )}
      </div>
    </div>
  );
}
