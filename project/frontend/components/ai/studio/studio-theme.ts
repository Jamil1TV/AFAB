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
    border: "border-positive/35",
    badgeBg: "bg-positive-soft",
    badgeText: "text-positive",
    accentHex: "var(--positive)",
  },
  ASSUMPTION: {
    labelEn: "User Assumption",
    labelAr: "افتراض مستخدم",
    border: "border-accent-2/35",
    badgeBg: "bg-accent-2-soft",
    badgeText: "text-accent-2",
    accentHex: "var(--secondary-accent)",
  },
  FORMULA: {
    labelEn: "Formula & Transform",
    labelAr: "معادلة وتحويل",
    border: "border-chart-2/35",
    badgeBg: "bg-accent-2-soft",
    badgeText: "text-accent-2",
    accentHex: "var(--chart-2)",
  },
  CALCULATION: {
    labelEn: "Finance Calculation",
    labelAr: "حساب مالي",
    border: "border-primary/35",
    badgeBg: "bg-primary-soft",
    badgeText: "text-primary-text",
    accentHex: "var(--primary)",
  },
  SIMULATION: {
    labelEn: "Simulation & Risk",
    labelAr: "محاكاة ومخاطر",
    border: "border-warning/35",
    badgeBg: "bg-warning-soft",
    badgeText: "text-warning",
    accentHex: "var(--warning)",
  },
  AI: {
    labelEn: "AI Assistant",
    labelAr: "تحليل ذكي",
    border: "border-accent-2/40",
    badgeBg: "bg-accent-2-soft",
    badgeText: "text-accent-2",
    accentHex: "var(--secondary-accent)",
  },
  OUTPUT: {
    labelEn: "Report & Output",
    labelAr: "مخرج وتقرير",
    border: "border-premium/40",
    badgeBg: "bg-premium-soft",
    badgeText: "text-premium",
    accentHex: "var(--premium)",
  },
};

export interface PortVisualMeta {
  colorHex: string;
  badgeClass: string;
  shapeChar: string;
  shortTag: string;
}

export const PORT_TYPE_VISUALS: Record<FinancialPortType, PortVisualMeta> = {
  MONEY: { colorHex: "var(--positive)", badgeClass: "bg-positive-soft text-positive", shapeChar: "◆", shortTag: "$" },
  MONEY_SERIES: { colorHex: "var(--primary)", badgeClass: "bg-primary-soft text-primary-text", shapeChar: "▥", shortTag: "$~" },
  NUMBER: { colorHex: "var(--chart-2)", badgeClass: "bg-accent-2-soft text-accent-2", shapeChar: "●", shortTag: "#" },
  NUMBER_SERIES: { colorHex: "var(--secondary-accent)", badgeClass: "bg-accent-2-soft text-accent-2", shapeChar: "▥", shortTag: "#~" },
  PERCENTAGE: { colorHex: "var(--warning)", badgeClass: "bg-warning-soft text-warning", shapeChar: "●", shortTag: "%" },
  INTEGER: { colorHex: "var(--chart-2)", badgeClass: "bg-accent-2-soft text-accent-2", shapeChar: "●", shortTag: "N" },
  BOOLEAN: { colorHex: "var(--muted-foreground)", badgeClass: "bg-surface-subtle text-text-secondary", shapeChar: "■", shortTag: "T/F" },
  DATE: { colorHex: "var(--primary)", badgeClass: "bg-primary-soft text-primary-text", shapeChar: "■", shortTag: "D" },
  DURATION: { colorHex: "var(--chart-4)", badgeClass: "bg-surface-subtle text-text-secondary", shapeChar: "■", shortTag: "M" },
  TEXT: { colorHex: "var(--muted-foreground)", badgeClass: "bg-surface-subtle text-text-secondary", shapeChar: "■", shortTag: "Txt" },
  CURRENCY_CODE: { colorHex: "var(--chart-2)", badgeClass: "bg-accent-2-soft text-accent-2", shapeChar: "■", shortTag: "CCY" },
  DATA_TABLE: { colorHex: "var(--primary)", badgeClass: "bg-primary-soft text-primary-text", shapeChar: "▦", shortTag: "Tbl" },
  CUSTOMER_SET: { colorHex: "var(--premium)", badgeClass: "bg-premium-soft text-premium", shapeChar: "■", shortTag: "Cust" },
  INVOICE_SET: { colorHex: "var(--warning)", badgeClass: "bg-warning-soft text-warning", shapeChar: "■", shortTag: "AR" },
  FX_RATE: { colorHex: "var(--premium)", badgeClass: "bg-premium-soft text-premium", shapeChar: "◆", shortTag: "FX" },
  SCENARIO_RESULT: { colorHex: "var(--secondary-accent)", badgeClass: "bg-accent-2-soft text-accent-2", shapeChar: "★", shortTag: "Sim" },
  DOCUMENT_CONTEXT: { colorHex: "var(--negative)", badgeClass: "bg-negative-soft text-negative", shapeChar: "■", shortTag: "Doc" },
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
