package com.afab.ai.studio.dto;

import com.afab.ai.dto.AiDecisionLabDTOs.MonthlyProjectionRowDTO;
import com.afab.ai.dto.AiDecisionLabDTOs.SensitivityDriverDTO;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.studio.model.FinancialPortType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class StudioGraphDTOs {

    private StudioGraphDTOs() {}

    public static final int CURRENT_SCHEMA_VERSION = 1;
    public static final int MAX_NODES = 80;
    public static final int MAX_EDGES = 200;
    public static final int MAX_GRAPH_JSON_BYTES = 524_288; // 512 KB

    // ═══════════════════════════════════════════════════════════════════════
    // Canonical Versioned Graph JSON Schema (Shared Web + Mobile + Java)
    // ═══════════════════════════════════════════════════════════════════════

    public record TimeHorizonSpec(
            String unit, // MONTH
            Integer count
    ) {}

    public record NodePosition(
            double x,
            double y
    ) {}

    public record NodeSize(
            double width,
            double height
    ) {}

    public record NodeUiMeta(
            Boolean collapsed,
            String color,
            String notes
    ) {}

    public record StudioNode(
            String id,
            String type,
            Integer typeVersion,
            String label,
            NodePosition position,
            Map<String, Object> parameters,
            Boolean disabled,
            String groupId,
            NodeUiMeta ui
    ) {}

    public record StudioEdge(
            String id,
            String sourceNodeId,
            String sourcePortId,
            String targetNodeId,
            String targetPortId,
            String label
    ) {}

    public record StudioGroup(
            String id,
            String title,
            String color,
            NodePosition position,
            NodeSize size
    ) {}

    public record StudioAnnotation(
            String id,
            String text,
            NodePosition position,
            String color
    ) {}

    public record StudioVariant(
            String id,
            String name,
            String kind, // BASE | CONSERVATIVE | OPTIMISTIC | CUSTOM
            String description,
            Map<String, Map<String, Object>> nodeParameterOverrides
    ) {}

    public record GraphMetadata(
            String createdFrom,
            String templateKey,
            String description,
            UUID legacyScenarioId
    ) {}

    public record StudioGraphDocument(
            Integer schemaVersion,
            String studioId,
            String name,
            String baseCurrency,
            TimeHorizonSpec timeHorizon,
            List<StudioNode> nodes,
            List<StudioEdge> edges,
            List<StudioGroup> groups,
            List<StudioAnnotation> annotations,
            List<StudioVariant> variants,
            GraphMetadata metadata
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Authoritative Registry & Template Catalog DTOs
    // ═══════════════════════════════════════════════════════════════════════

    public record NodePortSpec(
            String id,
            String direction, // INPUT | OUTPUT
            FinancialPortType portType,
            List<FinancialPortType> acceptedTypes,
            String labelEn,
            String labelAr,
            boolean required,
            boolean allowMultiple,
            String defaultNoteEn,
            String defaultNoteAr
    ) {}

    public record ParameterOption(
            String value,
            String labelEn,
            String labelAr
    ) {}

    public record NodeParameterSpec(
            String key,
            String dataType, // NUMBER | PERCENTAGE | INTEGER | STRING | BOOLEAN | CURRENCY | ENUM | FORMULA | UUID
            String labelEn,
            String labelAr,
            String helpEn,
            String helpAr,
            Object defaultValue,
            Double minValue,
            Double maxValue,
            boolean required,
            List<ParameterOption> options
    ) {}

    public record NodeTypeDescriptor(
            String type,
            int typeVersion,
            String category, // DATA_SOURCE | ASSUMPTION | FORMULA | CALCULATION | SIMULATION | AI | OUTPUT
            String semanticColor,
            String titleEn,
            String titleAr,
            String descriptionEn,
            String descriptionAr,
            boolean supportsBypass,
            boolean requiresUserAssumptionLabel,
            List<NodePortSpec> inputs,
            List<NodePortSpec> outputs,
            List<NodeParameterSpec> parameters
    ) {}

    public record StudioTemplateDescriptor(
            String key,
            String category,
            String titleEn,
            String titleAr,
            String descriptionEn,
            String descriptionAr,
            String assumptionsNoticeEn,
            String assumptionsNoticeAr,
            int recommendedHorizonMonths,
            StudioGraphDocument graph
    ) {}

    public record PortCompatibilityRuleDTO(
            FinancialPortType sourceType,
            List<FinancialPortType> compatibleTargets
    ) {}

    public record NodeCatalogResponse(
            int currentSchemaVersion,
            int maxNodes,
            int maxEdges,
            List<NodeTypeDescriptor> nodes,
            List<PortCompatibilityRuleDTO> portCompatibility,
            List<StudioTemplateDescriptor> templates
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Validation Diagnostics
    // ═══════════════════════════════════════════════════════════════════════

    public record ValidationIssue(
            String code,
            String severity, // ERROR | WARNING
            String nodeId,
            String edgeId,
            String portId,
            String messageEn,
            String messageAr
    ) {}

    public record GraphValidationReport(
            boolean valid,
            int errorCount,
            int warningCount,
            List<String> topologicalOrder,
            List<ValidationIssue> issues
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // API Requests & Lifecycle DTOs
    // ═══════════════════════════════════════════════════════════════════════

    public record CreateStudioRequest(
            String name,
            String description,
            String sourceType, // BLANK | TEMPLATE | AI_DRAFT | LEGACY_SCENARIO
            String templateKey,
            UUID legacyScenarioId,
            StudioGraphDocument graph
    ) {}

    public record UpdateStudioMetaRequest(
            String name,
            String description,
            Boolean pinned,
            Boolean archived
    ) {}

    public record SaveDraftRequest(
            String name,
            String description,
            Integer expectedDraftVersion,
            boolean createVersionSnapshot,
            String changeSummary,
            StudioGraphDocument graph
    ) {}

    public record RunStudioRequest(
            StudioGraphDocument graphOverride,
            String variantId,
            Long seed,
            Integer monteCarloPaths,
            Boolean async,
            String idempotencyKey,
            Boolean includeAiBrief
    ) {}

    public record StudioSummaryDTO(
            UUID id,
            String name,
            String description,
            String baseCurrency,
            String sourceType,
            String templateKey,
            int nodeCount,
            int edgeCount,
            int draftVersion,
            UUID activeVersionId,
            String lastVerdict,
            BigDecimal lastEndingScenario,
            Instant lastRunAt,
            boolean pinned,
            boolean archived,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record StudioVersionDTO(
            UUID id,
            UUID studioId,
            int versionNumber,
            int schemaVersion,
            String changeSummary,
            String createdByEmail,
            StudioGraphDocument graph,
            Instant createdAt
    ) {}

    public record StudioDetailDTO(
            UUID id,
            String name,
            String description,
            String baseCurrency,
            String sourceType,
            String templateKey,
            int draftVersion,
            UUID activeVersionId,
            boolean pinned,
            boolean archived,
            StudioGraphDocument graph,
            GraphValidationReport validation,
            StudioRunDTO latestRun,
            Instant createdAt,
            Instant updatedAt
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Execution Run & Node Trace DTOs
    // ═══════════════════════════════════════════════════════════════════════

    public record SnapshotMetadataDTO(
            String businessName,
            String baseCurrency,
            String baselineStartYm,
            int horizonMonths,
            Instant snapshotTimestamp,
            String fxRateSource,
            Instant fxRateTimestamp,
            BigDecimal trailing3mAvgRevenue,
            BigDecimal trailing3mAvgExpense,
            BigDecimal recurringMonthlyIn,
            BigDecimal recurringMonthlyOut,
            BigDecimal totalOpenAr,
            String sigmaSource,
            String dataCoverageNote,
            String disclaimer
    ) {}

    public record StudioKpiItemDTO(
            String key,
            String labelEn,
            String labelAr,
            BigDecimal value,
            String formattedValue,
            String currency,
            String unit, // MONEY | PCT | MONTHS | INTEGER | TEXT
            String tone, // POSITIVE | WARNING | NEGATIVE | NEUTRAL
            String sourceNodeId,
            boolean userSuppliedAssumption
    ) {}

    public record StudioRunResultPayloadDTO(
            String verdict,
            BigDecimal startingCashUsed,
            String startingCashSource,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netScenarioImpact,
            BigDecimal lowestCashPoint,
            String lowestCashMonth,
            BigDecimal deficitProbabilityPct,
            BigDecimal valueAtRiskP10,
            BigDecimal endingP50,
            BigDecimal endingP90,
            Integer breakevenMonth,
            BigDecimal requiredMonthlyRevenueUplift,
            BigDecimal runwayMonths,
            BigDecimal operatingMarginPct,
            List<StudioKpiItemDTO> kpiCards,
            List<MonthlyProjectionRowDTO> monthlyProjections,
            List<SensitivityDriverDTO> sensitivityDrivers,
            Map<String, Object> customNodeOutputs,
            String aiExecutiveBrief,
            String aiModel,
            String aiStatus
    ) {}

    public record StudioNodeTraceDTO(
            UUID id,
            String nodeId,
            String nodeType,
            String nodeLabel,
            int executionOrder,
            String status, // SUCCEEDED | WARNING | FAILED | SKIPPED
            Map<String, Object> inputsSummary,
            Map<String, Object> outputsSummary,
            String formulaDescription,
            List<AiEvidenceItem> evidence,
            List<String> warnings,
            String errorMessage,
            long durationMs
    ) {}

    public record StudioRunDTO(
            UUID id,
            UUID studioId,
            UUID versionId,
            String variantId,
            String variantName,
            String status, // QUEUED | RUNNING | SUCCEEDED | FAILED | CANCELLED
            String baseCurrency,
            int horizonMonths,
            long monteCarloSeed,
            int monteCarloPaths,
            SnapshotMetadataDTO snapshotMetadata,
            StudioRunResultPayloadDTO result,
            List<ValidationIssue> validationIssues,
            String errorMessage,
            Long durationMs,
            Instant startedAt,
            Instant completedAt,
            Instant createdAt
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Compare Runs, Export & Authenticated Expiring Share DTOs
    // ═══════════════════════════════════════════════════════════════════════

    public record CompareStudioRunsRequest(
            List<UUID> runIds,
            StudioGraphDocument inlineCompareGraph,
            List<String> variantIds,
            Boolean includeAiNarrative
    ) {}

    public record StudioRunCompareColumnDTO(
            UUID runId,
            String label,
            String variantName,
            String baseCurrency,
            Instant snapshotTimestamp,
            String verdict,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netImpact,
            BigDecimal lowestCashPoint,
            BigDecimal deficitProbabilityPct,
            BigDecimal p10Ending,
            BigDecimal p50Ending,
            BigDecimal p90Ending,
            Integer breakevenMonth,
            BigDecimal runwayMonths,
            List<MonthlyProjectionRowDTO> monthlyProjections
    ) {}

    public record StudioCompareResponseDTO(
            String baseCurrency,
            boolean snapshotTimestampsDiffer,
            String snapshotNoticeEn,
            String snapshotNoticeAr,
            List<StudioRunCompareColumnDTO> columns,
            List<String> changedParameterNotes,
            String aiComparisonBrief,
            String aiModel
    ) {}

    public record ExportStudioRequest(
            UUID runId,
            String format // CSV | XLSX | PDF
    ) {}

    public record CreateShareRequest(
            UUID runId,
            String title,
            Integer expiresInHours
    ) {}

    public record StudioShareDTO(
            UUID id,
            UUID studioId,
            UUID runId,
            String title,
            String shareToken,
            Instant expiresAt,
            boolean revoked,
            Instant createdAt
    ) {}

    public record StudioShareSnapshotViewDTO(
            String title,
            String studioName,
            String baseCurrency,
            int horizonMonths,
            Instant expiresAt,
            SnapshotMetadataDTO snapshotMetadata,
            StudioGraphDocument graphSummary,
            StudioRunResultPayloadDTO result
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Structured Gemma 4 AI Assistant Contracts
    // ═══════════════════════════════════════════════════════════════════════

    public record StudioAiComposeRequest(
            String prompt,
            StudioGraphDocument currentGraph
    ) {}

    public record StudioAiExplainRequest(
            String nodeId,
            UUID runId,
            String question,
            StudioGraphDocument currentGraph
    ) {}

    public record StudioAiSuggestRequest(
            String goal,
            UUID runId,
            StudioGraphDocument currentGraph
    ) {}

    public record StudioAiDocumentRequest(
            UUID runId,
            StudioGraphDocument currentGraph
    ) {}

    public record StudioAiPatchOp(
            String op, // UPDATE_PARAM | ADD_NODE | REMOVE_NODE | ADD_EDGE | REMOVE_EDGE
            String targetNodeId,
            String targetNodeType,
            String parameterKey,
            Object beforeValue,
            Object afterValue,
            String reasonEn,
            String reasonAr,
            StudioNode nodeToAdd,
            StudioEdge edgeToAdd
    ) {}

    public record StudioAiProposalDTO(
            String proposalId,
            String intent, // CREATE_GRAPH | EXPLAIN_NODE | DIAGNOSE_GRAPH | SUGGEST_PATCH | SUMMARIZE_RUN | IMPORT_MAPPING
            String summary,
            StudioGraphDocument graphDraft,
            boolean draftValid,
            List<ValidationIssue> draftValidationIssues,
            List<StudioAiPatchOp> patches,
            List<String> questions,
            List<String> warnings,
            List<AiEvidenceItem> evidenceRefs,
            String confidence, // LOW | MEDIUM | HIGH
            String aiModel,
            boolean aiAvailable,
            String promptVersion,
            long latencyMs
    ) {}

    public record ApplyAiProposalRequest(
            String proposalId,
            StudioGraphDocument baseGraph,
            StudioGraphDocument approvedGraphDraft,
            List<StudioAiPatchOp> approvedPatches,
            boolean saveVersionSnapshot,
            String changeSummary
    ) {}

    public record MapImportRequest(
            UUID attachmentId,
            String targetCurrency,
            Map<String, String> confirmedColumnMapping
    ) {}

    public record ImportPreviewMappingDTO(
            UUID attachmentId,
            String filename,
            String contentType,
            boolean truncatedOrScannedWarning,
            String extractionNotice,
            List<String> detectedColumns,
            List<Map<String, String>> previewRows,
            Map<String, String> suggestedColumnMapping,
            StudioRuntimeValueSummary mappedSummary
    ) {}

    public record StudioRuntimeValueSummary(
            int validRowCount,
            int skippedRowCount,
            BigDecimal totalInflow,
            BigDecimal totalOutflow,
            String currency
    ) {}

    // ═══════════════════════════════════════════════════════════════════════
    // Deterministic Reverse Goal-Seek Solver DTOs
    // ═══════════════════════════════════════════════════════════════════════

    public record GoalSeekRequest(
            StudioGraphDocument graphOverride,
            String variantId,
            String objective, // LOWEST_CASH_MIN | ENDING_CASH_MIN | MAX_DEFICIT_PROB_PCT
            BigDecimal targetValue,
            List<String> allowedNodeTypes,
            Long seed
    ) {}

    public record GoalSeekSolutionDTO(
            String id,
            int rank,
            String nodeId,
            String nodeType,
            String nodeLabel,
            String parameterKey,
            String parameterLabelEn,
            String parameterLabelAr,
            Object beforeValue,
            Object afterValue,
            String leverSummaryEn,
            String leverSummaryAr,
            boolean targetMet,
            BigDecimal achievedMetricValue,
            BigDecimal endingScenario,
            BigDecimal lowestCashPoint,
            BigDecimal deficitProbabilityPct,
            String verdict,
            StudioAiPatchOp patch
    ) {}

    public record GoalSeekResponseDTO(
            UUID studioId,
            String objective,
            BigDecimal targetValue,
            String baseCurrency,
            String currentVerdict,
            BigDecimal currentMetricValue,
            BigDecimal currentEndingScenario,
            BigDecimal currentLowestCashPoint,
            BigDecimal currentDeficitProbabilityPct,
            boolean alreadyMet,
            List<GoalSeekSolutionDTO> solutions,
            List<StudioAiPatchOp> combinedMinimumPatches,
            boolean combinedTargetMet,
            BigDecimal combinedAchievedMetricValue,
            BigDecimal combinedEndingScenario,
            BigDecimal combinedLowestCashPoint,
            BigDecimal combinedDeficitProbabilityPct,
            String summaryEn,
            String summaryAr,
            long durationMs
    ) {}
}
