"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Brain,
  FlaskConical,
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

function AiSynthesisBanner({
  title,
  text,
  model,
  status,
  generatingLabel,
  refreshLabel,
  onRefresh,
}: {
  title: string;
  text?: string | null;
  model?: string | null;
  status?: string;
  generatingLabel: string;
  refreshLabel: string;
  onRefresh: () => void;
}) {
  if (status !== "READY" && status !== "GENERATING") return null;
  return (
    <div className="rounded-xl border border-[var(--primary)]/25 bg-[var(--primary)]/[0.06] px-4 py-3 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
          <span className="text-xs font-bold text-gray-900 dark:text-white">
            {title}
          </span>
          {model && (
            <span
              className="rounded-full border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]"
              dir="ltr"
            >
              {model}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3 w-3 shrink-0 ${status === "GENERATING" ? "animate-spin" : ""}`}
          />
          <span>{refreshLabel}</span>
        </button>
      </div>
      {status === "READY" && text ? (
        <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-200 whitespace-pre-line">
          {text.replace(/\*\*/g, "")}
        </p>
      ) : (
        <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--primary)]" />
          <span>{generatingLabel}</span>
        </p>
      )}
    </div>
  );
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
            ? AiService.refreshInsights(locale)
            : AiService.listInsights(filter, locale),
          AiService.getWeeklyBriefing(locale),
          AiService.getHealthGuardian(locale),
        ]);
        setInsights(insList);
        setBriefing(briefRes);
        setHealth(healthRes);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [locale, tPulse]
  );

  useEffect(() => {
    void loadAll(statusFilter, false);
  }, [loadAll, statusFilter]);

  useEffect(() => {
    const needBrief = briefing?.aiNarrativeStatus === "GENERATING";
    const needHealth = health?.aiDiagnosisStatus === "GENERATING";
    if (!needBrief && !needHealth) return;

    let cancelled = false;
    let attempts = 0;
    const poll = async () => {
      if (cancelled || attempts >= 10) return;
      attempts += 1;
      try {
        const [nextBrief, nextHealth] = await Promise.all([
          needBrief ? AiService.getWeeklyBriefing(locale) : Promise.resolve(null),
          needHealth ? AiService.getHealthGuardian(locale) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if (nextBrief) setBriefing(nextBrief);
        if (nextHealth) setHealth(nextHealth);
        const stillGenerating =
          nextBrief?.aiNarrativeStatus === "GENERATING" ||
          nextHealth?.aiDiagnosisStatus === "GENERATING";
        if (stillGenerating && attempts < 10) {
          timer = setTimeout(() => void poll(), 3000);
        }
      } catch {
        // Non-fatal polling skip
      }
    };
    let timer = setTimeout(() => void poll(), 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [briefing?.aiNarrativeStatus, health?.aiDiagnosisStatus, locale]);

  const handleRegenerateBriefingAi = async () => {
    try {
      const next = await AiService.getWeeklyBriefing(locale, true);
      setBriefing(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    }
  };

  const handleRegenerateHealthAi = async () => {
    try {
      const next = await AiService.getHealthGuardian(locale, true);
      setHealth(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    }
  };

  const handleUseful = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.submitInsightFeedback(
        insight.id,
        {
          feedbackType: "USEFUL",
        },
        locale
      );
      toast.success(tPulse("feedbackSaved"));
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleSnooze = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.updateInsightStatus(
        insight.id,
        {
          status: "SNOOZED",
          snoozeDays: 7,
        },
        locale
      );
      toast.success(tPulse("feedbackSaved"));
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleRestore = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.updateInsightStatus(insight.id, { status: "ACTIVE" }, locale);
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    } finally {
      setBusyInsightId(null);
    }
  };

  const handleSubmitDismissFeedback = async (insight: AiInsightItem) => {
    setBusyInsightId(insight.id);
    try {
      await AiService.submitInsightFeedback(
        insight.id,
        {
          feedbackType: fbReason,
          note: fbNote.trim() || undefined,
          dismiss: true,
          saveToMemory: fbSaveMemory,
        },
        locale
      );
      toast.success(tPulse("feedbackSaved"));
      setFeedbackOpenId(null);
      setFbNote("");
      setFbSaveMemory(false);
      await loadAll(statusFilter, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tPulse("actionFeedbackFailed"));
    } finally {
      setBusyInsightId(null);
    }
  };

  const severityLabel = (sev: string): string => {
    const key = sev?.toUpperCase() || "INFO";
    if (key === "HIGH" || key === "MEDIUM" || key === "INFO") {
      return tPulse(`severityLabels.${key}` as never);
    }
    return sev;
  };

  const strengthLabel = (strength: string): string => {
    const key = strength?.toUpperCase() || "MEDIUM";
    if (key === "HIGH" || key === "MEDIUM" || key === "LOW") {
      return tPulse(`strengthLabels.${key}` as never);
    }
    return strength;
  };

  const calcMethodLabel = (method: string): string => {
    return tPulse.has(`calcMethods.${method}` as never)
      ? tPulse(`calcMethods.${method}` as never)
      : method;
  };

  const calcKeyLabel = (k: string): string => {
    return tPulse.has(`calcKeys.${k}` as never)
      ? tPulse(`calcKeys.${k}` as never)
      : k;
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

        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/dashboard/decision-lab"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-4 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/15 transition-colors"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>{locale === "ar" ? "مختبر القرارات" : "Decision Lab"}</span>
          </Link>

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
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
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
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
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
                    <Calendar className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    <span>{tPulse("weeklyTitle")}</span>
                  </h2>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    <span dir="ltr" className="inline-block">
                      {briefing.periodFrom} → {briefing.periodTo}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCopilot({
                      prompt:
                        locale === "ar"
                          ? `لخّص واشرح ملخصي التنفيذي الأسبوعي للفترة من ${briefing.periodFrom} إلى ${briefing.periodTo} باللغة العربية اعتماداً على الأرقام الموثّقة.`
                          : `Narrate my weekly executive briefing (${briefing.periodFrom} to ${briefing.periodTo}) clearly in my active language using verified figures.`,
                      autoSend: true,
                      screenContext: { source: "WeeklyBriefing", locale },
                    })
                  }
                  className="afab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>{tPulse("weeklyNarrateBtn")}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyRevenue")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {formatCurrency(briefing.weekRevenue, briefing.currency)}
                    </span>
                  </p>
                  {briefing.revenueDeltaPct != null && (
                    <p
                      className={`text-[11px] font-semibold mt-0.5 tabular-nums ${
                        briefing.revenueDeltaPct >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {briefing.revenueDeltaPct >= 0 ? "+" : ""}
                        {briefing.revenueDeltaPct}%
                      </span>
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyExpenses")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {formatCurrency(briefing.weekExpenses, briefing.currency)}
                    </span>
                  </p>
                  {briefing.expenseDeltaPct != null && (
                    <p
                      className={`text-[11px] font-semibold mt-0.5 tabular-nums ${
                        briefing.expenseDeltaPct <= 0 ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {briefing.expenseDeltaPct >= 0 ? "+" : ""}
                        {briefing.expenseDeltaPct}%
                      </span>
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyNet")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {formatCurrency(briefing.weekNet, briefing.currency)}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 bg-[var(--surface-inset)] p-3.5">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {tPulse("weeklyOverdue")}
                  </p>
                  <p className="mt-1 text-base font-bold text-gray-900 dark:text-white tabular-nums">
                    <span dir="ltr" className="inline-block">
                      {briefing.overdueCount} ({formatCurrency(briefing.overdueTotal, briefing.currency)})
                    </span>
                  </p>
                  {briefing.topExpenseCategory && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      {tPulse("weeklyTopSpend")}: {briefing.topExpenseCategory}
                    </p>
                  )}
                </div>
              </div>

              <AiSynthesisBanner
                title={tPulse("aiNarrativeLabel")}
                text={briefing.aiNarrative}
                model={briefing.aiNarrativeModel}
                status={briefing.aiNarrativeStatus}
                generatingLabel={tPulse("aiNarrativeGenerating")}
                refreshLabel={tPulse("aiNarrativeRefresh")}
                onRefresh={() => void handleRegenerateBriefingAi()}
              />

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
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--primary)] hover:underline shrink-0 whitespace-nowrap"
                      >
                        <span>{tPulse("investigate")}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 rtl:rotate-180" />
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
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${severityStyle(
                              ins.severity
                            )}`}
                          >
                            {ins.severity === "HIGH" ? (
                              <AlertCircle className="h-3 w-3 shrink-0" />
                            ) : ins.severity === "MEDIUM" ? (
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                            ) : (
                              <Info className="h-3 w-3 shrink-0" />
                            )}
                            <span>{severityLabel(ins.severity)}</span>
                          </span>
                          <span className="rounded-full border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-300">
                            {tPulse("evidenceStrength", { strength: strengthLabel(ins.evidenceStrength) })}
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
                        {ins.memoryAnnotation && (
                          <div className="mt-2 inline-flex max-w-full items-start gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                            <Brain className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span className="leading-snug">{ins.memoryAnnotation}</span>
                          </div>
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
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-[var(--primary)] whitespace-nowrap"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)]/10 px-2.5 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20 whitespace-nowrap"
                          >
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span>{tPulse("investigate")}</span>
                          </button>
                        )}

                        {ins.status === "DISMISSED" || ins.status === "SNOOZED" ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestore(ins)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-[var(--primary)] whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                            <span>{tPulse("restore")}</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUseful(ins)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-emerald-500 hover:text-emerald-600 whitespace-nowrap"
                            >
                              <ThumbsUp className="h-3.5 w-3.5 shrink-0" />
                              <span>{tPulse("markUseful")}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSnooze(ins)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-amber-500 hover:text-amber-600 whitespace-nowrap"
                            >
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>{tPulse("snooze7d")}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setFeedbackOpenId(isFeedbackOpen ? null : ins.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-rose-500 hover:text-rose-600 whitespace-nowrap"
                            >
                              <ThumbsDown className="h-3.5 w-3.5 shrink-0" />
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
                        <div className="text-[11px] text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-2">
                          <span className="font-bold">{tPulse("calculationMethod")}:</span>
                          <span className="rounded bg-black/5 dark:bg-white/5 px-2 py-0.5 font-medium">
                            {calcMethodLabel(ins.calculationMethod)}
                          </span>
                          {Object.entries(ins.calculation || {}).map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded border border-gray-200 dark:border-gray-700 px-2 py-0.5 inline-flex items-center gap-1"
                            >
                              <span className="text-gray-500 dark:text-gray-400">
                                {calcKeyLabel(k)}:
                              </span>
                              <span dir="ltr" className="font-semibold inline-block">
                                {String(v)}
                              </span>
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
                                    {[ev.subtitle, ev.date].filter(Boolean).join(" · ")}
                                  </p>
                                </div>
                                {ev.amount != null && (
                                  <span className="text-xs font-bold text-gray-900 dark:text-white shrink-0 tabular-nums" dir="ltr">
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

              <AiSynthesisBanner
                title={tHealth("aiSynthesisLabel")}
                text={health.aiDiagnosis}
                model={health.aiDiagnosisModel}
                status={health.aiDiagnosisStatus}
                generatingLabel={tPulse("aiNarrativeGenerating")}
                refreshLabel={tPulse("aiNarrativeRefresh")}
                onRefresh={() => void handleRegenerateHealthAi()}
              />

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
                        <p className="text-base font-extrabold text-[var(--primary)] mt-0.5">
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

                    {dim.evidence && dim.evidence.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          {tHealth("evidenceLabel")}
                        </p>
                        <div className="space-y-1">
                          {dim.evidence.slice(0, 3).map((ev, idx) => (
                            <Link
                              key={`${ev.id}-${idx}`}
                              href={sanitizeWebHref(ev.href || "/dashboard/transactions")}
                              className="flex items-center justify-between gap-2 rounded-lg border border-gray-200/70 dark:border-gray-800 bg-[var(--surface-inset)] px-2.5 py-1.5 text-[11px] hover:border-[var(--primary)]/50 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-800 dark:text-gray-200 truncate">
                                  {ev.title}
                                </p>
                                <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                                  {[ev.subtitle, ev.date].filter(Boolean).join(" · ")}
                                </p>
                              </div>
                              {ev.amount != null && (
                                <span
                                  className="font-bold text-gray-900 dark:text-white shrink-0 tabular-nums"
                                  dir="ltr"
                                >
                                  {formatCurrency(ev.amount, ev.currency || health.currency || "USD")}
                                </span>
                              )}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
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
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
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
