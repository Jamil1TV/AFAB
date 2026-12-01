package com.afab.ai;

import com.afab.ai.domain.AiScenario;
import com.afab.ai.domain.AiScenarioRepository;
import com.afab.ai.dto.AiDecisionLabDTOs.*;
import com.afab.ai.service.AiDecisionLabService;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.customers.domain.Customer;
import com.afab.customers.repository.CustomerRepository;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.recurring.repository.RecurringTransactionRepository;
import com.afab.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiDecisionLabServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private TransactionRepository transactionRepository;
    @Mock private RecurringTransactionRepository recurringRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private CustomerRepository customerRepository;
    @Mock private AiScenarioRepository scenarioRepository;

    private AiDecisionLabService decisionLabService;
    private User user;
    private Business business;

    @BeforeEach
    void setUp() {
        decisionLabService = new AiDecisionLabService(
                currentBusinessService,
                transactionRepository,
                recurringRepository,
                invoiceRepository,
                customerRepository,
                scenarioRepository,
                null
        );
        user = new User("Farouk", "CFO", "farouk@afab.test", "hash");
        user.setId(UUID.randomUUID());
        business = new Business(user, "NexusTechDev", "USD");
        business.setId(UUID.randomUUID());
    }

    @Test
    @DisplayName("Simulates HIRE_EMPLOYEE preset with conservative/optimistic/Monte Carlo P10-P90 bands and sensitivity drivers")
    void simulatesHiringScenarioWithMonteCarloAndDrivers() {
        when(currentBusinessService.getCurrentBusiness("farouk@afab.test")).thenReturn(business);
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), any(), any()))
                .thenReturn(new BigDecimal("10000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), any(), any()))
                .thenReturn(new BigDecimal("6000.00"));
        when(recurringRepository.findAllByBusinessId(business.getId())).thenReturn(List.of());
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of());
        when(customerRepository.findAllActiveByBusinessId(business.getId())).thenReturn(List.of());

        DecisionLabSimulationResultDTO result = decisionLabService.simulateAdHoc(
                "farouk@afab.test",
                new DecisionLabSimulationRequest(
                        "Senior Engineer Hire",
                        "HIRE_EMPLOYEE",
                        6,
                        new BigDecimal("15000.00"),
                        new BigDecimal("5000.00"),
                        new BigDecimal("15"),
                        1,
                        new BigDecimal("1000.00"),
                        1,
                        BigDecimal.ZERO,
                        0,
                        BigDecimal.ZERO,
                        BigDecimal.ZERO,
                        null, null, 0, null, null, BigDecimal.ZERO, false
                ),
                "en"
        );

        assertThat(result.baseCurrency()).isEqualTo("USD");
        assertThat(result.startingCashSource()).isEqualTo("USER_ASSUMPTION");
        assertThat(result.monthlyProjections()).hasSize(6);
        assertThat(result.sensitivityDrivers()).hasSize(4);
        // Net delta: -(5000 * 1.15 * 6 + 1000) = -(34500 + 1000) = -35500
        assertThat(result.netScenarioImpact()).isEqualByComparingTo("-35500.00");
        assertThat(result.monthlyProjections().get(5).mcP10Cumulative())
                .isLessThanOrEqualTo(result.monthlyProjections().get(5).mcP50Cumulative());
        assertThat(result.monthlyProjections().get(5).mcP50Cumulative())
                .isLessThanOrEqualTo(result.monthlyProjections().get(5).mcP90Cumulative());
    }

    @Test
    @DisplayName("Saves and reconciles elapsed scenario months against actual ledger flows")
    void savesAndReconcilesForecastVsActual() {
        Customer cust = new Customer();
        cust.setId(UUID.randomUUID());
        cust.setName("Atlas Corp");

        Invoice openInv = new Invoice();
        openInv.setId(UUID.randomUUID());
        openInv.setBusiness(business);
        openInv.setCustomer(cust);
        openInv.setStatus(InvoiceStatus.UNPAID);
        openInv.setDueDate(LocalDate.now());
        openInv.setCurrency("USD");
        openInv.setTotalAmount(new BigDecimal("4000.00"));
        openInv.setOutstandingBalance(new BigDecimal("4000.00"));

        when(currentBusinessService.getCurrentUser("farouk@afab.test")).thenReturn(user);
        when(currentBusinessService.getCurrentBusiness("farouk@afab.test")).thenReturn(business);
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), any(), any()))
                .thenReturn(new BigDecimal("8000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), any(), any()))
                .thenReturn(new BigDecimal("5000.00"));
        when(recurringRepository.findAllByBusinessId(business.getId())).thenReturn(List.of());
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of(openInv));
        when(customerRepository.findAllActiveByBusinessId(business.getId())).thenReturn(List.of(cust));
        when(scenarioRepository.save(any(AiScenario.class))).thenAnswer(inv -> {
            AiScenario s = inv.getArgument(0);
            if (s.getId() == null) s.setId(UUID.randomUUID());
            when(scenarioRepository.findByIdAndBusinessId(s.getId(), business.getId())).thenReturn(Optional.of(s));
            return s;
        });

        DecisionLabSimulationResultDTO saved = decisionLabService.saveScenario(
                "farouk@afab.test",
                new DecisionLabSimulationRequest(
                        "Atlas Delay Plan", "PAYMENT_DELAY", 4, null,
                        null, null, null, null, null, null, null, null, null,
                        cust.getId(), "Atlas Corp", 45, null, null, null, false
                ),
                "en"
        );

        assertThat(saved.scenarioId()).isNotNull();
        assertThat(saved.name()).isEqualTo("Atlas Delay Plan");
        // Current month is included in forecastVsActual reconciliation
        assertThat(saved.forecastVsActual()).isNotEmpty();
    }
}
