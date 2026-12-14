"use client";

import { Download } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { AiChartSpec } from "@/lib/api/ai";
import { chartTooltipStyle, CHART_PALETTE, chartSemantic } from "@/lib/design-tokens";
import { formatCurrency } from "@/lib/currency";

const SERIES_COLORS: Record<string, string> = {
  primary: "var(--primary)",
  emerald: chartSemantic.positive,
  rose: chartSemantic.negative,
  amber: "var(--warning)",
  sky: "var(--chart-2)",
};

function resolveSeriesColor(token: string, idx: number): string {
  return SERIES_COLORS[token] || CHART_PALETTE[idx % CHART_PALETTE.length];
}

export function CopilotChartCard({ chart }: { chart: AiChartSpec }) {
  if (!chart || !chart.data || chart.data.length === 0) return null;

  const currency = chart.currency || "USD";
  const series = chart.series || [];
  const xKey = chart.xKey || "name";

  const handleDownloadCsv = () => {
    const keys = [xKey, ...series.map((s) => s.key)];
    const rows = [
      keys.join(","),
      ...chart.data.map((row) =>
        keys
          .map((k) => `"${String(row[k] ?? "").replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chart.title || "copilot-chart").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const tooltipFormatter = (value: unknown) => {
    const num = Number(value);
    return Number.isFinite(num) ? formatCurrency(num, currency) : String(value ?? "");
  };

  return (
    <div className="rounded-xl border border-border bg-surface-subtle p-3.5 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-semibold text-foreground truncate">
            {chart.title}
          </h4>
          {chart.subtitle && (
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
              {chart.subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          title="Download CSV"
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[10.5px] font-semibold text-text-secondary hover:border-primary/40 hover:text-primary-text transition-colors shrink-0"
        >
          <Download className="h-3 w-3" />
          <span>CSV</span>
        </button>
      </div>

      <ChartContainer className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 320, height: 224 }}>
          {chart.chartType === "donut" ? (
            <PieChart>
              <Pie
                data={chart.data}
                dataKey={series[0]?.key || "value"}
                nameKey={xKey}
                innerRadius={52}
                outerRadius={82}
                paddingAngle={3}
              >
                {chart.data.map((_, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={chartTooltipStyle.contentStyle}
                itemStyle={chartTooltipStyle.itemStyle}
                formatter={tooltipFormatter}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
            </PieChart>
          ) : chart.chartType === "area" ? (
            <AreaChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={56} />
              <Tooltip
                contentStyle={chartTooltipStyle.contentStyle}
                itemStyle={chartTooltipStyle.itemStyle}
                labelStyle={chartTooltipStyle.labelStyle}
                formatter={tooltipFormatter}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {series.map((s, idx) => {
                const color = resolveSeriesColor(s.colorToken, idx);
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                );
              })}
            </AreaChart>
          ) : chart.chartType === "line" ? (
            <LineChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={56} />
              <Tooltip
                contentStyle={chartTooltipStyle.contentStyle}
                itemStyle={chartTooltipStyle.itemStyle}
                labelStyle={chartTooltipStyle.labelStyle}
                formatter={tooltipFormatter}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={resolveSeriesColor(s.colorToken, idx)}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={56} />
              <Tooltip
                contentStyle={chartTooltipStyle.contentStyle}
                itemStyle={chartTooltipStyle.itemStyle}
                labelStyle={chartTooltipStyle.labelStyle}
                formatter={tooltipFormatter}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={resolveSeriesColor(s.colorToken, idx)}
                  radius={[6, 6, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </ChartContainer>
    </div>
  );
}
