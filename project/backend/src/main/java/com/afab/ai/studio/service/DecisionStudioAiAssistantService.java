package com.afab.ai.studio.service;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.AiStagedAttachment;
import com.afab.ai.domain.AiStagedAttachmentRepository;
import com.afab.ai.domain.AiToolAudit;
import com.afab.ai.domain.AiToolAuditRepository;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayHealth;
import com.afab.ai.gateway.AiModelGateway.GatewayMessage;
import com.afab.ai.studio.domain.AiDecisionStudio;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import static com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.ai.studio.engine.StudioSnapshotLoader;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.user.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decision Flow Studio AI Assistant powered by Ollama Gemma 4 (gemma4:e4b).
 * Strictly enforces:
 * - Server-validated node registry whitelist & parameter bounds.
 * - Read-only access to completed runs and tenant-scoped snapshots.
 * - Mandatory human approval via applyApprovedProposal before persisting changes.
 * - Graceful deterministic fallback when Ollama is offline or unavailable.
 */
@Service
public class DecisionStudioAiAssistantService {

    private static final Logger log = LoggerFactory.getLogger(DecisionStudioAiAssistantService.class);
    private static final Pattern THINK_BLOCK = Pattern.compile("(?is)<think>.*?</think>");
    private static final Pattern NUMBER_NEAR_PCT = Pattern.compile("(-?\\d+(?:\\.\\d+)?)\\s*%");

    private final CurrentBusinessService currentBusinessService;
    private final DecisionStudioService studioService;
    private final DecisionStudioRunService runService;
    private final DecisionStudioRegistry registry;
    private final FinancialGraphValidator validator;
    private final StudioSnapshotLoader snapshotLoader;
    private final AiStagedAttachmentRepository attachmentRepository;
    private final AiToolAuditRepository toolAuditRepository;
    private final AiModelGateway modelGateway;
    private final AiProperties aiProperties;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    public DecisionStudioAiAssistantService(
            CurrentBusinessService currentBusinessService,
            DecisionStudioService studioService,
            DecisionStudioRunService runService,
            DecisionStudioRegistry registry,
            FinancialGraphValidator validator,
            StudioSnapshotLoader snapshotLoader,
            AiStagedAttachmentRepository attachmentRepository,
            AiToolAuditRepository toolAuditRepository,
            @Autowired(required = false) AiModelGateway modelGateway,
            @Autowired(required = false) AiProperties aiProperties
    ) {
        this.currentBusinessService = currentBusinessService;
        this.studioService = studioService;
        this.runService = runService;
        this.registry = registry;
        this.validator = validator;
        this.snapshotLoader = snapshotLoader;
        this.attachmentRepository = attachmentRepository;
        this.toolAuditRepository = toolAuditRepository;
        this.modelGateway = modelGateway;
        this.aiProperties = aiProperties;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 1. Natural Language Describe -> Validated Draft Graph
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional
    public StudioAiProposalDTO composeGraph(
            String userEmail, UUID studioId, StudioAiComposeRequest req, String lang
    ) {
        long startNs = System.nanoTime();
        boolean isAr = isArabic(lang);
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());
        String prompt = req != null && req.prompt() != null ? req.prompt().trim() : "";
        if (prompt.isBlank()) {
            throw new IllegalArgumentException("Prompt is required to draft a financial model.");
        }

        LoadedBusinessSnapshot snap = snapshotLoader.loadReadOnlySnapshot(business, 12, studio.getBaseCurrency(), List.of());

        ComposeIntentSpec spec = extractIntentWithGemmaOrFallback(prompt, snap, isAr);
        StudioGraphDocument draft = buildValidatedDraftFromIntent(studio.getBaseCurrency(), prompt, spec, isAr);
        GraphValidationReport report = validator.validate(draft, studio.getBaseCurrency());

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        recordAudit(business, user, "studio_ai_compose", prompt, report.valid() ? "DRAFT_VALID" : "DRAFT_WARNINGS", "PROPOSED", durMs);

        List<AiEvidenceItem> refs = List.of(
                new AiEvidenceItem("SUMMARY", business.getId().toString(),
                        isAr ? "متوسط الإيرادات والمصروفات الفعلية" : "Trailing 3m Ledger Baseline",
                        studio.getBaseCurrency(),
                        snap.trailing3mAvgRev().subtract(snap.trailing3mAvgExp()), studio.getBaseCurrency(), snap.startYm().toString(), "/dashboard/decision-lab")
        );

        String summaryText = spec.summary() != null && !spec.summary().isBlank()
                ? spec.summary()
                : (isAr
                    ? String.format("تم إعداد مسودة نموذج لمدة %d شهراً تشمل العقد المسجلة بناءً على خط الأساس الفعلي (%s %s/شهر). راجع العقد واضغط اعتماد لتطبيقها.",
                        spec.horizonMonths(), snap.trailing3mAvgRev(), studio.getBaseCurrency())
                    : String.format("Prepared a %d-month validated draft graph anchored to your trailing baseline (%s %s/mo revenue). Review nodes and approve to load onto the canvas.",
                        spec.horizonMonths(), snap.trailing3mAvgRev(), studio.getBaseCurrency()));

        return new StudioAiProposalDTO(
                UUID.randomUUID().toString(),
                "CREATE_GRAPH",
                summaryText,
                draft,
                report.valid(),
                report.issues(),
                List.of(),
                spec.questions(),
                spec.warnings(),
                refs,
                spec.aiAvailable() ? "HIGH" : "MEDIUM",
                spec.modelUsed(),
                spec.aiAvailable(),
                promptVersion(),
                durMs
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 2. Explain Selected Node or Completed Run
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional
    public StudioAiProposalDTO explainNodeOrRun(
            String userEmail, UUID studioId, StudioAiExplainRequest req, String lang
    ) {
        long startNs = System.nanoTime();
        boolean isAr = isArabic(lang);
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        StudioGraphDocument doc = req != null && req.currentGraph() != null
                ? req.currentGraph()
                : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());

        UUID targetRunId = req != null ? req.runId() : null;
        if (targetRunId == null) {
            List<StudioRunDTO> runs = runService.listRuns(userEmail, studioId);
            if (!runs.isEmpty()) targetRunId = runs.get(0).id();
        }

        StudioRunDTO run = targetRunId != null ? runService.getRun(userEmail, studioId, targetRunId) : null;
        List<StudioNodeTraceDTO> trace = targetRunId != null ? runService.getRunTrace(userEmail, studioId, targetRunId) : List.of();
        String targetNodeId = req != null ? req.nodeId() : null;

        StudioNode selectedNode = targetNodeId != null && doc.nodes() != null
                ? doc.nodes().stream().filter(n -> targetNodeId.equals(n.id())).findFirst().orElse(null) : null;
        StudioNodeTraceDTO selectedTrace = targetNodeId != null
                ? trace.stream().filter(t -> targetNodeId.equals(t.nodeId())).findFirst().orElse(null) : null;

        String deterministic = buildDeterministicNodeExplanation(selectedNode, selectedTrace, run, isAr);
        String narrative = deterministic;
        String usedModel = "deterministic-trace-v1";
        boolean aiUsed = false;

        if (isGemmaReady()) {
            try {
                String contextPayload = objectMapper.writeValueAsString(Map.of(
                        "studioName", studio.getName(),
                        "baseCurrency", studio.getBaseCurrency(),
                        "selectedNode", selectedNode != null ? selectedNode.label() + " (" + selectedNode.type() + ")" : "Full Model",
                        "formula", selectedTrace != null && selectedTrace.formulaDescription() != null ? selectedTrace.formulaDescription() : "",
                        "inputs", selectedTrace != null ? selectedTrace.inputsSummary() : Map.of(),
                        "outputs", selectedTrace != null ? selectedTrace.outputsSummary() : Map.of(),
                        "runVerdict", run != null && run.result() != null ? run.result().verdict() : "NOT_RUN",
                        "endingScenario", run != null && run.result() != null ? run.result().endingScenario() : BigDecimal.ZERO,
                        "question", req != null && req.question() != null ? req.question() : ""
                ));
                GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                        aiProperties.getChatModel(),
                        List.of(
                                GatewayMessage.system(isAr
                                        ? "أنت مساعد النمذجة المالية في AFAB. اشرح بدقة طريقة حساب العقدة باستخدام الأرقام والمعادلة المرفقة فقط دون تغيير أو اختراع أي رقم."
                                        : "You are AFAB Decision Studio's financial explainer. Explain the node calculation concisely using ONLY the supplied server numbers, units, and formula. Never alter or invent any figure."),
                                GatewayMessage.user((isAr ? "اشرح بالعربية:\n" : "Explain clearly:\n") + contextPayload)
                        ),
                        List.of(), 4096, 360, false
                ));
                if (res != null && res.content() != null && !res.content().isBlank()) {
                    String cleaned = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                    if (!cleaned.isBlank()) {
                        narrative = cleaned;
                        usedModel = res.model();
                        aiUsed = true;
                    }
                }
            } catch (Exception e) {
                log.debug("Gemma explain fallback engaged cleanly: {}", e.getMessage());
            }
        }

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        recordAudit(business, user, "studio_ai_explain", targetNodeId != null ? targetNodeId : "model", "SUCCEEDED", "READ_ONLY", durMs);

        return new StudioAiProposalDTO(
                UUID.randomUUID().toString(),
                "EXPLAIN_NODE",
                narrative,
                null,
                true,
                List.of(),
                List.of(),
                List.of(),
                selectedTrace != null ? selectedTrace.warnings() : List.of(),
                selectedTrace != null ? selectedTrace.evidence() : List.of(),
                aiUsed ? "HIGH" : "HIGH",
                usedModel,
                aiUsed,
                promptVersion(),
                durMs
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 3. Diagnose Graph + Recommend Ranked Parameter Patches
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional
    public StudioAiProposalDTO diagnoseAndSuggest(
            String userEmail, UUID studioId, StudioAiSuggestRequest req, String lang
    ) {
        long startNs = System.nanoTime();
        boolean isAr = isArabic(lang);
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        StudioGraphDocument doc = req != null && req.currentGraph() != null
                ? req.currentGraph()
                : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());

        GraphValidationReport val = validator.validate(doc, studio.getBaseCurrency());
        UUID runId = req != null ? req.runId() : null;
        if (runId == null) {
            List<StudioRunDTO> runs = runService.listRuns(userEmail, studioId);
            if (!runs.isEmpty()) runId = runs.get(0).id();
        }
        StudioRunDTO run = runId != null ? runService.getRun(userEmail, studioId, runId) : null;

        List<StudioAiPatchOp> patches = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        for (ValidationIssue issue : val.issues()) {
            warnings.add(isAr ? issue.messageAr() : issue.messageEn());
        }

        // Deterministic rule-grounded parameter improvement suggestions
        if (doc.nodes() != null) {
            for (StudioNode n : doc.nodes()) {
                Map<String, Object> p = n.parameters() != null ? n.parameters() : Map.of();
                if ("afab.assumption.hire_employee".equals(n.type())) {
                    int startM = toInt(p.get("startMonth"), 1);
                    if (run != null && run.result() != null && "DEFICIT_RISK".equals(run.result().verdict()) && startM < 4) {
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "startMonth", startM, Math.min(6, startM + 2),
                                "Delay hiring start month to reduce immediate trough pressure (" + run.result().lowestCashPoint() + " " + studio.getBaseCurrency() + ").",
                                "تأجيل شهر بدء التوظيف لتخفيف الضغط النقدي الفوري.", null, null
                        ));
                    }
                } else if ("afab.assumption.expense_change".equals(n.type())) {
                    double chg = toDouble(p.get("changePct"), 0.0);
                    if (run != null && run.result() != null && !"AFFORDABLE".equals(run.result().verdict()) && chg > -10.0) {
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "changePct", chg, Math.max(-25.0, chg - 10.0),
                                "Test a 10% operating cost discipline lever to narrow deficit risk (" + run.result().deficitProbabilityPct() + "%).",
                                "اختبار خفض المصروفات التشغيلية بنسبة 10% لتقليص احتمال العجز.", null, null
                        ));
                    }
                } else if ("afab.assumption.cash_reserve".equals(n.type()) && toDouble(p.get("amount"), 0.0) == 0.0) {
                    patches.add(new StudioAiPatchOp(
                            "UPDATE_PARAM", n.id(), n.type(), "amount", 0.0, 15000.0,
                            "Add a hypothetical 15,000 cash buffer assumption to measure true runway cushion.",
                            "إضافة احتياطي نقدي افتراضي لاختبار هامش الأمان والسيولة.", null, null
                    ));
                }
            }
        }

        StringBuilder summary = new StringBuilder();
        String usedModel = "deterministic-diagnostics-v1";
        boolean aiUsed = false;

        if (!val.valid()) {
            summary.append(isAr ? "يحتوي النموذج على " + val.errorCount() + " أخطاء تحقق تحتاج إلى إصلاح قبل التشغيل."
                    : "Graph has " + val.errorCount() + " structural validation error(s) preventing execution.");
        } else if (run != null && run.result() != null) {
            summary.append(isAr
                    ? String.format("التشخيص: الحالة %s، أدنى سيولة %s %s، احتمال العجز %.1f%%.",
                        run.result().verdict(), run.result().lowestCashPoint(), studio.getBaseCurrency(), run.result().deficitProbabilityPct())
                    : String.format("Diagnosis: verdict=%s, lowest trough=%s %s, deficit probability=%.1f%%.",
                        run.result().verdict(), run.result().lowestCashPoint(), studio.getBaseCurrency(), run.result().deficitProbabilityPct()));
        } else {
            summary.append(isAr ? "النموذج سليم هيكلياً وجاهز للتشغيل." : "Model graph is structurally valid and ready to execute.");
        }

        if (isGemmaReady() && val.valid()) {
            try {
                GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                        aiProperties.getChatModel(),
                        List.of(
                                GatewayMessage.system(isAr
                                        ? "لخص تشخيص النموذج المالي واقترح تعديلاً عملياً واحداً في جملتين بالعربية استناداً إلى الأرقام المعطاة فقط."
                                        : "Summarize model health diagnosis and the proposed adjustment rationale in 2 concise English sentences using only supplied figures."),
                                GatewayMessage.user("Diagnosis=" + summary + " | Goal=" + (req != null && req.goal() != null ? req.goal() : "Resilience") + " | PatchCount=" + patches.size())
                        ),
                        List.of(), 4096, 220, false
                ));
                if (res != null && res.content() != null && !res.content().isBlank()) {
                    String cleaned = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                    if (!cleaned.isBlank()) {
                        summary = new StringBuilder(cleaned);
                        usedModel = res.model();
                        aiUsed = true;
                    }
                }
            } catch (Exception ignored) {}
        }

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        recordAudit(business, user, "studio_ai_suggest", studioId.toString(), "SUCCEEDED", "PROPOSED", durMs);

        return new StudioAiProposalDTO(
                UUID.randomUUID().toString(),
                val.valid() ? "SUGGEST_PATCH" : "DIAGNOSE_GRAPH",
                summary.toString(),
                null,
                val.valid(),
                val.issues(),
                patches,
                List.of(),
                warnings,
                List.of(),
                aiUsed ? "HIGH" : "MEDIUM",
                usedModel,
                aiUsed,
                promptVersion(),
                durMs
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 4. Explicit Human Approval Gate -> Validated Apply & Save
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional
    public StudioDetailDTO applyApprovedProposal(
            String userEmail, UUID studioId, ApplyAiProposalRequest req
    ) {
        long startNs = System.nanoTime();
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        StudioGraphDocument targetGraph;
        if (req.approvedGraphDraft() != null) {
            targetGraph = req.approvedGraphDraft();
        } else {
            StudioGraphDocument base = req.baseGraph() != null
                    ? req.baseGraph()
                    : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());
            targetGraph = applyPatchesToGraph(base, req.approvedPatches());
        }

        GraphValidationReport report = validator.validate(targetGraph, studio.getBaseCurrency());
        if (!report.valid()) {
            String msg = report.issues().stream().filter(i -> "ERROR".equals(i.severity()))
                    .map(ValidationIssue::messageEn).findFirst().orElse("Proposed graph failed validation.");
            throw new IllegalArgumentException("Cannot apply invalid AI proposal: " + msg);
        }

        String preservedName = studio.getName() != null && !studio.getName().isBlank()
                && !"Untitled Decision Studio".equals(studio.getName())
                ? studio.getName()
                : targetGraph.name();
        StudioDetailDTO updated = studioService.saveDraft(userEmail, studioId, new SaveDraftRequest(
                preservedName,
                studio.getDescription(),
                studio.getDraftVersion(),
                req.saveVersionSnapshot(),
                req.changeSummary() != null && !req.changeSummary().isBlank()
                        ? req.changeSummary().trim()
                        : "Applied approved AI Studio proposal",
                targetGraph
        ));

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        recordAudit(business, user, "studio_ai_apply_proposal", req.proposalId() != null ? req.proposalId() : "manual", "SUCCEEDED", "APPROVED", durMs);
        return updated;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 5. Document Model & Executive Summary
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional
    public StudioAiProposalDTO documentRun(
            String userEmail, UUID studioId, StudioAiDocumentRequest req, String lang
    ) {
        boolean isAr = isArabic(lang);
        StudioExplainWrapper res = new StudioExplainWrapper(explainNodeOrRun(
                userEmail,
                studioId,
                new StudioAiExplainRequest(null, req != null ? req.runId() : null,
                        isAr ? "أنشئ توثيقاً تنفيذياً شاملاً للافتراضات والمخاطر والمؤشرات الرئيسية."
                             : "Create a structured executive model documentation listing assumptions, key KPIs, sensitivity risks, and caveats.",
                        req != null ? req.currentGraph() : null),
                lang
        ));
        return res.toDocumentIntent();
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 6. Import Staging Preview & Column Mapping (Zero Live Ledger Writes)
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public ImportPreviewMappingDTO previewAndMapImport(
            String userEmail, UUID studioId, MapImportRequest req, String lang
    ) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        studioService.loadOwnedStudio(studioId, business.getId());
        if (req == null || req.attachmentId() == null) {
            throw new IllegalArgumentException("attachmentId is required.");
        }
        AiStagedAttachment att = attachmentRepository.findByIdAndBusinessId(req.attachmentId(), business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Staged attachment not found for current business."));

        String raw = att.getExtractedText() != null ? att.getExtractedText() : "";
        boolean scannedOrTrunc = raw.contains("scanned") || raw.contains("Truncated") || raw.length() >= 13500;
        String notice = scannedOrTrunc
                ? (isAr ? "تحذير: قد يكون المستند مقطوعاً عند الحد الأقصى أو ممسوحاً ضوئياً دون نص محدد؛ راجع القيم قبل الاعتماد."
                        : "Extraction caveat: file may be truncated at row/page caps or lack selectable text. Confirm mapped values carefully.")
                : (isAr ? "تم استخراج البيانات في منطقة النمذجة المعزولة فقط ولن تُضاف إلى دفتر السجلات الحي."
                        : "Data parsed into studio snapshot sandbox only; live transactions and invoices remain untouched.");

        String[] lines = raw.split("\\r?\\n");
        List<String> headers = new ArrayList<>();
        List<Map<String, String>> previewRows = new ArrayList<>();
        if (lines.length >= 1 && !lines[0].isBlank()) {
            String[] hdrArr = lines[0].split("[,;\\t]");
            for (String h : hdrArr) headers.add(h.trim());
            for (int i = 1; i < Math.min(lines.length, 26); i++) {
                if (lines[i].isBlank()) continue;
                String[] cols = lines[i].split("[,;\\t]");
                Map<String, String> row = new LinkedHashMap<>();
                for (int c = 0; c < Math.min(headers.size(), cols.length); c++) {
                    row.put(headers.get(c), cols[c].trim());
                }
                previewRows.add(row);
            }
        }

        Map<String, String> suggestedMap = new LinkedHashMap<>();
        for (String h : headers) {
            String low = h.toLowerCase(Locale.ROOT);
            if (low.contains("date") || low.contains("month") || low.contains("تاريخ")) suggestedMap.putIfAbsent("date", h);
            else if (low.contains("amount") || low.contains("total") || low.contains("net") || low.contains("مبلغ")) suggestedMap.putIfAbsent("amount", h);
            else if (low.contains("curr") || low.contains("عملة")) suggestedMap.putIfAbsent("currency", h);
            else if (low.contains("cat") || low.contains("type") || low.contains("فئة")) suggestedMap.putIfAbsent("category", h);
            else if (low.contains("desc") || low.contains("note") || low.contains("customer")) suggestedMap.putIfAbsent("description", h);
        }
        if (req.confirmedColumnMapping() != null && !req.confirmedColumnMapping().isEmpty()) {
            suggestedMap.putAll(req.confirmedColumnMapping());
        }

        String amountCol = suggestedMap.get("amount");
        int valid = 0, skipped = 0;
        BigDecimal totalIn = BigDecimal.ZERO, totalOut = BigDecimal.ZERO;
        for (Map<String, String> row : previewRows) {
            if (amountCol == null || !row.containsKey(amountCol)) {
                skipped++;
                continue;
            }
            try {
                BigDecimal val = new BigDecimal(row.get(amountCol).replaceAll("[^0-9.-]", ""));
                valid++;
                if (val.compareTo(BigDecimal.ZERO) >= 0) totalIn = totalIn.add(val);
                else totalOut = totalOut.add(val.abs());
            } catch (Exception e) {
                skipped++;
            }
        }

        String targetCurr = req.targetCurrency() != null && !req.targetCurrency().isBlank()
                ? req.targetCurrency().toUpperCase(Locale.ROOT)
                : business.getCurrency();

        return new ImportPreviewMappingDTO(
                att.getId(), att.getOriginalFilename(), att.getContentType(),
                scannedOrTrunc, notice, headers, previewRows, suggestedMap,
                new StudioRuntimeValueSummary(valid, skipped, totalIn.setScale(2, RoundingMode.HALF_UP), totalOut.setScale(2, RoundingMode.HALF_UP), targetCurr)
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Internal Helpers: Gemma Structured Schema & Validated Graph Synthesis
    // ═══════════════════════════════════════════════════════════════════════

    private record ComposeIntentSpec(
            int horizonMonths,
            int hireHeadcount,
            double monthlySalaryPerHire,
            int hireStartMonth,
            double revenueChangePct,
            double expenseChangePct,
            double marketingMonthlySpend,
            double marketingLift,
            double startingCashReserve,
            int customerDelayDays,
            String fxCurrency,
            double fxShockPct,
            String summary,
            List<String> questions,
            List<String> warnings,
            String modelUsed,
            boolean aiAvailable
    ) {}

    private ComposeIntentSpec extractIntentWithGemmaOrFallback(String prompt, LoadedBusinessSnapshot snap, boolean isAr) {
        if (isGemmaReady()) {
            try {
                Map<String, Object> schema = Map.of(
                        "type", "object",
                        "required", List.of("horizonMonths", "hireHeadcount", "revenueChangePct", "expenseChangePct", "summary"),
                        "properties", Map.ofEntries(
                                Map.entry("horizonMonths", Map.of("type", "integer")),
                                Map.entry("hireHeadcount", Map.of("type", "integer")),
                                Map.entry("monthlySalaryPerHire", Map.of("type", "number")),
                                Map.entry("hireStartMonth", Map.of("type", "integer")),
                                Map.entry("revenueChangePct", Map.of("type", "number")),
                                Map.entry("expenseChangePct", Map.of("type", "number")),
                                Map.entry("marketingMonthlySpend", Map.of("type", "number")),
                                Map.entry("marketingLift", Map.of("type", "number")),
                                Map.entry("startingCashReserve", Map.of("type", "number")),
                                Map.entry("customerDelayDays", Map.of("type", "integer")),
                                Map.entry("fxCurrency", Map.of("type", "string")),
                                Map.entry("fxShockPct", Map.of("type", "number")),
                                Map.entry("summary", Map.of("type", "string"))
                        )
                );

                String sys = "Extract numeric financial model assumptions from the user's what-if scenario description into the exact JSON schema. "
                        + "If a lever is not mentioned, return 0 for numbers/counts and '' for fxCurrency. Base currency is " + snap.baseCurrency()
                        + ", trailing monthly revenue avg is " + snap.trailing3mAvgRev() + ", trailing expense avg is " + snap.trailing3mAvgExp() + ". "
                        + "Write 'summary' in " + (isAr ? "Arabic." : "English.");

                GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                        aiProperties.getChatModel(),
                        List.of(GatewayMessage.system(sys), GatewayMessage.user(prompt)),
                        List.of(), 4096, 420, false, schema
                ));
                if (res != null && res.content() != null && !res.content().isBlank()) {
                    JsonNode j = objectMapper.readTree(res.content().trim());
                    return new ComposeIntentSpec(
                            clamp(j.path("horizonMonths").asInt(12), 1, 24),
                            clamp(j.path("hireHeadcount").asInt(0), 0, 50),
                            Math.max(0.0, j.path("monthlySalaryPerHire").asDouble(0.0)),
                            clamp(j.path("hireStartMonth").asInt(1), 1, 24),
                            clampD(j.path("revenueChangePct").asDouble(0.0), -95.0, 200.0),
                            clampD(j.path("expenseChangePct").asDouble(0.0), -80.0, 200.0),
                            Math.max(0.0, j.path("marketingMonthlySpend").asDouble(0.0)),
                            Math.max(0.0, j.path("marketingLift").asDouble(0.0)),
                            Math.max(0.0, j.path("startingCashReserve").asDouble(0.0)),
                            clamp(j.path("customerDelayDays").asInt(0), 0, 180),
                            j.path("fxCurrency").asText(""),
                            clampD(j.path("fxShockPct").asDouble(0.0), -60.0, 100.0),
                            j.path("summary").asText(""),
                            List.of(),
                            List.of(),
                            res.model(),
                            true
                    );
                }
            } catch (Exception e) {
                log.debug("Gemma structured compose fallback engaged cleanly: {}", e.getMessage());
            }
        }

        // Deterministic offline fallback keyword extraction
        String low = prompt.toLowerCase(Locale.ROOT);
        int horizon = low.contains("6") && (low.contains("month") || low.contains("أشهر")) ? 6
                : (low.contains("18") ? 18 : 12);
        int hires = (low.contains("hire") || low.contains("employee") || low.contains("توظيف") || low.contains("موظف"))
                ? ((low.contains("two") || low.contains("2 ") || low.contains("موظفين")) ? 2 : 1) : 0;
        double salary = hires > 0 ? 2500.0 : 0.0;
        double revPct = 0.0;
        double expPct = 0.0;
        double mktSpend = 0.0;
        Matcher m = NUMBER_NEAR_PCT.matcher(low);
        while (m.find()) {
            double v = Double.parseDouble(m.group(1));
            int s = Math.max(0, m.start() - 30);
            String win = low.substring(s, Math.min(low.length(), m.end() + 20));
            if (win.contains("rev") || win.contains("sales") || win.contains("drop") || win.contains("declin") || win.contains("تراجع")) {
                revPct = (win.contains("drop") || win.contains("declin") || win.contains("down") || win.contains("تراجع"))
                        ? -Math.abs(v) : v;
            } else if (win.contains("market") || win.contains("cost") || win.contains("exp") || win.contains("تسويق")) {
                expPct = v;
            }
        }
        if (low.contains("market") || low.contains("تسويق")) mktSpend = 1000.0;
        int delay = (low.contains("delay") || low.contains("تأخير") || low.contains("متأخر")) ? 45 : 0;

        return new ComposeIntentSpec(
                horizon, hires, salary, 1, revPct, expPct, mktSpend, 0.0, 0.0, delay, "", 0.0,
                "", List.of(),
                List.of(isAr ? "نموذج الذكاء الاصطناعي المحلي غير متصل؛ تم إنشاء المسودة بالمحلل الحتمي."
                             : "Ollama local LLM unavailable; draft generated via deterministic parser fallback."),
                "deterministic-compose-fallback", false
        );
    }

    private StudioGraphDocument buildValidatedDraftFromIntent(
            String baseCurrency, String prompt, ComposeIntentSpec spec, boolean isAr
    ) {
        List<StudioNode> nodes = new ArrayList<>();
        List<StudioEdge> edges = new ArrayList<>();

        nodes.add(node("n-base", "afab.data.baseline", "Business Baseline", 60, 140,
                Map.of("lookbackMonths", 3, "startingCashOverride", spec.startingCashReserve()), "finance-source"));

        String inflowNode = "n-base", inflowPort = "monthlyRevenueSeries";
        String outflowNode = "n-base", outflowPort = "monthlyExpenseSeries";

        if (spec.hireHeadcount() > 0) {
            nodes.add(node("n-hire", "afab.assumption.hire_employee", "Hire Plan (x" + spec.hireHeadcount() + ")", 370, 260,
                    Map.of("headcount", spec.hireHeadcount(),
                            "monthlyGrossSalary", spec.monthlySalaryPerHire() > 0 ? spec.monthlySalaryPerHire() : 2500.0,
                            "employerOverheadPct", 15.0,
                            "startMonth", spec.hireStartMonth(),
                            "oneTimeOnboardingCost", 500.0 * spec.hireHeadcount(),
                            "expectedMonthlyRevenueUplift", 0.0,
                            "rampUpMonths", 2), "assumption"));
            edges.add(edge("e-hire-exp", "n-base", "monthlyExpenseSeries", "n-hire", "baselineExpenses"));
            edges.add(edge("e-hire-rev", "n-base", "monthlyRevenueSeries", "n-hire", "baselineRevenue"));
            outflowNode = "n-hire";
            outflowPort = "adjustedExpenseSeries";
            inflowNode = "n-hire";
            inflowPort = "adjustedRevenueSeries";
        }

        if (spec.revenueChangePct() != 0.0) {
            nodes.add(node("n-rev", "afab.assumption.revenue_change", "Revenue Adjustment", 370, 60,
                    Map.of("changePct", spec.revenueChangePct(), "extraMonthlyAmount", spec.marketingLift(),
                            "startMonth", 1, "rampUpMonths", spec.marketingLift() > 0 ? 2 : 0, "durationMonths", 0), "assumption"));
            edges.add(edge("e-rev-in", inflowNode, inflowPort, "n-rev", "baseRevenue"));
            inflowNode = "n-rev";
            inflowPort = "adjustedSeries";
        }

        if (spec.expenseChangePct() != 0.0 || spec.marketingMonthlySpend() > 0.0) {
            nodes.add(node("n-exp", "afab.assumption.expense_change", "Expense / Marketing Lever", 370, 440,
                    Map.of("changePct", spec.expenseChangePct(), "fixedMonthlyDelta", spec.marketingMonthlySpend(),
                            "oneTimeCost", 0.0, "oneTimeMonth", 1, "startMonth", 1), "assumption"));
            edges.add(edge("e-exp-in", outflowNode, outflowPort, "n-exp", "baseExpenses"));
            outflowNode = "n-exp";
            outflowPort = "adjustedSeries";
        }

        nodes.add(node("n-inv", "afab.data.invoices", "Open AR Invoices", 60, 360, Map.of("scope", "OPEN"), "finance-source"));

        nodes.add(node("n-proj", "afab.calc.cashflow_projection", "Cash Flow Projection", 710, 190,
                Map.of("includeOpenInvoices", true), "calculation"));
        edges.add(edge("e-p1", "n-base", "cashReserve", "n-proj", "startingCash"));
        edges.add(edge("e-p2", inflowNode, inflowPort, "n-proj", "inflowSeries"));
        edges.add(edge("e-p3", outflowNode, outflowPort, "n-proj", "outflowSeries"));
        edges.add(edge("e-p4", "n-inv", "invoices", "n-proj", "invoices"));

        if (spec.customerDelayDays() > 0) {
            nodes.add(node("n-del", "afab.assumption.customer_event", "Collection Delay Event", 370, 560,
                    Map.of("mode", "COLLECTION_DELAY", "delayDays", spec.customerDelayDays()), "assumption"));
            edges.add(edge("e-del-in", "n-base", "monthlyRevenueSeries", "n-del", "baseRevenue"));
            edges.add(edge("e-del-out", "n-del", "delayDays", "n-proj", "delayDays"));
        }

        nodes.add(node("n-mc", "afab.sim.monte_carlo", "Monte Carlo (1,000 Paths)", 1020, 150,
                Map.of("paths", 1000, "seed", 42), "simulation"));
        edges.add(edge("e-mc", "n-proj", "scenarioResult", "n-mc", "scenarioResult"));

        nodes.add(node("n-kpi", "afab.output.kpi_card", "Scenario Verdict KPI", 1340, 80,
                Map.of("metric", "ENDING_SCENARIO"), "output"));
        nodes.add(node("n-chart", "afab.output.chart_view", "Cashflow Fan Chart", 1340, 240,
                Map.of("chartType", "FAN_AREA"), "output"));
        nodes.add(node("n-table", "afab.output.report_table", "Monthly Projection Table", 1340, 400,
                Map.of("includeForecastVsActual", true), "output"));

        edges.add(edge("e-ok", "n-mc", "enrichedResult", "n-kpi", "source"));
        edges.add(edge("e-oc", "n-mc", "enrichedResult", "n-chart", "scenarioResult"));
        edges.add(edge("e-ot", "n-mc", "enrichedResult", "n-table", "scenarioResult"));

        return new StudioGraphDocument(
                CURRENT_SCHEMA_VERSION, null,
                isAr ? "مسودة نموذج الذكاء الاصطناعي" : "AI Draft Financial Model",
                baseCurrency,
                new TimeHorizonSpec("MONTH", spec.horizonMonths()),
                nodes, edges, List.of(),
                List.of(new StudioAnnotation("note-ai", "AI Draft — review and approve parameters before relying on outcomes.", new NodePosition(60, 40), "ai")),
                List.of(new StudioVariant("var-base", "Base Case", "BASE", "Drafted from prompt", Map.of())),
                new GraphMetadata("ai-compose", null, prompt.substring(0, Math.min(200, prompt.length())), null)
        );
    }

    private StudioGraphDocument applyPatchesToGraph(StudioGraphDocument base, List<StudioAiPatchOp> patches) {
        if (patches == null || patches.isEmpty()) return base;
        List<StudioNode> updatedNodes = new ArrayList<>();
        if (base.nodes() != null) {
            for (StudioNode n : base.nodes()) {
                Map<String, Object> params = n.parameters() != null ? new LinkedHashMap<>(n.parameters()) : new LinkedHashMap<>();
                for (StudioAiPatchOp op : patches) {
                    if ("UPDATE_PARAM".equals(op.op()) && n.id().equals(op.targetNodeId()) && op.parameterKey() != null) {
                        params.put(op.parameterKey(), op.afterValue());
                    }
                }
                updatedNodes.add(new StudioNode(n.id(), n.type(), n.typeVersion(), n.label(), n.position(), params, n.disabled(), n.groupId(), n.ui()));
            }
        }
        return new StudioGraphDocument(
                base.schemaVersion(), base.studioId(), base.name(), base.baseCurrency(), base.timeHorizon(),
                updatedNodes, base.edges(), base.groups(), base.annotations(), base.variants(), base.metadata()
        );
    }

    private String buildDeterministicNodeExplanation(
            StudioNode node, StudioNodeTraceDTO trace, StudioRunDTO run, boolean isAr
    ) {
        if (trace != null) {
            if (isAr) {
                return String.format("العقدة '%s' (%s) بحالة %s. المعادلة/المنهجية: %s.",
                        trace.nodeLabel(), trace.nodeType(), trace.status(),
                        trace.formulaDescription() != null ? trace.formulaDescription() : "-");
            }
            return String.format("Node '%s' (%s) executed with status %s. Calculation: %s.",
                    trace.nodeLabel(), trace.nodeType(), trace.status(),
                    trace.formulaDescription() != null ? trace.formulaDescription() : "-");
        }
        if (run != null && run.result() != null) {
            StudioRunResultPayloadDTO r = run.result();
            if (isAr) {
                return String.format("النتيجة الإجمالية (%s): النقد النهائي %s %s، صافي الأثر %s %s، أدنى سيولة %s %s، احتمال العجز %.1f%%.",
                        r.verdict(), r.endingScenario(), run.baseCurrency(), r.netScenarioImpact(), run.baseCurrency(),
                        r.lowestCashPoint(), run.baseCurrency(), r.deficitProbabilityPct());
            }
            return String.format("Model verdict %s: ending cash %s %s, net delta %s %s, lowest cash %s %s (%s), deficit probability %.1f%%.",
                    r.verdict(), r.endingScenario(), run.baseCurrency(), r.netScenarioImpact(), run.baseCurrency(),
                    r.lowestCashPoint(), run.baseCurrency(), r.lowestCashMonth(), r.deficitProbabilityPct());
        }
        return isAr ? "شغّل النموذج أو حدد عقدة لعرض التفسير المالي الدقيق."
                : "Run the studio model or select a node to inspect deterministic calculations and evidence.";
    }

    private boolean isGemmaReady() {
        if (modelGateway == null || aiProperties == null || !aiProperties.isEnabled()) return false;
        try {
            GatewayHealth h = modelGateway.checkHealth();
            return h != null && h.reachable() && h.chatModelReady();
        } catch (Exception e) {
            return false;
        }
    }

    private void recordAudit(Business biz, User user, String toolName, String argsRaw, String status, String approvalStatus, long durMs) {
        if (toolAuditRepository == null) return;
        try {
            AiToolAudit audit = new AiToolAudit();
            audit.setBusiness(biz);
            audit.setUser(user);
            audit.setToolName(toolName);
            audit.setArgumentsHash(sha256Hex(argsRaw));
            audit.setResultStatus(status);
            audit.setApprovalStatus(approvalStatus);
            audit.setDurationMs(durMs);
            toolAuditRepository.save(audit);
        } catch (Exception ignored) {}
    }

    private StudioNode node(String id, String type, String label, double x, double y, Map<String, Object> params, String color) {
        return new StudioNode(id, type, 1, label, new NodePosition(x, y), new LinkedHashMap<>(params), false, null, new NodeUiMeta(false, color, ""));
    }

    private StudioEdge edge(String id, String sn, String sp, String tn, String tp) {
        return new StudioEdge(id, sn, sp, tn, tp, null);
    }

    private String promptVersion() {
        return aiProperties != null && aiProperties.getPromptVersion() != null ? aiProperties.getPromptVersion() : "studio-v1.0";
    }

    private boolean isArabic(String lang) {
        return lang != null && lang.trim().toLowerCase(Locale.ROOT).startsWith("ar");
    }

    private int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    private double clampD(double v, double min, double max) {
        return Math.max(min, Math.min(max, v));
    }

    private int toInt(Object o, int def) {
        if (o == null) return def;
        try { return Integer.parseInt(String.valueOf(o).split("\\.")[0]); } catch (Exception e) { return def; }
    }

    private double toDouble(Object o, double def) {
        if (o == null) return def;
        try { return Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return def; }
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] b = md.digest((input != null ? input : "").getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte x : b) sb.append(String.format("%02x", x));
            return sb.toString();
        } catch (Exception e) {
            return "hash_err";
        }
    }

    private record StudioExplainWrapper(StudioAiProposalDTO src) {
        StudioAiProposalDTO toDocumentIntent() {
            return new StudioAiProposalDTO(
                    src.proposalId(), "SUMMARIZE_RUN", src.summary(), src.graphDraft(), src.draftValid(),
                    src.draftValidationIssues(), src.patches(), src.questions(), src.warnings(), src.evidenceRefs(),
                    src.confidence(), src.aiModel(), src.aiAvailable(), src.promptVersion(), src.latencyMs()
            );
        }
    }
}
