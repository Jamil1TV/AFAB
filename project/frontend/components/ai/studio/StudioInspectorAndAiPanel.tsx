"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Brain,
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
  GitFork,
  Loader2,
  Sliders,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type {
  GraphValidationReport,
  NodeTypeDescriptor,
  StudioAiProposal,
  StudioNode,
  StudioNodeTrace,
} from "@/lib/api/decision-studio";
import {
  PORT_TYPE_VISUALS,
  STUDIO_CATEGORY_STYLES,
  resolveStudioNodeTitle,
} from "./studio-theme";

interface StudioInspectorAndAiPanelProps {
  activeRightTab: "inspector" | "ai";
  onChangeRightTab: (tab: "inspector" | "ai") => void;
  onClosePanel: () => void;
  selectedNode?: StudioNode | null;
  descriptor?: NodeTypeDescriptor;
  trace?: StudioNodeTrace;
  validation?: GraphValidationReport | null;
  isArabic: boolean;
  onUpdateNodeParam: (nodeId: string, key: string, value: unknown) => void;
  onUpdateNodeLabel: (nodeId: string, label: string) => void;
  onUpdateNodeNotes: (nodeId: string, notes: string) => void;
  onToggleBypass: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  aiProposal: StudioAiProposal | null;
  aiLoading: boolean;
  onAiCompose: (prompt: string) => void;
  onAiExplainNode: (nodeId?: string, question?: string) => void;
  onAiSuggestPatches: (goal?: string) => void;
  onAiDocumentRun: () => void;
  onApplyAiProposal: (proposal: StudioAiProposal) => void;
  onDiscardAiProposal: () => void;
  onOpenImportWizard: (targetNodeId?: string) => void;
}

type InspectorSubTab = "config" | "ports" | "ai";

export function StudioInspectorAndAiPanel({
  activeRightTab,
  onChangeRightTab,
  onClosePanel,
  selectedNode,
  descriptor,
  trace,
  validation,
  isArabic,
  onUpdateNodeParam,
  onUpdateNodeLabel,
  onUpdateNodeNotes,
  onToggleBypass,
  onDuplicateNode,
  onDeleteNode,
  aiProposal,
  aiLoading,
  onAiCompose,
  onAiExplainNode,
  onAiSuggestPatches,
  onAiDocumentRun,
  onApplyAiProposal,
  onDiscardAiProposal,
  onOpenImportWizard,
}: StudioInspectorAndAiPanelProps) {
  const [inspectorSubTab, setInspectorSubTab] =
    useState<InspectorSubTab>("config");
  const [composePrompt, setComposePrompt] = useState("");
  const [explainQ, setExplainQ] = useState("");

  const effectiveTab: InspectorSubTab =
    activeRightTab === "ai" ? "ai" : inspectorSubTab === "ai" ? "config" : inspectorSubTab;

  const nodeIssues = (validation?.issues || []).filter(
    (i) => selectedNode && i.nodeId === selectedNode.id
  );

  return (
    <aside
      dir={isArabic ? "rtl" : "ltr"}
      aria-label={isArabic ? "فاحص العقدة والمساعد الذكي" : "Inspector & AI Assistant"}
      className="w-[300px] xl:w-[320px] shrink-0 border-s border-border bg-surface flex flex-col h-full overflow-hidden z-30 max-2xl:absolute max-2xl:inset-y-0 max-2xl:end-0 max-2xl:shadow-[var(--elevation-2)]"
    >
      {/* Clean Contextual Header with Close Button */}
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2">
        <div className="min-w-0">
          {effectiveTab === "ai" ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Brain className="h-3.5 w-3.5 text-accent-2" />
              <span>{isArabic ? "مساعد Gemma 4" : "AFAB AI Studio"}</span>
            </div>
          ) : selectedNode && descriptor ? (
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground truncate">
                {resolveStudioNodeTitle(selectedNode, descriptor, isArabic)}
              </div>
              <div className="text-[10px] text-positive font-medium">
                ●{" "}
                {isArabic
                  ? STUDIO_CATEGORY_STYLES[descriptor.category].labelAr
                  : STUDIO_CATEGORY_STYLES[descriptor.category].labelEn}
              </div>
            </div>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">
              {isArabic ? "فاحص النموذج" : "Node Inspector"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClosePanel}
          aria-label={isArabic ? "إغلاق" : "Close inspector"}
          className="afab-icon-btn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Stitch 3-Tab Underline Switcher */}
      <div className="grid grid-cols-3 border-b border-border px-2 pt-1 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => {
            onChangeRightTab("inspector");
            setInspectorSubTab("config");
          }}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition-colors ${
            effectiveTab === "config"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sliders className="h-3 w-3" />
          <span>{isArabic ? "إعداد" : "Configure"}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onChangeRightTab("inspector");
            setInspectorSubTab("ports");
          }}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition-colors ${
            effectiveTab === "ports"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitFork className="h-3 w-3" />
          <span>{isArabic ? "المنافذ" : "Ports & Log"}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onChangeRightTab("ai");
            setInspectorSubTab("ai");
          }}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 transition-colors ${
            effectiveTab === "ai"
              ? "border-accent-2 text-accent-2"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Brain className="h-3 w-3" />
          <span>{isArabic ? "الذكاء" : "AI Advice"}</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {effectiveTab === "config" && (
          selectedNode && descriptor ? (
            <>
              <div className="space-y-2.5">
                <div>
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                    {isArabic ? "اسم العقدة" : "Display Label"}
                  </label>
                  <input
                    type="text"
                    value={selectedNode.label || ""}
                    onChange={(e) =>
                      onUpdateNodeLabel(selectedNode.id, e.target.value)
                    }
                    className="afab-input px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {isArabic ? descriptor.descriptionAr : descriptor.descriptionEn}
                </p>
              </div>

              {nodeIssues.length > 0 && (
                <div className="space-y-1.5">
                  {nodeIssues.map((iss, idx) => (
                    <div
                      key={idx}
                      className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                        iss.severity === "ERROR"
                          ? "border-negative/35 bg-negative-soft text-negative"
                          : "border-warning/35 bg-warning-soft text-warning"
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{isArabic ? iss.messageAr : iss.messageEn}</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedNode.type === "afab.data.imported_document" && (
                <button
                  type="button"
                  onClick={() => onOpenImportWizard(selectedNode.id)}
                  className="w-full py-2 px-3 rounded-lg border border-dashed border-primary/50 bg-primary-soft/30 hover:bg-primary-soft/60 text-xs font-semibold text-primary-text flex items-center justify-center gap-2"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>
                    {isArabic
                      ? "استيراد وتعيين ملف CSV / XLSX / PDF"
                      : "Import CSV / XLSX / PDF Data"}
                  </span>
                </button>
              )}

              <div className="space-y-3 border-t border-gray-200 dark:border-white/[0.07] pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  {isArabic ? "المعاملات المالية" : "Parameters"}
                </div>
                {descriptor.parameters.length === 0 ? (
                  <p className="text-[11px] text-gray-500">
                    {isArabic
                      ? "تُقرأ القيم مباشرة من دفتر حسابات شركتك."
                      : "Reads automatically from your live workspace snapshot."}
                  </p>
                ) : (
                  descriptor.parameters.map((param) => {
                    const rawVal =
                      selectedNode.parameters?.[param.key] ??
                      param.defaultValue ??
                      "";
                    return (
                      <div key={param.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-gray-800 dark:text-slate-200">
                            {isArabic ? param.labelAr : param.labelEn}
                          </label>
                          {param.required && (
                            <span className="text-[10px] text-rose-500 font-bold">
                              *
                            </span>
                          )}
                        </div>
                        {param.dataType === "ENUM" ? (
                          <select
                            value={String(rawVal)}
                            onChange={(e) =>
                              onUpdateNodeParam(
                                selectedNode.id,
                                param.key,
                                e.target.value
                              )
                            }
                            className="afab-select w-full px-2.5 py-1.5 text-xs"
                          >
                            {param.options.map((o) => (
                              <option
                                key={o.value}
                                value={o.value}
                                className="bg-surface-raised text-foreground"
                              >
                                {isArabic ? o.labelAr : o.labelEn}
                              </option>
                            ))}
                          </select>
                        ) : param.dataType === "BOOLEAN" ? (
                          <label className="flex items-center gap-2 text-xs py-1">
                            <input
                              type="checkbox"
                              checked={Boolean(rawVal)}
                              onChange={(e) =>
                                onUpdateNodeParam(
                                  selectedNode.id,
                                  param.key,
                                  e.target.checked
                                )
                              }
                              className="rounded accent-primary"
                            />
                            <span className="text-text-secondary">
                              {isArabic ? "مفعّل" : "Enabled"}
                            </span>
                          </label>
                        ) : param.dataType === "FORMULA" ? (
                          <textarea
                            rows={2}
                            dir="ltr"
                            value={String(rawVal)}
                            onChange={(e) =>
                              onUpdateNodeParam(
                                selectedNode.id,
                                param.key,
                                e.target.value
                              )
                            }
                            className="afab-input px-2.5 py-1.5 text-xs font-mono"
                          />
                        ) : param.dataType === "NUMBER" ||
                          param.dataType === "PERCENTAGE" ||
                          param.dataType === "INTEGER" ? (
                          <input
                            type="number"
                            step={param.dataType === "INTEGER" ? 1 : "any"}
                            min={param.minValue ?? undefined}
                            max={param.maxValue ?? undefined}
                            value={String(rawVal)}
                            onChange={(e) => {
                              const parsed =
                                param.dataType === "INTEGER"
                                  ? parseInt(e.target.value || "0", 10)
                                  : parseFloat(e.target.value || "0");
                              onUpdateNodeParam(
                                selectedNode.id,
                                param.key,
                                Number.isFinite(parsed) ? parsed : 0
                              );
                            }}
                            className="afab-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
                          />
                        ) : (
                          <input
                            type="text"
                            value={String(rawVal)}
                            onChange={(e) =>
                              onUpdateNodeParam(
                                selectedNode.id,
                                param.key,
                                e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.04] px-2.5 py-1.5 text-xs"
                          />
                        )}
                        <p className="text-[10px] text-gray-500 leading-snug">
                          {isArabic ? param.helpAr : param.helpEn}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {descriptor.supportsBypass && (
                <label className="flex items-center justify-between p-2.5 rounded-lg border border-gray-200 dark:border-white/10 text-xs cursor-pointer">
                  <span className="font-medium text-gray-700 dark:text-slate-300">
                    {isArabic ? "تجاوز العقدة مؤقتاً" : "Bypass node during simulation"}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedNode.disabled)}
                    onChange={() => onToggleBypass(selectedNode.id)}
                    className="rounded accent-primary"
                  />
                </label>
              )}

              {/* Quick AI Callout Card inside Inspector */}
              <div className="rounded-lg border border-accent-2/30 bg-accent-2-soft/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent-2">
                  <Brain className="h-3.5 w-3.5" />
                  <span>{isArabic ? "تحليل سريع من Gemma 4" : "AFAB AI Quick Check"}</span>
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => onAiExplainNode(selectedNode.id)}
                  className="w-full py-1.5 px-2.5 rounded-md bg-accent-2-soft hover:bg-accent-2/20 text-accent-2 text-[11px] font-semibold transition-colors"
                >
                  {isArabic
                    ? "اشرح أثر هذه العقدة على السيولة →"
                    : "Explain cashflow impact of this node →"}
                </button>
              </div>
            </>
          ) : (
            <div className="text-center py-12 space-y-2">
              <Sliders className="h-7 w-7 mx-auto text-gray-400" />
              <p className="text-xs text-gray-500 leading-relaxed">
                {isArabic
                  ? "اضغط على أي عقدة في اللوحة لتعديل معاملاتها."
                  : "Click any node on the canvas to configure parameters."}
              </p>
            </div>
          )
        )}

        {effectiveTab === "ports" && (
          selectedNode && descriptor ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  {isArabic ? "منافذ الإدخال والإخراج" : "Typed Ports"}
                </div>
                {[...descriptor.inputs, ...descriptor.outputs].map((p) => {
                  const pv = PORT_TYPE_VISUALS[p.portType];
                  return (
                    <div
                      key={`${p.direction}-${p.id}`}
                      className="flex items-center justify-between text-[11px] py-1.5 px-2.5 rounded-lg bg-gray-50 dark:bg-white/[0.04]"
                    >
                      <span className="truncate text-gray-700 dark:text-slate-300">
                        <strong className="font-mono text-[10px]">
                          {p.direction === "INPUT" ? "IN" : "OUT"}
                        </strong>{" "}
                        · {isArabic ? p.labelAr : p.labelEn}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] ${pv.badgeClass}`}
                      >
                        {pv.shapeChar} {p.portType}
                      </span>
                    </div>
                  );
                })}
              </div>

              {trace && (
                <div className="rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{isArabic ? "سجل التنفيذ" : "Execution Trace"}</span>
                    <span className="font-mono text-[10px] text-emerald-500">
                      {trace.status} · {trace.durationMs}ms
                    </span>
                  </div>
                  {trace.formulaDescription && (
                    <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-snug">
                      {trace.formulaDescription}
                    </p>
                  )}
                  {trace.warnings?.length > 0 && (
                    <ul className="text-[10px] text-amber-500 list-disc ps-4">
                      {trace.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block mb-1">
                  {isArabic ? "ملاحظات المراجعة" : "Annotation"}
                </label>
                <textarea
                  rows={2}
                  value={selectedNode.ui?.notes || ""}
                  onChange={(e) =>
                    onUpdateNodeNotes(selectedNode.id, e.target.value)
                  }
                  placeholder={isArabic ? "أضف ملاحظة..." : "Add audit comment..."}
                  className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.04] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-500 py-8 text-center">
              {isArabic ? "اختر عقدة لعرض منافذها." : "Select a node to inspect ports."}
            </p>
          )
        )}

        {effectiveTab === "ai" && (
          <div className="space-y-3.5">
            <div className="rounded-lg border border-accent-2/30 bg-accent-2-soft/30 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Brain className="h-3.5 w-3.5 text-accent-2" />
                <span>
                  {isArabic ? "بناء تدفق من وصف نصي" : "Describe → Draft Flow"}
                </span>
              </div>
              <textarea
                rows={3}
                value={composePrompt}
                onChange={(e) => setComposePrompt(e.target.value)}
                placeholder={
                  isArabic
                    ? "مثال: نموذج 12 شهراً لتوظيف مهندسين وزيادة التسويق 15%..."
                    : "e.g., 12-month expansion hiring 2 devs with 15% marketing boost..."
                }
                className="afab-input px-2.5 py-2 text-xs"
              />
              <button
                type="button"
                disabled={aiLoading || !composePrompt.trim()}
                onClick={() => onAiCompose(composePrompt)}
                className="afab-btn-primary w-full py-1.5 px-3 text-xs"
              >
                {aiLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{isArabic ? "بناء المسودة" : "Generate Draft"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => onAiSuggestPatches()}
                className="p-2.5 rounded-lg border border-border hover:border-accent-2/50 text-start text-xs font-semibold flex items-center justify-between transition-colors"
              >
                <span>
                  {isArabic
                    ? "تشخيص النموذج واقتراح تعديلات"
                    : "Diagnose & Suggest Patches"}
                </span>
                <Wand2 className="h-3.5 w-3.5 text-accent-2" />
              </button>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={explainQ}
                  onChange={(e) => setExplainQ(e.target.value)}
                  placeholder={
                    selectedNode
                      ? isArabic
                        ? `اسأل عن ${selectedNode.label}...`
                        : `Ask about ${selectedNode.label}...`
                      : isArabic
                      ? "اسأل عن النتائج..."
                      : "Ask how results were computed..."
                  }
                  className="flex-1 afab-input px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => onAiExplainNode(selectedNode?.id, explainQ)}
                  className="afab-btn-secondary px-2.5 py-1.5 text-xs"
                >
                  {isArabic ? "اشرح" : "Ask"}
                </button>
              </div>

              <button
                type="button"
                disabled={aiLoading}
                onClick={onAiDocumentRun}
                className="p-2.5 rounded-lg border border-border hover:border-accent-2/50 text-start text-xs font-semibold flex items-center justify-between transition-colors"
              >
                <span>
                  {isArabic
                    ? "توثيق التقرير التنفيذي"
                    : "Document Run Brief"}
                </span>
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>

            {aiProposal && (
              <div className="rounded-lg border border-accent-2/35 bg-surface-raised p-3 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold text-accent-2">
                    {aiProposal.intent}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle text-muted-foreground font-mono">
                    {aiProposal.aiModel || "fallback"}
                  </span>
                </div>
                <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">
                  {aiProposal.summary}
                </p>

                {aiProposal.warnings?.length > 0 && (
                  <div className="rounded-lg border border-warning/30 bg-warning-soft p-2 space-y-1 text-[10.5px] text-warning">
                    {aiProposal.warnings.slice(0, 4).map((w, wi) => (
                      <div key={wi}>• {w}</div>
                    ))}
                  </div>
                )}

                {aiProposal.patches?.length > 0 && (
                  <div className="space-y-1.5">
                    {aiProposal.patches.map((patch, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg border border-border bg-surface-subtle space-y-1 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-1.5 font-semibold text-foreground">
                          <span className="truncate">
                            {patch.op === "ADD_NODE"
                              ? `+ ${patch.nodeToAdd?.label || patch.targetNodeType}`
                              : patch.op === "ADD_EDGE" && patch.edgeToAdd
                              ? `${patch.edgeToAdd.sourceNodeId}.${patch.edgeToAdd.sourcePortId} → ${patch.edgeToAdd.targetNodeId}.${patch.edgeToAdd.targetPortId}`
                              : patch.op === "REMOVE_EDGE"
                              ? `✂ ${patch.targetNodeId} (${patch.parameterKey || ""})`
                              : `${patch.targetNodeId} · ${patch.parameterKey || patch.op}`}
                          </span>
                          <span className="text-[9px] px-1 py-0.5 rounded bg-accent-2-soft text-accent-2 font-mono shrink-0">
                            {patch.op}
                          </span>
                        </div>
                        {patch.op === "UPDATE_PARAM" && (
                          <div className="flex items-center gap-2 font-mono text-[10px]">
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 line-through">
                              {String(patch.beforeValue)}
                            </span>
                            <span>→</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-bold">
                              {String(patch.afterValue)}
                            </span>
                          </div>
                        )}
                        {(patch.reasonEn || patch.reasonAr) && (
                          <p className="text-[10.5px] text-gray-600 dark:text-slate-300 leading-snug">
                            {isArabic ? patch.reasonAr : patch.reasonEn}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {(aiProposal.graphDraft || aiProposal.patches?.length > 0) && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(
                        aiProposal.graphDraft && !aiProposal.draftValid
                      )}
                      onClick={() => onApplyAiProposal(aiProposal)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-1"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isArabic ? "اعتماد" : "Approve & Apply"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDiscardAiProposal}
                      className="py-1.5 px-3 rounded-lg border border-gray-200 dark:border-white/10 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-white/10"
                    >
                      {isArabic ? "تجاهل" : "Discard"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pinned Bottom Quick Actions Strip (when node selected) */}
      {selectedNode && effectiveTab !== "ai" && (
        <div className="shrink-0 p-2.5 border-t border-gray-200 dark:border-white/[0.08] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDuplicateNode(selectedNode.id)}
            className="flex-1 py-1.5 px-3 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/[0.06] text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{isArabic ? "تكرار العقدة" : "Duplicate Node"}</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(selectedNode.id)}
            title={isArabic ? "حذف" : "Delete node"}
            className="p-2 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </aside>
  );
}
