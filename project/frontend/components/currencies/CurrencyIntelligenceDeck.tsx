"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  Brain,
  SlidersHorizontal,
  SearchCheck,
  X,
  Info,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  CurrencyIntelligenceResponse,
  CurrencyService,
  FxStressTestResponse,
  TransactionFxExplanation,
} from "@/lib/api/currencies";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { formatCurrency } from "@/lib/currency";
import { toast } from "sonner";

interface CurrencyIntelligenceDeckProps {
  intelligence: CurrencyIntelligenceResponse | null;
  loading: boolean;
  isArabic: boolean;
  onRefreshAi: () => Promise<void>;
}

export function CurrencyIntelligenceDeck({
  intelligence,
  loading,
  isArabic,
  onRefreshAi,
}: CurrencyIntelligenceDeckProps) {
  const { openCopilot } = useCopilot();
  const [selectedShockPct, setSelectedShockPct] = useState<number>(-5);
  const [customShocks, setCustomShocks] = useState<Record<string, number>>({});
  const [stressHorizon, setStressHorizon] = useState<number>(12);
  const [stressResult, setStressResult] = useState<FxStressTestResponse | null>(null);
  const [runningStress, setRunningStress] = useState(false);

  const [explainingTxId, setExplainingTxId] = useState<string | null>(null);
  const [txExplanation, setTxExplanation] = useState<TransactionFxExplanation | null>(null);

  if (loading && !intelligence) {
    return (
      <div className="afab-card p-8 flex items-center justify-center gap-3 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
        <span>
          {isArabic
            ? "جاري تحليل تعرض الدفتر والفواتير للعملات الأجنبية..."
            : "Computing ledger FX snapshots, open receivables exposure & volatility..."}
        </span>
      </div>
    );
  }

  if (!intelligence) return null;

  const baseCurr = intelligence.baseCurrency || "USD";

  const riskBadgeStyle = (risk: string) => {
    switch (risk.toUpperCase()) {
      case "HIGH":
        return "afab-badge-danger";
      case "ELEVATED":
        return "afab-badge-warning";
      case "MODERATE":
        return "afab-badge-primary";
      default:
        return "afab-badge-success";
    }
  };

  const handleRunStressTest = async () => {
    setRunningStress(true);
    try {
      const payload: Record<string, number> = {};
      for (const exp of intelligence.exposures) {
        payload[exp.currency] =
          customShocks[exp.currency] ?? selectedShockPct;
      }
      const res = await CurrencyService.stressTest(
        payload,
        stressHorizon,
        isArabic ? "ar" : "en"
      );
      setStressResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Stress test failed");
    } finally {
      setRunningStress(false);
    }
  };

  const handleExplainTx = async (txId: string) => {
    setExplainingTxId(txId);
    try {
      const res = await CurrencyService.explainTransactionFx(
        txId,
        isArabic ? "ar" : "en"
      );
      setTxExplanation(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to explain FX transaction");
    } finally {
      setExplainingTxId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* 1. Executive Exposure & Provenance KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="afab-card p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              {isArabic ? "حصة العملات الأجنبية" : "Foreign FX Volume Share"}
            </span>
            <span className={`afab-badge ${riskBadgeStyle(intelligence.overallRiskLevel)}`}>
              {intelligence.overallRiskLevel}
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-gray-900 dark:text-white">
            {intelligence.settledForeignSharePct.toFixed(1)}%
          </div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {formatCurrency(intelligence.settledForeignBaseVolume, baseCurr)} /{" "}
            {formatCurrency(intelligence.settledTotalBaseVolume, baseCurr)}
          </p>
        </div>

        <div className="afab-card p-5 space-y-1.5">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 block">
            {isArabic ? "مستحقات مفتوحة غير محوطة" : "Open Unhedged FX Receivables"}
          </span>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
            {formatCurrency(intelligence.totalOpenForeignReceivablesBase, baseCurr)}
          </div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {isArabic
              ? `${intelligence.openForeignInvoicesCount} فواتير أجنبية غير محصلة`
              : `${intelligence.openForeignInvoicesCount} open foreign invoice(s)`}
          </p>
        </div>

        <div className="afab-card p-5 space-y-1.5">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 block">
            {isArabic
              ? "فارق إعادة تقييم المعاملات المسواة"
              : "Settled Mark-to-Spot Reference"}
          </span>
          <div
            className={`text-2xl font-bold font-mono ${
              intelligence.totalSettledRevaluationDeltaBase >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {intelligence.totalSettledRevaluationDeltaBase >= 0 ? "+" : ""}
            {formatCurrency(intelligence.totalSettledRevaluationDeltaBase, baseCurr)}
          </div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {isArabic
              ? "للمرجعية التاريخية فقط (لا يغيّر الدفتر)"
              : "Historical comparison only (settled records stay fixed)"}
          </p>
        </div>

        <div className="afab-card p-5 space-y-1.5">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 block">
            {isArabic ? "التقلب السنوي المرجح وتدقيق المصدر" : "Portfolio FX Volatility & Audit"}
          </span>
          <div className="text-2xl font-bold font-mono text-gray-900 dark:text-white">
            {intelligence.portfolioWeightedVolatilityPct.toFixed(2)}%
          </div>
          <div className="flex items-center gap-2 flex-wrap text-[10.5px]">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {intelligence.liveFeedTxCount} Live
            </span>
            <span className="text-sky-600 dark:text-sky-400 font-semibold">
              {intelligence.manualRateTxCount} Manual
            </span>
            {intelligence.legacyUnknownTxCount > 0 && (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {intelligence.legacyUnknownTxCount} Legacy
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Gemma 4 FX Strategy Brief & Business Memory */}
      <div className="afab-card p-5 border-[var(--primary)]/25 bg-[var(--primary)]/[0.04] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)]/15 text-[var(--primary)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {isArabic
                  ? "مستشار الخزينة ومخاطر العملات (Gemma 4)"
                  : "AI Treasury & FX Exposure Advisor"}
              </h3>
              {intelligence.aiModel && (
                <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400">
                  {intelligence.aiModel} •{" "}
                  {intelligence.aiBriefStatus === "GENERATING"
                    ? isArabic
                      ? "جاري الصياغة..."
                      : "Generating..."
                    : isArabic
                    ? "محدّث"
                    : "Verified"}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshAi}
              className="afab-btn-secondary text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  intelligence.aiBriefStatus === "GENERATING" ? "animate-spin" : ""
                }`}
              />
              <span>{isArabic ? "تحديث التحليل" : "Regenerate Brief"}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openCopilot({
                  prompt: isArabic
                    ? "راجع تعرض شركتي للعملات الأجنبية، الفواتير المفتوحة، وأفضل استراتيجية لتسعير الفواتير وتقليل مخاطر الصرف."
                    : "Review my foreign currency exposure, open foreign receivables, and recommend practical pricing/hedging controls.",
                  autoSend: true,
                })
              }
              className="afab-btn-primary text-xs"
            >
              <span>{isArabic ? "اسأل المساعد الذكي" : "Ask Copilot"}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p className="text-xs sm:text-sm leading-relaxed text-gray-700 dark:text-gray-200">
          {intelligence.aiBrief ||
            (intelligence.aiBriefStatus === "GENERATING"
              ? isArabic
                ? "يقوم Gemma 4 بتحليل أوزان العملات المفتوحة وذاكرة العمل الآن..."
                : "Synthesizing FX exposure weights & Business Memory rules with Gemma 4..."
              : intelligence.disclaimer)}
        </p>

        {intelligence.memoryNotes.length > 0 && (
          <div className="flex items-start gap-2 pt-1 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--primary)]">
              <Brain className="h-3 w-3" />
              {isArabic ? "سياق ذاكرة العمل:" : "Business Memory:"}
            </span>
            {intelligence.memoryNotes.map((note, idx) => (
              <span
                key={idx}
                className="text-[11px] px-2 py-0.5 rounded-lg bg-[var(--surface-inset)] border border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300"
              >
                {note}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 3. Multi-Currency Exposure Matrix + Shock Presets */}
      <div className="afab-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-gray-800/60">
          <div>
            <h3 className="afab-card-title flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--primary)]" />
              <span>
                {isArabic
                  ? "مصفوفة التعرض حسب العملة وصدمات الأسعار"
                  : "Per-Currency Exposure Matrix & Multi-Shock Impacts"}
              </span>
            </h3>
            <p className="afab-card-subtitle text-xs mt-0.5">
              {isArabic
                ? "يفصل بين التدفقات المسواة تاريخياً والتعرض المستقبلي المفتوح في الفواتير والالتزامات"
                : "Separates immutable settled ledger flows from unhedged future receivables & recurring obligations"}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 me-1">
              {isArabic ? "صدمة الاختبار:" : "Shock column:"}
            </span>
            {[-10, -5, -1, 1, 5, 10].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setSelectedShockPct(pct)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-all ${
                  selectedShockPct === pct
                    ? "bg-[var(--primary)] border-[var(--primary)] text-white"
                    : "border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-[var(--primary)]/50"
                }`}
              >
                {pct > 0 ? `+${pct}%` : `${pct}%`}
              </button>
            ))}
          </div>
        </div>

        {intelligence.exposures.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
              {isArabic
                ? `جميع سجلاتك بعملة الأساس (${baseCurr})`
                : `Zero foreign-currency exposure detected (${baseCurr} only)`}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {isArabic
                ? "عند إضافة فواتير أو مصروفات بعملات أجنبية مثل EUR أو USD سيظهر التحليل هنا تلقائياً."
                : "Log a transaction or issue an invoice in EUR, USD, or GBP to unlock live multi-currency shock analytics."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th">{isArabic ? "العملة" : "Currency"}</th>
                  <th className="afab-th font-mono">
                    {isArabic ? `السعر الفوري (${baseCurr})` : `Spot → ${baseCurr}`}
                  </th>
                  <th className="afab-th">{isArabic ? "التغير (30ي / تقلب)" : "30d Move / Vol"}</th>
                  <th className="afab-th">
                    {isArabic ? "صافي المعاملات المسواة" : "Settled Ledger Net"}
                  </th>
                  <th className="afab-th">
                    {isArabic ? "فواتير مفتوحة" : "Open Receivables"}
                  </th>
                  <th className="afab-th">
                    {isArabic
                      ? `صدمة (${selectedShockPct > 0 ? `+${selectedShockPct}%` : `${selectedShockPct}%`})`
                      : `Shock Impact (${selectedShockPct > 0 ? `+${selectedShockPct}%` : `${selectedShockPct}%`})`}
                  </th>
                  <th className="afab-th">
                    {isArabic ? "أسوأ هبوط (30ي)" : "Worst 30d Hist."}
                  </th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {intelligence.exposures.map((exp) => {
                  const matchedShock =
                    exp.shockMatrix.find(
                      (s) => Math.abs(s.shockPercent - selectedShockPct) < 0.05
                    ) || exp.shockMatrix[0];
                  const worstShock = exp.shockMatrix.find((s) =>
                    s.shockLabel.startsWith("Worst 30d")
                  );

                  return (
                    <tr key={exp.currency}>
                      <td className="afab-td">
                        <div className="flex flex-col">
                          <span className="font-bold text-gray-900 dark:text-white font-mono">
                            {exp.currency}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {exp.rateSource.replace("REAL_HISTORICAL_", "")}
                          </span>
                        </div>
                      </td>
                      <td className="afab-td font-mono font-bold text-gray-900 dark:text-white">
                        {exp.spotRateToBase.toFixed(4)}
                      </td>
                      <td className="afab-td font-mono text-xs">
                        <div
                          className={
                            exp.change30dPct >= 0
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : "text-rose-600 dark:text-rose-400 font-semibold"
                          }
                        >
                          {exp.change30dPct >= 0 ? "+" : ""}
                          {exp.change30dPct.toFixed(2)}%
                        </div>
                        <div className="text-[10px] text-gray-400">
                          Vol {exp.annualizedVolatilityPct.toFixed(1)}%
                        </div>
                      </td>
                      <td className="afab-td font-mono text-xs">
                        <div className="font-semibold text-gray-900 dark:text-white">
                          {formatCurrency(exp.settledNetBase, baseCurr)}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {exp.settledTxCount} tx ({exp.settledNetOriginal.toLocaleString()}{" "}
                          {exp.currency})
                        </div>
                      </td>
                      <td className="afab-td font-mono text-xs">
                        <div className="font-bold text-amber-600 dark:text-amber-400">
                          {formatCurrency(exp.openInvoicesBase, baseCurr)}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {exp.openInvoiceCount}{" "}
                          {isArabic ? "فواتير" : "open"}
                          {exp.overdueInvoiceCount > 0 &&
                            ` • ${exp.overdueInvoiceCount} overdue`}
                        </div>
                      </td>
                      <td className="afab-td font-mono text-xs">
                        {matchedShock ? (
                          <div>
                            <div
                              className={`font-bold ${
                                matchedShock.totalForwardImpactBase >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {matchedShock.totalForwardImpactBase >= 0 ? "+" : ""}
                              {formatCurrency(matchedShock.totalForwardImpactBase, baseCurr)}
                            </div>
                            <div className="text-[10px] text-gray-400">
                              AR: {formatCurrency(matchedShock.openReceivablesImpactBase, baseCurr)}
                            </div>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="afab-td font-mono text-xs text-rose-600 dark:text-rose-400">
                        {worstShock ? (
                          <div>
                            <div className="font-bold">
                              {formatCurrency(worstShock.totalForwardImpactBase, baseCurr)}
                            </div>
                            <div className="text-[10px] text-gray-400">
                              ({exp.worst30dMovePct.toFixed(2)}%)
                            </div>
                          </div>
                        ) : (
                          <span>{exp.worst30dMovePct.toFixed(2)}%</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Custom Multi-Pair Stress Tester */}
        {intelligence.exposures.length > 0 && (
          <div className="afab-inset p-4 space-y-3 mt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[var(--primary)]" />
                <span className="text-xs font-bold text-gray-900 dark:text-white">
                  {isArabic
                    ? "مختبر اختبار الإجهاد المخصص للعملات المتعددة"
                    : "Custom Multi-Currency FX Stress Simulator"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={stressHorizon}
                  onChange={(e) => setStressHorizon(Number(e.target.value))}
                  className="afab-select text-xs font-semibold py-1"
                >
                  <option value={3}>{isArabic ? "3 أشهر" : "3 Months"}</option>
                  <option value={6}>{isArabic ? "6 أشهر" : "6 Months"}</option>
                  <option value={12}>{isArabic ? "12 شهراً" : "12 Months"}</option>
                </select>
                <button
                  type="button"
                  onClick={handleRunStressTest}
                  disabled={runningStress}
                  className="afab-btn-primary text-xs"
                >
                  {runningStress && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isArabic ? "تشغيل اختبار الضغط" : "Run Stress Test"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {intelligence.exposures.map((exp) => {
                const val = customShocks[exp.currency] ?? selectedShockPct;
                return (
                  <div
                    key={exp.currency}
                    className="rounded-xl bg-[var(--card)] border border-gray-200/70 dark:border-gray-800 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold text-gray-900 dark:text-white">
                        {exp.currency}/{baseCurr}
                      </span>
                      <span
                        className={`font-bold ${
                          val >= 0 ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {val >= 0 ? `+${val}%` : `${val}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={val}
                      onChange={(e) =>
                        setCustomShocks((prev) => ({
                          ...prev,
                          [exp.currency]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[var(--primary)]"
                    />
                  </div>
                );
              })}
            </div>

            {stressResult && (
              <div className="rounded-xl border border-[var(--primary)]/25 bg-[var(--card)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`afab-badge ${
                        stressResult.severity === "HIGH"
                          ? "afab-badge-danger"
                          : stressResult.severity === "WATCH"
                          ? "afab-badge-warning"
                          : "afab-badge-success"
                      }`}
                    >
                      {stressResult.severity}
                    </span>
                    <span className="text-xs font-bold text-gray-900 dark:text-white font-mono">
                      {stressResult.totalForwardImpactBase >= 0 ? "+" : ""}
                      {formatCurrency(stressResult.totalForwardImpactBase, baseCurr)}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      ({stressResult.marginImpactVs30dProfitPct}%{" "}
                      {isArabic ? "من هامش الربح" : "of projected net flow"})
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    {stressResult.summary}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Recent Foreign Transactions & 1-Click AI FX Variance Explainer */}
      {intelligence.recentForeignTransactions.length > 0 && (
        <div className="afab-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800/60">
            <div>
              <h3 className="afab-card-title flex items-center gap-2">
                <SearchCheck className="h-4 w-4 text-[var(--primary)]" />
                <span>
                  {isArabic
                    ? "تدقيق المعاملات بالعملات الأجنبية وتفسير الفروق"
                    : "Foreign Transaction Ledger Audit & Spot Comparison"}
                </span>
              </h3>
              <p className="afab-card-subtitle text-xs mt-0.5">
                {isArabic
                  ? "اضغط 'شرح الصرف' لمقارنة السعر المحفوظ وقت المعاملة بالسعر الفوري اليوم"
                  : "Compare immutable booked FX snapshots against today's live market spot rate"}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th">{isArabic ? "التاريخ" : "Date"}</th>
                  <th className="afab-th">{isArabic ? "الوصف" : "Description"}</th>
                  <th className="afab-th font-mono">{isArabic ? "الأصلي" : "Original"}</th>
                  <th className="afab-th font-mono">{isArabic ? "المحفوظ" : "Booked"}</th>
                  <th className="afab-th">{isArabic ? "المصدر" : "Snapshot"}</th>
                  <th className="afab-th font-mono">{isArabic ? "فارق اليوم" : "Vs Today Spot"}</th>
                  <th className="afab-th text-end">{isArabic ? "تفسير" : "Explain"}</th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {intelligence.recentForeignTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="afab-td font-mono text-xs text-gray-500">
                      {tx.transactionDate}
                    </td>
                    <td className="afab-td text-xs font-semibold text-gray-900 dark:text-white max-w-[200px] truncate">
                      {tx.description}
                    </td>
                    <td className="afab-td font-mono text-xs">
                      {tx.originalAmount.toLocaleString()} {tx.originalCurrency}
                    </td>
                    <td className="afab-td font-mono text-xs">
                      {formatCurrency(tx.convertedAmount, baseCurr)}{" "}
                      <span className="text-[10px] text-gray-400">
                        @{tx.bookedExchangeRate.toFixed(4)}
                      </span>
                    </td>
                    <td className="afab-td">
                      <span
                        className={`afab-badge text-[10px] ${
                          tx.fxRateSource === "LIVE_FEED"
                            ? "afab-badge-success"
                            : tx.fxRateSource === "LEGACY_UNKNOWN"
                            ? "afab-badge-warning"
                            : "afab-badge-neutral"
                        }`}
                      >
                        {tx.fxRateSource}
                      </span>
                    </td>
                    <td
                      className={`afab-td font-mono text-xs font-semibold ${
                        tx.revaluationDeltaBase >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {tx.revaluationDeltaBase >= 0 ? "+" : ""}
                      {formatCurrency(tx.revaluationDeltaBase, baseCurr)} (
                      {tx.pctDiffVsSpot >= 0 ? "+" : ""}
                      {tx.pctDiffVsSpot.toFixed(2)}%)
                    </td>
                    <td className="afab-td text-end">
                      <button
                        type="button"
                        onClick={() => handleExplainTx(tx.id)}
                        disabled={explainingTxId === tx.id}
                        className="afab-btn-soft text-[11px] py-1 px-2.5"
                      >
                        {explainingTxId === tx.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Info className="h-3 w-3" />
                        )}
                        <span>{isArabic ? "شرح الصرف" : "Explain FX"}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>{intelligence.disclaimer}</span>
      </p>

      {/* Single-Transaction FX Breakdown Modal */}
      {txExplanation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setTxExplanation(null)}
        >
          <div
            className="afab-card max-w-lg w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-gray-900 dark:text-white">
                  {txExplanation.description}
                </h4>
                <p className="text-xs text-gray-500 font-mono">
                  {txExplanation.transactionDate} • {txExplanation.fxRateSource}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxExplanation(null)}
                className="afab-icon-btn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="afab-inset p-3">
                <span className="text-gray-400 block">
                  {isArabic ? "المبلغ الأصلي" : "Original Amount"}
                </span>
                <span className="font-bold font-mono text-gray-900 dark:text-white">
                  {txExplanation.originalAmount.toLocaleString()}{" "}
                  {txExplanation.originalCurrency}
                </span>
              </div>
              <div className="afab-inset p-3">
                <span className="text-gray-400 block">
                  {isArabic ? "المبلغ المحفوظ" : "Booked Equivalent"}
                </span>
                <span className="font-bold font-mono text-gray-900 dark:text-white">
                  {formatCurrency(
                    txExplanation.bookedConvertedAmount,
                    txExplanation.baseCurrency
                  )}{" "}
                  (@{txExplanation.bookedExchangeRate.toFixed(4)})
                </span>
              </div>
              <div className="afab-inset p-3">
                <span className="text-gray-400 block">
                  {isArabic ? "المكافئ بسعر اليوم" : "At Today's Spot"}
                </span>
                <span className="font-bold font-mono text-gray-900 dark:text-white">
                  {formatCurrency(
                    txExplanation.currentSpotEquivalent,
                    txExplanation.baseCurrency
                  )}{" "}
                  (@{txExplanation.currentSpotRate.toFixed(4)})
                </span>
              </div>
              <div className="afab-inset p-3">
                <span className="text-gray-400 block">
                  {isArabic ? "الفرق المرجعي" : "Spot Difference"}
                </span>
                <span
                  className={`font-bold font-mono ${
                    txExplanation.revaluationDeltaBase >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {txExplanation.revaluationDeltaBase >= 0 ? "+" : ""}
                  {formatCurrency(
                    txExplanation.revaluationDeltaBase,
                    txExplanation.baseCurrency
                  )}{" "}
                  ({txExplanation.pctDiffVsSpot.toFixed(2)}%)
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-gray-700 dark:text-gray-200 bg-[var(--surface-inset)] rounded-xl p-3.5">
              {txExplanation.explanation}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
