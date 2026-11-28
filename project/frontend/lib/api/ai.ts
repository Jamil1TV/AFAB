import {
  fetchClient,
  fetchCachedClient,
  fetchRawClient,
  invalidateApiCache,
  ApiError,
  getApiBaseUrl,
} from "./client";
import { AuthStore } from "@/lib/auth-store";

export const AI_API_BASE_URL = getApiBaseUrl();

export type AiReasoningMode = "fast" | "deep";
export type AiLanguageCode =
  | "EN"
  | "FR"
  | "AR_MSA"
  | "AR_DERJA_SCRIPT"
  | "AR_DERJA_ARABIZI";

export interface AiEvidenceItem {
  type:
    | "TRANSACTION"
    | "INVOICE"
    | "CUSTOMER"
    | "BUDGET"
    | "RECURRING"
    | "MEMORY"
    | "SUMMARY"
    | "REPORT"
    | string;
  id: string;
  title: string;
  subtitle?: string | null;
  amount?: number | null;
  currency?: string | null;
  date?: string | null;
  href?: string | null;
}

export interface AiChartSeriesSpec {
  key: string;
  label: string;
  colorToken: "primary" | "emerald" | "rose" | "amber" | "sky" | string;
}

export interface AiChartSpec {
  id: string;
  chartType: "bar" | "line" | "area" | "donut" | string;
  title: string;
  subtitle?: string | null;
  currency?: string | null;
  xKey: string;
  series: AiChartSeriesSpec[];
  data: Array<Record<string, string | number>>;
}

export interface AiActionDraft {
  draftId: string;
  actionType:
    | "CREATE_TRANSACTION"
    | "CREATE_INVOICE"
    | "CREATE_BUDGET"
    | "PAYMENT_REMINDER"
    | "SAVE_MEMORY"
    | string;
  status: "PENDING" | "APPROVED" | "DISMISSED" | string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  stagedAttachmentId?: string | null;
  createdEntityId?: string | null;
  createdEntityHref?: string | null;
}

export interface AiAttachmentItem {
  id: string;
  kind: "IMAGE" | "DOCUMENT" | string;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  hasExtractedText: boolean;
  extractedPreview?: string | null;
  status: string;
  createdAt?: string | null;
}

export interface AiPulseAlert {
  id: string;
  type:
    | "SPENDING_SPIKE"
    | "DUPLICATE_EXPENSE"
    | "BUDGET_BURN"
    | "MISSING_RECEIPTS"
    | "OVERDUE_INVOICES"
    | string;
  severity: "HIGH" | "MEDIUM" | "INFO" | string;
  title: string;
  description: string;
  metricValue?: number | null;
  currency?: string | null;
  actionLabel: string;
  copilotPrompt: string;
  href: string;
}

export interface AiPulseResponse {
  currency: string;
  generatedAt: string;
  highCount: number;
  mediumCount: number;
  infoCount: number;
  monthRevenue: number;
  monthExpenses: number;
  monthNetProfit: number;
  overdueTotal: number;
  overdueCount: number;
  missingReceiptCount: number;
  alerts: AiPulseAlert[];
}

export interface AiInsightItem {
  id: string;
  fingerprint: string;
  kind: string;
  severity: "HIGH" | "MEDIUM" | "INFO" | string;
  title: string;
  summary: string;
  periodFrom?: string | null;
  periodTo?: string | null;
  periodIncomplete: boolean;
  metricValue?: number | null;
  currency?: string | null;
  calculationMethod: string;
  calculation: Record<string, unknown>;
  evidence: AiEvidenceItem[];
  evidenceStrength: "HIGH" | "MEDIUM" | "LOW" | string;
  dataCoverage: string;
  recommendedNextStep?: string | null;
  actionLabel?: string | null;
  copilotPrompt?: string | null;
  href?: string | null;
  analysisVersion: string;
  status: "ACTIVE" | "ACKNOWLEDGED" | "DISMISSED" | "SNOOZED" | "RESOLVED" | string;
  snoozedUntil?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  lastFeedbackType?: string | null;
  feedbackCount: number;
}

export interface AiInsightFeedbackRequest {
  feedbackType: "USEFUL" | "NOT_RELEVANT" | "WRONG_CATEGORY" | "ALREADY_KNOWN" | string;
  note?: string;
  dismiss?: boolean;
  snoozeDays?: number;
  saveToMemory?: boolean;
}

export interface AiInsightStatusRequest {
  status: "ACTIVE" | "ACKNOWLEDGED" | "DISMISSED" | "SNOOZED" | string;
  snoozeDays?: number;
}

export interface AiBriefingHighlight {
  kind: string;
  severity: "HIGH" | "MEDIUM" | "INFO" | string;
  headline: string;
  detail: string;
  copilotPrompt: string;
}

export interface AiWeeklyBriefing {
  currency: string;
  periodFrom: string;
  periodTo: string;
  previousPeriodFrom: string;
  previousPeriodTo: string;
  weekRevenue: number;
  prevWeekRevenue: number;
  revenueDeltaPct?: number | null;
  weekExpenses: number;
  prevWeekExpenses: number;
  expenseDeltaPct?: number | null;
  weekNet: number;
  prevWeekNet: number;
  transactionCount: number;
  overdueCount: number;
  overdueTotal: number;
  activeHighAlerts: number;
  activeMediumAlerts: number;
  topExpenseCategory?: string | null;
  topExpenseAmount?: number | null;
  dataCoverageNote: string;
  generatedAt: string;
  highlights: AiBriefingHighlight[];
}

export interface AiHealthDimension {
  key:
    | "REVENUE_STABILITY"
    | "EXPENSE_CONTROL"
    | "TRANSACTION_QUALITY"
    | "PROFITABILITY"
    | "LIQUIDITY_COVERAGE"
    | "CURRENCY_EXPOSURE"
    | string;
  status: "STABLE" | "WATCH" | "NEEDS_ATTENTION" | "NO_DATA" | string;
  headlineValue: string;
  summary: string;
  formulaDescription: string;
  periodFrom?: string | null;
  periodTo?: string | null;
  dataCoverage: "FULL" | "PARTIAL" | "NO_DATA" | string;
  caveat?: string | null;
  metrics: Record<string, unknown>;
  evidence: AiEvidenceItem[];
  copilotPrompt: string;
}

export interface AiHealthGuardianResponse {
  currency: string;
  generatedAt: string;
  analysisVersion: string;
  overallStatus: "STABLE" | "WATCH" | "NEEDS_ATTENTION" | "INSUFFICIENT_DATA" | string;
  coveredDimensionsCount: number;
  totalDimensionsCount: number;
  stableCount: number;
  watchCount: number;
  needsAttentionCount: number;
  noDataCount: number;
  disclaimer: string;
  dimensions: AiHealthDimension[];
}

export interface AiTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  monthlyTokensUsed: number;
  monthlyTokensLimit: number;
  monthlyTokensRemaining: number;
  monthlyQueriesUsed: number;
  monthlyQueriesLimit: number;
  monthlyQueriesRemaining: number;
  planSlug: string;
  planName: string;
}

export interface AiHealthResponse {
  enabled: boolean;
  ollamaReachable: boolean;
  chatModel: string;
  chatModelReady: boolean;
  chatModelLoaded: boolean;
  embedModel: string;
  embedModelReady: boolean;
  busy: boolean;
  latencyMs: number;
  checkedAt: string;
}

export interface AiStatusResponse extends AiHealthResponse {
  indexedChunks: number;
  approvedMemories: number;
  quota: AiTokenUsage;
}

export interface AiChatResponse {
  conversationId: string;
  conversationTitle: string;
  messageId: string;
  content: string;
  thinkingContent?: string | null;
  evidence: AiEvidenceItem[];
  toolsUsed: string[];
  charts?: AiChartSpec[];
  actionDrafts?: AiActionDraft[];
  attachments?: AiAttachmentItem[];
  dataCoverage: string;
  modelId: string;
  reasoningMode?: AiReasoningMode | string;
  responseLanguage?: AiLanguageCode | string | null;
  latencyMs: number;
  tokenUsage: AiTokenUsage;
  suggestedFollowUps: string[];
  createdAt: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  locale: string;
  activeLanguage?: AiLanguageCode | string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface AiMessageItem {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  thinkingContent?: string | null;
  evidence: AiEvidenceItem[];
  toolsUsed: string[];
  charts?: AiChartSpec[];
  actionDrafts?: AiActionDraft[];
  attachments?: AiAttachmentItem[];
  dataCoverage?: string | null;
  modelId?: string | null;
  reasoningMode?: AiReasoningMode | string;
  responseLanguage?: AiLanguageCode | string | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs?: number | null;
  feedbackRating?: "HELPFUL" | "NOT_HELPFUL" | string | null;
  feedbackReason?: string | null;
  createdAt: string;
}

export interface AiConversationDetail {
  id: string;
  title: string;
  locale: string;
  activeLanguage?: AiLanguageCode | string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  messages: AiMessageItem[];
}

export interface AiTransactionParseResult {
  type: "INCOME" | "EXPENSE" | string;
  amount: number | null;
  currency: string;
  description: string;
  transactionDate: string;
  paymentMethod: string;
  categoryId?: string | null;
  categoryName?: string | null;
  categoryReason?: string | null;
  taxDeductible: boolean;
  confidence: "HIGH" | "MEDIUM" | "LOW" | string;
  parserSource: string;
  detectedLanguage: string;
  missingFields: string[];
  duplicateWarning?: string | null;
  outlierWarning?: string | null;
}

export interface AiTransactionSuggestResult {
  suggestedCategoryId?: string | null;
  suggestedCategoryName?: string | null;
  categoryReason?: string | null;
  suggestedTaxDeductible: boolean;
  duplicateWarning?: string | null;
  outlierWarning?: string | null;
}

export interface BusinessMemoryItem {
  id: string;
  memoryType:
    | "BUSINESS_PROFILE"
    | "TRANSACTION_CONTEXT"
    | "SUPPLIER_PATTERN"
    | "CATEGORIZATION_PREFERENCE"
    | "DECISION_HISTORY"
    | "OPERATIONAL_CONSTRAINT";
  title: string;
  content: string;
  sourceType: string;
  sourceId?: string | null;
  status: "PROPOSED" | "APPROVED" | "EXPIRED" | string;
  visibility: string;
  modelId?: string | null;
  hasVector: boolean;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiIndexSyncResponse {
  indexedCount: number;
  skippedUnchanged: number;
  embeddingsGenerated: number;
  embeddingAvailable: boolean;
  message: string;
}

export interface StreamHandlers {
  onStatus?: (phase: string, meta?: Record<string, unknown>) => void;
  onThought?: (text: string) => void;
  onDelta?: (text: string) => void;
  onReplace?: (text: string) => void;
  onToolStart?: (tool: string) => void;
  onToolDone?: (tool: string, evidenceCount: number) => void;
  onDone?: (response: AiChatResponse) => void;
  signal?: AbortSignal;
}

export interface HealthStreamHandlers {
  onHealth: (health: AiHealthResponse) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export class AiService {
  static async getStatus(fresh: boolean = false): Promise<AiStatusResponse> {
    return fetchClient(`/ai/status${fresh ? "?fresh=true" : ""}`);
  }

  static async getHealth(fresh: boolean = true): Promise<AiHealthResponse> {
    return fetchClient(`/ai/health?fresh=${fresh ? "true" : "false"}`, { requireAuth: false });
  }

  static async getPulse(force: boolean = false): Promise<AiPulseResponse> {
    return fetchCachedClient("/ai/pulse", { ttlMs: 60_000, force });
  }

  static async listInsights(status: string = "ACTIVE"): Promise<AiInsightItem[]> {
    const q = encodeURIComponent(status);
    return fetchClient(`/ai/insights?status=${q}`);
  }

  static async refreshInsights(): Promise<AiInsightItem[]> {
    const res: AiInsightItem[] = await fetchClient("/ai/insights/refresh", {
      method: "POST",
    });
    invalidateApiCache("/ai/pulse");
    return res;
  }

  static async submitInsightFeedback(
    id: string,
    payload: AiInsightFeedbackRequest
  ): Promise<AiInsightItem> {
    const res: AiInsightItem = await fetchClient(`/ai/insights/${id}/feedback`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/ai/pulse");
    invalidateApiCache("/ai/memory");
    return res;
  }

  static async updateInsightStatus(
    id: string,
    payload: AiInsightStatusRequest
  ): Promise<AiInsightItem> {
    const res: AiInsightItem = await fetchClient(`/ai/insights/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/ai/pulse");
    return res;
  }

  static async getWeeklyBriefing(): Promise<AiWeeklyBriefing> {
    return fetchClient("/ai/pulse/briefing");
  }

  static async getHealthGuardian(): Promise<AiHealthGuardianResponse> {
    return fetchClient("/ai/health-guardian");
  }

  static subscribeHealth(handlers: HealthStreamHandlers): () => void {
    let active = true;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const check = async (fresh: boolean = false) => {
      if (!active || inFlight) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }

      inFlight = true;
      try {
        const data = await AiService.getHealth(fresh);
        if (!active) return;
        handlers.onHealth(data);
        handlers.onConnectionChange?.(true);
      } catch {
        if (!active) return;
        handlers.onConnectionChange?.(false);
      } finally {
        inFlight = false;
      }
    };

    const scheduleNext = () => {
      if (!active) return;
      pollTimer = setTimeout(async () => {
        await check(false);
        scheduleNext();
      }, 8000);
    };

    const handleVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        check(true);
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    check(true).then(() => {
      scheduleNext();
    });

    return () => {
      active = false;
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
    };
  }

  static async syncIndex(): Promise<AiIndexSyncResponse> {
    return fetchClient("/ai/index/sync", { method: "POST" });
  }

  static async listConversations(): Promise<AiConversationSummary[]> {
    return fetchClient("/ai/conversations");
  }

  static async getConversation(id: string): Promise<AiConversationDetail> {
    return fetchClient(`/ai/conversations/${id}`);
  }

  static async deleteConversation(id: string): Promise<void> {
    return fetchClient(`/ai/conversations/${id}`, { method: "DELETE" });
  }

  static async updateConversation(
    id: string,
    payload: {
      title?: string;
      pinned?: boolean;
      activeLanguage?: AiLanguageCode | string;
    }
  ): Promise<AiConversationSummary> {
    return fetchClient(`/ai/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async submitMessageFeedback(
    messageId: string,
    payload: {
      rating: "HELPFUL" | "NOT_HELPFUL" | "CLEAR";
      reason?: string;
      note?: string;
    }
  ): Promise<AiMessageItem> {
    return fetchClient(`/ai/messages/${messageId}/feedback`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async parseTransaction(
    text: string,
    locale: string = "en",
    allowModelFallback: boolean = true
  ): Promise<AiTransactionParseResult> {
    return fetchClient("/ai/transactions/parse", {
      method: "POST",
      body: JSON.stringify({ text, locale, allowModelFallback }),
    });
  }

  static async suggestTransaction(payload: {
    type: string;
    description: string;
    amount?: number;
    transactionDate?: string;
  }): Promise<AiTransactionSuggestResult> {
    return fetchClient("/ai/transactions/suggest", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async stageAttachment(file: File): Promise<AiAttachmentItem> {
    const formData = new FormData();
    formData.append("file", file);
    return fetchClient("/ai/attachments/stage", {
      method: "POST",
      body: formData,
    });
  }

  static async fetchAttachmentPreviewUrl(id: string): Promise<string> {
    const res = await fetchRawClient(`/ai/attachments/${id}/preview`);
    if (!res.ok) {
      throw new ApiError("Unable to load attachment preview", "PREVIEW_FAILED", res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  static async sendChat(payload: {
    message: string;
    conversationId?: string | null;
    locale?: string;
    reasoningMode?: AiReasoningMode;
    attachmentIds?: string[];
    screenContext?: Record<string, string>;
  }): Promise<AiChatResponse> {
    return fetchClient("/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async streamChat(
    payload: {
      message: string;
      conversationId?: string | null;
      locale?: string;
      reasoningMode?: AiReasoningMode;
      attachmentIds?: string[];
      screenContext?: Record<string, string>;
    },
    handlers: StreamHandlers
  ): Promise<AiChatResponse | null> {
    const response = await fetchRawClient("/ai/chat/stream", {
      method: "POST",
      headers: { Accept: "text/event-stream" },
      body: JSON.stringify(payload),
      signal: handlers.signal,
    });

    if (!response.ok) {
      let errorCode = "UNKNOWN_ERROR";
      let errorMsg = `Request failed (${response.status})`;
      let errorDetails: Record<string, unknown> | undefined;

      try {
        const text = await response.text();
        const parsed = JSON.parse(text) as Record<string, unknown>;
        errorDetails = parsed;
        if (typeof parsed.code === "string") errorCode = parsed.code;
        if (typeof parsed.message === "string") errorMsg = parsed.message;
      } catch {
        // ignore parse errors
      }

      if (response.status === 403 && errorCode === "PLAN_LIMIT_REACHED" && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("afab:plan-limit-reached", {
            detail: {
              feature: errorDetails?.feature,
              limit: errorDetails?.limit,
              used: errorDetails?.used,
              upgradeTo: errorDetails?.upgradeTo,
              message: errorMsg,
            },
          })
        );
      }

      if (response.status === 403 && errorCode === "BUSINESS_READ_ONLY" && typeof window !== "undefined") {
        const currentBizId = AuthStore.getActiveBusinessId();
        if (currentBizId && (!errorDetails?.businessId || errorDetails.businessId === currentBizId)) {
          AuthStore.setActiveBusinessId(null);
        }
        window.dispatchEvent(
          new CustomEvent("afab:business-read-only", {
            detail: {
              businessId: errorDetails?.businessId,
              businessName: errorDetails?.businessName,
              message: errorMsg,
            },
          })
        );
      }
      throw new ApiError(errorMsg, errorCode, response.status, errorDetails);
    }

    if (!response.body) {
      throw new ApiError("Empty response stream from server", "EMPTY_STREAM", 502);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload: AiChatResponse | null = null;

    const processFrame = (rawFrame: string) => {
      const lines = rawFrame.split(/\r?\n/);
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      const rawJson = dataLines.join("\n");
      const parsed = JSON.parse(rawJson);

      if (eventName === "ping") {
        return;
      } else if (eventName === "status") {
        if (typeof parsed?.phase === "string") {
          handlers.onStatus?.(parsed.phase, parsed as Record<string, unknown>);
        }
      } else if (eventName === "thought") {
        if (typeof parsed?.text === "string") {
          handlers.onThought?.(parsed.text);
        }
      } else if (eventName === "delta") {
        if (typeof parsed?.text === "string") {
          handlers.onDelta?.(parsed.text);
        }
      } else if (eventName === "replace") {
        if (typeof parsed?.text === "string") {
          handlers.onReplace?.(parsed.text);
        }
      } else if (eventName === "tool_start") {
        if (typeof parsed?.tool === "string") {
          handlers.onToolStart?.(parsed.tool);
        }
      } else if (eventName === "tool_done") {
        if (typeof parsed?.tool === "string") {
          handlers.onToolDone?.(parsed.tool, Number(parsed?.evidenceCount || 0));
        }
      } else if (eventName === "done") {
        finalPayload = parsed as AiChatResponse;
        handlers.onDone?.(finalPayload);
      } else if (eventName === "error") {
        throw new ApiError(
          typeof parsed?.message === "string" ? parsed.message : "AI stream error",
          typeof parsed?.code === "string" ? parsed.code : "AI_ERROR",
          503
        );
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIdx: number;
      while ((sepIdx = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const frame = buffer.slice(0, sepIdx);
        const match = buffer.slice(sepIdx).match(/^\r?\n\r?\n/);
        buffer = buffer.slice(sepIdx + (match ? match[0].length : 2));
        if (frame.trim()) {
          processFrame(frame);
        }
      }
    }

    if (buffer.trim()) {
      processFrame(buffer);
    }

    if (!finalPayload && !handlers.signal?.aborted) {
      throw new ApiError(
        "Copilot stream ended unexpectedly before completing. Please try again.",
        "INCOMPLETE_STREAM",
        502
      );
    }

    return finalPayload;
  }

  static async approveTransactionDraft(payload: {
    messageId: string;
    draftId: string;
    type: string;
    amount: number;
    originalCurrency?: string;
    description: string;
    transactionDate: string;
    categoryId?: string | null;
    paymentMethod?: string;
    status?: string;
    notes?: string;
    stagedAttachmentId?: string | null;
    extractedOcrText?: string;
  }): Promise<AiActionDraft> {
    const res: AiActionDraft = await fetchClient("/ai/actions/approve-transaction", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/dashboard");
    invalidateApiCache("/transactions");
    invalidateApiCache("/ai/pulse");
    return res;
  }

  static async approveInvoiceDraft(payload: {
    messageId: string;
    draftId: string;
    customerId?: string | null;
    issueDate: string;
    dueDate: string;
    currency?: string;
    discountAmount?: number;
    notes?: string;
    issueImmediately?: boolean;
    items: Array<{
      description: string;
      quantity: number;
      unitPrice: number;
      taxRate?: number;
    }>;
  }): Promise<AiActionDraft> {
    const res: AiActionDraft = await fetchClient("/ai/actions/approve-invoice", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/dashboard");
    invalidateApiCache("/invoices");
    invalidateApiCache("/ai/pulse");
    return res;
  }

  static async approveBudgetDraft(payload: {
    messageId: string;
    draftId: string;
    name: string;
    amount: number;
    categoryId?: string | null;
    periodType?: string;
    alertThresholdPercent?: number;
    description?: string;
  }): Promise<AiActionDraft> {
    const res: AiActionDraft = await fetchClient("/ai/actions/approve-budget", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/dashboard");
    invalidateApiCache("/budgets");
    invalidateApiCache("/ai/pulse");
    return res;
  }

  static async approveMemoryDraft(payload: {
    messageId: string;
    draftId: string;
    memoryType: string;
    title: string;
    content: string;
  }): Promise<AiActionDraft> {
    const res: AiActionDraft = await fetchClient("/ai/actions/approve-memory", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateApiCache("/ai/memory");
    return res;
  }

  static async dismissDraft(messageId: string, draftId: string): Promise<AiActionDraft> {
    return fetchClient(`/ai/messages/${messageId}/drafts/${encodeURIComponent(draftId)}/dismiss`, {
      method: "PATCH",
    });
  }

  static async listMemory(status: string = "ALL"): Promise<BusinessMemoryItem[]> {
    const q = encodeURIComponent(status);
    return fetchClient(`/ai/memory?status=${q}`);
  }

  static async createMemory(payload: {
    memoryType: BusinessMemoryItem["memoryType"];
    title: string;
    content: string;
    status?: string;
    expiresAt?: string | null;
  }): Promise<BusinessMemoryItem> {
    return fetchClient("/ai/memory", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async updateMemory(
    id: string,
    payload: Partial<{
      memoryType: BusinessMemoryItem["memoryType"];
      title: string;
      content: string;
      status: string;
      expiresAt: string | null;
    }>
  ): Promise<BusinessMemoryItem> {
    return fetchClient(`/ai/memory/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  static async deleteMemory(id: string): Promise<void> {
    return fetchClient(`/ai/memory/${id}`, { method: "DELETE" });
  }
}
