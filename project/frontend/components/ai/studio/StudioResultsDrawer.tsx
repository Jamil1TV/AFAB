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
  Sparkles,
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
import { chartTooltipStyle } from "@/lib/design-tokens";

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
        <div className="h-9 rounded-full border border-gray-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-xl shadow-2xl px-2.5 sm:px-3 flex flex-nowrap items-center gap-2 text-[11px] whitespace-nowrap overflow-hidden">
          {res && (
            <>
              <span
                className={`px-2 py-0.5 rounded-full border text-[9.5px] font-bold shrink-0 ${verdictBadge}`}
              >
                {formatVerdictLabel(res.verdict, isArabic)}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-gray-500 dark:text-slate-400">
                  {isArabic ? "النقد:" : "Ending:"}
                </span>
                <span className="font-mono font-bold text-gray-900 dark:text-white">
                  {formatCurrency(res.endingScenario, currency)}
                </span>
              </div>
              <span className="text-gray-300 dark:text-white/15 hidden md:inline shrink-0">
                |
              </span>
              <div className="hidden md:flex items-center gap-1 shrink-0">
                <span className="text-gray-500 dark:text-slate-400">
                  {isArabic ? "الأدنى:" : "Trough:"}
                </span>
                <span className="font-mono font-bold text-[#E5A93D]">
                  {formatCurrency(res.lowestCashPoint, currency)}
                </span>
              </div>
              <span className="text-gray-300 dark:text-white/15 hidden lg:inline shrink-0">
                |
              </span>
              <div className="hidden lg:flex items-center gap-1 shrink-0">
                <span className="text-gray-500 dark:text-slate-400">
                  {isArabic ? "العجز:" : "Risk:"}
                </span>
                <span className="font-mono font-bold text-emerald-500">
                  {Number(res.deficitProbabilityPct).toFixed(1)}%
                </span>
              </div>
            </>
          )}

          <div className="flex items-center gap-1.5 ps-1 border-s border-gray-200/70 dark:border-white/10 shrink-0">
            {onOpenGoalSeek && (
              <button
                type="button"
                onClick={onOpenGoalSeek}
                title={isArabic ? "البحث العكسي للأهداف" : "Goal-Seek Target Solver"}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#E5A93D]/45 bg-[#E5A93D]/10 text-[#b77c15] dark:text-[#E5A93D] text-[10.5px] font-bold hover:bg-[#E5A93D]/20 transition-colors"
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
                className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-gray-200 dark:border-white/15 text-[10.5px] font-semibold hover:border-[#E5A93D] transition-colors"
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
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5A93D] text-slate-950 text-[10.5px] font-bold hover:bg-[#d89b2d] transition-colors"
              >
                <Download className="h-3 w-3" />
                <span>{isArabic ? "تصدير" : "Export"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/20 text-[10.5px] font-semibold transition-colors"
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
      className="pointer-events-auto absolute inset-2 sm:inset-3 z-40 rounded-2xl border border-gray-200 dark:border-white/15 bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-3.5 py-2 border-b border-gray-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-gray-50/70 dark:bg-white/[0.02]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {res && (
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${verdictBadge}`}
            >
              {formatVerdictLabel(res.verdict, isArabic)}
            </span>
          )}
          <span className="text-xs font-bold text-gray-900 dark:text-white">
            {run.variantName || (isArabic ? "الأساس" : "Base Case")}
          </span>
          <span className="hidden sm:inline text-[11px] text-gray-500 dark:text-slate-400 font-mono">
            {isArabic
              ? `بذرة ${run.monteCarloSeed} · ${run.monteCarloPaths} مسار · ${run.durationMs ?? 0}ms`
              : `Seed ${run.monteCarloSeed} · ${run.monteCarloPaths} paths · ${run.durationMs ?? 0}ms`}
          </span>
          {run.errorMessage && (
            <span className="text-xs text-rose-500 font-semibold">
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
              ["ai", isArabic ? "الملخص" : "AI Brief", Sparkles],
            ] as const
          ).map(([id, lbl, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                subTab === id
                  ? "bg-[#E5A93D] text-slate-950 font-bold shadow-sm"
                  : "bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white"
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
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300 text-[11px] font-semibold hover:bg-fuchsia-500/20"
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
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-white/10 text-[11px] font-semibold text-gray-700 dark:text-slate-200 hover:border-[#E5A93D]"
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
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5A93D]/40 bg-[#E5A93D]/10 text-[#b77c15] dark:text-[#E5A93D] text-[11px] font-bold hover:bg-[#E5A93D]/20"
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
                    <defs>
                      <linearGradient
                        id="afabMcFanGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.08} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148, 163, 184, 0.18)"
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
                      tickLine={false}
                    />
                    <YAxis
                      width={68}
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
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
                      stroke="#ef4444"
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
                      fill="url(#afabMcFanGrad)"
                      stroke="#8b5cf6"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name={isArabic ? "خط الأساس" : "Baseline"}
                      stroke="#64748b"
                      strokeDasharray="5 5"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="scenario"
                      name={isArabic ? "السيناريو" : "Scenario Flow"}
                      stroke="#E5A93D"
                      strokeWidth={2.75}
                      dot={{ r: 3, fill: "#E5A93D", strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          )}

          {subTab === "table" && (
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar rounded-xl border border-gray-200 dark:border-white/10">
              <table className="w-full text-[11px] text-start">
                <thead className="sticky top-0 bg-gray-50 dark:bg-[#0f172a] text-gray-500 dark:text-slate-400 z-10">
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
                <tbody className="divide-y divide-gray-100 dark:divide-white/5 font-mono">
                  {res.monthlyProjections.map((r) => (
                    <tr
                      key={r.month}
                      className="hover:bg-gray-50/70 dark:hover:bg-white/[0.03]"
                    >
                      <td className="p-2.5 font-semibold">{r.month}</td>
                      <td className="p-2.5 text-end">
                        {formatCurrency(r.baselineNet, currency)}
                      </td>
                      <td className="p-2.5 text-end text-emerald-500">
                        {formatCurrency(r.scenarioInflow, currency)}
                      </td>
                      <td className="p-2.5 text-end text-rose-500">
                        {formatCurrency(r.scenarioOutflow, currency)}
                      </td>
                      <td className="p-2.5 text-end font-bold">
                        {formatCurrency(r.cumulativeScenario, currency)}
                      </td>
                      <td className="p-2.5 text-end text-amber-500">
                        {formatCurrency(r.mcP10Cumulative, currency)}
                      </td>
                      <td className="p-2.5 text-end text-indigo-400">
                        {formatCurrency(r.mcP90Cumulative, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "sensitivity" && (
            <div className="flex-1 min-h-[200px] w-full rounded-xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/60 dark:bg-white/[0.02] p-2.5 sm:p-3">
              <ChartContainer minHeight={180}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={res.sensitivityDrivers}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148, 163, 184, 0.18)"
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                      tickFormatter={(v) =>
                        formatCompactTick(Number(v), currency)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={168}
                      tick={{ fontSize: 10.5, fill: "#cbd5e1" }}
                    />
                    <Tooltip
                      {...chartTooltipStyle}
                      formatter={(v: unknown) =>
                        formatCurrency(Number(v), currency)
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine x={0} stroke="#64748b" />
                    <Bar
                      dataKey="downsideImpactEndingCash"
                      name={isArabic ? "السيناريو السلبي" : "Downside Impact"}
                      fill="#f43f5e"
                      radius={[4, 0, 0, 4]}
                    />
                    <Bar
                      dataKey="upsideImpactEndingCash"
                      name={isArabic ? "السيناريو الإيجابي" : "Upside Impact"}
                      fill="#10b981"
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
                    className="w-full text-start p-2.5 rounded-xl border border-gray-200 dark:border-white/10 hover:border-[#E5A93D] bg-gray-50/60 dark:bg-white/[0.025] flex items-center justify-between gap-2 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-6 w-6 rounded-full bg-[#E5A93D]/15 text-[#E5A93D] text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                        {t.executionOrder}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold truncate text-gray-900 dark:text-slate-100">
                          {t.nodeLabel || t.nodeId}
                        </div>
                        <div className="text-[10px] text-gray-500 dark:text-slate-400 truncate">
                          {t.formulaDescription || t.nodeType}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-semibold text-emerald-500 shrink-0">
                      {t.status} · {t.durationMs}ms
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {subTab === "ai" && (
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/[0.04] p-4 text-xs space-y-2">
              <div className="font-bold text-fuchsia-400 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                <span>
                  {isArabic
                    ? "الموجز التنفيذي للسيناريو"
                    : "Executive Decision Brief"}
                </span>
              </div>
              <p className="leading-relaxed whitespace-pre-wrap text-gray-800 dark:text-slate-200">
                {res.aiExecutiveBrief ||
                  (isArabic
                    ? "لم يتم طلب موجز ذكي — اضغط «توثيق» من لوحة الذكاء الاصطناعي."
                    : "Open AI Advice in Inspector and click Document Run Brief to synthesize findings.")}
              </p>
            </div>
          )}

          {run.snapshotMetadata && (
            <div className="shrink-0 rounded-lg bg-gray-50 dark:bg-white/[0.025] border border-gray-200 dark:border-white/[0.06] px-2.5 py-1.5 text-[10px] text-gray-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Info className="h-3 w-3 text-[#E5A93D] shrink-0" />
                {run.snapshotMetadata.dataCoverageNote}
              </span>
              <span className="flex items-center gap-1 text-amber-500">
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
