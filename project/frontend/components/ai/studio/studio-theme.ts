import type {
  FinancialPortType,
  GraphValidationReport,
  NodeTypeDescriptor,
  StudioEdge,
  StudioGraphDocument,
  StudioNode,
  StudioNodeCategory,
} from "@/lib/api/decision-studio";

export interface CategoryVisualStyle {
  labelEn: string;
  labelAr: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  accentHex: string;
}

export const STUDIO_CATEGORY_STYLES: Record<StudioNodeCategory, CategoryVisualStyle> = {
  DATA_SOURCE: {
    labelEn: "Live Ledger Source",
    labelAr: "مصدر بيانات حي",
    border: "border-emerald-500/40",
    badgeBg: "bg-emerald-500/15",
    badgeText: "text-emerald-600 dark:text-emerald-400",
    accentHex: "#10b981",
  },
  ASSUMPTION: {
    labelEn: "User Assumption",
    labelAr: "افتراض مستخدم",
    border: "border-amber-500/45",
    badgeBg: "bg-amber-500/15",
    badgeText: "text-amber-600 dark:text-amber-400",
    accentHex: "#f59e0b",
  },
  FORMULA: {
    labelEn: "Formula & Transform",
    labelAr: "معادلة وتحويل",
    border: "border-sky-500/45",
    badgeBg: "bg-sky-500/15",
    badgeText: "text-sky-600 dark:text-sky-400",
    accentHex: "#0ea5e9",
  },
  CALCULATION: {
    labelEn: "Finance Calculation",
    labelAr: "حساب مالي",
    border: "border-indigo-500/45",
    badgeBg: "bg-indigo-500/15",
    badgeText: "text-indigo-600 dark:text-indigo-400",
    accentHex: "#6366f1",
  },
  SIMULATION: {
    labelEn: "Simulation & Risk",
    labelAr: "محاكاة ومخاطر",
    border: "border-violet-500/45",
    badgeBg: "bg-violet-500/15",
    badgeText: "text-violet-600 dark:text-violet-400",
    accentHex: "#8b5cf6",
  },
  AI: {
    labelEn: "AI Assistant",
    labelAr: "تحليل ذكي",
    border: "border-fuchsia-500/45",
    badgeBg: "bg-fuchsia-500/15",
    badgeText: "text-fuchsia-600 dark:text-fuchsia-400",
    accentHex: "#d946ef",
  },
  OUTPUT: {
    labelEn: "Report & Output",
    labelAr: "مخرج وتقرير",
    border: "border-teal-500/45",
    badgeBg: "bg-teal-500/15",
    badgeText: "text-teal-600 dark:text-teal-400",
    accentHex: "#14b8a6",
  },
};

export interface PortVisualMeta {
  colorHex: string;
  badgeClass: string;
  shapeChar: string;
  shortTag: string;
}

export const PORT_TYPE_VISUALS: Record<FinancialPortType, PortVisualMeta> = {
  MONEY: { colorHex: "#10b981", badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", shapeChar: "◆", shortTag: "$" },
  MONEY_SERIES: { colorHex: "#059669", badgeClass: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300", shapeChar: "▥", shortTag: "$~" },
  NUMBER: { colorHex: "#0ea5e9", badgeClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400", shapeChar: "●", shortTag: "#" },
  NUMBER_SERIES: { colorHex: "#0284c7", badgeClass: "bg-sky-600/15 text-sky-700 dark:text-sky-300", shapeChar: "▥", shortTag: "#~" },
  PERCENTAGE: { colorHex: "#f59e0b", badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400", shapeChar: "●", shortTag: "%" },
  INTEGER: { colorHex: "#06b6d4", badgeClass: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400", shapeChar: "●", shortTag: "N" },
  BOOLEAN: { colorHex: "#64748b", badgeClass: "bg-slate-500/15 text-slate-600 dark:text-slate-300", shapeChar: "■", shortTag: "T/F" },
  DATE: { colorHex: "#6366f1", badgeClass: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400", shapeChar: "■", shortTag: "D" },
  DURATION: { colorHex: "#8b5cf6", badgeClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400", shapeChar: "■", shortTag: "M" },
  TEXT: { colorHex: "#71717a", badgeClass: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300", shapeChar: "■", shortTag: "Txt" },
  CURRENCY_CODE: { colorHex: "#14b8a6", badgeClass: "bg-teal-500/15 text-teal-600 dark:text-teal-400", shapeChar: "■", shortTag: "CCY" },
  DATA_TABLE: { colorHex: "#4f46e5", badgeClass: "bg-indigo-600/15 text-indigo-600 dark:text-indigo-400", shapeChar: "▦", shortTag: "Tbl" },
  CUSTOMER_SET: { colorHex: "#9333ea", badgeClass: "bg-purple-500/15 text-purple-600 dark:text-purple-400", shapeChar: "■", shortTag: "Cust" },
  INVOICE_SET: { colorHex: "#ea580c", badgeClass: "bg-orange-500/15 text-orange-600 dark:text-orange-400", shapeChar: "■", shortTag: "AR" },
  FX_RATE: { colorHex: "#eab308", badgeClass: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-300", shapeChar: "◆", shortTag: "FX" },
  SCENARIO_RESULT: { colorHex: "#7c3aed", badgeClass: "bg-violet-600/20 text-violet-700 dark:text-violet-300", shapeChar: "★", shortTag: "Sim" },
  DOCUMENT_CONTEXT: { colorHex: "#e11d48", badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400", shapeChar: "■", shortTag: "Doc" },
};

const WIDENING_MAP: Partial<Record<FinancialPortType, FinancialPortType[]>> = {
  INTEGER: ["NUMBER", "DURATION"],
  PERCENTAGE: ["NUMBER"],
};

export function arePortsClientCompatible(
  sourceType: FinancialPortType,
  targetPrimaryType: FinancialPortType,
  targetAccepted?: FinancialPortType[]
): boolean {
  const candidates = [targetPrimaryType, ...(targetAccepted || [])];
  for (const dst of candidates) {
    if (sourceType === dst) return true;
    if (WIDENING_MAP[sourceType]?.includes(dst)) return true;
  }
  return false;
}

export function wouldEdgeCreateCycle(
  edges: StudioEdge[],
  sourceNodeId: string,
  targetNodeId: string
): boolean {
  if (sourceNodeId === targetNodeId) return true;
  const visited = new Set<string>();
  const stack = [targetNodeId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === sourceNodeId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const e of edges) {
      if (e.sourceNodeId === cur) {
        stack.push(e.targetNodeId);
      }
    }
  }
  return false;
}

export function computeNodeStatusesFromReport(
  doc: StudioGraphDocument,
  validation?: GraphValidationReport | null,
  nodeStates?: Record<string, string>
): Record<string, "idle" | "running" | "succeeded" | "warning" | "failed" | "skipped"> {
  const map: Record<string, "idle" | "running" | "succeeded" | "warning" | "failed" | "skipped"> = {};
  for (const n of doc.nodes || []) {
    if (n.disabled) {
      map[n.id] = "skipped";
      continue;
    }
    const execState = nodeStates?.[n.id];
    if (execState === "FAILED") map[n.id] = "failed";
    else if (execState === "WARNING") map[n.id] = "warning";
    else if (execState === "SUCCEEDED") map[n.id] = "succeeded";
    else if (execState === "SKIPPED") map[n.id] = "skipped";
    else if (execState === "RUNNING") map[n.id] = "running";
    else map[n.id] = "idle";
  }
  if (validation?.issues) {
    for (const issue of validation.issues) {
      if (!issue.nodeId) continue;
      if (issue.severity === "ERROR") map[issue.nodeId] = "failed";
      else if (map[issue.nodeId] === "idle") map[issue.nodeId] = "warning";
    }
  }
  return map;
}

export function remapCopiedSelection(
  selectedNodes: StudioNode[],
  allEdges: StudioEdge[]
): { nodes: StudioNode[]; edges: StudioEdge[] } {
  const idMap = new Map<string, string>();
  const suffix = Math.random().toString(36).slice(2, 6);
  const clonedNodes: StudioNode[] = selectedNodes.map((n, idx) => {
    const newId = `${n.id}_cp_${suffix}_${idx}`;
    idMap.set(n.id, newId);
    return {
      ...n,
      id: newId,
      label: `${n.label} (Copy)`,
      position: { x: n.position.x + 48, y: n.position.y + 48 },
      parameters: { ...(n.parameters || {}) },
    };
  });
  const clonedEdges: StudioEdge[] = allEdges
    .filter((e) => idMap.has(e.sourceNodeId) && idMap.has(e.targetNodeId))
    .map((e, idx) => ({
      ...e,
      id: `${e.id}_cp_${suffix}_${idx}`,
      sourceNodeId: idMap.get(e.sourceNodeId)!,
      targetNodeId: idMap.get(e.targetNodeId)!,
    }));
  return { nodes: clonedNodes, edges: clonedEdges };
}

export function resolveStudioNodeTitle(
  studioNode: StudioNode | undefined,
  descriptor: NodeTypeDescriptor | undefined,
  isArabic: boolean
): string {
  const fallback =
    (isArabic ? descriptor?.titleAr : descriptor?.titleEn) ||
    studioNode?.type ||
    "";
  const raw = studioNode?.label?.trim();
  if (!raw) return fallback;
  if (
    descriptor &&
    (raw === descriptor.titleEn.trim() || raw === descriptor.titleAr.trim())
  ) {
    return fallback;
  }
  return raw;
}
