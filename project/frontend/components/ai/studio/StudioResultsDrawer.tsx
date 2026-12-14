"use client";

import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronUp,
  Download,
  GitCompare,
  Info,
  ListChecks,
  ShieldAlert,
  Brain,
  Table as TableIcon,
  Target,
  X,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  StudioNodeTrace,
  StudioRun,
} from "@/lib/api/decision-studio";
import { ChartContainer } from "@/components/ui/chart-container";
import { formatCurrency } from "@/lib/currency";
import { chartTooltipStyle, chartSemantic } from "@/lib/design-tokens";

interface StudioResultsDrawerProps {
  run: StudioRun | null;
  traces: StudioNodeTrace[];
  isArabic: boolean;
  onSelectNode: (nodeId: string) => void;
  onOpenCompare?: () => void;
  onOpenShare?: () => void;
  onOpenGoalSeek?: () => void;
}

type ResultSubTab = "chart" | "table" | "sensitivity" | "trace" | "ai";

function formatCompactTick(val: number, currency: string): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  const sym = currency === "EUR" ? "€" : currency === "USD" ? "$" : `${currency} `;
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${Math.round(abs / 1_000)}k`;
  return `${sign}${sym}${Math.round(abs)}`;
}

function formatVerdictLabel(verdict: string | undefined, isArabic: boolean): string {
  if (!verdict) return "";
  if (!isArabic) return verdict;
  switch (verdict.toUpperCase()) {
    case "DEFICIT_RISK":
      return "خطر عجز";
    case "TIGHT":
      return "سيولة ضيقة";
    case "AFFORDABLE":
      return "مستقر وميسور";
    default:
      return verdict;
  }
}

export function StudioResultsDrawer({
  run,
  traces,
  isArabic,
  onSelectNode,
  onOpenCompare,
  onOpenShare,
  onOpenGoalSeek,
}: StudioResultsDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState<ResultSubTab>("chart");

  if (!run) return null;

  const res = run.result;
  const currency = run.baseCurrency || "USD";

  // Stack P10 base + delta(P90 - P10) so Recharts renders the shaded P10–P90 band reliably
  const chartData = (res?.monthlyProjections || []).map((r) => {
    const p10 = Number(r.mcP10Cumulative ?? 0);
    const p90 = Number(r.mcP90Cumulative ?? 0);
    return {
      month: r.month,
      baseline: Number(r.cumulativeBaseline ?? 0),
      scenario: Number(r.cumulativeScenario ?? 0),
      mcBandBase: p10,
      mcBandSpan: Math.max(0, p90 - p10),
      p10,
      p90,
    };
  });

  const verdictBadge =
    res?.verdict === "DEFICIT_RISK"
      ? "bg-rose-500/15 text-rose-500 border-rose-500/30"
      : res?.verdict === "TIGHT"
      ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
      : "bg-emerald-500/15 text-emerald-500 border-emerald-500/30";

  // Strictly single-line Stitch Floating Dock Pill when collapsed
  if (!expanded) {
    return (
      <div
        dir={isArabic ? "rtl" : "ltr"}
        className="pointer-events-auto absolute bottom-3.5 left-14 z-30 max-w-[calc(100%-308px)] max-sm:left-1/2 max-sm:-translate-x-1/2 max-sm:max-w-[92%]"
      >
        <div className="h-9 rounded-full border border-border bg-surface-raised shadow-[var(--elevation-2)] px-2.5 sm:px-3 flex flex-nowrap items-center gap-2 text-[11px] whitespace-nowrap overflow-hidden">
          {res && (
            <>
              <span
                className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold shrink-0 ${verdictBadge}`}
              >
                {formatVerdictLabel(res.verdict, isArabic)}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-muted-foreground">
                  {isArabic ? "النقد:" : "Ending:"}
                </span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {formatCurrency(res.endingScenario, currency)}
                </span>
              </div>
              <span className="text-border hidden md:inline shrink-0">
                |
              </span>
              <div className="hidden md:flex items-center gap-1 shrink-0">
                <span className="text-muted-foreground">
                  {isArabic ? "الأدنى:" : "Trough:"}
                </span>
                <span className="font-mono font-semibold text-primary-text tabular-nums">
                  {formatCurrency(res.lowestCashPoint, currency)}
                </span>
              </div>
              <span className="text-border hidden lg:inline shrink-0">
                |
              </span>
              <div className="hidden lg:flex items-center gap-1 shrink-0">
                <span className="text-muted-foreground">
                  {isArabic ? "العجز:" : "Risk:"}
                </span>
                <span className="font-mono font-semibold text-positive tabular-nums">
                  {Number(res.deficitProbabilityPct).toFixed(1)}%
                </span>
              </div>
            </>
          )}

          <div className="flex items-center gap-1.5 ps-1 border-s border-border shrink-0">
            {onOpenGoalSeek && (
              <button
                type="button"
                onClick={onOpenGoalSeek}
                title={isArabic ? "البحث العكسي للأهداف" : "Goal-Seek Target Solver"}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-primary/35 bg-primary-soft text-primary-text text-[10.5px] font-semibold hover:bg-primary hover:text-primary-foreground transition-colors"
              >
                <Target className="h-3 w-3" />
                <span className="hidden sm:inline">{isArabic ? "الأهداف" : "Goal Seek"}</span>
              </button>
            )}
            {onOpenCompare && (
              <button
                type="button"
                onClick={onOpenCompare}
                title={isArabic ? "مقارنة الفروع" : "Compare Runs"}
                className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border text-[10.5px] font-semibold text-text-secondary hover:border-primary/50 hover:text-foreground transition-colors"
              >
                <GitCompare className="h-3 w-3" />
                <span>{isArabic ? "مقارنة" : "Compare"}</span>
              </button>
            )}
            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                title={isArabic ? "تصدير ومشاركة" : "Export & Share"}
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10.5px] font-semibold hover:bg-primary-hover transition-colors"
              >
                <Download className="h-3 w-3" />
                <span>{isArabic ? "تصدير" : "Export"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-subtle hover:bg-border text-[10.5px] font-semibold text-foreground transition-colors"
            >
              <span>{isArabic ? "التفاصيل" : "Details"}</span>
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      dir={isArabic ? "rtl" : "ltr"}
      aria-label={isArabic ? "نتائج المحاكاة" : "Studio Execution Results"}
      className="pointer-events-auto absolute inset-2 sm:inset-3 z-40 rounded-xl border border-border bg-surface-raised shadow-[var(--elevation-2)] flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-3.5 py-2 border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0 bg-surface-subtle">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {res && (
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${verdictBadge}`}
            >
              {formatVerdictLabel(res.verdict, isArabic)}
            </span>
          )}
          <span className="text-xs font-semibold text-foreground">
            {run.variantName || (isArabic ? "الأساس" : "Base Case")}
          </span>
          <span className="hidden sm:inline text-[11px] text-muted-foreground font-mono tabular-nums">
            {isArabic
              ? `بذرة ${run.monteCarloSeed} · ${run.monteCarloPaths} مسار · ${run.durationMs ?? 0}ms`
              : `Seed ${run.monteCarloSeed} · ${run.monteCarloPaths} paths · ${run.durationMs ?? 0}ms`}
          </span>
          {run.errorMessage && (
            <span className="text-xs text-negative font-semibold">
              {run.errorMessage}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["chart", isArabic ? "المخطط" : "Fan Chart", Activity],
              ["table", isArabic ? "الجدول" : "Table", TableIcon],
              ["sensitivity", isArabic ? "الحساسية" : "Sensitivity", BarChart3],
              ["trace", isArabic ? "التتبع" : "Node Trace", ListChecks],
              ["ai", isArabic ? "الملخص" : "AI Brief", Brain],
            ] as const
          ).map(([id, lbl, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                subTab === id
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface text-text-secondary hover:text-foreground border border-border"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{lbl}</span>
            </button>
          ))}
          {onOpenGoalSeek && (
            <button
              type="button"
              onClick={onOpenGoalSeek}
              title={isArabic ? "البحث العكسي للأهداف" : "Deterministic Goal-Seek Solver"}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-accent-2/35 bg-accent-2-soft text-accent-2 text-[11px] font-semibold hover:bg-accent-2/20 transition-colors"
            >
              <Target className="h-3 w-3" />
              <span>{isArabic ? "البحث العكسي" : "Goal Seek"}</span>
            </button>
          )}
          {onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              title={isArabic ? "مقارنة التشغيلات" : "Compare Runs"}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-[11px] font-semibold text-text-secondary hover:border-primary/50 hover:text-foreground transition-colors"
            >
              <GitCompare className="h-3 w-3" />
              <span>{isArabic ? "مقارنة" : "Compare"}</span>
            </button>
          )}
          {onOpenShare && (
            <button
              type="button"
              onClick={onOpenShare}
              title={isArabic ? "تصدير" : "Export"}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-primary/35 bg-primary-soft text-primary-text text-[11px] font-semibold hover:bg-primary hover:text-primary-foreground transition-colors"
            >
              <Download className="h-3 w-3" />
              <span>{isArabic ? "تصدير" : "Export"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label={isArabic ? "إغلاق النتائج" : "Close results drawer"}
            className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Full-Canvas Dynamic Flex Body — Fits Viewport Without Cramping */}
      {res && (
        <div className="flex-1 min-h-0 p-3 sm:p-3.5 flex flex-col gap-2.5 overflow-hidden">
          {/* 6 Compact KPI Cards — Zero Truncation */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <KpiMini
              label={isArabic ? "نقد النهاية" : "Ending Scenario"}
              value={formatCurrency(res.endingScenario, currency)}
              subValue={
                isArabic
                  ? `${res.monthlyProjections?.length ?? 0} شهراً`
                  : `${res.monthlyProjections?.length ?? 0}M projection`
              }
              tone={res.endingScenario >= 0 ? "pos" : "neg"}
            />
            <KpiMini
              label={isArabic ? "الأثر الصافي" : "Net Delta"}
              value={`${res.netScenarioImpact >= 0 ? "+" : ""}${formatCurrency(
                res.netScenarioImpact,
                currency
              )}`}
              subValue={isArabic ? "مقابل خط الأساس" : "vs Baseline"}
              tone={res.netScenarioImpact >= 0 ? "pos" : "warn"}
            />
            <KpiMini
              label={isArabic ? "أدنى نقطة" : "Lowest Trough"}
              value={formatCurrency(res.lowestCashPoint, currency)}
              subValue={`${isArabic ? "الشهر:" : "Month:"} ${res.lowestCashMonth}`}
              tone={res.lowestCashPoint >= 0 ? "neu" : "neg"}
            />
            <KpiMini
              label={isArabic ? "احتمال العجز" : "Deficit Risk"}
              value={`${Number(res.deficitProbabilityPct).toFixed(1)}%`}
              subValue={`${run.monteCarloPaths} ${isArabic ? "مسار" : "MC paths"}`}
              tone={Number(res.deficitProbabilityPct) >= 30 ? "neg" : "pos"}
            />
            <KpiMini
              label={isArabic ? "مونت كارلو P10" : "Monte Carlo P10"}
              value={formatCurrency(res.valueAtRiskP10, currency)}
              subValue={`P90: ${formatCurrency(res.endingP90, currency)}`}
              tone="neu"
            />
            <KpiMini
              label={isArabic ? "الكفاية / التعادل" : "Runway / Break-Even"}
              value={`${res.runwayMonths ?? "-"} ${isArabic ? "شهر" : "mo"}`}
              subValue={
                res.breakevenMonth
                  ? `${isArabic ? "التعادل: شهر" : "Break-Even: M"}${res.breakevenMonth}`
                  : isArabic
                  ? "ضمن الأفق"
                  : "Within horizon"
              }
              tone="neu"
            />
          </div>

          {subTab === "chart" && (
            <div className="flex-1 min-h-[200px] w-full rounded-xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02] p-2.5 sm:p-3">
              <ChartContainer minHeight={180}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chartData}
                    margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                    />
                    <YAxis
                      width={68}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        formatCompactTick(Number(v), currency)
                      }
                    />
                    <Tooltip
                      {...chartTooltipStyle}
                      formatter={(val: unknown, name: unknown, item: { payload?: { p10?: number; p90?: number } }) => {
                        const label = String(name ?? "");
                        if (label.includes("P10") || label === "mcBandSpan") {
                          const p10 = item?.payload?.p10 ?? 0;
                          const p90 = item?.payload?.p90 ?? 0;
                          return [
                            `${formatCurrency(p10, currency)} → ${formatCurrency(p90, currency)}`,
                            isArabic ? "نطاق P10–P90" : "MC Band (P10–P90)",
                          ];
                        }
                        return [formatCurrency(Number(val), currency), label];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
                    <ReferenceLine
                      y={0}
                      stroke={chartSemantic.negative}
                      strokeDasharray="4 4"
                    />
                    <Area
                      type="monotone"
                      dataKey="mcBandBase"
                      stackId="mc"
                      fill="transparent"
                      stroke="none"
                      legendType="none"
                      tooltipType="none"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="mcBandSpan"
                      stackId="mc"
                      name={
                        isArabic ? "نطاق مونت كارلو P10–P90" : "MC Band (P10–P90)"
                      }
                      fill="var(--chart-2)"
                      fillOpacity={0.12}
                      stroke="var(--chart-2)"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name={isArabic ? "خط الأساس" : "Baseline"}
                      stroke="var(--muted-foreground)"
                      strokeDasharray="5 5"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="scenario"
                      name={isArabic ? "السيناريو" : "Scenario Flow"}
                      stroke="var(--primary)"
                      strokeWidth={2.75}
                      dot={{ r: 3, fill: "var(--primary)", strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          )}

          {subTab === "table" && (
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar rounded-lg border border-border">
              <table className="afab-table text-[11px]">
                <thead className="sticky top-0 bg-surface-subtle text-muted-foreground z-10 border-b border-border">
                  <tr>
                    <th className="p-2.5 text-start">
                      {isArabic ? "الشهر" : "Month"}
                    </th>
                    <th className="p-2.5 text-end">
                      {isArabic ? "صافي الأساس" : "Base Net"}
                    </th>
                    <th className="p-2.5 text-end">
                      {isArabic ? "الدخل" : "Inflow"}
                    </th>
                    <th className="p-2.5 text-end">
                      {isArabic ? "المصروف" : "Outflow"}
                    </th>
                    <th className="p-2.5 text-end">
                      {isArabic ? "التراكمي" : "Cumul"}
                    </th>
                    <th className="p-2.5 text-end">MC P10</th>
                    <th className="p-2.5 text-end">MC P90</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {res.monthlyProjections.map((r) => (
                    <tr
                      key={r.month}
                      className="hover:bg-surface-subtle transition-colors"
                    >
                      <td className="p-2.5 font-semibold text-foreground">{r.month}</td>
                      <td className="p-2.5 text-end">
                        {formatCurrency(r.baselineNet, currency)}
                      </td>
                      <td className="p-2.5 text-end text-positive">
                        {formatCurrency(r.scenarioInflow, currency)}
                      </td>
                      <td className="p-2.5 text-end text-negative">
                        {formatCurrency(r.scenarioOutflow, currency)}
                      </td>
                      <td className="p-2.5 text-end font-semibold text-foreground">
                        {formatCurrency(r.cumulativeScenario, currency)}
                      </td>
                      <td className="p-2.5 text-end text-warning">
                        {formatCurrency(r.mcP10Cumulative, currency)}
                      </td>
                      <td className="p-2.5 text-end text-accent-2">
                        {formatCurrency(r.mcP90Cumulative, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "sensitivity" && (
            <div className="flex-1 min-h-[200px] w-full rounded-lg border border-border bg-surface-subtle p-2.5 sm:p-3">
              <ChartContainer minHeight={180}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={res.sensitivityDrivers}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      horizontal={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickFormatter={(v) =>
                        formatCompactTick(Number(v), currency)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={168}
                      tick={{ fontSize: 10.5, fill: "var(--text-secondary)" }}
                    />
                    <Tooltip
                      {...chartTooltipStyle}
                      formatter={(v: unknown) =>
                        formatCurrency(Number(v), currency)
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine x={0} stroke="var(--muted-foreground)" />
                    <Bar
                      dataKey="downsideImpactEndingCash"
                      name={isArabic ? "السيناريو السلبي" : "Downside Impact"}
                      fill={chartSemantic.negative}
                      radius={[4, 0, 0, 4]}
                    />
                    <Bar
                      dataKey="upsideImpactEndingCash"
                      name={isArabic ? "السيناريو الإيجابي" : "Upside Impact"}
                      fill={chartSemantic.positive}
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          )}

          {subTab === "trace" && (
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {traces.map((t) => (
                  <button
                    key={t.nodeId}
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      onSelectNode(t.nodeId);
                    }}
                    className="w-full text-start p-2.5 rounded-lg border border-border hover:border-primary/50 bg-surface-subtle flex items-center justify-between gap-2 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-6 w-6 rounded-full bg-primary-soft text-primary-text text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shrink-0">
                        {t.executionOrder}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold truncate text-foreground">
                          {t.nodeLabel || t.nodeId}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {t.formulaDescription || t.nodeType}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-semibold text-positive tabular-nums shrink-0">
                      {t.status} · {t.durationMs}ms
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {subTab === "ai" && (
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar rounded-lg border border-border border-s-2 border-s-accent-2 bg-accent-2-soft/25 p-4 text-xs space-y-2">
              <div className="font-semibold text-accent-2 flex items-center gap-1.5">
                <Brain className="h-4 w-4" />
                <span>
                  {isArabic
                    ? "الموجز التنفيذي للسيناريو"
                    : "Executive Decision Brief"}
                </span>
              </div>
              <p className="leading-relaxed whitespace-pre-wrap text-foreground">
                {res.aiExecutiveBrief ||
                  (isArabic
                    ? "لم يتم طلب موجز ذكي — اضغط «توثيق» من لوحة الذكاء الاصطناعي."
                    : "Open AI Advice in Inspector and click Document Run Brief to synthesize findings.")}
              </p>
            </div>
          )}

          {run.snapshotMetadata && (
            <div className="shrink-0 rounded-lg bg-surface-subtle border border-border px-2.5 py-1.5 text-[10px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Info className="h-3 w-3 text-primary-text shrink-0" />
                {run.snapshotMetadata.dataCoverageNote}
              </span>
              <span className="flex items-center gap-1 text-warning">
                <ShieldAlert className="h-3 w-3 shrink-0" />
                {run.snapshotMetadata.disclaimer}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function KpiMini({
  label,
  value,
  subValue,
  tone,
}: {
  label: string;
  value: string;
  subValue?: string;
  tone: "pos" | "neg" | "warn" | "neu";
}) {
  const cls =
    tone === "pos"
      ? "text-emerald-500"
      : tone === "neg"
      ? "text-rose-500"
      : tone === "warn"
      ? "text-amber-500"
      : "text-gray-900 dark:text-white";
  return (
    <div className="rounded-xl border border-gray-200 dark:border-white/[0.08] bg-gray-50/70 dark:bg-white/[0.03] px-3 py-2">
      <div className="text-[10px] font-medium text-gray-500 dark:text-slate-400 truncate">
        {label}
      </div>
      <div className={`text-[13px] font-mono font-bold truncate mt-0.5 ${cls}`}>
        {value}
      </div>
      {subValue && (
        <div className="text-[10px] font-mono text-gray-500 dark:text-slate-400 truncate mt-0.5">
          {subValue}
        </div>
      )}
    </div>
  );
}
