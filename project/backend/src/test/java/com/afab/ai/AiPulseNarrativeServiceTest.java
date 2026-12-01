package com.afab.ai;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.AiInsight;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayHealth;
import com.afab.ai.service.AiPulseNarrativeService;
import com.afab.ai.service.AiPulseNarrativeService.MemoryMatch;
import com.afab.ai.service.AiPulseNarrativeService.NarrativeResult;
import com.afab.business.Business;
import com.afab.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiPulseNarrativeServiceTest {

    @Mock private BusinessMemoryRepository memoryRepository;
    @Mock private AiModelGateway modelGateway;

    private AiProperties aiProperties;
    private Business business;
    private Business otherBusiness;

    @BeforeEach
    void setUp() {
        aiProperties = new AiProperties();
        aiProperties.setEnabled(true);
        aiProperties.setChatModel("gemma4:e4b");

        User owner = new User("Sam", "Owner", "sam@afab.io", "hash");
        owner.setId(UUID.randomUUID());
        business = new Business(owner, "NexusTechDev", "USD");
        business.setId(UUID.randomUUID());

        otherBusiness = new Business(owner, "Other Corp", "EUR");
        otherBusiness.setId(UUID.randomUUID());
    }

    @Test
    void enforcesTenantIsolationAndMatchesApprovedMemoryBilingually() {
        BusinessMemory foreignMem = new BusinessMemory();
        foreignMem.setId(UUID.randomUUID());
        foreignMem.setBusiness(otherBusiness);
        foreignMem.setStatus("APPROVED");
        foreignMem.setMemoryType("SUPPLIER_PATTERN");
        foreignMem.setTitle("Marketing & Ads leak from other tenant");
        foreignMem.setContent("Should never be returned");
        foreignMem.setContentHash("h1");

        BusinessMemory expiredMem = new BusinessMemory();
        expiredMem.setId(UUID.randomUUID());
        expiredMem.setBusiness(business);
        expiredMem.setStatus("APPROVED");
        expiredMem.setMemoryType("OPERATIONAL_CONSTRAINT");
        expiredMem.setTitle("Marketing & Ads expired");
        expiredMem.setContent("Expired rule");
        expiredMem.setContentHash("h2");
        expiredMem.setExpiresAt(Instant.now().minus(1, ChronoUnit.DAYS));

        BusinessMemory validMem = new BusinessMemory();
        validMem.setId(UUID.randomUUID());
        validMem.setBusiness(business);
        validMem.setStatus("APPROVED");
        validMem.setMemoryType("SUPPLIER_PATTERN");
        validMem.setTitle("Q4 Marketing & Ads Campaign");
        validMem.setContent("Planned Q4 ad spend launch increases monthly Marketing & Ads budget during November.");
        validMem.setContentHash("h3");

        when(memoryRepository.findByBusinessIdAndStatus(business.getId(), "APPROVED"))
                .thenReturn(List.of(foreignMem, expiredMem, validMem));

        AiPulseNarrativeService service = new AiPulseNarrativeService(
                memoryRepository, null, aiProperties, null, Runnable::run
        );

        List<BusinessMemory> approved = service.loadApprovedMemories(business.getId());
        assertThat(approved).containsExactly(validMem);

        AiInsight ins = new AiInsight();
        ins.setId(UUID.randomUUID());
        ins.setKind("SPENDING_SPIKE");
        ins.setTitle("Marketing & Ads spend up 136% vs 3-mo avg");
        ins.setSummary("Spent 4950.10 USD this month vs 2100.00 USD 3-month average.");

        MemoryMatch matchEn = service.matchMemoryForInsight(
                ins,
                Map.of("category", "Marketing & Ads"),
                List.of(new AiEvidenceItem("CATEGORY", "cat-1", "Marketing & Ads", "136%", new BigDecimal("4950.10"), "USD", "2026-11-30", "/dashboard/expenses")),
                approved,
                false
        );
        assertThat(matchEn).isNotNull();
        assertThat(matchEn.memoryId()).isEqualTo(validMem.getId());
        assertThat(matchEn.annotation()).contains("Matches approved memory (Supplier Pattern)");
        assertThat(matchEn.annotation()).contains("Q4 Marketing & Ads Campaign");

        MemoryMatch matchAr = service.matchMemoryForInsight(
                ins,
                Map.of("category", "Marketing & Ads"),
                List.of(),
                approved,
                true
        );
        assertThat(matchAr).isNotNull();
        assertThat(matchAr.annotation()).contains("يتطابق مع قاعدة معتمدة (نمط مورد)");
    }

    @Test
    void cachesGeneratedWeeklyNarrativeAndDegradesGracefullyWhenOffline() {
        Executor syncExecutor = Runnable::run;
        when(modelGateway.checkHealth(false)).thenReturn(
                new GatewayHealth(true, true, true, List.of("gemma4:e4b"))
        );
        when(modelGateway.chat(any(GatewayChatRequest.class))).thenReturn(
                new GatewayChatResponse(
                        "<think>internal</think>Revenue fell 67.8% while Marketing & Ads surged this week. Prioritize collecting the 11,400 USD overdue invoices.",
                        List.of(), 120, 45, "gemma4:e4b"
                )
        );

        AiPulseNarrativeService service = new AiPulseNarrativeService(
                memoryRepository, modelGateway, aiProperties, null, syncExecutor
        );

        LocalDate today = LocalDate.of(2026, 11, 30);
        LocalDate weekStart = today.minusDays(6);

        NarrativeResult first = service.resolveWeeklyNarrative(
                business.getId(), "NexusTechDev", "USD",
                weekStart, today,
                new BigDecimal("4403.00"), new BigDecimal("13657.00"),
                new BigDecimal("5253.90"), new BigDecimal("2970.00"),
                new BigDecimal("-850.90"),
                2, new BigDecimal("11400.00"),
                "Contractor & Freelance", 9,
                List.of(), List.of(), false, false
        );
        assertThat(first.status()).isEqualTo("GENERATING");

        // Second lookup reads straight from cache without invoking Ollama again
        NarrativeResult cached = service.resolveWeeklyNarrative(
                business.getId(), "NexusTechDev", "USD",
                weekStart, today,
                new BigDecimal("4403.00"), new BigDecimal("13657.00"),
                new BigDecimal("5253.90"), new BigDecimal("2970.00"),
                new BigDecimal("-850.90"),
                2, new BigDecimal("11400.00"),
                "Contractor & Freelance", 9,
                List.of(), List.of(), false, false
        );
        assertThat(cached.status()).isEqualTo("READY");
        assertThat(cached.model()).isEqualTo("gemma4:e4b");
        assertThat(cached.text()).doesNotContain("<think>").contains("11,400 USD overdue invoices");
        verify(modelGateway, times(1)).chat(any(GatewayChatRequest.class));

        // Offline Ollama degrades cleanly to UNAVAILABLE
        when(modelGateway.checkHealth(false)).thenReturn(
                new GatewayHealth(false, false, false, List.of())
        );
        NarrativeResult offline = service.resolveWeeklyNarrative(
                business.getId(), "NexusTechDev", "USD",
                weekStart, today,
                new BigDecimal("4403.00"), new BigDecimal("13657.00"),
                new BigDecimal("5253.90"), new BigDecimal("2970.00"),
                new BigDecimal("-850.90"),
                2, new BigDecimal("11400.00"),
                "Contractor & Freelance", 9,
                List.of(), List.of(), true, false
        );
        assertThat(offline.status()).isEqualTo("UNAVAILABLE");
        assertThat(offline.text()).isNull();
    }
}
