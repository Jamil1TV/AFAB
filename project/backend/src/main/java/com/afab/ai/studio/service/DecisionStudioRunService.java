package com.afab.ai.studio.service;

import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.studio.domain.*;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine.ExecutedStudioGraph;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine.NodeExecutionRecord;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.ai.studio.engine.StudioSnapshotLoader;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.user.User;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;

@Service
public class DecisionStudioRunService {

    private final CurrentBusinessService currentBusinessService;
    private final DecisionStudioService studioService;
    private final AiDecisionStudioRunRepository runRepository;
    private final AiDecisionStudioNodeRunRepository nodeRunRepository;
    private final AiDecisionStudioShareRepository shareRepository;
    private final FinancialGraphValidator validator;
    private final StudioSnapshotLoader snapshotLoader;
    private final FinancialGraphExecutionEngine executionEngine;
    private final Executor asyncExecutor;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    private final Set<UUID> cancelledRunIds = ConcurrentHashMap.newKeySet();
    private final SecureRandom secureRandom = new SecureRandom();

    public DecisionStudioRunService(
            CurrentBusinessService currentBusinessService,
            DecisionStudioService studioService,
            AiDecisionStudioRunRepository runRepository,
            AiDecisionStudioNodeRunRepository nodeRunRepository,
            AiDecisionStudioShareRepository shareRepository,
            FinancialGraphValidator validator,
            StudioSnapshotLoader snapshotLoader,
            FinancialGraphExecutionEngine executionEngine,
            @Qualifier("aiIndexExecutor") Executor asyncExecutor
    ) {
        this.currentBusinessService = currentBusinessService;
        this.studioService = studioService;
        this.runRepository = runRepository;
        this.nodeRunRepository = nodeRunRepository;
        this.shareRepository = shareRepository;
        this.validator = validator;
        this.snapshotLoader = snapshotLoader;
        this.executionEngine = executionEngine;
        this.asyncExecutor = asyncExecutor;
    }

    @Transactional(readOnly = true)
    public GraphValidationReport validateGraph(String userEmail, UUID studioId, StudioGraphDocument graphOverride) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());
        StudioGraphDocument doc = graphOverride != null
                ? graphOverride
                : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());
        return validator.validate(doc, studio.getBaseCurrency());
    }

    @Transactional
    public StudioRunDTO startRun(String userEmail, UUID studioId, RunStudioRequest req, String lang) {
        boolean isAr = lang != null && lang.toLowerCase(Locale.ROOT).startsWith("ar");
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        if (req != null && req.idempotencyKey() != null && !req.idempotencyKey().isBlank()) {
            Optional<AiDecisionStudioRun> existing = runRepository.findByStudioIdAndBusinessIdAndIdempotencyKey(
                    studioId, business.getId(), req.idempotencyKey().trim()
            );
            if (existing.isPresent()) {
                return toRunDto(existing.get());
            }
        }

        StudioGraphDocument doc = req != null && req.graphOverride() != null
                ? req.graphOverride()
                : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());

        StudioVariant variant = resolveVariant(doc, req != null ? req.variantId() : null);
        GraphValidationReport validation = validator.validate(doc, studio.getBaseCurrency());

        String baseCurr = doc.baseCurrency() != null && !doc.baseCurrency().isBlank()
                ? doc.baseCurrency().toUpperCase(Locale.ROOT)
                : studio.getBaseCurrency();
        int horizon = doc.timeHorizon() != null && doc.timeHorizon().count() != null
                ? Math.max(1, Math.min(24, doc.timeHorizon().count())) : 12;

        AiDecisionStudioRun run = new AiDecisionStudioRun();
        run.setStudio(studio);
        run.setVersionId(studio.getActiveVersionId());
        run.setBusiness(business);
        run.setTriggeredBy(user);
        run.setVariantId(variant != null ? variant.id() : "var-base");
        run.setVariantName(variant != null ? variant.name() : "Base Case");
        run.setIdempotencyKey(req != null && req.idempotencyKey() != null && !req.idempotencyKey().isBlank() ? req.idempotencyKey().trim() : null);
        run.setBaseCurrency(baseCurr);
        run.setHorizonMonths(horizon);
        run.setMonteCarloSeed(req != null && req.seed() != null && req.seed() > 0 ? req.seed() : 42L);
        run.setMonteCarloPaths(req != null && req.monteCarloPaths() != null ? Math.max(100, Math.min(5000, req.monteCarloPaths())) : 1000);

        if (!validation.valid()) {
            run.setStatus("FAILED");
            run.setStartedAt(Instant.now());
            run.setCompletedAt(Instant.now());
            run.setDurationMs(0L);
            run.setErrorMessage("Graph validation failed before execution.");
            try {
                run.setValidationErrorsJson(objectMapper.writeValueAsString(validation.issues()));
            } catch (Exception ignored) {}
            AiDecisionStudioRun failed = runRepository.save(run);
            return toRunDto(failed);
        }

        boolean asyncMode = req != null && Boolean.TRUE.equals(req.async());
        if (asyncMode && asyncExecutor != null) {
            run.setStatus("QUEUED");
            AiDecisionStudioRun queued = runRepository.save(run);
            UUID runId = queued.getId();
            asyncExecutor.execute(() -> executeAndPersist(runId, business, doc, validation, variant, req.seed(), req.monteCarloPaths(), isAr));
            return toRunDto(queued);
        }

        run.setStatus("RUNNING");
        run.setStartedAt(Instant.now());
        AiDecisionStudioRun saved = runRepository.save(run);
        return executeAndPersistInternal(saved, business, doc, validation, variant, req != null ? req.seed() : null, req != null ? req.monteCarloPaths() : null, isAr);
    }

    @Transactional
    public void executeAndPersist(
            UUID runId, Business business, StudioGraphDocument doc, GraphValidationReport validation,
            StudioVariant variant, Long seed, Integer mcPaths, boolean isAr
    ) {
        AiDecisionStudioRun run = runRepository.findById(runId).orElse(null);
        if (run == null || cancelledRunIds.contains(runId)) {
            if (run != null) {
                run.setStatus("CANCELLED");
                run.setCompletedAt(Instant.now());
                runRepository.save(run);
            }
            return;
        }
        run.setStatus("RUNNING");
        run.setStartedAt(Instant.now());
        runRepository.save(run);
        executeAndPersistInternal(run, business, doc, validation, variant, seed, mcPaths, isAr);
    }

    private StudioRunDTO executeAndPersistInternal(
            AiDecisionStudioRun run, Business business, StudioGraphDocument doc, GraphValidationReport validation,
            StudioVariant variant, Long requestedSeed, Integer requestedMcPaths, boolean isAr
    ) {
        long startNs = System.nanoTime();
        Collection<UUID> attachmentIds = extractAttachmentIds(doc);
        LoadedBusinessSnapshot snap = snapshotLoader.loadReadOnlySnapshot(
                business, run.getHorizonMonths(), run.getBaseCurrency(), attachmentIds
        );

        ExecutedStudioGraph exec = executionEngine.execute(doc, validation, snap, variant, requestedSeed, requestedMcPaths, isAr);
        if (cancelledRunIds.contains(run.getId())) {
            run.setStatus("CANCELLED");
            run.setCompletedAt(Instant.now());
            return toRunDto(runRepository.save(run));
        }

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        run.setDurationMs(durMs);
        run.setCompletedAt(Instant.now());
        run.setMonteCarloSeed(exec.monteCarloSeed());
        run.setMonteCarloPaths(exec.monteCarloPaths());
        try {
            run.setSnapshotMetadataJson(objectMapper.writeValueAsString(exec.snapshotMetadata()));
            run.setValidationErrorsJson(objectMapper.writeValueAsString(validation.issues()));
        } catch (Exception ignored) {}

        if (exec.succeeded() && exec.resultPayload() != null) {
            run.setStatus("SUCCEEDED");
            run.setVerdict(exec.resultPayload().verdict());
            run.setEndingScenario(exec.resultPayload().endingScenario());
            run.setNetImpact(exec.resultPayload().netScenarioImpact());
            run.setDeficitProbabilityPct(exec.resultPayload().deficitProbabilityPct());
            try {
                run.setResultSummaryJson(objectMapper.writeValueAsString(exec.resultPayload()));
            } catch (Exception e) {
                throw new IllegalStateException("Failed to serialize run result payload", e);
            }
        } else {
            run.setStatus("FAILED");
            run.setErrorMessage(exec.errorMessage());
        }

        AiDecisionStudioRun persistedRun = runRepository.save(run);
        persistNodeTraces(persistedRun, exec.nodeTraces());
        return toRunDto(persistedRun);
    }

    private void persistNodeTraces(AiDecisionStudioRun run, List<NodeExecutionRecord> traces) {
        if (traces == null || traces.isEmpty()) return;
        List<AiDecisionStudioNodeRun> entities = new ArrayList<>(traces.size());
        for (NodeExecutionRecord t : traces) {
            AiDecisionStudioNodeRun e = new AiDecisionStudioNodeRun();
            e.setRun(run);
            e.setNodeId(t.nodeId());
            e.setNodeType(t.nodeType());
            e.setNodeLabel(t.nodeLabel());
            e.setExecutionOrder(t.executionOrder());
            e.setStatus(t.status());
            e.setFormulaDescription(t.formulaDescription());
            e.setErrorMessage(t.errorMessage());
            e.setDurationMs(t.durationMs());
            try {
                e.setInputsSummaryJson(objectMapper.writeValueAsString(t.inputsSummary()));
                e.setOutputsSummaryJson(objectMapper.writeValueAsString(t.outputsSummary()));
                e.setEvidenceJson(objectMapper.writeValueAsString(t.evidence()));
                e.setWarningsJson(objectMapper.writeValueAsString(t.warnings()));
            } catch (Exception ignored) {}
            entities.add(e);
        }
        nodeRunRepository.saveAll(entities);
    }

    @Transactional(readOnly = true)
    public List<StudioRunDTO> listRuns(String userEmail, UUID studioId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        studioService.loadOwnedStudio(studioId, business.getId());
        return runRepository.findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(studioId, business.getId())
                .stream().map(this::toRunDto).toList();
    }

    @Transactional(readOnly = true)
    public StudioRunDTO getRun(String userEmail, UUID studioId, UUID runId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudioRun run = runRepository.findByIdAndStudioIdAndBusinessId(runId, studioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Studio run not found"));
        return toRunDto(run);
    }

    @Transactional(readOnly = true)
    public List<StudioNodeTraceDTO> getRunTrace(String userEmail, UUID studioId, UUID runId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        runRepository.findByIdAndStudioIdAndBusinessId(runId, studioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Studio run not found"));

        return nodeRunRepository.findAllByRunIdOrderByExecutionOrderAsc(runId).stream()
                .map(n -> new StudioNodeTraceDTO(
                        n.getId(),
                        n.getNodeId(),
                        n.getNodeType(),
                        n.getNodeLabel(),
                        n.getExecutionOrder(),
                        n.getStatus(),
                        readMap(n.getInputsSummaryJson()),
                        readMap(n.getOutputsSummaryJson()),
                        n.getFormulaDescription(),
                        readEvidence(n.getEvidenceJson()),
                        readStringList(n.getWarningsJson()),
                        n.getErrorMessage(),
                        n.getDurationMs()
                ))
                .toList();
    }

    @Transactional
    public StudioRunDTO cancelRun(String userEmail, UUID studioId, UUID runId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudioRun run = runRepository.findByIdAndStudioIdAndBusinessId(runId, studioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Studio run not found"));
        if ("QUEUED".equals(run.getStatus()) || "RUNNING".equals(run.getStatus())) {
            cancelledRunIds.add(runId);
            run.setStatus("CANCELLED");
            run.setCompletedAt(Instant.now());
            run = runRepository.save(run);
        }
        return toRunDto(run);
    }

    @Transactional
    public StudioCompareResponseDTO compareRuns(String userEmail, UUID studioId, CompareStudioRunsRequest req, String lang) {
        boolean isAr = lang != null && lang.toLowerCase(Locale.ROOT).startsWith("ar");
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        List<StudioRunDTO> targetRuns = new ArrayList<>();
        if (req.runIds() != null && !req.runIds().isEmpty()) {
            List<AiDecisionStudioRun> loaded = runRepository.findAllByIdInAndBusinessId(req.runIds(), business.getId());
            for (AiDecisionStudioRun r : loaded) {
                if ("SUCCEEDED".equals(r.getStatus())) {
                    targetRuns.add(toRunDto(r));
                }
            }
        } else if (req.variantIds() != null && !req.variantIds().isEmpty()) {
            for (String vid : req.variantIds()) {
                targetRuns.add(startRun(userEmail, studioId, new RunStudioRequest(
                        req.inlineCompareGraph(), vid, 42L, 1000, false, null, false
                ), lang));
            }
        }

        if (targetRuns.size() < 2 || targetRuns.size() > 4) {
            throw new IllegalArgumentException("Provide between 2 and 4 completed runs or variants to compare.");
        }

        Set<String> snapshotDates = new HashSet<>();
        List<StudioRunCompareColumnDTO> cols = new ArrayList<>();
        for (StudioRunDTO r : targetRuns) {
            StudioRunResultPayloadDTO p = r.result();
            if (p == null) continue;
            Instant snapTs = r.snapshotMetadata() != null ? r.snapshotMetadata().snapshotTimestamp() : r.createdAt();
            if (snapTs != null) snapshotDates.add(snapTs.toString().substring(0, 10));

            cols.add(new StudioRunCompareColumnDTO(
                    r.id(),
                    r.variantName() != null ? r.variantName() : "Run",
                    r.variantName(),
                    r.baseCurrency(),
                    snapTs,
                    p.verdict(),
                    p.endingBaseline(),
                    p.endingScenario(),
                    p.netScenarioImpact(),
                    p.lowestCashPoint(),
                    p.deficitProbabilityPct(),
                    p.valueAtRiskP10(),
                    p.endingP50(),
                    p.endingP90(),
                    p.breakevenMonth(),
                    p.runwayMonths(),
                    p.monthlyProjections()
            ));
        }

        boolean differs = snapshotDates.size() > 1;
        String noticeEn = differs
                ? "Caution: compared runs were executed on different source-snapshot dates (" + String.join(", ", snapshotDates) + ")."
                : "All compared runs share the same source-snapshot date for fair side-by-side comparison.";
        String noticeAr = differs
                ? "تنبيه: تم تشغيل هذه الجولات بتواريخ لقطات مالية مختلفة (" + String.join("، ", snapshotDates) + ")."
                : "تستخدم جميع الجولات المقارنة نفس تاريخ اللقطة المالية لعدالة المقارنة.";

        List<String> notes = new ArrayList<>();
        if (cols.size() >= 2) {
            StudioRunCompareColumnDTO first = cols.get(0);
            StudioRunCompareColumnDTO second = cols.get(1);
            notes.add("Ending cash delta (" + second.label() + " vs " + first.label() + "): "
                    + second.endingScenario().subtract(first.endingScenario()) + " " + studio.getBaseCurrency());
        }

        return new StudioCompareResponseDTO(
                studio.getBaseCurrency(), differs, noticeEn, noticeAr, cols, notes, null, null
        );
    }

    @Transactional
    public StudioShareDTO createShare(String userEmail, UUID studioId, CreateShareRequest req) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        UUID runId = req.runId();
        AiDecisionStudioRun run = runId != null
                ? runRepository.findByIdAndStudioIdAndBusinessId(runId, studioId, business.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Run not found"))
                : runRepository.findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(studioId, business.getId())
                    .stream().findFirst().orElse(null);

        StudioRunDTO runDto = run != null ? toRunDto(run) : null;
        StudioGraphDocument graphDoc = studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());

        int hours = req.expiresInHours() != null ? Math.max(1, Math.min(168, req.expiresInHours())) : 48;
        Instant expiresAt = Instant.now().plus(hours, ChronoUnit.HOURS);

        byte[] tokenBytes = new byte[24];
        secureRandom.nextBytes(tokenBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        String tokenHash = sha256Hex(rawToken);

        String title = req.title() != null && !req.title().isBlank() ? req.title().trim() : studio.getName() + " Snapshot";

        // Store strictly sanitized snapshot JSON (zero raw transaction rows, zero PII)
        StudioShareSnapshotViewDTO view = new StudioShareSnapshotViewDTO(
                title, studio.getName(), studio.getBaseCurrency(),
                graphDoc.timeHorizon() != null && graphDoc.timeHorizon().count() != null ? graphDoc.timeHorizon().count() : 12,
                expiresAt,
                runDto != null ? runDto.snapshotMetadata() : null,
                graphDoc,
                runDto != null ? runDto.result() : null
        );

        AiDecisionStudioShare share = new AiDecisionStudioShare();
        share.setStudio(studio);
        share.setRunId(run != null ? run.getId() : null);
        share.setBusiness(business);
        share.setCreatedBy(user);
        share.setShareTokenHash(tokenHash);
        share.setTitle(title);
        share.setExpiresAt(expiresAt);
        try {
            share.setSnapshotJson(objectMapper.writeValueAsString(view));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize share snapshot", e);
        }

        AiDecisionStudioShare saved = shareRepository.save(share);
        return new StudioShareDTO(saved.getId(), studioId, saved.getRunId(), saved.getTitle(), rawToken, saved.getExpiresAt(), saved.isRevoked(), saved.getCreatedAt());
    }

    @Transactional
    public void revokeShare(String userEmail, UUID studioId, UUID shareId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudioShare share = shareRepository.findByIdAndStudioIdAndBusinessId(shareId, studioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Share snapshot not found"));
        share.setRevoked(true);
        shareRepository.save(share);
    }

    @Transactional(readOnly = true)
    public StudioShareSnapshotViewDTO getShareSnapshot(String userEmail, String rawToken) {
        // Requires authenticated caller; enforces active business ownership OR valid unexpired non-revoked snapshot
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudioShare share = shareRepository.findByShareTokenHash(sha256Hex(rawToken))
                .orElseThrow(() -> new ResourceNotFoundException("Share snapshot not found"));
        if (!share.getBusiness().getId().equals(business.getId())) {
            throw new com.afab.common.exception.ForbiddenException("Share snapshot belongs to a different business workspace.");
        }
        if (share.isRevoked() || share.getExpiresAt().isBefore(Instant.now())) {
            throw new IllegalStateException("Share snapshot has expired or been revoked.");
        }
        try {
            return objectMapper.readValue(share.getSnapshotJson(), StudioShareSnapshotViewDTO.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to read share snapshot", e);
        }
    }

    public StudioRunDTO toRunDto(AiDecisionStudioRun r) {
        StudioRunResultPayloadDTO payload = null;
        SnapshotMetadataDTO snap = null;
        List<ValidationIssue> valIssues = List.of();
        try {
            if (r.getResultSummaryJson() != null && !r.getResultSummaryJson().isBlank() && !"{}".equals(r.getResultSummaryJson())) {
                payload = objectMapper.readValue(r.getResultSummaryJson(), StudioRunResultPayloadDTO.class);
            }
            if (r.getSnapshotMetadataJson() != null && !r.getSnapshotMetadataJson().isBlank() && !"{}".equals(r.getSnapshotMetadataJson())) {
                snap = objectMapper.readValue(r.getSnapshotMetadataJson(), SnapshotMetadataDTO.class);
            }
            if (r.getValidationErrorsJson() != null && !r.getValidationErrorsJson().isBlank()) {
                valIssues = objectMapper.readValue(r.getValidationErrorsJson(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}
        return new StudioRunDTO(
                r.getId(), r.getStudio().getId(), r.getVersionId(), r.getVariantId(), r.getVariantName(),
                r.getStatus(), r.getBaseCurrency(), r.getHorizonMonths(), r.getMonteCarloSeed(),
                r.getMonteCarloPaths(), snap, payload, valIssues, r.getErrorMessage(),
                r.getDurationMs(), r.getStartedAt(), r.getCompletedAt(), r.getCreatedAt()
        );
    }

    private StudioVariant resolveVariant(StudioGraphDocument doc, String variantId) {
        if (doc.variants() == null || doc.variants().isEmpty()) return null;
        if (variantId != null && !variantId.isBlank()) {
            return doc.variants().stream()
                    .filter(v -> variantId.equals(v.id()) || variantId.equalsIgnoreCase(v.kind()))
                    .findFirst().orElse(doc.variants().get(0));
        }
        return doc.variants().get(0);
    }

    private Collection<UUID> extractAttachmentIds(StudioGraphDocument doc) {
        Set<UUID> ids = new LinkedHashSet<>();
        if (doc.nodes() == null) return ids;
        for (StudioNode n : doc.nodes()) {
            if ("afab.data.imported_document".equals(n.type()) && n.parameters() != null) {
                Object raw = n.parameters().get("attachmentId");
                if (raw != null && !String.valueOf(raw).isBlank()) {
                    try { ids.add(UUID.fromString(String.valueOf(raw).trim())); } catch (Exception ignored) {}
                }
            }
        }
        return ids;
    }

    private Map<String, Object> readMap(String json) {
        try { return objectMapper.readValue(json, new TypeReference<>() {}); } catch (Exception e) { return Map.of(); }
    }

    private List<AiEvidenceItem> readEvidence(String json) {
        try { return objectMapper.readValue(json, new TypeReference<>() {}); } catch (Exception e) { return List.of(); }
    }

    private List<String> readStringList(String json) {
        try { return objectMapper.readValue(json, new TypeReference<>() {}); } catch (Exception e) { return List.of(); }
    }

    private String sha256Hex(String val) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] dig = md.digest(val.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : dig) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
