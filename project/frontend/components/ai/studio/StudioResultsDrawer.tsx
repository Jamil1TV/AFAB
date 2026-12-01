"use client";

import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Info,
  ListChecks,
  ShieldAlert,
  Sparkles,
  Table as TableIcon,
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
}

type ResultSubTab = "chart" | "table" | "sensitivity" | "trace" | "ai";

export function StudioResultsDrawer({
  run,
  traces,
  isArabic,
  onSelectNode,
  onOpenCompare,
  onOpenShare,
}: StudioResultsDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState<ResultSubTab>("chart");

  if (!run) return null;

  const res = run.result;
  const currency = run.baseCurrency || "USD";

  const chartData = (res?.monthlyProjections || []).map((r) => ({
    month: r.month,
    baseline: r.cumulativeBaseline,
    scenario: r.cumulativeScenario,
    p10: r.mcP10Cumulative,
    p90: r.mcP90Cumulative,
    mcRange: [r.mcP10Cumulative, r.mcP90Cumulative],
    conservative: r.conservativeCumulative,
    optimistic: r.optimisticCumulative,
  }));

  const verdictBadge =
    res?.verdict === "DEFICIT_RISK"
      ? "bg-rose-500/15 text-rose-500 border-rose-500/30"
      : res?.verdict === "TIGHT"
      ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
      : "bg-emerald-500/15 text-emerald-500 border-emerald-500/30";

  // Compact Stitch Floating Dock Pill when collapsed
  if (!expanded) {
    return (
      <div
        dir={isArabic ? "rtl" : "ltr"}
        className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[94%]"
      >
        <div className="rounded-full border border-gray-200/90 dark:border-white/15 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-xl shadow-2xl px-4 py-2 flex flex-wrap items-center gap-3 text-xs">
          {res && (
            <>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${verdictBadge}`}
              >
                {res.verdict}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-500 dark:text-slate-400 text-[11px]">
                  {isArabic ? "النقد:" : "Ending:"}
                </span>
                <span className="font-mono font-bold text-gray-900 dark:text-white">
                  {formatCurrency(res.endingScenario, currency)}
                </span>
              </div>
              <span className="text-gray-300 dark:text-white/15">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-500 dark:text-slate-400 text-[11px]">
                  {isArabic ? "أدنى سيولة:" : "Trough:"}
                </span>
                <span className="font-mono font-bold text-[#E5A93D]">
                  {formatCurrency(res.lowestCashPoint, currency)}
                </span>
              </div>
              <span className="text-gray-300 dark:text-white/15 hidden sm:inline">|</span>
              <div className="hidden sm:flex items-center gap-1.5">
                <span className="text-gray-500 dark:text-slate-400 text-[11px]">
                  {isArabic ? "عجز مونت كارلو:" : "Deficit Risk:"}
                </span>
                <span className="font-mono font-bold text-emerald-500">
                  {Number(res.deficitProbabilityPct).toFixed(1)}%
                </span>
              </div>
            </>
          )}

          {onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="hidden md:inline-flex px-2.5 py-1 rounded-full border border-gray-200 dark:border-white/15 text-[11px] font-semibold hover:border-[#E5A93D]"
            >
              {isArabic ? "مقارنة" : "Compare"}
            </button>
          )}
          {onOpenShare && (
            <button
              type="button"
              onClick={onOpenShare}
              className="hidden md:inline-flex px-2.5 py-1 rounded-full bg-[#E5A93D] text-slate-950 text-[11px] font-bold hover:bg-[#d89b2d]"
            >
              {isArabic ? "تصدير" : "Export"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/20 text-[11px] font-semibold"
          >
            <span>{isArabic ? "التفاصيل" : "Details"}</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      dir={isArabic ? "rtl" : "ltr"}
      aria-label={isArabic ? "نتائج المحاكاة" : "Studio Execution Results"}
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-30 rounded-2xl border border-gray-200 dark:border-white/15 bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-xl shadow-2xl flex flex-col max-h-[54vh] overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-4 py-2 border-b border-gray-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {res && (
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${verdictBadge}`}
            >
              {res.verdict}
            </span>
          )}
          <span className="text-xs font-bold text-gray-900 dark:text-white">
            {run.variantName || "Base Case"}
          </span>
          <span className="text-[11px] text-gray-500 font-mono">
            Seed {run.monteCarloSeed} · {run.monteCarloPaths} paths ·{" "}
            {run.durationMs ?? 0}ms
          </span>
          {run.errorMessage && (
            <span className="text-xs text-rose-500 font-semibold">
              {run.errorMessage}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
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
                  ? "bg-[#E5A93D] text-slate-950 font-bold"
                  : "bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{lbl}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label={isArabic ? "تصغير النتائج" : "Collapse results"}
            className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 text-gray-500 hover:text-white"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Minimize"
            className="p-1.5 rounded-lg text-gray-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {res && (
        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <KpiMini
              label={isArabic ? "نقد النهاية" : "Ending Scenario"}
              value={formatCurrency(res.endingScenario, currency)}
              tone={res.endingScenario >= 0 ? "pos" : "neg"}
            />
            <KpiMini
              label={isArabic ? "الأثر الصافي" : "Net Delta"}
              value={formatCurrency(res.netScenarioImpact, currency)}
              tone={res.netScenarioImpact >= 0 ? "pos" : "warn"}
            />
            <KpiMini
              label={isArabic ? "أدنى نقطة" : "Lowest Trough"}
              value={`${formatCurrency(res.lowestCashPoint, currency)} (${res.lowestCashMonth})`}
              tone={res.lowestCashPoint >= 0 ? "neu" : "neg"}
            />
            <KpiMini
              label={isArabic ? "احتمال العجز" : "Deficit Risk"}
              value={`${Number(res.deficitProbabilityPct).toFixed(1)}%`}
              tone={Number(res.deficitProbabilityPct) >= 30 ? "neg" : "pos"}
            />
            <KpiMini
              label="MC P10 / P90"
              value={`${formatCurrency(res.valueAtRiskP10, currency)} / ${formatCurrency(res.endingP90, currency)}`}
              tone="neu"
            />
            <KpiMini
              label={isArabic ? "الكفاية / التعادل" : "Runway / Break-Even"}
              value={`${res.runwayMonths ?? "-"} mo · ${res.breakevenMonth ? "M" + res.breakevenMonth : "-"}`}
              tone="neu"
            />
          </div>

          {subTab === "chart" && (
            <ChartContainer className="h-48 w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={1}
                minHeight={1}
                initialDimension={{ width: 640, height: 192 }}
              >
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    {...chartTooltipStyle}
                    formatter={(val: unknown) =>
                      Array.isArray(val)
                        ? `${formatCurrency(val[0], currency)} – ${formatCurrency(val[1], currency)}`
                        : formatCurrency(Number(val), currency)
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="mcRange"
                    name={isArabic ? "نطاق مونت كارلو P10–P90" : "MC Band (P10–P90)"}
                    fill="#8b5cf6"
                    fillOpacity={0.2}
                    stroke="none"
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
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartContainer>
          )}

          {subTab === "table" && (
            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-white/10">
              <table className="w-full text-[11px] text-start">
                <thead className="bg-gray-50 dark:bg-slate-900 text-gray-500">
                  <tr>
                    <th className="p-2 text-start">{isArabic ? "الشهر" : "Month"}</th>
                    <th className="p-2 text-end">{isArabic ? "صافي الأساس" : "Base Net"}</th>
                    <th className="p-2 text-end">{isArabic ? "الدخل" : "Inflow"}</th>
                    <th className="p-2 text-end">{isArabic ? "المصروف" : "Outflow"}</th>
                    <th className="p-2 text-end">{isArabic ? "التراكمي" : "Cumul"}</th>
                    <th className="p-2 text-end">MC P10</th>
                    <th className="p-2 text-end">MC P90</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5 font-mono">
                  {res.monthlyProjections.map((r) => (
                    <tr key={r.month}>
                      <td className="p-2 font-semibold">{r.month}</td>
                      <td className="p-2 text-end">{formatCurrency(r.baselineNet, currency)}</td>
                      <td className="p-2 text-end text-emerald-500">{formatCurrency(r.scenarioInflow, currency)}</td>
                      <td className="p-2 text-end text-rose-500">{formatCurrency(r.scenarioOutflow, currency)}</td>
                      <td className="p-2 text-end font-bold">{formatCurrency(r.cumulativeScenario, currency)}</td>
                      <td className="p-2 text-end text-amber-500">{formatCurrency(r.mcP10Cumulative, currency)}</td>
                      <td className="p-2 text-end text-indigo-400">{formatCurrency(r.mcP90Cumulative, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "sensitivity" && (
            <ChartContainer className="h-44 w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={1}
                minHeight={1}
                initialDimension={{ width: 640, height: 176 }}
              >
                <BarChart data={res.sensitivityDrivers} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="label" width={160} tick={{ fontSize: 10 }} />
                  <Tooltip
                    {...chartTooltipStyle}
                    formatter={(v: unknown) => formatCurrency(Number(v), currency)}
                  />
                  <ReferenceLine x={0} stroke="#64748b" />
                  <Bar dataKey="downsideImpactEndingCash" fill="#f43f5e" radius={[4, 0, 0, 4]} />
                  <Bar dataKey="upsideImpactEndingCash" fill="#10b981" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          )}

          {subTab === "trace" && (
            <div className="space-y-1.5">
              {traces.map((t) => (
                <button
                  key={t.nodeId}
                  type="button"
                  onClick={() => onSelectNode(t.nodeId)}
                  className="w-full text-start p-2 rounded-lg border border-gray-200 dark:border-white/10 hover:border-[#E5A93D] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-5 w-5 rounded-full bg-white/10 text-[10px] font-mono flex items-center justify-center shrink-0">
                      {t.executionOrder}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{t.nodeLabel || t.nodeId}</div>
                      <div className="text-[10px] text-gray-500 truncate">{t.formulaDescription || t.nodeType}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-500 shrink-0">{t.status} · {t.durationMs}ms</span>
                </button>
              ))}
            </div>
          )}

          {subTab === "ai" && (
            <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/[0.04] p-3.5 text-xs space-y-2">
              <div className="font-bold text-fuchsia-400 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                <span>{isArabic ? "الموجز التنفيذي للسيناريو" : "Executive Decision Brief"}</span>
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
            <div className="rounded-lg bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/[0.06] px-3 py-2 text-[10px] text-gray-500 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-[#E5A93D] shrink-0" />
                {run.snapshotMetadata.dataCoverageNote}
              </span>
              <span className="flex items-center gap-1 text-amber-500">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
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
  tone,
}: {
  label: string;
  value: string;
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
      <div className="text-[10px] text-gray-500 dark:text-slate-400 truncate">
        {label}
      </div>
      <div className={`text-xs font-mono font-bold truncate mt-0.5 ${cls}`}>
        {value}
      </div>
    </div>
  );
}
