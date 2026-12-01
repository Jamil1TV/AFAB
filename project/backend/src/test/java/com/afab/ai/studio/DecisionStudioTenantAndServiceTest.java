package com.afab.ai.studio;

import com.afab.ai.domain.AiScenarioRepository;
import com.afab.ai.domain.AiStagedAttachmentRepository;
import com.afab.ai.domain.AiToolAuditRepository;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.studio.domain.*;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.ai.studio.engine.SafeFormulaEvaluator;
import com.afab.ai.studio.engine.StudioSnapshotLoader;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.ai.studio.service.DecisionStudioAiAssistantService;
import com.afab.ai.studio.service.DecisionStudioRunService;
import com.afab.ai.studio.service.DecisionStudioService;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ConflictException;
import com.afab.common.exception.ResourceNotFoundException;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DecisionStudioTenantAndServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private AiDecisionStudioRepository studioRepository;
    @Mock private AiDecisionStudioVersionRepository versionRepository;
    @Mock private AiDecisionStudioRunRepository runRepository;
    @Mock private AiScenarioRepository legacyScenarioRepository;
    @Mock private StudioSnapshotLoader snapshotLoader;
    @Mock private AiStagedAttachmentRepository attachmentRepository;
    @Mock private AiToolAuditRepository toolAuditRepository;

    private DecisionStudioRegistry registry;
    private FinancialGraphValidator validator;
    private DecisionStudioService studioService;
    private DecisionStudioAiAssistantService aiServiceOffline;

    private User userA;
    private Business bizA;
    private Business bizB;

    @BeforeEach
    void setUp() {
        registry = new DecisionStudioRegistry();
        validator = new FinancialGraphValidator(registry, new SafeFormulaEvaluator());
        studioService = new DecisionStudioService(
                currentBusinessService, studioRepository, versionRepository,
                runRepository, legacyScenarioRepository, registry, validator
        );
        aiServiceOffline = new DecisionStudioAiAssistantService(
                currentBusinessService, studioService,
                new DecisionStudioRunService(currentBusinessService, studioService, runRepository, null, null, validator, snapshotLoader, null, null),
                registry, validator, snapshotLoader, attachmentRepository, toolAuditRepository,
                null, null
        );

        userA = new User("Alice", "CFO", "alice@afab.test", "hash");
        userA.setId(UUID.randomUUID());
        bizA = new Business(userA, "Alpha SARL", "TND");
        bizA.setId(UUID.randomUUID());
        bizB = new Business(new User("Bob", "CEO", "bob@afab.test", "hash"), "Beta LLC", "USD");
        bizB.setId(UUID.randomUUID());
    }

    @Test
    @DisplayName("Tenant isolation blocks cross-business studio load and optimistic lock prevents silent draft overwrite")
    void enforcesTenantIsolationAndOptimisticDraftLock() throws Exception {
        UUID foreignStudioId = UUID.randomUUID();
        when(currentBusinessService.getCurrentBusiness("alice@afab.test")).thenReturn(bizA);
        when(studioRepository.findByIdAndBusinessId(foreignStudioId, bizA.getId())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> studioService.getStudio("alice@afab.test", foreignStudioId))
                .isInstanceOf(ResourceNotFoundException.class);

        // Optimistic draft lock conflict
        UUID myStudioId = UUID.randomUUID();
        AiDecisionStudio myStudio = new AiDecisionStudio();
        myStudio.setId(myStudioId);
        myStudio.setBusiness(bizA);
        myStudio.setName("Hiring Plan");
        myStudio.setBaseCurrency("TND");
        myStudio.setDraftVersion(3);
        myStudio.setDraftGraphJson(new ObjectMapper().writeValueAsString(registry.findTemplate("hire-employee").orElseThrow().graph()));

        when(currentBusinessService.getCurrentUser("alice@afab.test")).thenReturn(userA);
        when(studioRepository.findByIdAndBusinessId(myStudioId, bizA.getId())).thenReturn(Optional.of(myStudio));

        assertThatThrownBy(() -> studioService.saveDraft("alice@afab.test", myStudioId,
                new SaveDraftRequest("Hiring Plan", "", 2, false, "Stale edit", null)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("AI Compose degrades gracefully when Ollama is offline and applies only validated drafts on explicit approval")
    void aiComposeOfflineFallbackAndHumanApprovalGate() throws Exception {
        UUID myStudioId = UUID.randomUUID();
        AiDecisionStudio myStudio = new AiDecisionStudio();
        myStudio.setId(myStudioId);
        myStudio.setBusiness(bizA);
        myStudio.setName("Growth Draft");
        myStudio.setBaseCurrency("TND");
        myStudio.setDraftVersion(1);
        myStudio.setDraftGraphJson(new ObjectMapper().writeValueAsString(registry.findTemplate("hire-employee").orElseThrow().graph()));

        when(currentBusinessService.getCurrentUser("alice@afab.test")).thenReturn(userA);
        when(currentBusinessService.getCurrentBusiness("alice@afab.test")).thenReturn(bizA);
        when(studioRepository.findByIdAndBusinessId(myStudioId, bizA.getId())).thenReturn(Optional.of(myStudio));

        YearMonth ym = YearMonth.of(2026, 11);
        when(snapshotLoader.loadReadOnlySnapshot(eq(bizA), eq(12), eq("TND"), any()))
                .thenReturn(new LoadedBusinessSnapshot(
                        bizA.getId(), "Alpha SARL", "TND", ym, 12, Instant.now(),
                        new BigDecimal("18000"), new BigDecimal("12000"),
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                        new BigDecimal("1500"), new BigDecimal("900"), "HISTORICAL_6M_SIGMA",
                        List.of(), Map.of(), Map.of(), List.of(), List.of(), List.of(), List.of(),
                        null, null, Map.of(), Map.of(), BigDecimal.ZERO, BigDecimal.ZERO
                ));

        StudioAiProposalDTO proposal = aiServiceOffline.composeGraph(
                "alice@afab.test", myStudioId,
                new StudioAiComposeRequest("Build me a 12-month model to hire two employees and test a 10% revenue decline", null),
                "en"
        );

        assertThat(proposal.aiAvailable()).isFalse();
        assertThat(proposal.draftValid()).isTrue();
        assertThat(proposal.graphDraft().nodes()).anyMatch(n -> "afab.assumption.hire_employee".equals(n.type()));
        assertThat(proposal.graphDraft().nodes()).anyMatch(n -> "afab.assumption.revenue_change".equals(n.type()));

        // Reject invalid AI draft if modified by client/hallucination before applying
        StudioGraphDocument badDraft = new StudioGraphDocument(
                1, myStudioId.toString(), "Tampered", "TND", new TimeHorizonSpec("MONTH", 12),
                List.of(new StudioNode("x", "afab.fake.sql_exec", 1, "Bad", new NodePosition(0, 0), Map.of(), false, null, null)),
                List.of(), List.of(), List.of(), List.of(), null
        );
        assertThatThrownBy(() -> aiServiceOffline.applyApprovedProposal(
                "alice@afab.test", myStudioId,
                new ApplyAiProposalRequest(proposal.proposalId(), null, badDraft, null, true, "apply tampered")
        )).isInstanceOf(IllegalArgumentException.class)
          .hasMessageContaining("Cannot apply invalid AI proposal");
    }
}
