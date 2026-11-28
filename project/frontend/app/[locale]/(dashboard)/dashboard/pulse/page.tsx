"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import {
  AiHealthDimension,
  AiHealthGuardianResponse,
  AiInsightFeedbackRequest,
  AiInsightItem,
  AiService,
  AiWeeklyBriefing,
} from "@/lib/api/ai";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { formatCurrency } from "@/lib/currency";
import { toast } from "sonner";

type HubTab = "pulse" | "health";
type InsightStatusFilter = "ACTIVE" | "ACKNOWLEDGED" | "SNOOZED" | "DISMISSED" | "RESOLVED";

function sanitizeWebHref(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "/dashboard/transactions";
  const cleaned = raw.trim();
  if (cleaned.startsWith("/dashboard/budgets") || cleaned.startsWith("/dashboard/recurring")) {
    return "/dashboard/transactions";
  }
  return cleaned.startsWith("/") ? cleaned : "/dashboard/transactions";
}

function severityStyle(sev: string): string {
  switch (sev.toUpperCase()) {
    case "HIGH":
      return "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400";
    case "MEDIUM":
      return "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    default:
      return "border-[var(--primary)]/35 bg-[var(--primary)]/10 text-[var(--primary)]";
  }
}

function healthStatusStyle(status: string): string {
  switch (status.toUpperCase()) {
    case "STABLE":
      return "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
    case "WATCH":
      return "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    case "NEEDS_ATTENTION":
      return "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400";
    default:
      return "border-gray-300 dark:border-gray-700 bg-gray-100/70 dark:bg-white/[0.04] text-gray-500 dark:text-gray-400";
  }
}

export default function PulseAndHealthPage() {
  const tPulse = useTranslations("AI.pulse");
  const tHealth = useTranslations("AI.healthGuardian");
  const locale = useLocale();
  const { openCopilot } = useCopilot();

  const [tab, setTab] = useState<HubTab>("pulse");
  const [statusFilter, setStatusFilter] = useState<InsightStatusFilter>("ACTIVE");
  const [insights, setInsights] = useState<AiInsightItem[]>([]);
  const [briefing, setBriefing] = useState<AiWeeklyBriefing | null>(null);
  const [health, setHealth] = useState<AiHealthGuardianResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [feedbackOpenId, setFeedbackOpenId] = useState<string | null>(null);
  const [fbReason, setFbReason] =
    useState<AiInsightFeedbackRequest["feedbackType"]>("NOT_RELEVANT");
  const [fbNote, setFbNote] = useState("");
  const [fbSaveMemory, setFbSaveMemory] = useState(false);
  const [busyInsightId, setBusyInsightId] = useState<string | null>(null);

  const loadAll = useCallback(
    async (filter: InsightStatusFilter, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [insList, briefRes, healthRes] = await Promise.all([
          isRefresh && filter === "ACTIVE"
            ? AiService.refreshInsights()
            : AiService.listInsights(filter),
          AiService.getWeeklyBriefing(),
          AiService.getHealthGuardian(),
        ]);
        setInsights(insList);
        setBriefing(briefRes);
        setHealth(healthRes);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load Pulse data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadAll(statusFilter, false);
  }, [loadAll, statusFilter]);

  const handleUseful = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.submitInsightFeedback(insight.id, {
        feedbackType: "USEFUL",
      });
      toast.success(tPulse("feedbackSaved"));
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit feedback.");
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleSnooze = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.updateInsightStatus(insight.id, {
        status: "SNOOZED",
        snoozeDays: 7,
      });
      toast.success(tPulse("feedbackSaved"));
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to snooze insight.");
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleRestore = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.updateInsightStatus(insight.id, { status: "ACTIVE" });
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to restore insight.");
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleSubmitDismissFeedback = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.submitInsightFeedback(insight.id, {
        feedbackType: fbReason,
        note: fbNote.trim() || undefined,
        dismiss: true,
        saveToMemory: fbSaveMemory,
      });
      toast.success(tPulse("feedbackSaved"));
      setFeedbackOpenId(null);
      setFbNote("");
      setFbSaveMemory(false);
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dismiss insight.");
    } finally {
      setBusyInsightId(null);
    }
  };

  const healthLabel = (status: string): string => {
    switch (status.toUpperCase()) {
      case "STABLE":
        return tHealth("statusStable");
      case "WATCH":
        return tHealth("statusWatch");
      case "NEEDS_ATTENTION":
        return tHealth("statusNeedsAttention");
      case "INSUFFICIENT_DATA":
        return tHealth("statusInsufficient");
      default:
        return tHealth("statusNoData");
    }
  };

  const coverageLabel = (cov: string): string => {
    switch (cov.toUpperCase()) {
      case "FULL":
        return tHealth("coverageFull");
      case "PARTIAL":
        return tHealth("coveragePartial");
      default:
        return tHealth("coverageNoData");
    }
  };

  const dimLabel = (dim: AiHealthDimension): string => {
    try {
      return tHealth(`dim.${dim.key}` as never);
    } catch {
      return dim.key;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/25">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                {tPulse("hubTitle")}
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {tPulse("hubSubtitle")}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll(statusFilter, true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--card)] px-4 py-2 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:border-[var(--primary)]/50 hover:text-[var(--primary)] disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>{refreshing ? tPulse("scanning") : tPulse("refreshScan")}</span>
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-800 bg-[var(--surface-inset)] p-1">
        <button
          type="button"
          onClick={() => setTab("pulse")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
            tab === "pulse"
              ? "bg-[var(--card)] text-[var(--primary)] shadow-sm"
              : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{tPulse("tabPulse")}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("health")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
            tab === "health"
              ? "bg-[var(--card)] text-[var(--primary)] shadow-sm"
              : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{tPulse("tabHealth")}</span>
        </button>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--primary)]" />
        </div>
      ) : tab === "pulse" ? (
        <div className="space-y-6">
          {/* Weekly Executive Briefing */}
          {briefing && (
            <div className="rounded-2xl border border-[var(--primary)]/25 bg-[var(--card)] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[var(--primary)]" />
                    <span>{tPulse("weeklyTitle")}</span>
                  </h2>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5" dir="ltr">
                    {briefing.periodFrom} → {briefing.periodTo}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCopilot({
                      prompt: `Narrate my weekly executive briefing (${briefing.periodFrom} to ${briefing.periodTo}) clearly in my active language using verified figures.`,
                      autoSend: true,
                      screenContext: { source: "WeeklyBriefing", locale },
                    })
                  }
                  className="afab-btn-primary px-3.5 py-2 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{tPulse("weeklyNarrateBtn")}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyRevenue")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white" dir="ltr">
                    {formatCurrency(briefing.weekRevenue, briefing.currency)}
                  </p>
                  {briefing.revenueDeltaPct != null && (
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        briefing.revenueDeltaPct >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                      dir="ltr"
                    >
                      {briefing.revenueDeltaPct >= 0 ? "+" : ""}
                      {briefing.revenueDeltaPct}%
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyExpenses")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white" dir="ltr">
                    {formatCurrency(briefing.weekExpenses, briefing.currency)}
                  </p>
                  {briefing.expenseDeltaPct != null && (
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        briefing.expenseDeltaPct <= 0 ? "text-emerald-600" : "text-amber-600"
                      }`}
                      dir="ltr"
                    >
                      {briefing.expenseDeltaPct >= 0 ? "+" : ""}
                      {briefing.expenseDeltaPct}%
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyNet")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white" dir="ltr">
                    {formatCurrency(briefing.weekNet, briefing.currency)}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyOverdue")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white" dir="ltr">
                    {briefing.overdueCount} ({formatCurrency(briefing.overdueTotal, briefing.currency)})
                  </p>
                  {briefing.topExpenseCategory && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      {tPulse("weeklyTopSpend")}: {briefing.topExpenseCategory}
                    </p>
                  )}
                </div>
              </div>

              {briefing.highlights.length > 0 && (
                <div className="space-y-2">
                  {briefing.highlights.map((h, idx) => (
                    <div
                      key={`${h.kind}-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-gray-200/70 dark:border-gray-800 bg-[var(--surface-inset)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-gray-900 dark:text-white">
                          {h.headline}
                        </p>
                        <p className="text-[11.5px] text-gray-500 dark:text-gray-400">
                          {h.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openCopilot({
                            prompt: h.copilotPrompt,
                            autoSend: true,
                            screenContext: { source: "WeeklyHighlight", kind: h.kind },
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline shrink-0"
                      >
                        <span>{tPulse("investigate")}</span>
                        <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                {briefing.dataCoverageNote}
              </p>
            </div>
          )}

          {/* Status Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["ACTIVE", tPulse("filterActive")],
                ["ACKNOWLEDGED", tPulse("filterAcknowledged")],
                ["SNOOZED", tPulse("filterSnoozed")],
                ["DISMISSED", tPulse("filterDismissed")],
                ["RESOLVED", tPulse("filterResolved")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === key
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "border-gray-200 dark:border-gray-800 bg-[var(--card)] text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Persistent Insights List */}
          {insights.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-[var(--card)] p-8 text-center">
              <p className="text-sm text-gray-600 dark:text-gray-400">{tPulse("emptyActive")}</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {insights.map((ins) => {
                const isExpanded = !!expandedIds[ins.id];
                const isFeedbackOpen = feedbackOpenId === ins.id;
                const isBusy = busyInsightId === ins.id;
                return (
                  <div
                    key={ins.id}
                    className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-[var(--card)] p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${severityStyle(
                              ins.severity
                            )}`}
                          >
                            {ins.severity === "HIGH" ? (
                              <AlertCircle className="h-3 w-3" />
                            ) : ins.severity === "MEDIUM" ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Info className="h-3 w-3" />
                            )}
                            <span>{ins.severity}</span>
                          </span>
                          <span className="rounded-full border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-300">
                            {tPulse("evidenceStrength", { strength: ins.evidenceStrength })}
                          </span>
                          {ins.periodIncomplete && (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              {tPulse("incompletePeriod")}
                            </span>
                          )}
                          {ins.periodFrom && ins.periodTo && (
                            <span className="text-[11px] text-gray-500 dark:text-gray-400" dir="ltr">
                              {ins.periodFrom} → {ins.periodTo}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                          {ins.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                          {ins.summary}
                        </p>
                        {ins.recommendedNextStep && (
                          <p className="text-[11.5px] font-medium text-[var(--primary)]">
                            {ins.recommendedNextStep}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100 dark:border-gray-800/80">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [ins.id]: !isExpanded }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-[var(--primary)]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isExpanded
                            ? tPulse("hideEvidence")
                            : tPulse("showEvidence", { count: ins.evidence.length })}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {ins.copilotPrompt && (
                          <button
                            type="button"
                            onClick={() =>
                              openCopilot({
                                prompt: ins.copilotPrompt || ins.title,
                                autoSend: true,
                                screenContext: { source: "PulseInsight", insightId: ins.id },
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)]/10 px-2.5 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{tPulse("investigate")}</span>
                          </button>
                        )}

                        {ins.status === "DISMISSED" || ins.status === "SNOOZED" ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestore(ins)}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-[var(--primary)]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{tPulse("restore")}</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUseful(ins)}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-emerald-500 hover:text-emerald-600"
                            >
                              <ThumbsUp className="h-3.5 w-3.5" />
                              <span>{tPulse("markUseful")}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSnooze(ins)}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-amber-500 hover:text-amber-600"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              <span>{tPulse("snooze7d")}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setFeedbackOpenId(isFeedbackOpen ? null : ins.id)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-rose-500 hover:text-rose-600"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" />
                              <span>{tPulse("dismiss")}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Dismiss & Feedback Panel */}
                    {isFeedbackOpen && (
                      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--surface-inset)] p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-gray-900 dark:text-white">
                            {tPulse("feedbackTitle")}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFeedbackOpenId(null)}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              ["NOT_RELEVANT", tPulse("feedbackNotRelevant")],
                              ["WRONG_CATEGORY", tPulse("feedbackWrongCategory")],
                              ["ALREADY_KNOWN", tPulse("feedbackAlreadyKnown")],
                            ] as const
                          ).map(([code, label]) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setFbReason(code)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                fbReason === code
                                  ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                                  : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={fbNote}
                          onChange={(e) => setFbNote(e.target.value)}
                          placeholder={tPulse("feedbackNotePlaceholder")}
                          className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-[var(--card)] px-3 py-1.5 text-xs text-gray-900 dark:text-white"
                        />
                        <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
                          <input
                            type="checkbox"
                            checked={fbSaveMemory}
                            onChange={(e) => setFbSaveMemory(e.target.checked)}
                          />
                          <span>{tPulse("feedbackSaveMemory")}</span>
                        </label>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSubmitDismissFeedback(ins)}
                            className="afab-btn-primary px-3.5 py-1.5 text-xs"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{tPulse("feedbackSubmit")}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Collapsible Calculation + Evidence */}
                    {isExpanded && (
                      <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5 space-y-3">
                        <div className="text-[11px] text-gray-600 dark:text-gray-300 flex flex-wrap gap-2">
                          <span className="font-bold">{tPulse("calculationMethod")}:</span>
                          <code className="rounded bg-black/5 dark:bg-white/5 px-1.5 py-0.5">
                            {ins.calculationMethod}
                          </code>
                          {Object.entries(ins.calculation || {}).map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded border border-gray-200 dark:border-gray-700 px-1.5 py-0.5"
                              dir="ltr"
                            >
                              {k}: {String(v)}
                            </span>
                          ))}
                        </div>
                        {ins.evidence.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ins.evidence.map((ev, idx) => (
                              <Link
                                key={`${ev.id}-${idx}`}
                                href={sanitizeWebHref(ev.href || ins.href)}
                                className="flex items-center justify-between gap-2 rounded-lg border border-gray-200/80 dark:border-gray-700/80 bg-[var(--card)] px-3 py-2 hover:border-[var(--primary)]/50 transition-colors"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                                    {ev.title}
                                  </p>
                                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                    {ev.type} {ev.subtitle ? `· ${ev.subtitle}` : ""}
                                  </p>
                                </div>
                                {ev.amount != null && (
                                  <span className="text-xs font-bold text-gray-900 dark:text-white shrink-0" dir="ltr">
                                    {formatCurrency(ev.amount, ev.currency || ins.currency || "USD")}
                                  </span>
                                )}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Financial Health Guardian Tab */
        health && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-[var(--card)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    {tHealth("overallStatus")}
                  </p>
                  <div className="mt-1 flex items-center gap-2.5">
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${healthStatusStyle(
                        health.overallStatus
                      )}`}
                    >
                      {healthLabel(health.overallStatus)}
                    </span>
                    <span className="text-xs text-gray-600 dark:text-gray-300">
                      {tHealth("dimensionsCovered", {
                        covered: health.coveredDimensionsCount,
                        total: health.totalDimensionsCount,
                      })}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-gray-400" dir="ltr">
                  {health.analysisVersion} · {health.currency}
                </span>
              </div>

              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 text-xs text-gray-700 dark:text-gray-300">
                {health.disclaimer}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {health.dimensions.map((dim) => (
                <div
                  key={dim.key}
                  className="flex flex-col justify-between rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-[var(--card)] p-4.5 space-y-3 shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                          {dimLabel(dim)}
                        </h3>
                        <p className="text-base font-extrabold text-[var(--primary)] mt-0.5" dir="ltr">
                          {dim.headlineValue}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase shrink-0 ${healthStatusStyle(
                          dim.status
                        )}`}
                      >
                        {healthLabel(dim.status)}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                      {dim.summary}
                    </p>

                    {dim.status === "NO_DATA" && (
                      <p className="text-[11px] italic text-gray-500 dark:text-gray-400">
                        {tHealth("noDataDistinct")}
                      </p>
                    )}

                    <div className="rounded-xl border border-gray-200/70 dark:border-gray-800 bg-[var(--surface-inset)] p-3 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                        <span>{coverageLabel(dim.dataCoverage)}</span>
                        {dim.periodFrom && dim.periodTo && (
                          <span dir="ltr">
                            {dim.periodFrom} → {dim.periodTo}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-600 dark:text-gray-300">
                        <span className="font-semibold">{tHealth("formulaLabel")}:</span>{" "}
                        {dim.formulaDescription}
                      </p>
                      {dim.caveat && (
                        <p className="text-amber-600 dark:text-amber-400">
                          <span className="font-semibold">{tHealth("caveatLabel")}:</span>{" "}
                          {dim.caveat}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        openCopilot({
                          prompt: dim.copilotPrompt,
                          autoSend: true,
                          screenContext: { source: "HealthGuardian", dimension: dim.key },
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{tHealth("askCopilot")}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  );
}
