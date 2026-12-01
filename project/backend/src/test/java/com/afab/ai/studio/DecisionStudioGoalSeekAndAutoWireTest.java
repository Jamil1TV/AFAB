package com.afab.ai.studio;

import com.afab.ai.domain.AiScenarioRepository;
import com.afab.ai.domain.AiStagedAttachmentRepository;
import com.afab.ai.domain.AiToolAuditRepository;
import com.afab.ai.studio.domain.*;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.*;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine.ExecutedStudioGraph;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.ai.studio.service.*;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.currency.ExchangeRateService.FxQuote;
import com.afab.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DecisionStudioGoalSeekAndAutoWireTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private AiDecisionStudioRepository studioRepository;
    @Mock private AiDecisionStudioVersionRepository versionRepository;
    @Mock private AiDecisionStudioRunRepository runRepository;
    @Mock private AiScenarioRepository legacyScenarioRepository;
    @Mock private StudioSnapshotLoader snapshotLoader;
    @Mock private AiStagedAttachmentRepository attachmentRepository;
    @Mock private AiToolAuditRepository toolAuditRepository;

    private DecisionStudioRegistry registry;
    private SafeFormulaEvaluator formulaEvaluator;
    private FinancialGraphValidator validator;
    private FinancialGraphExecutionEngine executionEngine;
    private DecisionStudioService studioService;
    private DecisionStudioRunService runService;
    private DecisionStudioAiAssistantService aiService;
    private DecisionStudioGoalSeekService goalSeekService;

    private User user;
    private Business biz;
    private LoadedBusinessSnapshot snapshot;

    @BeforeEach
    void setUp() {
        registry = new DecisionStudioRegistry();
        formulaEvaluator = new SafeFormulaEvaluator();
        validator = new FinancialGraphValidator(registry, formulaEvaluator);
        executionEngine = new FinancialGraphExecutionEngine(registry, formulaEvaluator, snapshotLoader);
        studioService = new DecisionStudioService(
                currentBusinessService, studioRepository, versionRepository,
                runRepository, legacyScenarioRepository, registry, validator
        );
        runService = new DecisionStudioRunService(
                currentBusinessService, studioService, runRepository, null, null,
                validator, snapshotLoader, executionEngine, null
        );
        aiService = new DecisionStudioAiAssistantService(
                currentBusinessService, studioService, runService, registry, validator,
                snapshotLoader, attachmentRepository, toolAuditRepository, null, null
        );
        goalSeekService = new DecisionStudioGoalSeekService(
                currentBusinessService, studioService, registry, validator, snapshotLoader, executionEngine
        );

        user = new User("Alice", "CFO", "alice@afab.test", "hash");
        user.setId(UUID.randomUUID());
        biz = new Business(user, "Alpha SARL", "USD");
        biz.setId(UUID.randomUUID());

        YearMonth ym = YearMonth.of(2026, 11);
        Map<YearMonth, BigDecimal> histRev = new LinkedHashMap<>();
        Map<YearMonth, BigDecimal> histExp = new LinkedHashMap<>();
        for (int i = 12; i >= 1; i--) {
            histRev.put(ym.minusMonths(i), new BigDecimal("18000.00"));
            histExp.put(ym.minusMonths(i), new BigDecimal("14000.00"));
        }
        snapshot = new LoadedBusinessSnapshot(
                biz.getId(), "Alpha SARL", "USD", ym, 12, Instant.now(),
                new BigDecimal("18000.00"), new BigDecimal("14000.00"),
                new BigDecimal("12000.00"), BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("1600.00"), new BigDecimal("1100.00"), "HISTORICAL_6M_SIGMA",
                List.copyOf(histRev.keySet()), histRev, histExp,
                List.of(), List.of(), List.of(), List.of(),
                null, null,
                Map.of(
                        "USD", new FxQuote("USD", "USD", BigDecimal.ONE, "IDENTITY", Instant.now()),
                        "EUR", new FxQuote("EUR", "USD", new BigDecimal("1.080000"), "LIVE_FEED", Instant.now())
                ),
                Map.of(), BigDecimal.ZERO, BigDecimal.ZERO
        );
        org.mockito.Mockito.lenient().when(snapshotLoader.resolvePinnedQuote(snapshot, "EUR"))
                .thenReturn(new FxQuote("EUR", "USD", new BigDecimal("1.080000"), "LIVE_FEED", snapshot.snapshotTimestamp()));
        org.mockito.Mockito.lenient().when(snapshotLoader.resolvePinnedQuote(snapshot, "USD"))
                .thenReturn(new FxQuote("USD", "USD", BigDecimal.ONE, "IDENTITY", snapshot.snapshotTimestamp()));
    }

    @Test
    @DisplayName("AI auto-wiring repairs standalone Cash Flow Projection node by adding Baseline + wiring edges and passes apply gate")
    void autoWiringRepairsStandaloneCashflowProjectionAndAppliesCleanly() throws Exception {
        UUID studioId = UUID.randomUUID();
        StudioNode lonelyProj = new StudioNode(
                "n-proj", "afab.calc.cashflow_projection", 1, "Cash Flow Projection",
                new NodePosition(500, 220), Map.of("includeOpenInvoices", true), false, null, null
        );
        StudioGraphDocument brokenGraph = new StudioGraphDocument(
                1, studioId.toString(), "Standalone Projection", "USD",
                new TimeHorizonSpec("MONTH", 12),
                List.of(lonelyProj), List.of(), List.of(), List.of(),
                List.of(new StudioVariant("var-base", "Base Case", "BASE", "Base", Map.of())),
                new GraphMetadata("blank", null, null, null)
        );

        AiDecisionStudio studio = new AiDecisionStudio();
        studio.setId(studioId);
        studio.setBusiness(biz);
        studio.setName("Standalone Projection");
        studio.setBaseCurrency("USD");
        studio.setDraftVersion(1);
        studio.setDraftGraphJson(new ObjectMapper().writeValueAsString(brokenGraph));

        when(currentBusinessService.getCurrentUser("alice@afab.test")).thenReturn(user);
        when(currentBusinessService.getCurrentBusiness("alice@afab.test")).thenReturn(biz);
        when(studioRepository.findByIdAndBusinessId(studioId, biz.getId())).thenReturn(Optional.of(studio));
        when(runRepository.findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(studioId, biz.getId())).thenReturn(List.of());
        when(studioRepository.save(any(AiDecisionStudio.class))).thenAnswer(inv -> inv.getArgument(0));
        when(versionRepository.save(any(AiDecisionStudioVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        StudioAiProposalDTO proposal = aiService.diagnoseAndSuggest(
                "alice@afab.test", studioId, new StudioAiSuggestRequest("Fix wiring", null, brokenGraph), "en"
        );

        assertThat(proposal.draftValid()).isTrue();
        assertThat(proposal.patches()).anyMatch(p -> "ADD_NODE".equals(p.op()) && "afab.data.baseline".equals(p.targetNodeType()));
        assertThat(proposal.patches().stream().filter(p -> "ADD_EDGE".equals(p.op())).count()).isEqualTo(3L);

        StudioDetailDTO applied = aiService.applyApprovedProposal(
                "alice@afab.test", studioId,
                new ApplyAiProposalRequest(proposal.proposalId(), brokenGraph, null, proposal.patches(), true, "Apply AI auto-wire")
        );

        assertThat(validator.validate(applied.graph(), "USD").valid()).isTrue();
        assertThat(applied.graph().nodes()).hasSize(2);
        assertThat(applied.graph().edges()).hasSize(3);
    }

    @Test
    @DisplayName("Deterministic Goal-Seek solves bad-deficit-stress-lab with verified recovery target")
    void goalSeekSolvesBadDeficitStressLabDeterministically() {
        StudioTemplateDescriptor badTpl = registry.findTemplate("bad-deficit-stress-lab").orElseThrow();
        StudioGraphDocument doc = badTpl.graph();
        GraphValidationReport val = validator.validate(doc, "USD");
        assertThat(val.valid()).isTrue();

        GoalSeekResponseDTO res = goalSeekService.solveWithSnapshot(
                UUID.randomUUID(), doc, val, snapshot, null,
                new GoalSeekRequest(null, null, "LOWEST_CASH_MIN", BigDecimal.ZERO, null, 42L),
                "en"
        );

        assertThat(res.alreadyMet()).isFalse();
        assertThat(res.currentLowestCashPoint()).isLessThan(BigDecimal.ZERO);
        assertThat(res.solutions()).isNotEmpty();
        assertThat(res.combinedTargetMet()).isTrue();
        assertThat(res.combinedMinimumPatches()).isNotEmpty();
        assertThat(res.combinedLowestCashPoint()).isGreaterThanOrEqualTo(BigDecimal.ZERO);

        // Apply combined patches directly to graph and verify independent execution achieves >= 0 trough
        Map<String, Map<String, Object>> ov = new LinkedHashMap<>();
        for (StudioAiPatchOp p : res.combinedMinimumPatches()) {
            ov.computeIfAbsent(p.targetNodeId(), k -> new LinkedHashMap<>()).put(p.parameterKey(), p.afterValue());
        }
        List<StudioNode> updated = doc.nodes().stream().map(n -> {
            Map<String, Object> m = ov.get(n.id());
            if (m == null) return n;
            Map<String, Object> nextP = new LinkedHashMap<>(n.parameters());
            nextP.putAll(m);
            return new StudioNode(n.id(), n.type(), n.typeVersion(), n.label(), n.position(), nextP, n.disabled(), n.groupId(), n.ui());
        }).toList();
        StudioGraphDocument fixedDoc = new StudioGraphDocument(
                doc.schemaVersion(), doc.studioId(), doc.name(), doc.baseCurrency(),
                doc.timeHorizon(), updated, doc.edges(), doc.groups(), doc.annotations(), doc.variants(), doc.metadata()
        );
        ExecutedStudioGraph exec = executionEngine.execute(fixedDoc, validator.validate(fixedDoc, "USD"), snapshot, null, 42L, 1000, false);
        assertThat(exec.succeeded()).isTrue();
        assertThat(exec.resultPayload().lowestCashPoint()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
    }

    @Test
    @DisplayName("Goal-Seek short-circuits cleanly when target is already satisfied")
    void goalSeekAlreadyMetShortCircuits() {
        StudioTemplateDescriptor testTpl = registry.findTemplate("simulation-test-lab").orElseThrow();
        StudioGraphDocument doc = testTpl.graph();
        GraphValidationReport val = validator.validate(doc, "USD");

        GoalSeekResponseDTO res = goalSeekService.solveWithSnapshot(
                UUID.randomUUID(), doc, val, snapshot, null,
                new GoalSeekRequest(null, null, "LOWEST_CASH_MIN", new BigDecimal("-50000"), null, 42L),
                "ar"
        );

        assertThat(res.alreadyMet()).isTrue();
        assertThat(res.solutions()).isEmpty();
        assertThat(res.combinedTargetMet()).isTrue();
        assertThat(res.summaryAr()).contains("متحقق");
    }

    @Test
    @DisplayName("AI auto-wiring splices an isolated assumption block cleanly between Business Baseline and Cash Flow Projection")
    void autoWiringSplicesIsolatedAssumptionNode() throws Exception {
        UUID studioId = UUID.randomUUID();
        StudioNode base = new StudioNode(
                "n-base", "afab.data.baseline", 1, "Business Baseline",
                new NodePosition(80, 200), Map.of(), false, null, null
        );
        StudioNode exp = new StudioNode(
                "n-exp", "afab.assumption.expense_change", 1, "Cost Defense",
                new NodePosition(380, 360), Map.of("changePct", -12), false, null, null
        );
        StudioNode proj = new StudioNode(
                "n-proj", "afab.calc.cashflow_projection", 1, "Cash Flow Projection",
                new NodePosition(700, 200), Map.of("includeOpenInvoices", true), false, null, null
        );
        List<StudioEdge> initialEdges = List.of(
                new StudioEdge("e-cash", "n-base", "cashReserve", "n-proj", "startingCash", null),
                new StudioEdge("e-rev", "n-base", "monthlyRevenueSeries", "n-proj", "inflowSeries", null),
                new StudioEdge("e-exp", "n-base", "monthlyExpenseSeries", "n-proj", "outflowSeries", null)
        );
        StudioGraphDocument graphWithIsolated = new StudioGraphDocument(
                1, studioId.toString(), "Splice Test", "USD",
                new TimeHorizonSpec("MONTH", 12),
                List.of(base, exp, proj), initialEdges, List.of(), List.of(), List.of(),
                new GraphMetadata("blank", null, null, null)
        );

        AiDecisionStudio studio = new AiDecisionStudio();
        studio.setId(studioId);
        studio.setBusiness(biz);
        studio.setName("Splice Test");
        studio.setBaseCurrency("USD");
        studio.setDraftVersion(1);
        studio.setDraftGraphJson(new ObjectMapper().writeValueAsString(graphWithIsolated));

        when(currentBusinessService.getCurrentUser("alice@afab.test")).thenReturn(user);
        when(currentBusinessService.getCurrentBusiness("alice@afab.test")).thenReturn(biz);
        when(studioRepository.findByIdAndBusinessId(studioId, biz.getId())).thenReturn(Optional.of(studio));
        when(runRepository.findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(studioId, biz.getId())).thenReturn(List.of());
        when(studioRepository.save(any(AiDecisionStudio.class))).thenAnswer(inv -> inv.getArgument(0));
        when(versionRepository.save(any(AiDecisionStudioVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        StudioAiProposalDTO proposal = aiService.diagnoseAndSuggest(
                "alice@afab.test", studioId, new StudioAiSuggestRequest("Connect block", null, graphWithIsolated), "en"
        );

        assertThat(proposal.draftValid()).isTrue();
        assertThat(proposal.patches()).anyMatch(p -> "REMOVE_EDGE".equals(p.op()) && "e-exp".equals(p.targetNodeId()));
        assertThat(proposal.patches()).anyMatch(p -> "ADD_EDGE".equals(p.op())
                && p.edgeToAdd() != null && "n-exp".equals(p.edgeToAdd().sourceNodeId()));

        StudioDetailDTO applied = aiService.applyApprovedProposal(
                "alice@afab.test", studioId,
                new ApplyAiProposalRequest(proposal.proposalId(), graphWithIsolated, null, proposal.patches(), true, "Splice exp")
        );
        GraphValidationReport postVal = validator.validate(applied.graph(), "USD");
        assertThat(postVal.valid()).isTrue();
        assertThat(postVal.warningCount()).isZero();
    }
}
