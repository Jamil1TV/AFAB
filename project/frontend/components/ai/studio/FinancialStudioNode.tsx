"use client";

import React, { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Copy,
  Database,
  EyeOff,
  FileSpreadsheet,
  FunctionSquare,
  GitBranch,
  Loader2,
  PlayCircle,
  Power,
  Sliders,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  NodeTypeDescriptor,
  StudioNode,
  StudioNodeTrace,
} from "@/lib/api/decision-studio";
import {
  PORT_TYPE_VISUALS,
  STUDIO_CATEGORY_STYLES,
  resolveStudioNodeTitle,
} from "./studio-theme";

export interface FinancialNodeRenderData extends Record<string, unknown> {
  studioNode: StudioNode;
  descriptor?: NodeTypeDescriptor;
  trace?: StudioNodeTrace;
  status: "idle" | "running" | "succeeded" | "warning" | "failed" | "skipped";
  isArabic: boolean;
  isGhost?: boolean;
  variantOverrideCount?: number;
  onDuplicateNode?: (nodeId: string) => void;
  onToggleBypass?: (nodeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onAskAiExplain?: (nodeId: string) => void;
}

function getCategoryIcon(category?: string) {
  switch (category) {
    case "DATA_SOURCE":
      return Database;
    case "ASSUMPTION":
      return Sliders;
    case "FORMULA":
      return FunctionSquare;
    case "CALCULATION":
      return GitBranch;
    case "SIMULATION":
      return PlayCircle;
    case "AI":
      return Brain;
    default:
      return FileSpreadsheet;
  }
}

function getCategoryShortTag(category?: string, isArabic?: boolean) {
  switch (category) {
    case "DATA_SOURCE":
      return isArabic ? "مصدر" : "Source";
    case "ASSUMPTION":
      return isArabic ? "افتراض" : "Event";
    case "FORMULA":
      return isArabic ? "صيغة" : "Logic";
    case "CALCULATION":
      return isArabic ? "محرك" : "Engine";
    case "SIMULATION":
      return isArabic ? "محاكاة" : "Sim";
    case "AI":
      return "Gemma";
    default:
      return isArabic ? "مخرج" : "Output";
  }
}

function formatTracePreview(
  trace: StudioNodeTrace | undefined,
  isArabic: boolean
): { key: string; value: string } | null {
  if (!trace?.outputsSummary) return null;
  for (const [, val] of Object.entries(trace.outputsSummary)) {
    if (val && typeof val === "object") {
      const obj = val as Record<string, unknown>;
      if (obj.verdict && obj.endingScenario !== undefined) {
        const vStr = String(obj.verdict);
        const localizedVerdict = isArabic
          ? vStr === "DEFICIT_RISK"
            ? "خطر عجز"
            : vStr === "TIGHT"
            ? "سيولة ضيقة"
            : vStr === "AFFORDABLE"
            ? "مستقر"
            : vStr
          : vStr;
        return {
          key: localizedVerdict,
          value: `${Number(obj.endingScenario).toLocaleString()} ${obj.currency || ""}`,
        };
      }
      if (obj.amount !== undefined && obj.currency) {
        return {
          key: isArabic ? "المبلغ" : "Amount",
          value: `${Number(obj.amount).toLocaleString()} ${obj.currency}`,
        };
      }
      if (obj.rate !== undefined && obj.pair) {
        return { key: String(obj.pair), value: `@ ${obj.rate}` };
      }
      if (obj.totalSum !== undefined && obj.currency) {
        return {
          key: isArabic ? "الإجمالي" : "Total",
          value: `${Number(obj.totalSum).toLocaleString()} ${obj.currency}`,
        };
      }
    }
  }
  return trace.status === "SUCCEEDED"
    ? { key: isArabic ? "منفّذ" : "Executed", value: `${trace.durationMs}ms` }
    : null;
}

export const FinancialStudioNode = memo(function FinancialStudioNode({
  data,
  selected,
}: NodeProps) {
  const {
    studioNode,
    descriptor,
    trace,
    status,
    isArabic,
    isGhost,
    variantOverrideCount,
    onDuplicateNode,
    onToggleBypass,
    onDeleteNode,
    onAskAiExplain,
  } = data as FinancialNodeRenderData;

  const cat = descriptor?.category ?? "CALCULATION";
  const style = STUDIO_CATEGORY_STYLES[cat];
  const CatIcon = getCategoryIcon(cat);
  const defaultTitle =
    (isArabic ? descriptor?.titleAr : descriptor?.titleEn) || studioNode.type;
  const title = resolveStudioNodeTitle(studioNode, descriptor, isArabic);
  const hasCustomTitle = title !== defaultTitle.trim();
  const metricPreview = formatTracePreview(trace, isArabic);

  const ringClass = isGhost
    ? "border-primary border-dashed ring-2 ring-primary/30 bg-primary-soft/30 opacity-90"
    : selected
    ? "border-primary ring-2 ring-primary/35"
    : status === "failed"
    ? "border-negative/80 ring-1 ring-negative/25"
    : status === "warning"
    ? "border-warning/75 ring-1 ring-warning/25"
    : status === "running"
    ? "border-primary ring-2 ring-primary/35 motion-safe:animate-pulse"
    : status === "succeeded"
    ? "border-positive/50"
    : "border-border hover:border-border-strong";

  const inputs = descriptor?.inputs || [];
  const outputs = descriptor?.outputs || [];
  const collapsed = Boolean(studioNode.ui?.collapsed);

  return (
    <div
      className={`group relative w-[282px] sm:w-[292px] rounded-xl border bg-surface shadow-sm transition-colors ${ringClass} ${
        studioNode.disabled ? "opacity-55 border-dashed" : ""
      }`}
    >
      {/* Ghost AI Preview Strip */}
      {isGhost && (
        <div className="absolute -top-6 start-2 px-2 py-0.5 rounded-md bg-primary text-primary-foreground text-[9.5px] font-semibold tracking-wide shadow-sm z-30 flex items-center gap-1">
          <Brain className="h-2.5 w-2.5" />
          <span>{isArabic ? "معاينة الربط التلقائي" : "AI WIRE PREVIEW"}</span>
        </div>
      )}

      {/* Quick Floating Hover Action Strip */}
      {!isGhost && (
        <div className="nodrag nopan opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 absolute -top-9 end-2 px-1.5 py-0.5 rounded-lg bg-surface-raised border border-border shadow-[var(--elevation-2)] z-30">
        {onAskAiExplain && (
          <button
            type="button"
            title={isArabic ? "اشرح بالذكاء الاصطناعي" : "Explain with AI"}
            onClick={(e) => {
              e.stopPropagation();
              onAskAiExplain(studioNode.id);
            }}
            className="p-1 rounded hover:bg-accent-2-soft text-accent-2"
          >
            <Brain className="h-3.5 w-3.5" />
          </button>
        )}
        {onDuplicateNode && (
          <button
            type="button"
            title={isArabic ? "تكرار" : "Duplicate"}
            onClick={(e) => {
              e.stopPropagation();
              onDuplicateNode(studioNode.id);
            }}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-300"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        )}
        {descriptor?.supportsBypass && onToggleBypass && (
          <button
            type="button"
            title={isArabic ? "تعطيل / تفعيل" : "Toggle bypass"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleBypass(studioNode.id);
            }}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-300"
          >
            <Power className="h-3.5 w-3.5" />
          </button>
        )}
        {onDeleteNode && (
          <button
            type="button"
            title={isArabic ? "حذف" : "Delete"}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNode(studioNode.id);
            }}
            className="p-1 rounded hover:bg-rose-500/15 text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
        </div>
      )}

      {/* Top Accent & Clean 2-Tier Header Clipped Flush to Radius */}
      <div className="rounded-t-[15px] overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: style.accentHex }}
        />
        <div
          dir={isArabic ? "rtl" : "ltr"}
          className="px-3.5 pt-2.5 pb-2.5 border-b border-gray-100 dark:border-white/[0.06] space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 ${style.badgeBg} ${style.badgeText}`}
              >
                <CatIcon className="h-3 w-3" />
              </div>
              <span
                className={`px-1.5 py-[1px] rounded text-[9.5px] font-bold uppercase tracking-wider ${style.badgeBg} ${style.badgeText}`}
              >
                {getCategoryShortTag(cat, isArabic)}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {Boolean(variantOverrideCount && variantOverrideCount > 0) && (
                <span
                  title={isArabic ? "تعديلات فرع What-If النشط" : "Active variant parameter override(s)"}
                  className="text-[9px] px-1.5 py-[1px] rounded bg-primary-soft text-primary-text border border-primary/30 font-semibold tabular-nums"
                >
                  {isArabic ? `Δ ${variantOverrideCount}` : `Δ ${variantOverrideCount}`}
                </span>
              )}
              {studioNode.disabled && (
                <span className="text-[9px] px-1.5 py-[1px] rounded bg-surface-subtle text-muted-foreground font-medium">
                  {isArabic ? "معطّل" : "Bypass"}
                </span>
              )}
              {status === "running" && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-text" />
              )}
              {status === "succeeded" && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
              {status === "warning" && (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              )}
              {status === "failed" && (
                <XCircle className="h-3.5 w-3.5 text-rose-500" />
              )}
              {status === "skipped" && (
                <EyeOff className="h-3.5 w-3.5 text-gray-400" />
              )}
            </div>
          </div>

          <div className="min-w-0">
            <div
              title={title}
              className="text-[13px] font-bold leading-snug tracking-tight text-gray-900 dark:text-slate-100 truncate"
            >
              {title}
            </div>
            {hasCustomTitle && (
              <div className="text-[10px] text-gray-500 dark:text-slate-400 truncate mt-0.5">
                {defaultTitle}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim Clean Ports Grid */}
      {!collapsed && (inputs.length > 0 || outputs.length > 0 || metricPreview) && (
        <div className="px-3.5 py-2.5 space-y-2 text-[11px]">
          {inputs.length > 0 && (
            <div className="space-y-1.5">
              {inputs.map((inp) => {
                const pv = PORT_TYPE_VISUALS[inp.portType];
                return (
                  <div
                    key={inp.id}
                    className="relative flex items-center justify-between gap-2 pl-1 min-h-[20px]"
                  >
                    <Handle
                      id={inp.id}
                      type="target"
                      position={Position.Left}
                      style={{
                        background: pv.colorHex,
                        width: 11,
                        height: 11,
                        border: "2px solid var(--surface)",
                        left: -20,
                      }}
                      title={`${isArabic ? inp.labelAr : inp.labelEn} (${inp.portType})`}
                    />
                    <span
                      dir={isArabic ? "rtl" : "ltr"}
                      className="text-gray-700 dark:text-slate-300 truncate flex-1 text-[11px]"
                    >
                      {isArabic ? inp.labelAr : inp.labelEn}
                      {inp.required && (
                        <span className="text-rose-500 ms-0.5">*</span>
                      )}
                    </span>
                    <span
                      className="px-1.5 py-[1px] rounded bg-gray-100 dark:bg-white/[0.06] text-[9px] font-mono font-medium text-gray-500 dark:text-slate-400 shrink-0"
                      title={inp.portType}
                    >
                      {pv.shortTag}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {inputs.length > 0 && outputs.length > 0 && (
            <div className="border-t border-gray-100 dark:border-white/[0.06]" />
          )}

          {outputs.length > 0 && (
            <div className="space-y-1.5">
              {outputs.map((outp) => {
                const pv = PORT_TYPE_VISUALS[outp.portType];
                return (
                  <div
                    key={outp.id}
                    className="relative flex items-center justify-between gap-2 pr-1 min-h-[20px]"
                  >
                    <span
                      className="px-1.5 py-[1px] rounded bg-gray-100 dark:bg-white/[0.06] text-[9px] font-mono font-medium text-gray-500 dark:text-slate-400 shrink-0"
                      title={outp.portType}
                    >
                      {pv.shortTag}
                    </span>
                    <span
                      dir={isArabic ? "rtl" : "ltr"}
                      className="text-gray-700 dark:text-slate-300 truncate flex-1 text-right text-[11px]"
                    >
                      {isArabic ? outp.labelAr : outp.labelEn}
                    </span>
                    <Handle
                      id={outp.id}
                      type="source"
                      position={Position.Right}
                      style={{
                        background: pv.colorHex,
                        width: 11,
                        height: 11,
                        border: "2px solid var(--surface)",
                        right: -20,
                      }}
                      title={`${isArabic ? outp.labelAr : outp.labelEn} (${outp.portType})`}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Tabular Post-Run Metric Strip */}
          {metricPreview && (
            <div
              dir={isArabic ? "rtl" : "ltr"}
              className="mt-1 px-2.5 py-1.5 rounded-lg bg-gray-100/90 dark:bg-white/[0.04] border border-gray-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[10.5px]"
            >
              <span className="text-gray-500 dark:text-slate-400 truncate">
                {metricPreview.key}
              </span>
              <span className="font-mono font-semibold text-primary-text tabular-nums shrink-0">
                {metricPreview.value}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
