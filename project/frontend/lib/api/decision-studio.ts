import {
  fetchClient,
  fetchRawClient,
  invalidateApiCache,
} from "./client";
import type {
  AiEvidenceItem,
  MonthlyProjectionRow,
  SensitivityDriver,
} from "./ai";

export const STUDIO_SCHEMA_VERSION = 1;

export type FinancialPortType =
  | "MONEY"
  | "NUMBER"
  | "PERCENTAGE"
  | "INTEGER"
  | "BOOLEAN"
  | "DATE"
  | "DURATION"
  | "TEXT"
  | "CURRENCY_CODE"
  | "MONEY_SERIES"
  | "NUMBER_SERIES"
  | "DATA_TABLE"
  | "CUSTOMER_SET"
  | "INVOICE_SET"
  | "FX_RATE"
  | "SCENARIO_RESULT"
  | "DOCUMENT_CONTEXT";

export interface TimeHorizonSpec {
  unit: "MONTH";
  count: number;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface NodeSize {
  width: number;
  height: number;
}

export interface NodeUiMeta {
  collapsed?: boolean;
  color?: string;
  notes?: string;
}

export interface StudioNode {
  id: string;
  type: string;
  typeVersion: number;
  label: string;
  position: NodePosition;
  parameters: Record<string, unknown>;
  disabled?: boolean;
  groupId?: string | null;
  ui?: NodeUiMeta | null;
}

export interface StudioEdge {
  id: string;
  sourceNodeId: string;
  sourcePortId: string;
  targetNodeId: string;
  targetPortId: string;
  label?: string | null;
}

export interface StudioGroup {
  id: string;
  title: string;
  color: string;
  position: NodePosition;
  size: NodeSize;
}

export interface StudioAnnotation {
  id: string;
  text: string;
  position: NodePosition;
  color: string;
}

export interface StudioVariant {
  id: string;
  name: string;
  kind: "BASE" | "CONSERVATIVE" | "OPTIMISTIC" | "CUSTOM" | string;
  description?: string;
  nodeParameterOverrides: Record<string, Record<string, unknown>>;
}

export interface GraphMetadata {
  createdFrom?: string;
  templateKey?: string | null;
  description?: string;
  legacyScenarioId?: string | null;
}

export interface StudioGraphDocument {
  schemaVersion: number;
  studioId?: string | null;
  name: string;
  baseCurrency: string;
  timeHorizon: TimeHorizonSpec;
  nodes: StudioNode[];
  edges: StudioEdge[];
  groups?: StudioGroup[];
  annotations?: StudioAnnotation[];
  variants?: StudioVariant[];
  metadata?: GraphMetadata;
}

export interface NodePortSpec {
  id: string;
  direction: "INPUT" | "OUTPUT";
  portType: FinancialPortType;
  acceptedTypes: FinancialPortType[];
  labelEn: string;
  labelAr: string;
  required: boolean;
  allowMultiple: boolean;
  defaultNoteEn?: string;
  defaultNoteAr?: string;
}

export interface ParameterOption {
  value: string;
  labelEn: string;
  labelAr: string;
}

export interface NodeParameterSpec {
  key: string;
  dataType:
    | "NUMBER"
    | "PERCENTAGE"
    | "INTEGER"
    | "STRING"
    | "BOOLEAN"
    | "CURRENCY"
    | "ENUM"
    | "FORMULA"
    | "UUID"
    | string;
  labelEn: string;
  labelAr: string;
  helpEn: string;
  helpAr: string;
  defaultValue: unknown;
  minValue?: number | null;
  maxValue?: number | null;
  required: boolean;
  options: ParameterOption[];
}

export type StudioNodeCategory =
  | "DATA_SOURCE"
  | "ASSUMPTION"
  | "FORMULA"
  | "CALCULATION"
  | "SIMULATION"
  | "AI"
  | "OUTPUT";

export interface NodeTypeDescriptor {
  type: string;
  typeVersion: number;
  category: StudioNodeCategory;
  semanticColor: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  supportsBypass: boolean;
  requiresUserAssumptionLabel: boolean;
  inputs: NodePortSpec[];
  outputs: NodePortSpec[];
  parameters: NodeParameterSpec[];
}

export interface StudioTemplateDescriptor {
  key: string;
  category: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  assumptionsNoticeEn: string;
  assumptionsNoticeAr: string;
  recommendedHorizonMonths: number;
  graph: StudioGraphDocument;
}

export interface PortCompatibilityRule {
  sourceType: FinancialPortType;
  compatibleTargets: FinancialPortType[];
}

export interface NodeCatalogResponse {
  currentSchemaVersion: number;
  maxNodes: number;
  maxEdges: number;
  nodes: NodeTypeDescriptor[];
  portCompatibility: PortCompatibilityRule[];
  templates: StudioTemplateDescriptor[];
}

export interface ValidationIssue {
  code: string;
  severity: "ERROR" | "WARNING";
  nodeId?: string | null;
  edgeId?: string | null;
  portId?: string | null;
  messageEn: string;
  messageAr: string;
}

export interface GraphValidationReport {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  topologicalOrder: string[];
  issues: ValidationIssue[];
}

export interface SnapshotMetadata {
  businessName: string;
  baseCurrency: string;
  baselineStartYm: string;
  horizonMonths: number;
  snapshotTimestamp: string;
  fxRateSource: string;
  fxRateTimestamp: string;
  trailing3mAvgRevenue: number;
  trailing3mAvgExpense: number;
  recurringMonthlyIn: number;
  recurringMonthlyOut: number;
  totalOpenAr: number;
  sigmaSource: string;
  dataCoverageNote: string;
  disclaimer: string;
}

export interface StudioKpiItem {
  key: string;
  labelEn: string;
  labelAr: string;
  value: number;
  formattedValue: string;
  currency?: string | null;
  unit: string;
  tone: "POSITIVE" | "WARNING" | "NEGATIVE" | "NEUTRAL" | string;
  sourceNodeId: string;
  userSuppliedAssumption: boolean;
}

export interface StudioRunResultPayload {
  verdict: "AFFORDABLE" | "TIGHT" | "DEFICIT_RISK" | string;
  startingCashUsed: number;
  startingCashSource: string;
  endingBaseline: number;
  endingScenario: number;
  netScenarioImpact: number;
  lowestCashPoint: number;
  lowestCashMonth: string;
  deficitProbabilityPct: number;
  valueAtRiskP10: number;
  endingP50: number;
  endingP90: number;
  breakevenMonth?: number | null;
  requiredMonthlyRevenueUplift: number;
  runwayMonths?: number | null;
  operatingMarginPct?: number | null;
  kpiCards: StudioKpiItem[];
  monthlyProjections: MonthlyProjectionRow[];
  sensitivityDrivers: SensitivityDriver[];
  customNodeOutputs: Record<string, Record<string, unknown>>;
  aiExecutiveBrief?: string | null;
  aiModel?: string | null;
  aiStatus?: string | null;
}

export interface StudioNodeTrace {
  id: string;
  nodeId: string;
  nodeType: string;
  nodeLabel?: string | null;
  executionOrder: number;
  status: "SUCCEEDED" | "WARNING" | "FAILED" | "SKIPPED" | string;
  inputsSummary: Record<string, unknown>;
  outputsSummary: Record<string, unknown>;
  formulaDescription?: string | null;
  evidence: AiEvidenceItem[];
  warnings: string[];
  errorMessage?: string | null;
  durationMs: number;
}

export interface StudioRun {
  id: string;
  studioId: string;
  versionId?: string | null;
  variantId?: string | null;
  variantName?: string | null;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | string;
  baseCurrency: string;
  horizonMonths: number;
  monteCarloSeed: number;
  monteCarloPaths: number;
  snapshotMetadata?: SnapshotMetadata | null;
  result?: StudioRunResultPayload | null;
  validationIssues: ValidationIssue[];
  errorMessage?: string | null;
  durationMs?: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface StudioSummary {
  id: string;
  name: string;
  description?: string | null;
  baseCurrency: string;
  sourceType: string;
  templateKey?: string | null;
  nodeCount: number;
  edgeCount: number;
  draftVersion: number;
  activeVersionId?: string | null;
  lastVerdict?: string | null;
  lastEndingScenario?: number | null;
  lastRunAt?: string | null;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudioVersion {
  id: string;
  studioId: string;
  versionNumber: number;
  schemaVersion: number;
  changeSummary?: string | null;
  createdByEmail: string;
  graph: StudioGraphDocument;
  createdAt: string;
}

export interface StudioDetail {
  id: string;
  name: string;
  description?: string | null;
  baseCurrency: string;
  sourceType: string;
  templateKey?: string | null;
  draftVersion: number;
  activeVersionId?: string | null;
  pinned: boolean;
  archived: boolean;
  graph: StudioGraphDocument;
  validation: GraphValidationReport;
  latestRun?: StudioRun | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRunCompareColumn {
  runId: string;
  label: string;
  variantName?: string | null;
  baseCurrency: string;
  snapshotTimestamp?: string | null;
  verdict: string;
  endingBaseline: number;
  endingScenario: number;
  netImpact: number;
  lowestCashPoint: number;
  deficitProbabilityPct: number;
  p10Ending: number;
  p50Ending: number;
  p90Ending: number;
  breakevenMonth?: number | null;
  runwayMonths?: number | null;
  monthlyProjections: MonthlyProjectionRow[];
}

export interface StudioCompareResponse {
  baseCurrency: string;
  snapshotTimestampsDiffer: boolean;
  snapshotNoticeEn: string;
  snapshotNoticeAr: string;
  columns: StudioRunCompareColumn[];
  changedParameterNotes: string[];
  aiComparisonBrief?: string | null;
  aiModel?: string | null;
}

export interface StudioShare {
  id: string;
  studioId: string;
  runId?: string | null;
  title: string;
  shareToken: string;
  expiresAt: string;
  revoked: boolean;
  createdAt: string;
}

export interface StudioShareSnapshotView {
  title: string;
  studioName: string;
  baseCurrency: string;
  horizonMonths: number;
  expiresAt: string;
  snapshotMetadata?: SnapshotMetadata | null;
  graphSummary: StudioGraphDocument;
  result?: StudioRunResultPayload | null;
}

export interface StudioAiPatchOp {
  op: string;
  targetNodeId: string;
  targetNodeType: string;
  parameterKey?: string | null;
  beforeValue?: unknown;
  afterValue?: unknown;
  reasonEn?: string | null;
  reasonAr?: string | null;
  nodeToAdd?: StudioNode | null;
  edgeToAdd?: StudioEdge | null;
}

export interface StudioAiProposal {
  proposalId: string;
  intent:
    | "CREATE_GRAPH"
    | "EXPLAIN_NODE"
    | "DIAGNOSE_GRAPH"
    | "SUGGEST_PATCH"
    | "SUMMARIZE_RUN"
    | "IMPORT_MAPPING"
    | string;
  summary: string;
  graphDraft?: StudioGraphDocument | null;
  draftValid: boolean;
  draftValidationIssues: ValidationIssue[];
  patches: StudioAiPatchOp[];
  questions: string[];
  warnings: string[];
  evidenceRefs: AiEvidenceItem[];
  confidence: "LOW" | "MEDIUM" | "HIGH" | string;
  aiModel?: string | null;
  aiAvailable: boolean;
  promptVersion?: string | null;
  latencyMs: number;
}

export interface ImportPreviewMapping {
  attachmentId: string;
  filename: string;
  contentType: string;
  truncatedOrScannedWarning: boolean;
  extractionNotice: string;
  detectedColumns: string[];
  previewRows: Array<Record<string, string>>;
  suggestedColumnMapping: Record<string, string>;
  mappedSummary: {
    validRowCount: number;
    skippedRowCount: number;
    totalInflow: number;
    totalOutflow: number;
    currency: string;
  };
}

export type GoalSeekObjective =
  | "LOWEST_CASH_MIN"
  | "ENDING_CASH_MIN"
  | "MAX_DEFICIT_PROB_PCT";

export interface GoalSeekSolution {
  id: string;
  rank: number;
  nodeId: string;
  nodeType: string;
  nodeLabel: string;
  parameterKey: string;
  parameterLabelEn: string;
  parameterLabelAr: string;
  beforeValue: unknown;
  afterValue: unknown;
  leverSummaryEn: string;
  leverSummaryAr: string;
  targetMet: boolean;
  achievedMetricValue: number;
  endingScenario: number;
  lowestCashPoint: number;
  deficitProbabilityPct: number;
  verdict: string;
  patch: StudioAiPatchOp;
}

export interface GoalSeekResponse {
  studioId: string;
  objective: GoalSeekObjective | string;
  targetValue: number;
  baseCurrency: string;
  currentVerdict: string;
  currentMetricValue: number;
  currentEndingScenario: number;
  currentLowestCashPoint: number;
  currentDeficitProbabilityPct: number;
  alreadyMet: boolean;
  solutions: GoalSeekSolution[];
  combinedMinimumPatches: StudioAiPatchOp[];
  combinedTargetMet: boolean;
  combinedAchievedMetricValue: number;
  combinedEndingScenario: number;
  combinedLowestCashPoint: number;
  combinedDeficitProbabilityPct: number;
  summaryEn: string;
  summaryAr: string;
  durationMs: number;
}

export class DecisionStudioApi {
  static async getCatalog(): Promise<NodeCatalogResponse> {
    return fetchClient("/ai/studios/catalog");
  }

  static async listStudios(archived = false): Promise<StudioSummary[]> {
    return fetchClient(`/ai/studios?archived=${archived ? "true" : "false"}`);
  }

  static async createStudio(payload: {
    name?: string;
    description?: string;
    sourceType: "BLANK" | "TEMPLATE" | "AI_DRAFT" | "LEGACY_SCENARIO";
    templateKey?: string;
    legacyScenarioId?: string;
    graph?: StudioGraphDocument;
  }): Promise<StudioDetail> {
    const res = await fetchClient("/ai/studios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/ai/studios");
    return res;
  }

  static async getStudio(studioId: string): Promise<StudioDetail> {
    return fetchClient(`/ai/studios/${studioId}`);
  }

  static async updateMeta(
    studioId: string,
    payload: { name?: string; description?: string; pinned?: boolean; archived?: boolean }
  ): Promise<StudioSummary> {
    return fetchClient(`/ai/studios/${studioId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async deleteStudio(studioId: string): Promise<void> {
    await fetchClient(`/ai/studios/${studioId}`, { method: "DELETE" });
    invalidateApiCache("/ai/studios");
  }

  static async saveDraft(
    studioId: string,
    payload: {
      name?: string;
      description?: string | null;
      expectedDraftVersion?: number;
      createVersionSnapshot: boolean;
      changeSummary?: string;
      graph: StudioGraphDocument;
    }
  ): Promise<StudioDetail> {
    return fetchClient(`/ai/studios/${studioId}/draft`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  static async validateGraph(
    studioId: string,
    graphOverride?: StudioGraphDocument
  ): Promise<GraphValidationReport> {
    return fetchClient(`/ai/studios/${studioId}/validate`, {
      method: "POST",
      body: JSON.stringify(graphOverride ?? null),
    });
  }

  static async listRuns(studioId: string): Promise<StudioRun[]> {
    return fetchClient(`/ai/studios/${studioId}/runs`);
  }

  static async runStudio(
    studioId: string,
    payload: {
      graphOverride?: StudioGraphDocument;
      variantId?: string;
      seed?: number;
      monteCarloPaths?: number;
      async?: boolean;
      idempotencyKey?: string;
      includeAiBrief?: boolean;
    },
    lang = "en"
  ): Promise<StudioRun> {
    return fetchClient(
      `/ai/studios/${studioId}/runs?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async getRun(studioId: string, runId: string): Promise<StudioRun> {
    return fetchClient(`/ai/studios/${studioId}/runs/${runId}`);
  }

  static async getRunTrace(
    studioId: string,
    runId: string
  ): Promise<StudioNodeTrace[]> {
    return fetchClient(`/ai/studios/${studioId}/runs/${runId}/trace`);
  }

  static async listVersions(studioId: string): Promise<StudioVersion[]> {
    return fetchClient(`/ai/studios/${studioId}/versions`);
  }

  static async restoreVersion(
    studioId: string,
    versionId: string
  ): Promise<StudioDetail> {
    return fetchClient(`/ai/studios/${studioId}/restore/${versionId}`, {
      method: "POST",
    });
  }

  static async duplicateStudio(
    studioId: string,
    name?: string
  ): Promise<StudioDetail> {
    const q = name ? `?name=${encodeURIComponent(name)}` : "";
    return fetchClient(`/ai/studios/${studioId}/duplicate${q}`, {
      method: "POST",
    });
  }

  static async compareRuns(
    studioId: string,
    payload: {
      runIds?: string[];
      inlineCompareGraph?: StudioGraphDocument;
      variantIds?: string[];
      includeAiNarrative?: boolean;
    },
    lang = "en"
  ): Promise<StudioCompareResponse> {
    return fetchClient(
      `/ai/studios/${studioId}/compare?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async exportRun(
    studioId: string,
    format: "CSV" | "XLSX" | "PDF",
    runId?: string
  ): Promise<{ blob: Blob; filename: string }> {
    const res = await fetchRawClient(`/ai/studios/${studioId}/export`, {
      method: "POST",
      body: JSON.stringify({ runId, format }),
    });
    const cd = res.headers.get("Content-Disposition") || "";
    const match = cd.match(/filename="([^"]+)"/i);
    const filename =
      match?.[1] || `afab-decision-studio.${format.toLowerCase()}`;
    const blob = await res.blob();
    return { blob, filename };
  }

  static async createShare(
    studioId: string,
    payload: { runId?: string; title?: string; expiresInHours?: number }
  ): Promise<StudioShare> {
    return fetchClient(`/ai/studios/${studioId}/shares`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async getShareSnapshot(token: string): Promise<StudioShareSnapshotView> {
    return fetchClient(`/ai/studios/shares/${encodeURIComponent(token)}`);
  }

  static async aiCompose(
    studioId: string,
    prompt: string,
    currentGraph?: StudioGraphDocument,
    lang = "en"
  ): Promise<StudioAiProposal> {
    return fetchClient(
      `/ai/studios/${studioId}/ai/compose?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify({ prompt, currentGraph }),
      }
    );
  }

  static async aiExplain(
    studioId: string,
    payload: {
      nodeId?: string;
      runId?: string;
      question?: string;
      currentGraph?: StudioGraphDocument;
    },
    lang = "en"
  ): Promise<StudioAiProposal> {
    return fetchClient(
      `/ai/studios/${studioId}/ai/explain?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async aiSuggest(
    studioId: string,
    payload: {
      goal?: string;
      runId?: string;
      currentGraph?: StudioGraphDocument;
    },
    lang = "en"
  ): Promise<StudioAiProposal> {
    return fetchClient(
      `/ai/studios/${studioId}/ai/suggest?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async aiApplyProposal(
    studioId: string,
    payload: {
      proposalId: string;
      baseGraph?: StudioGraphDocument;
      approvedGraphDraft?: StudioGraphDocument;
      approvedPatches?: StudioAiPatchOp[];
      saveVersionSnapshot: boolean;
      changeSummary?: string;
    }
  ): Promise<StudioDetail> {
    return fetchClient(`/ai/studios/${studioId}/ai/apply-proposal`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async aiDocument(
    studioId: string,
    payload: { runId?: string; currentGraph?: StudioGraphDocument },
    lang = "en"
  ): Promise<StudioAiProposal> {
    return fetchClient(
      `/ai/studios/${studioId}/ai/document?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async mapImportPreview(
    studioId: string,
    payload: {
      attachmentId: string;
      targetCurrency?: string;
      confirmedColumnMapping?: Record<string, string>;
    },
    lang = "en"
  ): Promise<ImportPreviewMapping> {
    return fetchClient(
      `/ai/studios/${studioId}/ai/map-import?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  static async goalSeek(
    studioId: string,
    payload: {
      graphOverride?: StudioGraphDocument;
      variantId?: string;
      objective: GoalSeekObjective | string;
      targetValue: number;
      allowedNodeTypes?: string[];
      seed?: number;
    },
    lang = "en"
  ): Promise<GoalSeekResponse> {
    return fetchClient(
      `/ai/studios/${studioId}/goal-seek?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }
}
