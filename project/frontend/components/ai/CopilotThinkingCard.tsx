"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, CheckCircle2, ChevronDown, ChevronRight, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { CopilotMarkdown } from "@/components/ai/CopilotMarkdown";

export interface CompletedToolInfo {
  tool: string;
  evidenceCount: number;
}

interface CopilotThinkingCardProps {
  activeTools: string[];
  completedTools: CompletedToolInfo[];
  streamingText: string;
  thinkingText?: string;
  streamPhase?: string | null;
}

const KNOWN_TOOLS = new Set([
  "get_business_summary",
  "compare_periods",
  "get_category_breakdown",
  "search_transactions",
  "get_invoices_overview",
  "get_customers_overview",
  "get_budgets_status",
  "get_recurring_commitments",
  "get_data_coverage",
  "simulate_cashflow_forecast",
  "get_financial_pulse",
  "propose_transaction_draft",
  "propose_invoice_draft",
  "propose_budget_draft",
  "propose_payment_reminder",
  "propose_business_memory",
]);

const PHASE_KEYS = ["memory", "ledger", "synthesis"] as const;

export function CopilotThinkingCard({
  activeTools,
  completedTools,
  streamingText,
  thinkingText = "",
  streamPhase = null,
}: CopilotThinkingCardProps) {
  const t = useTranslations("AI");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [showThoughts, setShowThoughts] = useState(true);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const delta = Date.now() - startedAt;
      setElapsedMs(delta);
      setPhaseIdx(Math.floor(delta / 1800) % PHASE_KEYS.length);
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  const getToolLabel = (toolName: string) =>
    KNOWN_TOOLS.has(toolName) ? t(`tools.${toolName}`) : t("tools.fallback");

  const activeHeadline =
    activeTools.length > 0
      ? getToolLabel(activeTools[activeTools.length - 1])
      : thinkingText
      ? t("deepThinkingLive")
      : streamPhase === "warming_model"
      ? t("thinkingPhases.warmingModel")
      : t(`thinkingPhases.${PHASE_KEYS[phaseIdx]}`);

  const elapsedSeconds = (elapsedMs / 1000).toFixed(1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] as const }}
      className="flex items-start gap-3"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent-2/30 bg-accent-2-soft text-accent-2 font-mono text-[11px] font-semibold mt-0.5">
        AI
      </div>

      <div className="flex-1 min-w-0 space-y-2.5">
        {!streamingText ? (
          <div className="relative overflow-hidden rounded-xl border border-border bg-surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={activeHeadline}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22 }}
                    className="text-foreground text-xs sm:text-[13px] font-semibold truncate"
                  >
                    {activeHeadline}
                  </motion.p>
                </AnimatePresence>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium font-mono tabular-nums text-muted-foreground shrink-0">
                <Clock className="h-3 w-3 text-accent-2" />
                {t("elapsedSeconds", { seconds: elapsedSeconds })}
              </span>
            </div>

            {thinkingText && (
              <div className="rounded-lg border border-border bg-surface p-2.5 text-[11.5px] text-text-secondary">
                <button
                  type="button"
                  onClick={() => setShowThoughts((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 font-semibold text-accent-2 mb-1"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Brain className="h-3.5 w-3.5" />
                    <span>{t("reasoningTrace")}</span>
                  </span>
                  {showThoughts ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                {showThoughts && (
                  <p className="whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto custom-scrollbar">
                    {thinkingText}
                  </p>
                )}
              </div>
            )}

            {(activeTools.length > 0 || completedTools.length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {completedTools.map((item, idx) => (
                  <motion.span
                    key={`done-${item.tool}-${idx}`}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-positive/30 bg-positive-soft px-2.5 py-1 text-[11px] font-medium text-positive"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-positive" />
                    <span>{getToolLabel(item.tool)}</span>
                    {item.evidenceCount > 0 && (
                      <span className="rounded-full bg-positive/15 px-1.5 text-[10px] font-semibold tabular-nums">
                        {item.evidenceCount}
                      </span>
                    )}
                  </motion.span>
                ))}

                {activeTools.map((tool) => (
                  <motion.span
                    key={`active-${tool}`}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="inline-flex items-center gap-2 rounded-full border border-accent-2/30 bg-accent-2-soft px-2.5 py-1 text-[11px] font-semibold text-accent-2"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-2 motion-safe:animate-pulse" aria-hidden="true" />
                    <span>{getToolLabel(tool)}</span>
                  </motion.span>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-0.5" aria-hidden="true">
              <div className="h-2.5 w-[92%] rounded-full bg-border/60 motion-safe:animate-pulse" />
              <div className="h-2.5 w-[76%] rounded-full bg-border/50 motion-safe:animate-pulse [animation-delay:120ms]" />
              <div className="h-2.5 w-[52%] rounded-full bg-border/40 motion-safe:animate-pulse [animation-delay:240ms]" />
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0.92 }}
            animate={{ opacity: 1 }}
            className="rounded-xl border border-border bg-surface p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-accent-2 motion-safe:animate-pulse" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-2">
                  {t("streamingLabel")}
                </span>
              </div>
              {completedTools.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {completedTools.map((item, idx) => (
                    <span
                      key={`live-done-${item.tool}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-2.5 w-2.5 text-emerald-500" />
                      {getToolLabel(item.tool)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <CopilotMarkdown content={streamingText} isStreaming />
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
