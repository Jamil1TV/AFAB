package com.afab.integration;

import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.service.DecisionStudioAiAssistantService;
import com.afab.ai.studio.service.DecisionStudioExportService;
import com.afab.ai.studio.service.DecisionStudioExportService.ExportedFile;
import com.afab.ai.studio.service.DecisionStudioRunService;
import com.afab.ai.studio.service.DecisionStudioService;
import com.afab.business.Business;
import com.afab.business.BusinessMember;
import com.afab.business.BusinessMemberRepository;
import com.afab.business.BusinessRepository;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.finance.dto.CreateTransactionRequest;
import com.afab.finance.repository.TransactionRepository;
import com.afab.finance.service.TransactionService;
import com.afab.user.User;
import com.afab.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * PostgreSQL 16 + Flyway V33 integration test for Decision Flow Studio:
 * verifies studio lifecycle, versioning, deterministic execution, read-only guarantee,
 * exports, authenticated expiring share snapshots, and cross-tenant isolation.
 */
@SpringBootTest
@ActiveProfiles("integration")
@EnabledIfEnvironmentVariable(named = "RUN_INTEGRATION_TESTS", matches = "true")
class DecisionStudioIntegrationTest {

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private UserRepository userRepository;
    @Autowired private BusinessRepository businessRepository;
    @Autowired private BusinessMemberRepository businessMemberRepository;
    @Autowired private TransactionService transactionService;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @Autowired private DecisionStudioService studioService;
    @Autowired private DecisionStudioRunService runService;
    @Autowired private DecisionStudioExportService exportService;
    @Autowired private DecisionStudioAiAssistantService aiService;

    private String createUserWithBiz(String bizName, String currency) {
        String email = "studio-" + UUID.randomUUID() + "@afab.test";
        User u = new User("Studio", "Tester", email, passwordEncoder.encode("StrongPass!2026"));
        u.setEmailVerifiedAt(Instant.now());
        u.setStatus("ACTIVE");
        u = userRepository.save(u);

        Business b = new Business(u, bizName, currency);
        b.setTimezone("UTC");
        b.setCountry("TN");
        b.setStatus("ACTIVE");
        b = businessRepository.save(b);

        businessMemberRepository.save(new BusinessMember(b, u, "OWNER", "ACTIVE"));
        u.setActiveBusinessId(b.getId());
        userRepository.save(u);
        return email;
    }

    @Test
    void fullStudioLifecycleVersioningExecutionExportShareAndTenantIsolation() {
        Integer v33Count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '33' AND success = true", Integer.class);
        assertThat(v33Count).isEqualTo(1);

        String userA = createUserWithBiz("Alpha Decision Corp", "TND");
        String userB = createUserWithBiz("Beta Competitor LLC", "USD");

        // Seed 2 ledger transactions in Business A and verify read-only guarantee
        CreateTransactionRequest inc = new CreateTransactionRequest();
        inc.setType("INCOME");
        inc.setAmount(new BigDecimal("14000.00"));
        inc.setDescription("Enterprise Retainer");
        inc.setTransactionDate(LocalDate.now().minusMonths(1).withDayOfMonth(15));
        inc.setStatus("COMPLETED");
        transactionService.createTransaction(userA, inc);

        CreateTransactionRequest exp = new CreateTransactionRequest();
        exp.setType("EXPENSE");
        exp.setAmount(new BigDecimal("8500.00"));
        exp.setDescription("Core Operations");
        exp.setTransactionDate(LocalDate.now().minusMonths(1).withDayOfMonth(20));
        exp.setStatus("COMPLETED");
        transactionService.createTransaction(userA, exp);

        UUID bizAId = userRepository.findByEmail(userA).orElseThrow().getActiveBusinessId();
        long txCountBefore = transactionRepository.countByBusinessIdAndDeletedAtIsNull(bizAId);

        // 1. Create Studio from Template
        StudioDetailDTO studio = studioService.createStudio(userA,
                new CreateStudioRequest("Q1 Hiring Strategy", "Test hire impact", "TEMPLATE", "hire-employee", null, null));
        assertThat(studio.id()).isNotNull();
        assertThat(studio.validation().valid()).isTrue();
        assertThat(studio.baseCurrency()).isEqualTo("TND");

        // 2. Execute Sync Run with Pinned Seed & Verify Trace + Read-Only
        StudioRunDTO run1 = runService.startRun(userA, studio.id(),
                new RunStudioRequest(null, null, 99L, 1000, false, "idem-run-1", false), "en");
        assertThat(run1.status()).isEqualTo("SUCCEEDED");
        assertThat(run1.result().monthlyProjections()).hasSize(12);
        assertThat(runService.getRunTrace(userA, studio.id(), run1.id())).isNotEmpty();

        // Idempotent retry returns identical run ID
        StudioRunDTO idem = runService.startRun(userA, studio.id(),
                new RunStudioRequest(null, null, 99L, 1000, false, "idem-run-1", false), "en");
        assertThat(idem.id()).isEqualTo(run1.id());

        // Read-only guarantee: transactions count unchanged
        assertThat(transactionRepository.countByBusinessIdAndDeletedAtIsNull(bizAId)).isEqualTo(txCountBefore);

        // 3. Save Version v2 via Approved AI Proposal & Run v2
        StudioAiProposalDTO proposal = aiService.composeGraph(userA, studio.id(),
                new StudioAiComposeRequest("Build me a 12-month model to hire two employees and test a 10% revenue decline", null), "en");
        StudioDetailDTO updated = aiService.applyApprovedProposal(userA, studio.id(),
                new ApplyAiProposalRequest(proposal.proposalId(), null, proposal.graphDraft(), null, true, "Applied AI 2-hire scenario"));
        assertThat(updated.draftVersion()).isEqualTo(2);
        assertThat(studioService.listVersions(userA, studio.id())).hasSize(2);

        StudioRunDTO run2 = runService.startRun(userA, studio.id(),
                new RunStudioRequest(null, null, 99L, 1000, false, null, false), "en");
        assertThat(run2.status()).isEqualTo("SUCCEEDED");

        // 4. Compare Runs
        StudioCompareResponseDTO cmp = runService.compareRuns(userA, studio.id(),
                new CompareStudioRunsRequest(List.of(run1.id(), run2.id()), null, null, false), "en");
        assertThat(cmp.columns()).hasSize(2);

        // 5. Exports (CSV, XLSX, PDF)
        ExportedFile csv = exportService.exportRun(userA, studio.id(), new ExportStudioRequest(run1.id(), "CSV"));
        assertThat(new String(csv.bytes())).contains("ScenarioInflow");
        ExportedFile xlsx = exportService.exportRun(userA, studio.id(), new ExportStudioRequest(run1.id(), "XLSX"));
        assertThat(new String(xlsx.bytes(), 0, 2)).isEqualTo("PK");
        ExportedFile pdf = exportService.exportRun(userA, studio.id(), new ExportStudioRequest(run1.id(), "PDF"));
        assertThat(new String(pdf.bytes(), 0, 4)).isEqualTo("%PDF");

        // 6. Authenticated Expiring Share Snapshot + Tenant Isolation
        StudioShareDTO share = runService.createShare(userA, studio.id(), new CreateShareRequest(run1.id(), "Board Snapshot", 24));
        StudioShareSnapshotViewDTO view = runService.getShareSnapshot(userA, share.shareToken());
        assertThat(view.studioName()).isEqualTo("Q1 Hiring Strategy");

        // Cross-tenant isolation check
        assertThatThrownBy(() -> studioService.getStudio(userB, studio.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> runService.getShareSnapshot(userB, share.shareToken()))
                .isInstanceOf(com.afab.common.exception.ForbiddenException.class);

        // 7. Duplicate & Restore v1
        StudioDetailDTO restored = studioService.restoreVersion(userA, studio.id(), updated.activeVersionId());
        assertThat(restored.draftVersion()).isEqualTo(3);

        // 8. Full AI Studio Assistant Verification (Explain, Diagnose/Patch, Document, Approval Gate)
        System.out.println("[STUDIO-AI-VERIFY] compose model=" + proposal.aiModel() + ", aiAvailable=" + proposal.aiAvailable());
        StudioAiProposalDTO explained = aiService.explainNodeOrRun(userA, studio.id(),
                new StudioAiExplainRequest(null, run2.id(), "Why does hiring shift the cash trough?", null), "en");
        assertThat(explained.intent()).isEqualTo("EXPLAIN_NODE");
        assertThat(explained.summary()).isNotBlank();
        System.out.println("[STUDIO-AI-VERIFY] explain model=" + explained.aiModel() + ", aiAvailable=" + explained.aiAvailable());

        StudioAiProposalDTO suggested = aiService.diagnoseAndSuggest(userA, studio.id(),
                new StudioAiSuggestRequest("Reduce deficit risk", run2.id(), null), "en");
        assertThat(suggested.intent()).isIn("SUGGEST_PATCH", "DIAGNOSE_GRAPH");
        assertThat(suggested.summary()).isNotBlank();
        System.out.println("[STUDIO-AI-VERIFY] suggest model=" + suggested.aiModel() + ", aiAvailable=" + suggested.aiAvailable());

        StudioAiProposalDTO documented = aiService.documentRun(userA, studio.id(),
                new StudioAiDocumentRequest(run2.id(), null), "en");
        assertThat(documented.intent()).isEqualTo("SUMMARIZE_RUN");
        assertThat(documented.summary()).isNotBlank();
        System.out.println("[STUDIO-AI-VERIFY] document model=" + documented.aiModel() + ", aiAvailable=" + documented.aiAvailable());

        // Reject invalid/unregistered AI draft on approval gate (zero silent invalid mutations)
        StudioGraphDocument badDraft = new StudioGraphDocument(
                1, studio.id().toString(), "Bad Draft", "TND", new TimeHorizonSpec("MONTH", 6),
                List.of(new StudioNode("bad-1", "afab.unknown.evil", 1, "Invalid", new NodePosition(0, 0), Map.of(), false, null, null)),
                List.of(), List.of(), List.of(), List.of(), null
        );
        assertThatThrownBy(() -> aiService.applyApprovedProposal(userA, studio.id(),
                new ApplyAiProposalRequest("prop-invalid", null, badDraft, null, false, "Must fail")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
