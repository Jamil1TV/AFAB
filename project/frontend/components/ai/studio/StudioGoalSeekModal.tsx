"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  DecisionStudioApi,
  type GoalSeekObjective,
  type GoalSeekResponse,
  type StudioAiPatchOp,
  type StudioGraphDocument,
} from "@/lib/api/decision-studio";
import { formatCurrency } from "@/lib/currency";
import { toast } from "sonner";

interface StudioGoalSeekModalProps {
  open: boolean;
  studioId: string;
  baseCurrency: string;
  effectiveGraph: StudioGraphDocument;
  activeVariantId: string;
  isArabic: boolean;
  onClose: () => void;
  onApplyPatchesAndRun: (patches: StudioAiPatchOp[], summary: string) => Promise<void>;
}

const OBJECTIVES: Array<{
  id: GoalSeekObjective;
  labelEn: string;
  labelAr: string;
  defaultTarget: number;
  presets: Array<{ labelEn: string; labelAr: string; val: number }>;
}> = [
  {
    id: "LOWEST_CASH_MIN",
    labelEn: "Lowest Cash Point >=",
    labelAr: "أدنى سيولة >=",
    defaultTarget: 0,
    presets: [
      { labelEn: "0 Break-even", labelAr: "٠ تعادل", val: 0 },
      { labelEn: "+15k Buffer", labelAr: "١٥ ألف احتياطي", val: 15000 },
      { labelEn: "+50k Cushion", labelAr: "٥٠ ألف أمان", val: 50000 },
    ],
  },
  {
    id: "ENDING_CASH_MIN",
    labelEn: "Ending Cash >=",
    labelAr: "النقد النهائي >=",
    defaultTarget: 50000,
    presets: [
      { labelEn: "25k", labelAr: "٢٥ ألف", val: 25000 },
      { labelEn: "75k", labelAr: "٧٥ ألف", val: 75000 },
      { labelEn: "150k", labelAr: "١٥٠ ألف", val: 150000 },
    ],
  },
  {
    id: "MAX_DEFICIT_PROB_PCT",
    labelEn: "Deficit Risk <=",
    labelAr: "احتمال العجز <=",
    defaultTarget: 15,
    presets: [
      { labelEn: "<= 5%", labelAr: "٥٪", val: 5 },
      { labelEn: "<= 15%", labelAr: "١٥٪", val: 15 },
      { labelEn: "<= 25%", labelAr: "٢٥٪", val: 25 },
    ],
  },
];

export function StudioGoalSeekModal({
  open,
  studioId,
  baseCurrency,
  effectiveGraph,
  activeVariantId,
  isArabic,
  onClose,
  onApplyPatchesAndRun,
}: StudioGoalSeekModalProps) {
  const [objective, setObjective] = useState<GoalSeekObjective>("LOWEST_CASH_MIN");
  const [targetInput, setTargetInput] = useState<string>("0");
  const [solving, setSolving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<GoalSeekResponse | null>(null);

  if (!open) return null;

  const currentObj =
    OBJECTIVES.find((o) => o.id === objective) || OBJECTIVES[0];
  const isPct = objective === "MAX_DEFICIT_PROB_PCT";

  const handleSelectObjective = (nextObj: GoalSeekObjective) => {
    setObjective(nextObj);
    const meta = OBJECTIVES.find((o) => o.id === nextObj);
    if (meta) setTargetInput(String(meta.defaultTarget));
    setResult(null);
  };

  const handleSolve = async () => {
    const parsed = Number(targetInput);
    if (!Number.isFinite(parsed)) {
      toast.error(
        isArabic ? "أدخل رقماً صالحاً للهدف" : "Enter a valid numeric target"
      );
      return;
    }
    setSolving(true);
    try {
      const res = await DecisionStudioApi.goalSeek(
        studioId,
        {
          graphOverride: effectiveGraph,
          variantId: activeVariantId,
          objective,
          targetValue: parsed,
          seed: 42,
        },
        isArabic ? "ar" : "en"
      );
      setResult(res);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isArabic
          ? "تعذر تشغيل البحث العكسي"
          : "Goal-Seek failed"
      );
    } finally {
      setSolving(false);
    }
  };

  const handleApply = async (patches: StudioAiPatchOp[], label: string) => {
    setApplying(true);
    try {
      await onApplyPatchesAndRun(patches, label);
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const fmtVal = (v: number) =>
    isPct ? `${Number(v).toFixed(1)}%` : formatCurrency(v, baseCurrency);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        dir={isArabic ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0b1120] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E5A93D]/15 text-[#E5A93D] flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {isArabic
                  ? "محرك البحث العكسي للأهداف (Goal-Seek)"
                  : "Deterministic Goal-Seek Solver"}
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-slate-400">
                {isArabic
                  ? "احسب التعديلات الدقيقة على الافتراضات لتحقيق حد السيولة أو المخاطر المستهدف."
                  : "Compute exact minimum parameter adjustments needed to hit your cash or risk target."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {/* Objective Pills */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {isArabic ? "١. اختر المؤشر المستهدف" : "1. Target Metric"}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {OBJECTIVES.map((obj) => {
                const active = obj.id === objective;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => handleSelectObjective(obj.id)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold text-start transition-all ${
                      active
                        ? "border-[#E5A93D] bg-[#E5A93D]/15 text-[#b77c15] dark:text-[#E5A93D] shadow-sm"
                        : "border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/25 text-gray-700 dark:text-slate-300"
                    }`}
                  >
                    {isArabic ? obj.labelAr : obj.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Value & Solve Button */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {isArabic
                ? `٢. القيمة المطلوبة (${isPct ? "%" : baseCurrency})`
                : `2. Desired Threshold (${isPct ? "%" : baseCurrency})`}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="any"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="w-40 rounded-xl border border-gray-200 dark:border-white/15 bg-gray-50 dark:bg-white/[0.04] px-3 py-2 text-sm font-mono font-bold text-gray-900 dark:text-white focus:outline-none focus:border-[#E5A93D]"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {currentObj.presets.map((p) => (
                  <button
                    key={p.labelEn}
                    type="button"
                    onClick={() => setTargetInput(String(p.val))}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/10 text-[11px] font-medium hover:border-[#E5A93D] text-gray-600 dark:text-slate-300"
                  >
                    {isArabic ? p.labelAr : p.labelEn}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={solving}
                onClick={handleSolve}
                className="ms-auto px-4 py-2 rounded-xl bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 font-bold text-xs shadow-lg disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {solving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                <span>{isArabic ? "حساب الحل الأمثل" : "Solve Target"}</span>
              </button>
            </div>
          </div>

          {/* Results */}
          {result && (
            <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-white/10">
              {/* Summary Strip */}
              <div
                className={`rounded-xl border p-3.5 flex flex-col gap-2 ${
                  result.alreadyMet
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-amber-500/35 bg-amber-500/5"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
                    {result.alreadyMet ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    <span>
                      {isArabic ? "الوضع الحالي:" : "Current:"}{" "}
                      <span className="font-mono">{fmtVal(result.currentMetricValue)}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-gray-400" />
                    <span>
                      {isArabic ? "الهدف:" : "Target:"}{" "}
                      <span className="font-mono text-[#E5A93D]">
                        {fmtVal(result.targetValue)}
                      </span>
                    </span>
                  </div>
                  <span className="text-[10.5px] font-mono text-gray-500 dark:text-slate-400">
                    {result.durationMs}ms · BigDecimal + 1k MC
                  </span>
                </div>
                <p className="text-xs text-gray-700 dark:text-slate-200 leading-relaxed">
                  {isArabic ? result.summaryAr : result.summaryEn}
                </p>
              </div>

              {/* Combined Minimum Plan Card (when multiple levers solved together) */}
              {!result.alreadyMet && result.combinedMinimumPatches.length > 0 && (
                <div className="rounded-xl border border-[#E5A93D]/45 bg-[#E5A93D]/[0.07] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#E5A93D]" />
                      <span className="text-xs font-bold text-gray-900 dark:text-white">
                        {isArabic
                          ? "الخطة المتوازنة الأدنى تدخلاً"
                          : "Balanced Minimum-Intervention Plan"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          result.combinedTargetMet
                            ? "bg-emerald-500/20 text-emerald-500"
                            : "bg-amber-500/20 text-amber-400"
                        }`}
                      >
                        {fmtVal(result.combinedAchievedMetricValue)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={applying}
                      onClick={() =>
                        handleApply(
                          result.combinedMinimumPatches,
                          "Applied Goal-Seek combined plan"
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {applying && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>
                        {isArabic ? "تطبيق الخطة وتشغيل" : "Apply Plan & Re-run"}
                      </span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {result.combinedMinimumPatches.map((op, i) => (
                      <div
                        key={i}
                        className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-black/30 border border-gray-200/70 dark:border-white/10 text-[11px]"
                      >
                        <div className="font-semibold text-gray-800 dark:text-slate-100 truncate">
                          {isArabic ? op.reasonAr || op.reasonEn : op.reasonEn}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Single-Lever Solutions */}
              {result.solutions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    {isArabic
                      ? "خيارات التعديل الفردي المرتبة"
                      : "Ranked Single-Lever Options"}
                  </div>
                  {result.solutions.map((sol) => (
                    <div
                      key={sol.id}
                      className="rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/[0.02] p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-200/70 dark:bg-white/10 text-gray-600 dark:text-slate-300">
                            #{sol.rank}
                          </span>
                          <span className="text-xs font-bold text-gray-900 dark:text-white">
                            {sol.nodeLabel}
                          </span>
                          <span className="text-[11px] text-gray-500 dark:text-slate-400">
                            · {isArabic ? sol.parameterLabelAr : sol.parameterLabelEn}
                          </span>
                          {sol.targetMet ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                              {isArabic ? "يحقق الهدف" : "Target Met"}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                              {isArabic ? "أفضل حد فردي" : "Max Single Lever"}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 line-through">
                            {String(sol.beforeValue)}
                          </span>
                          <span>→</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-bold">
                            {String(sol.afterValue)}
                          </span>
                          <span className="text-gray-500 dark:text-slate-400">
                            ({isArabic ? "النتيجة:" : "Achieves:"}{" "}
                            <strong className="text-gray-900 dark:text-white">
                              {fmtVal(sol.achievedMetricValue)}
                            </strong>{" "}
                            · {isArabic ? "النهائي:" : "End:"}{" "}
                            {formatCurrency(sol.endingScenario, baseCurrency)})
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={applying}
                        onClick={() =>
                          handleApply(
                            [sol.patch],
                            `Goal-Seek: ${sol.nodeLabel} (${sol.parameterKey} -> ${sol.afterValue})`
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-600 hover:text-white text-emerald-600 dark:text-emerald-400 text-[11px] font-bold transition-colors disabled:opacity-50"
                      >
                        {isArabic ? "تطبيق وتشغيل" : "Apply & Re-run"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
