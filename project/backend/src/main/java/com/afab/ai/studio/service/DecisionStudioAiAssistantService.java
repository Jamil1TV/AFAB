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
import com.afab.ai.studio.model.FinancialPortType;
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

        // 1. Structural auto-wiring & validation repair (missing required inputs / isolated assumption nodes)
        List<StudioAiPatchOp> structuralPatches = generateStructuralRepairPatches(doc, val);
        patches.addAll(structuralPatches);

        // 2. Deterministic rule-grounded parameter improvement suggestions
        boolean isStressed = run != null && run.result() != null && !"AFFORDABLE".equals(run.result().verdict());
        boolean isDeficitRisk = run != null && run.result() != null && "DEFICIT_RISK".equals(run.result().verdict());
        if (doc.nodes() != null) {
            for (StudioNode n : doc.nodes()) {
                Map<String, Object> p = n.parameters() != null ? n.parameters() : Map.of();
                if ("afab.assumption.hire_employee".equals(n.type())) {
                    int headcount = toInt(p.get("headcount"), 1);
                    int startM = toInt(p.get("startMonth"), 1);
                    if (isStressed && headcount > 1) {
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "headcount", headcount, 1,
                                "Scale down immediate headcount from " + headcount + " to 1 hire to cut recurring payroll burn.",
                                "تقليص التوظيف الفوري من " + headcount + " إلى موظف واحد لتخفيف حرق الرواتب.", null, null
                        ));
                    }
                    if (isDeficitRisk && startM < 4) {
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "startMonth", startM, Math.min(6, startM + 3),
                                "Delay hiring start month to reduce immediate trough pressure (" + run.result().lowestCashPoint() + " " + studio.getBaseCurrency() + ").",
                                "تأجيل شهر بدء التوظيف لتخفيف الضغط النقدي الفوري.", null, null
                        ));
                    }
                } else if ("afab.assumption.expense_change".equals(n.type())) {
                    double chg = toDouble(p.get("changePct"), 0.0);
                    if (isStressed && chg > -10.0) {
                        double suggestedChg = chg > 10.0 ? -5.0 : Math.max(-25.0, chg - 10.0);
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "changePct", chg, suggestedChg,
                                "Cut operating cost expansion (" + chg + "% → " + suggestedChg + "%) to lower deficit probability (" + run.result().deficitProbabilityPct() + "%).",
                                "خفض تضخم المصروفات التشغيلية (" + chg + "% → " + suggestedChg + "%) لتقليص احتمال العجز.", null, null
                        ));
                    }
                } else if ("afab.assumption.customer_event".equals(n.type())) {
                    int delay = toInt(p.get("delayDays"), 0);
                    if (isStressed && delay > 30) {
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "delayDays", delay, 25,
                                "Enforce AR collection follow-up to pull receivable slippage from " + delay + " days down to 25 days.",
                                "تشديد تحصيل الفواتير لتقليص تأخر السداد من " + delay + " إلى 25 يوماً.", null, null
                        ));
                    }
                } else if ("afab.assumption.revenue_change".equals(n.type())) {
                    double revChg = toDouble(p.get("changePct"), 0.0);
                    if (isStressed && revChg < -10.0) {
                        double recoveredRevChg = Math.min(-5.0, revChg + 14.0);
                        patches.add(new StudioAiPatchOp(
                                "UPDATE_PARAM", n.id(), n.type(), "changePct", revChg, recoveredRevChg,
                                "Deploy retention & pricing defense levers to narrow revenue contraction from " + revChg + "% to " + recoveredRevChg + "%.",
                                "تطبيق خطة استبقاء وتسعير لتقليص انكماش المبيعات من " + revChg + "% إلى " + recoveredRevChg + "%.", null, null
                        ));
                    }
                } else if ("afab.assumption.cash_reserve".equals(n.type()) && toDouble(p.get("amount"), 0.0) == 0.0) {
                    patches.add(new StudioAiPatchOp(
                            "UPDATE_PARAM", n.id(), n.type(), "amount", 0.0, 25000.0,
                            "Allocate a 25,000 opening liquidity buffer to absorb early trough pressure.",
                            "تخصيص احتياطي سيولة افتتاحي بقيمة 25,000 لامتصاص العجز المبكر.", null, null
                    ));
                }
            }
        }

        StudioGraphDocument patchedPreviewDoc = !patches.isEmpty() ? applyPatchesToGraph(doc, patches) : null;
        GraphValidationReport postPatchValidation = patchedPreviewDoc != null
                ? validator.validate(patchedPreviewDoc, studio.getBaseCurrency())
                : val;

        StringBuilder summary = new StringBuilder();
        String usedModel = "deterministic-diagnostics-v2";
        boolean aiUsed = false;

        if (!val.valid()) {
            if (!structuralPatches.isEmpty() && postPatchValidation.valid()) {
                summary.append(isAr
                        ? "يحتوي النموذج على " + val.errorCount() + " أخطاء تحقق. أعدّ المساعد خطة ربط تلقائي من " + structuralPatches.size() + " خطوة لإصلاح المدخلات المفقودة وتشغيل المحاكاة فوراً."
                        : "Graph has " + val.errorCount() + " structural error(s). Auto-wiring generated " + structuralPatches.size() + " structural patch(es) to supply missing inputs and make the flow runnable.");
            } else {
                summary.append(isAr ? "يحتوي النموذج على " + val.errorCount() + " أخطاء تحقق تحتاج إلى إصلاح قبل التشغيل."
                        : "Graph has " + val.errorCount() + " structural validation error(s) preventing execution.");
            }
        } else if (run != null && run.result() != null) {
            summary.append(isAr
                    ? String.format("التشخيص: الحالة %s، النقد النهائي %s %s، أدنى سيولة %s %s، احتمال العجز %.1f%%.",
                        run.result().verdict(), run.result().endingScenario(), studio.getBaseCurrency(),
                        run.result().lowestCashPoint(), studio.getBaseCurrency(), run.result().deficitProbabilityPct())
                    : String.format("Diagnosis: verdict=%s, ending=%s %s, lowest trough=%s %s, deficit probability=%.1f%%.",
                        run.result().verdict(), run.result().endingScenario(), studio.getBaseCurrency(),
                        run.result().lowestCashPoint(), studio.getBaseCurrency(), run.result().deficitProbabilityPct()));
        } else if (!structuralPatches.isEmpty()) {
            summary.append(isAr
                    ? "تم اكتشاف عقد غير موصولة؛ يمكنك تطبيق " + structuralPatches.size() + " تعديلات ربط تلقائي لدمجها في المسار المالي."
                    : "Detected isolated block(s); apply the " + structuralPatches.size() + " auto-wire patch(es) to connect them into the cashflow pipeline.");
        } else {
            summary.append(isAr ? "النموذج سليم هيكلياً وجاهز للتشغيل." : "Model graph is structurally valid and ready to execute.");
        }

        if (isGemmaReady()) {
            try {
                String patchPreview = patches.stream()
                        .map(pt -> switch (pt.op()) {
                            case "ADD_NODE" -> "ADD_NODE(" + pt.targetNodeId() + ":" + pt.targetNodeType() + ")";
                            case "ADD_EDGE" -> "ADD_EDGE(" + (pt.edgeToAdd() != null ? pt.edgeToAdd().sourceNodeId() + "." + pt.edgeToAdd().sourcePortId() + "->" + pt.edgeToAdd().targetNodeId() + "." + pt.edgeToAdd().targetPortId() : pt.targetNodeId()) + ")";
                            case "REMOVE_EDGE" -> "REMOVE_EDGE(" + pt.targetNodeId() + ")";
                            default -> pt.targetNodeId() + "." + pt.parameterKey() + ": " + pt.beforeValue() + "->" + pt.afterValue();
                        })
                        .reduce((a, b) -> a + "; " + b).orElse("none");
                String issuePreview = warnings.isEmpty() ? "none" : String.join(" | ", warnings.subList(0, Math.min(5, warnings.size())));
                GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                        aiProperties.getChatModel(),
                        List.of(
                                GatewayMessage.system(isAr
                                        ? "أنت مستشار القرارات المالية في AFAB. اشرح سبب تعثر أو أخطاء النموذج ثم وضّح أثر التعديلات المقترحة في 3 جمل عملية بالعربية باستخدام الأرقام المعطاة فقط."
                                        : "You are AFAB Decision Studio's financial turnaround advisor. Using ONLY the supplied diagnosis, issues, and recovery patches, explain what is breaking the cashflow/graph and why the proposed fixes help in 3 concise actionable sentences."),
                                GatewayMessage.user("BaseDiagnosis=" + summary + " | Issues=" + issuePreview
                                        + " | Goal=" + (req != null && req.goal() != null ? req.goal() : "Liquidity Recovery")
                                        + " | ProposedPatches=" + patchPreview)
                        ),
                        List.of(), 4096, 300, false
                ));
                if (res != null && res.content() != null && !res.content().isBlank()) {
                    String cleaned = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                    if (!cleaned.isBlank()) {
                        summary = new StringBuilder(cleaned);
                        usedModel = res.model();
                        aiUsed = true;
                    }
                }
            } catch (Exception e) {
                log.debug("Gemma suggest fallback engaged cleanly: {}", e.getMessage());
            }
        }

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        recordAudit(business, user, "studio_ai_suggest", studioId.toString(), "SUCCEEDED", "PROPOSED", durMs);

        return new StudioAiProposalDTO(
                UUID.randomUUID().toString(),
                val.valid() ? "SUGGEST_PATCH" : "DIAGNOSE_GRAPH",
                summary.toString(),
                null,
                postPatchValidation.valid(),
                postPatchValidation.issues(),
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

    /**
     * Generates deterministic, non-cyclic structural auto-wiring & missing-provider patches
     * for graphs with MISSING_REQUIRED_INPUT errors or isolated assumption blocks.
     */
    private List<StudioAiPatchOp> generateStructuralRepairPatches(
            StudioGraphDocument doc, GraphValidationReport val
    ) {
        if (doc == null || doc.nodes() == null || doc.nodes().isEmpty()) {
            return List.of();
        }
        List<StudioNode> workingNodes = new ArrayList<>(doc.nodes());
        List<StudioEdge> workingEdges = new ArrayList<>(doc.edges() != null ? doc.edges() : List.of());

        Set<String> usedNodeIds = new LinkedHashSet<>();
        workingNodes.forEach(n -> usedNodeIds.add(n.id()));
        Set<String> usedEdgeIds = new LinkedHashSet<>();
        workingEdges.forEach(e -> usedEdgeIds.add(e.id()));

        List<StudioAiPatchOp> removeEdgeOps = new ArrayList<>();
        List<StudioAiPatchOp> addNodeOps = new ArrayList<>();
        List<StudioAiPatchOp> addEdgeOps = new ArrayList<>();

        // Process existing active nodes in topological category priority so upstream blocks wire first
        List<StudioNode> sortedExisting = new ArrayList<>(workingNodes);
        sortedExisting.sort(Comparator.comparingInt(this::categoryOrder).thenComparing(StudioNode::id));

        for (StudioNode target : sortedExisting) {
            if (Boolean.TRUE.equals(target.disabled())) continue;
            wireMissingInputsRecursively(
                    target, workingNodes, workingEdges, usedNodeIds, usedEdgeIds,
                    addNodeOps, addEdgeOps, 0
            );
        }

        // Also splice isolated ASSUMPTION nodes (whose optional inputs weren't connected) into baseline -> proj flow
        if (workingNodes.size() > 1) {
            for (StudioNode iso : new ArrayList<>(workingNodes)) {
                if (Boolean.TRUE.equals(iso.disabled())) continue;
                NodeTypeDescriptor isoDesc = registry.findNode(iso.type()).orElse(null);
                if (isoDesc == null || !"ASSUMPTION".equals(isoDesc.category())) continue;
                boolean hasOutgoing = workingEdges.stream()
                        .anyMatch(e -> e.sourceNodeId().equals(iso.id()));
                if (hasOutgoing) continue;

                // Connect optional baseline inputs if missing
                for (NodePortSpec inPort : isoDesc.inputs()) {
                    if (!hasIncomingEdge(workingEdges, iso.id(), inPort.id())) {
                        StudioNode baseSource = findExistingNodeByType(workingNodes, "afab.data.baseline");
                        if (baseSource != null) {
                            NodePortSpec matchOut = pickBestCompatibleOutput(
                                    baseSource, registry.findNode(baseSource.type()).orElse(null),
                                    inPort, workingNodes, workingEdges, iso.id()
                            );
                            if (matchOut != null) {
                                appendEdgePatch(baseSource, matchOut.id(), iso, inPort.id(),
                                        workingEdges, usedEdgeIds, addEdgeOps,
                                        "Wire " + isoDesc.titleEn() + " input from Business Baseline.",
                                        "ربط مدخل " + isoDesc.titleAr() + " ببيانات خط الأساس.");
                            }
                        }
                    }
                }
                // Splice assumption adjusted series into Cash Flow Projection if present
                StudioNode proj = findExistingNodeByType(workingNodes, "afab.calc.cashflow_projection");
                if (proj != null && !wouldCreateCycle(workingEdges, iso.id(), proj.id())) {
                    spliceAssumptionIntoProjection(iso, isoDesc, proj, workingNodes, workingEdges, usedEdgeIds, removeEdgeOps, addEdgeOps);
                }
            }
        }

        if (removeEdgeOps.isEmpty() && addNodeOps.isEmpty() && addEdgeOps.isEmpty()) {
            return List.of();
        }
        List<StudioAiPatchOp> ordered = new ArrayList<>();
        ordered.addAll(removeEdgeOps);
        ordered.addAll(addNodeOps);
        ordered.addAll(addEdgeOps);
        return ordered;
    }

    private void wireMissingInputsRecursively(
            StudioNode target,
            List<StudioNode> workingNodes,
            List<StudioEdge> workingEdges,
            Set<String> usedNodeIds,
            Set<String> usedEdgeIds,
            List<StudioAiPatchOp> addNodeOps,
            List<StudioAiPatchOp> addEdgeOps,
            int depth
    ) {
        if (depth > 4) return;
        NodeTypeDescriptor targetDesc = registry.findNode(target.type()).orElse(null);
        if (targetDesc == null) return;

        for (NodePortSpec inPort : targetDesc.inputs()) {
            if (!inPort.required() || hasIncomingEdge(workingEdges, target.id(), inPort.id())) {
                continue;
            }
            CompatibleMatch existingMatch = findBestCompatibleMatch(target, inPort, workingNodes, workingEdges);
            if (existingMatch != null) {
                appendEdgePatch(
                        existingMatch.node(), existingMatch.port().id(),
                        target, inPort.id(),
                        workingEdges, usedEdgeIds, addEdgeOps,
                        "Auto-wire '" + existingMatch.port().labelEn() + "' to '" + targetDesc.titleEn() + "." + inPort.labelEn() + "'.",
                        "ربط تلقائي لمنفذ '" + existingMatch.port().labelAr() + "' مع '" + inPort.labelAr() + "'."
                );
                continue;
            }

            // No compatible provider exists yet on canvas -> spawn canonical provider block upstream
            String canonicalType = pickCanonicalProviderType(inPort);
            if (canonicalType == null) continue;
            NodeTypeDescriptor providerDesc = registry.findNode(canonicalType).orElse(null);
            if (providerDesc == null) continue;

            StudioNode spawned = buildSpawnedNode(providerDesc, target, workingNodes, usedNodeIds, depth);
            workingNodes.add(spawned);
            addNodeOps.add(new StudioAiPatchOp(
                    "ADD_NODE", spawned.id(), spawned.type(), null, null, spawned.label(),
                    "Add missing upstream '" + providerDesc.titleEn() + "' block to supply '" + inPort.labelEn() + "'.",
                    "إضافة عقدة '" + providerDesc.titleAr() + "' المفقودة لتزويد '" + inPort.labelAr() + "'.",
                    spawned, null
            ));

            // Ensure any required inputs of the newly spawned provider (e.g. spawned cashflow_projection) are satisfied too
            wireMissingInputsRecursively(
                    spawned, workingNodes, workingEdges, usedNodeIds, usedEdgeIds,
                    addNodeOps, addEdgeOps, depth + 1
            );

            NodePortSpec spawnedOut = pickBestCompatibleOutput(
                    spawned, providerDesc, inPort, workingNodes, workingEdges, target.id()
            );
            if (spawnedOut != null) {
                appendEdgePatch(
                        spawned, spawnedOut.id(), target, inPort.id(),
                        workingEdges, usedEdgeIds, addEdgeOps,
                        "Connect spawned '" + providerDesc.titleEn() + "." + spawnedOut.labelEn() + "' to '" + targetDesc.titleEn() + "." + inPort.labelEn() + "'.",
                        "توصيل '" + providerDesc.titleAr() + "' إلى '" + targetDesc.titleAr() + "'."
                );
            }
        }
    }

    private void spliceAssumptionIntoProjection(
            StudioNode assumption,
            NodeTypeDescriptor assumpDesc,
            StudioNode proj,
            List<StudioNode> workingNodes,
            List<StudioEdge> workingEdges,
            Set<String> usedEdgeIds,
            List<StudioAiPatchOp> removeEdgeOps,
            List<StudioAiPatchOp> addEdgeOps
    ) {
        boolean hireHasRevUplift = "afab.assumption.hire_employee".equals(assumption.type())
                && assumption.parameters() != null
                && toDouble(assumption.parameters().get("expectedMonthlyRevenueUplift"), 0.0) > 0.0;

        for (NodePortSpec outPort : assumpDesc.outputs()) {
            if (outPort.portType() != FinancialPortType.MONEY_SERIES) continue;
            String outId = outPort.id().toLowerCase(Locale.ROOT);
            String targetPortId = null;
            if (outId.contains("expense") || ("afab.assumption.expense_change".equals(assumption.type()) && "adjustedseries".equals(outId))) {
                targetPortId = "outflowSeries";
            } else if ((!"afab.assumption.hire_employee".equals(assumption.type()) || hireHasRevUplift)
                    && (outId.contains("revenue") || ("afab.assumption.revenue_change".equals(assumption.type()) && "adjustedseries".equals(outId)))) {
                targetPortId = "inflowSeries";
            }
            if (targetPortId == null) continue;

            final String dstPort = targetPortId;
            StudioEdge directFromBase = workingEdges.stream()
                    .filter(e -> e.targetNodeId().equals(proj.id()) && e.targetPortId().equals(dstPort))
                    .findFirst().orElse(null);

            if (directFromBase != null) {
                boolean srcIsBaseline = "afab.data.baseline".equals(
                        findNodeById(workingNodes, directFromBase.sourceNodeId()).map(StudioNode::type).orElse(null));
                if (!srcIsBaseline) continue;
                removeEdgeOps.add(new StudioAiPatchOp(
                        "REMOVE_EDGE", directFromBase.id(), proj.type(), dstPort, directFromBase.sourceNodeId(), assumption.id(),
                        "Re-route baseline series through '" + assumpDesc.titleEn() + "' before projection.",
                        "إعادة توجيه السلسلة الأساسية عبر '" + assumpDesc.titleAr() + "' قبل الإسقاط النقدي.",
                        null, directFromBase
                ));
                workingEdges.remove(directFromBase);
            }
            if (!hasIncomingEdge(workingEdges, proj.id(), dstPort)) {
                appendEdgePatch(
                        assumption, outPort.id(), proj, dstPort,
                        workingEdges, usedEdgeIds, addEdgeOps,
                        "Wire '" + assumpDesc.titleEn() + "' output into Cash Flow Projection.",
                        "ربط مخرج '" + assumpDesc.titleAr() + "' مع الإسقاط النقدي."
                );
            }
        }
    }

    private Optional<StudioNode> findNodeById(List<StudioNode> nodes, String nodeId) {
        return nodes.stream().filter(n -> nodeId.equals(n.id())).findFirst();
    }

    private record CompatibleMatch(StudioNode node, NodePortSpec port, int score) {}

    private CompatibleMatch findBestCompatibleMatch(
            StudioNode target, NodePortSpec targetInPort,
            List<StudioNode> candidates, List<StudioEdge> workingEdges
    ) {
        CompatibleMatch best = null;
        for (StudioNode cand : candidates) {
            if (cand.id().equals(target.id()) || Boolean.TRUE.equals(cand.disabled())) continue;
            if (wouldCreateCycle(workingEdges, cand.id(), target.id())) continue;
            NodeTypeDescriptor candDesc = registry.findNode(cand.type()).orElse(null);
            if (candDesc == null) continue;
            NodePortSpec matchedOut = pickBestCompatibleOutput(cand, candDesc, targetInPort, candidates, workingEdges, target.id());
            if (matchedOut == null) continue;
            int score = scoreCandidatePort(cand, candDesc, matchedOut, targetInPort, workingEdges);
            if (best == null || score > best.score()) {
                best = new CompatibleMatch(cand, matchedOut, score);
            }
        }
        return best;
    }

    private NodePortSpec pickBestCompatibleOutput(
            StudioNode cand, NodeTypeDescriptor candDesc, NodePortSpec targetInPort,
            List<StudioNode> ignoredNodes, List<StudioEdge> workingEdges, String targetNodeId
    ) {
        if (candDesc == null) return null;
        NodePortSpec best = null;
        int bestScore = Integer.MIN_VALUE;
        for (NodePortSpec out : candDesc.outputs()) {
            if (!FinancialPortType.isTypeCompatible(out.portType(), targetInPort.portType(), targetInPort.acceptedTypes())) {
                continue;
            }
            int s = scoreCandidatePort(cand, candDesc, out, targetInPort, workingEdges);
            if (s > bestScore) {
                bestScore = s;
                best = out;
            }
        }
        return best;
    }

    private int scoreCandidatePort(
            StudioNode srcNode, NodeTypeDescriptor srcDesc, NodePortSpec outPort,
            NodePortSpec targetInPort, List<StudioEdge> workingEdges
    ) {
        int score = 0;
        String dst = targetInPort.id().toLowerCase(Locale.ROOT);
        String src = outPort.id().toLowerCase(Locale.ROOT);
        String type = srcDesc.type().toLowerCase(Locale.ROOT);

        if (dst.contains("inflow") || dst.contains("rev") || dst.contains("income")) {
            if (src.contains("rev") || src.contains("inflow") || type.contains("revenue")) score += 45;
            if (src.contains("exp") || src.contains("outflow") || type.contains("expense")) score -= 40;
            if (type.startsWith("afab.assumption.") && !type.contains("expense")) score += 12;
        } else if (dst.contains("outflow") || dst.contains("exp") || dst.contains("cost")) {
            if (src.contains("exp") || src.contains("outflow") || type.contains("expense") || type.contains("hire")) score += 45;
            if (src.contains("rev") || src.contains("inflow") || type.contains("revenue")) score -= 40;
            if (type.startsWith("afab.assumption.") && (type.contains("expense") || type.contains("hire"))) score += 12;
        } else if (dst.contains("cash") || dst.contains("starting")) {
            if (src.contains("cashreserve") || src.contains("starting")) score += 45;
        }

        if (targetInPort.portType() == FinancialPortType.SCENARIO_RESULT) {
            if ("afab.sim.monte_carlo".equals(srcDesc.type())) score += 35;
            else if ("afab.sim.sensitivity".equals(srcDesc.type())) score += 25;
            else if ("afab.calc.cashflow_projection".equals(srcDesc.type())) score += 15;
        }

        long outUseCount = workingEdges.stream()
                .filter(e -> e.sourceNodeId().equals(srcNode.id()) && e.sourcePortId().equals(outPort.id()))
                .count();
        score -= (int) Math.min(10, outUseCount * 2);
        return score;
    }

    private String pickCanonicalProviderType(NodePortSpec inPort) {
        FinancialPortType pt = inPort.portType();
        return switch (pt) {
            case MONEY, MONEY_SERIES, CURRENCY_CODE, DATA_TABLE -> "afab.data.baseline";
            case INVOICE_SET -> "afab.data.invoices";
            case CUSTOMER_SET -> "afab.data.customers";
            case FX_RATE -> "afab.data.fx_exposure";
            case SCENARIO_RESULT -> "afab.calc.cashflow_projection";
            default -> inPort.acceptedTypes() != null && inPort.acceptedTypes().contains(FinancialPortType.SCENARIO_RESULT)
                    ? "afab.calc.cashflow_projection"
                    : "afab.data.baseline";
        };
    }

    private StudioNode buildSpawnedNode(
            NodeTypeDescriptor desc, StudioNode target,
            List<StudioNode> workingNodes, Set<String> usedNodeIds, int depth
    ) {
        String shortSlug = desc.type().substring(desc.type().lastIndexOf('.') + 1).replace('_', '-');
        String id = uniqueId("ai-" + shortSlug, usedNodeIds);
        double tx = target.position() != null ? target.position().x() : 520.0;
        double ty = target.position() != null ? target.position().y() : 220.0;
        double offsetY = (workingNodes.size() % 3) * 140.0 - 80.0;
        double x = Math.max(40.0, tx - 370.0 * (depth + 1));
        double y = Math.max(40.0, ty + offsetY);

        Map<String, Object> defaults = new LinkedHashMap<>();
        if (desc.parameters() != null) {
            for (NodeParameterSpec p : desc.parameters()) {
                if (p.defaultValue() != null) defaults.put(p.key(), p.defaultValue());
            }
        }
        return new StudioNode(
                id, desc.type(), desc.typeVersion(), desc.titleEn(),
                new NodePosition(x, y), defaults, false, null,
                new NodeUiMeta(false, desc.semanticColor(), "Auto-added by AI wiring repair")
        );
    }

    private void appendEdgePatch(
            StudioNode src, String srcPortId, StudioNode dst, String dstPortId,
            List<StudioEdge> workingEdges, Set<String> usedEdgeIds,
            List<StudioAiPatchOp> addEdgeOps, String reasonEn, String reasonAr
    ) {
        boolean dup = workingEdges.stream().anyMatch(e ->
                e.sourceNodeId().equals(src.id()) && e.sourcePortId().equals(srcPortId)
                        && e.targetNodeId().equals(dst.id()) && e.targetPortId().equals(dstPortId));
        if (dup) return;

        String edgeId = uniqueId("ai-e", usedEdgeIds);
        StudioEdge newEdge = new StudioEdge(edgeId, src.id(), srcPortId, dst.id(), dstPortId, null);
        workingEdges.add(newEdge);
        addEdgeOps.add(new StudioAiPatchOp(
                "ADD_EDGE", dst.id(), dst.type(), dstPortId,
                null, src.id() + "." + srcPortId + " -> " + dst.id() + "." + dstPortId,
                reasonEn, reasonAr, null, newEdge
        ));
    }

    private StudioNode findExistingNodeByType(List<StudioNode> nodes, String type) {
        return nodes.stream()
                .filter(n -> type.equals(n.type()) && !Boolean.TRUE.equals(n.disabled()))
                .findFirst().orElse(null);
    }

    private boolean hasIncomingEdge(List<StudioEdge> edges, String nodeId, String portId) {
        return edges.stream().anyMatch(e -> e.targetNodeId().equals(nodeId) && e.targetPortId().equals(portId));
    }

    private boolean wouldCreateCycle(List<StudioEdge> edges, String srcId, String dstId) {
        if (srcId.equals(dstId)) return true;
        Set<String> visited = new HashSet<>();
        Deque<String> stack = new ArrayDeque<>();
        stack.push(dstId);
        while (!stack.isEmpty()) {
            String cur = stack.pop();
            if (cur.equals(srcId)) return true;
            if (!visited.add(cur)) continue;
            for (StudioEdge e : edges) {
                if (e.sourceNodeId().equals(cur)) stack.push(e.targetNodeId());
            }
        }
        return false;
    }

    private int categoryOrder(StudioNode n) {
        String cat = registry.findNode(n.type()).map(NodeTypeDescriptor::category).orElse("CALCULATION");
        return switch (cat) {
            case "SOURCE" -> 0;
            case "ASSUMPTION" -> 1;
            case "FORMULA" -> 2;
            case "CALCULATION" -> 3;
            case "SIMULATION" -> 4;
            case "OUTPUT" -> 5;
            default -> 6;
        };
    }

    private String uniqueId(String prefix, Set<String> used) {
        int i = 1;
        String cand = prefix + "-" + i;
        while (used.contains(cand)) {
            i++;
            cand = prefix + "-" + i;
        }
        used.add(cand);
        return cand;
    }

    private StudioGraphDocument applyPatchesToGraph(StudioGraphDocument base, List<StudioAiPatchOp> patches) {
        if (patches == null || patches.isEmpty()) return base;

        Map<String, StudioNode> nodeById = new LinkedHashMap<>();
        if (base.nodes() != null) {
            for (StudioNode n : base.nodes()) {
                Map<String, Object> params = n.parameters() != null ? new LinkedHashMap<>(n.parameters()) : new LinkedHashMap<>();
                nodeById.put(n.id(), new StudioNode(
                        n.id(), n.type(), n.typeVersion(), n.label(), n.position(),
                        params, n.disabled(), n.groupId(), n.ui()
                ));
            }
        }
        List<StudioEdge> updatedEdges = new ArrayList<>(base.edges() != null ? base.edges() : List.of());

        for (StudioAiPatchOp op : patches) {
            if (op == null || op.op() == null) continue;
            switch (op.op()) {
                case "ADD_NODE" -> {
                    StudioNode toAdd = op.nodeToAdd();
                    if (toAdd != null && toAdd.id() != null && !nodeById.containsKey(toAdd.id())) {
                        Map<String, Object> params = toAdd.parameters() != null
                                ? new LinkedHashMap<>(toAdd.parameters()) : new LinkedHashMap<>();
                        nodeById.put(toAdd.id(), new StudioNode(
                                toAdd.id(), toAdd.type(),
                                toAdd.typeVersion() != null ? toAdd.typeVersion() : 1,
                                toAdd.label(), toAdd.position(), params,
                                toAdd.disabled(), toAdd.groupId(), toAdd.ui()
                        ));
                    }
                }
                case "REMOVE_NODE" -> {
                    if (op.targetNodeId() != null) {
                        nodeById.remove(op.targetNodeId());
                        updatedEdges.removeIf(e ->
                                op.targetNodeId().equals(e.sourceNodeId()) || op.targetNodeId().equals(e.targetNodeId()));
                    }
                }
                case "UPDATE_PARAM" -> {
                    StudioNode existing = nodeById.get(op.targetNodeId());
                    if (existing != null && op.parameterKey() != null) {
                        Map<String, Object> params = existing.parameters() != null
                                ? new LinkedHashMap<>(existing.parameters()) : new LinkedHashMap<>();
                        params.put(op.parameterKey(), op.afterValue());
                        nodeById.put(existing.id(), new StudioNode(
                                existing.id(), existing.type(), existing.typeVersion(), existing.label(),
                                existing.position(), params, existing.disabled(), existing.groupId(), existing.ui()
                        ));
                    }
                }
                case "ADD_EDGE" -> {
                    StudioEdge toAdd = op.edgeToAdd();
                    if (toAdd != null && toAdd.sourceNodeId() != null && toAdd.targetNodeId() != null) {
                        boolean dup = updatedEdges.stream().anyMatch(e ->
                                e.id().equals(toAdd.id())
                                        || (e.sourceNodeId().equals(toAdd.sourceNodeId())
                                        && e.sourcePortId().equals(toAdd.sourcePortId())
                                        && e.targetNodeId().equals(toAdd.targetNodeId())
                                        && e.targetPortId().equals(toAdd.targetPortId())));
                        if (!dup) updatedEdges.add(toAdd);
                    }
                }
                case "REMOVE_EDGE" -> {
                    String remId = op.edgeToAdd() != null ? op.edgeToAdd().id() : op.targetNodeId();
                    if (remId != null) {
                        updatedEdges.removeIf(e -> remId.equals(e.id()));
                    }
                }
                default -> {}
            }
        }

        return new StudioGraphDocument(
                base.schemaVersion(), base.studioId(), base.name(), base.baseCurrency(), base.timeHorizon(),
                new ArrayList<>(nodeById.values()), updatedEdges,
                base.groups(), base.annotations(), base.variants(), base.metadata()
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
