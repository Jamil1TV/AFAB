package com.afab.finance.currency;

import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.*;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.notification.NotificationService;
import com.afab.recurring.domain.RecurrenceFrequency;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import com.afab.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CurrencyIntelligenceServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private ExchangeRateService exchangeRateService;
    @Mock private TransactionRepository transactionRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private RecurringTransactionRepository recurringRepository;
    @Mock private FxRateAlertRepository alertRepository;
    @Mock private NotificationService notificationService;

    private CurrencyIntelligenceService service;
    private User user;
    private Business business;

    @BeforeEach
    void setUp() {
        service = new CurrencyIntelligenceService(
                currentBusinessService,
                exchangeRateService,
                transactionRepository,
                invoiceRepository,
                recurringRepository,
                alertRepository,
                notificationService,
                null, null, null, null, null
        );
        user = new User("Sam", "Owner", "sam@afab.test", "hash");
        user.setId(UUID.randomUUID());
        business = new Business(user, "Export Co", "USD");
        business.setId(UUID.randomUUID());
    }

    @Test
    @DisplayName("Separates settled FX ledger snapshots from open foreign receivables and builds multi-shock matrix")
    void separatesSettledAndOpenFxExposureWithShockMatrix() {
        Transaction eurIncome = new Transaction();
        eurIncome.setId(UUID.randomUUID());
        eurIncome.setBusiness(business);
        eurIncome.setType("INCOME");
        eurIncome.setDescription("Berlin SaaS License");
        eurIncome.setTransactionDate(LocalDate.now().minusDays(5));
        eurIncome.setOriginalAmount(new BigDecimal("1000.00"));
        eurIncome.setOriginalCurrency("EUR");
        eurIncome.setBaseCurrency("USD");
        eurIncome.setExchangeRate(new BigDecimal("1.080000"));
        eurIncome.setConvertedAmount(new BigDecimal("1080.00"));
        eurIncome.setAmount(new BigDecimal("1080.00"));
        eurIncome.setCurrency("USD");
        eurIncome.setFxRateSource("LIVE_FEED");
        eurIncome.setFxRateTimestamp(Instant.now());
        eurIncome.setStatus("COMPLETED");

        Invoice openEurInvoice = new Invoice();
        openEurInvoice.setId(UUID.randomUUID());
        openEurInvoice.setBusiness(business);
        openEurInvoice.setInvoiceNumber("INV-FX-01");
        openEurInvoice.setStatus(InvoiceStatus.UNPAID);
        openEurInvoice.setIssueDate(LocalDate.now().minusDays(10));
        openEurInvoice.setDueDate(LocalDate.now().plusDays(20));
        openEurInvoice.setCurrency("EUR");
        openEurInvoice.setOutstandingBalance(new BigDecimal("2000.00"));

        RecurringTransaction eurSaaS = new RecurringTransaction();
        eurSaaS.setType("EXPENSE");
        eurSaaS.setAmount(new BigDecimal("100.00"));
        eurSaaS.setCurrency("EUR");
        eurSaaS.setFrequency(RecurrenceFrequency.MONTHLY);
        eurSaaS.setActive(true);

        when(currentBusinessService.getCurrentBusiness("sam@afab.test")).thenReturn(business);
        when(transactionRepository.findCompletedTransactionsForReport(eq(business.getId()), any(), any()))
                .thenReturn(List.of(eurIncome));
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId()))
                .thenReturn(List.of(openEurInvoice));
        when(recurringRepository.findAllByBusinessId(business.getId()))
                .thenReturn(List.of(eurSaaS));
        when(exchangeRateService.getRate("EUR", "USD")).thenReturn(new BigDecimal("1.120000"));
        when(exchangeRateService.getDetailedHistory("EUR", "USD", "1M")).thenReturn(
                new DetailedHistoryResponseDTO(
                        "EUR", "USD", "1M", "REAL_HISTORICAL_ECB", false,
                        new BigDecimal("1.12"), new BigDecimal("1.10"), new BigDecimal("1.14"), new BigDecimal("1.09"),
                        new BigDecimal("1.11"), 1.82, 8.5, 4.39, List.of(), List.of(),
                        List.of(new ExchangeRateService.HistoricalRatePointDTO(LocalDate.now().toString(), 1.12))
                )
        );
        when(exchangeRateService.getDetailedHistory("EUR", "USD", "1W")).thenReturn(
                new DetailedHistoryResponseDTO(
                        "EUR", "USD", "1W", "REAL_HISTORICAL_ECB", false,
                        new BigDecimal("1.12"), new BigDecimal("1.11"), new BigDecimal("1.12"), new BigDecimal("1.10"),
                        new BigDecimal("1.11"), 0.90, 6.2, 1.5, List.of(), List.of(),
                        List.of(
                                new ExchangeRateService.HistoricalRatePointDTO(LocalDate.now().minusDays(1).toString(), 1.11),
                                new ExchangeRateService.HistoricalRatePointDTO(LocalDate.now().toString(), 1.12)
                        )
                )
        );

        CurrencyIntelligenceResponseDTO res = service.getIntelligence("sam@afab.test", "en", false);

        assertThat(res.baseCurrency()).isEqualTo("USD");
        assertThat(res.settledForeignSharePct()).isEqualTo(100.0);
        assertThat(res.liveFeedTxCount()).isEqualTo(1);
        assertThat(res.totalOpenForeignReceivablesBase()).isEqualByComparingTo("2240.00");
        assertThat(res.totalSettledRevaluationDeltaBase()).isEqualByComparingTo("40.00");
        assertThat(res.exposures()).hasSize(1);
        assertThat(res.exposures().get(0).shockMatrix()).isNotEmpty();
        assertThat(res.recentForeignTransactions()).hasSize(1);
    }

    @Test
    @DisplayName("Evaluates FX alert thresholds with cooldown deduplication and emits bilingual notifications")
    void evaluatesAndDispatchesTriggeredFxAlerts() {
        FxRateAlert alert = new FxRateAlert();
        alert.setId(UUID.randomUUID());
        alert.setBusiness(business);
        alert.setUser(user);
        alert.setBaseCurrency("EUR");
        alert.setTargetCurrency("USD");
        alert.setAlertType("TARGET_ABOVE");
        alert.setThresholdValue(new BigDecimal("1.100000"));
        alert.setNotifyEmail(true);
        alert.setActive(true);
        alert.setCooldownHours(12);

        when(currentBusinessService.getCurrentUser("sam@afab.test")).thenReturn(user);
        when(currentBusinessService.getCurrentBusiness("sam@afab.test")).thenReturn(business);
        when(alertRepository.findAllByBusinessIdAndActiveTrueOrderByCreatedAtDesc(business.getId()))
                .thenReturn(List.of(alert));
        when(alertRepository.findAllByBusinessIdOrderByCreatedAtDesc(business.getId()))
                .thenReturn(List.of(alert));
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of());
        when(exchangeRateService.getRate("EUR", "USD")).thenReturn(new BigDecimal("1.125000"));

        FxAlertEvaluationSummaryDTO summary = service.evaluateAlerts("sam@afab.test", "ar");

        assertThat(summary.evaluatedCount()).isEqualTo(1);
        assertThat(summary.triggeredCount()).isEqualTo(1);
        verify(notificationService).notifyUserBilingual(
                eq(user), eq("FX_RATE_ALERT"), eq("WARNING"),
                anyString(), anyString(), anyString(), anyString(), eq("/dashboard/currencies")
        );
        verify(notificationService).sendFxAlertEmailAsync(
                eq("sam@afab.test"), eq("Sam"), eq("Export Co"), anyString(), anyString(), eq("ar")
        );
    }

    @Test
    @DisplayName("Executes custom FX stress test across open receivables and recurring commitments")
    void computesCustomStressTestImpact() {
        Invoice inv = new Invoice();
        inv.setId(UUID.randomUUID());
        inv.setBusiness(business);
        inv.setInvoiceNumber("INV-99");
        inv.setStatus(InvoiceStatus.SENT);
        inv.setCurrency("EUR");
        inv.setDueDate(LocalDate.now().plusDays(15));
        inv.setOutstandingBalance(new BigDecimal("5000.00"));

        when(currentBusinessService.getCurrentBusiness("sam@afab.test")).thenReturn(business);
        when(transactionRepository.findCompletedTransactionsForReport(eq(business.getId()), any(), any()))
                .thenReturn(List.of());
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of(inv));
        when(recurringRepository.findAllByBusinessId(business.getId())).thenReturn(List.of());
        when(exchangeRateService.getRate("EUR", "USD")).thenReturn(new BigDecimal("1.100000"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), any(), any()))
                .thenReturn(new BigDecimal("10000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), any(), any()))
                .thenReturn(new BigDecimal("6000.00"));

        FxStressTestResponseDTO res = service.stressTest(
                "sam@afab.test",
                new FxStressTestRequest(Map.of("EUR", new BigDecimal("-10")), 6),
                "en"
        );

        assertThat(res.openReceivablesImpactBase()).isEqualByComparingTo("-550.00");
        assertThat(res.totalForwardImpactBase()).isEqualByComparingTo("-550.00");
        assertThat(res.severity()).isEqualTo("WATCH");
    }
}
