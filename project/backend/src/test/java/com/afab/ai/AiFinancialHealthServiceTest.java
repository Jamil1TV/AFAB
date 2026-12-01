package com.afab.ai;

import com.afab.ai.dto.AiHealthGuardianDTO;
import com.afab.ai.dto.AiHealthGuardianDTO.HealthDimensionDTO;
import com.afab.ai.service.AiFinancialHealthService;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.domain.Category;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.receipts.repository.ReceiptRepository;
import com.afab.recurring.domain.RecurrenceFrequency;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import com.afab.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiFinancialHealthServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private TransactionRepository transactionRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private ReceiptRepository receiptRepository;
    @Mock private RecurringTransactionRepository recurringRepository;

    private AiFinancialHealthService healthService;
    private Business business;

    @BeforeEach
    void setUp() {
        healthService = new AiFinancialHealthService(
                currentBusinessService,
                transactionRepository,
                invoiceRepository,
                receiptRepository,
                recurringRepository
        );
        User owner = new User("Nadia", "Founder", "nadia@afab.io", "hash");
        owner.setId(UUID.randomUUID());
        business = new Business(owner, "Carthage Studio", "TND");
        business.setId(UUID.randomUUID());
        when(currentBusinessService.getCurrentBusiness("nadia@afab.io")).thenReturn(business);
    }

    @Test
    void distinguishesNoDataFromZeroAcrossAllSixDimensions() {
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), any(), any(), any(), isNull(), any()))
                .thenReturn(List.of());
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), anyString(), any(), any()))
                .thenReturn(BigDecimal.ZERO);
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of());
        when(recurringRepository.findAllByBusinessId(business.getId())).thenReturn(List.of());

        AiHealthGuardianDTO report = healthService.getHealthGuardian("nadia@afab.io");

        assertThat(report.overallStatus()).isEqualTo("INSUFFICIENT_DATA");
        assertThat(report.totalDimensionsCount()).isEqualTo(6);
        assertThat(report.coveredDimensionsCount()).isZero();
        assertThat(report.noDataCount()).isEqualTo(6);
        assertThat(report.dimensions()).allSatisfy(d -> assertThat(d.status()).isEqualTo("NO_DATA"));
        assertThat(report.disclaimer()).contains("not regulated accounting");
    }

    @Test
    void computesSixTransparentDimensionsWithLiquidityCaveatAndFxExposure() {
        LocalDate today = LocalDate.now();
        Category consulting = new Category("Consulting", "INCOME", "briefcase", "#10b981");
        consulting.setId(UUID.randomUUID());

        Transaction tndIncome = new Transaction();
        tndIncome.setId(UUID.randomUUID());
        tndIncome.setBusiness(business);
        tndIncome.setType("INCOME");
        tndIncome.setStatus("COMPLETED");
        tndIncome.setDescription("Client A Retainer");
        tndIncome.setAmount(new BigDecimal("1000.00"));
        tndIncome.setConvertedAmount(new BigDecimal("1000.00"));
        tndIncome.setCurrency("TND");
        tndIncome.setOriginalCurrency("TND");
        tndIncome.setCategory(consulting);
        tndIncome.setTransactionDate(today.minusDays(5));

        Transaction eurExpense = new Transaction();
        eurExpense.setId(UUID.randomUUID());
        eurExpense.setBusiness(business);
        eurExpense.setType("EXPENSE");
        eurExpense.setStatus("COMPLETED");
        eurExpense.setDescription("EU Cloud Hosting");
        eurExpense.setAmount(new BigDecimal("1000.00"));
        eurExpense.setConvertedAmount(new BigDecimal("1000.00"));
        eurExpense.setCurrency("TND");
        eurExpense.setOriginalCurrency("EUR");
        eurExpense.setFxRateSource("EXCHANGE_RATE_API");
        eurExpense.setReceiptUrl("https://receipts/cloud");
        eurExpense.setCategory(null); // intentionally uncategorized
        eurExpense.setTransactionDate(today.minusDays(2));

        Invoice overdueInv = mock(Invoice.class);
        when(overdueInv.getId()).thenReturn(UUID.randomUUID());
        when(overdueInv.getInvoiceNumber()).thenReturn("INV-2026-09");
        when(overdueInv.getOutstandingBalance()).thenReturn(new BigDecimal("500.00"));
        when(overdueInv.getCurrency()).thenReturn("TND");
        when(overdueInv.getDueDate()).thenReturn(today.minusDays(10));
        when(overdueInv.computeEffectiveStatus(today)).thenReturn(InvoiceStatus.OVERDUE);

        RecurringTransaction rent = new RecurringTransaction();
        rent.setId(UUID.randomUUID());
        rent.setBusiness(business);
        rent.setType("EXPENSE");
        rent.setDescription("Office Rent");
        rent.setAmount(new BigDecimal("800.00"));
        rent.setCurrency("TND");
        rent.setFrequency(RecurrenceFrequency.MONTHLY);
        rent.setActive(true);

        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), isNull(), any(), any(), isNull(), any()))
                .thenReturn(List.of(tndIncome, eurExpense));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), eq(today.minusDays(29)), eq(today)))
                .thenReturn(new BigDecimal("1000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), eq(today.minusDays(59)), eq(today.minusDays(30))))
                .thenReturn(new BigDecimal("900.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(29)), eq(today)))
                .thenReturn(new BigDecimal("1000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(59)), eq(today.minusDays(30))))
                .thenReturn(new BigDecimal("1000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("INCOME"), eq(today.minusDays(89)), eq(today)))
                .thenReturn(new BigDecimal("2500.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(89)), eq(today)))
                .thenReturn(new BigDecimal("1500.00"));
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of(overdueInv));
        when(recurringRepository.findAllByBusinessId(business.getId())).thenReturn(List.of(rent));

        AiHealthGuardianDTO report = healthService.getHealthGuardian("nadia@afab.io");

        assertThat(report.coveredDimensionsCount()).isEqualTo(6);
        assertThat(report.overallStatus()).isEqualTo("NEEDS_ATTENTION");

        HealthDimensionDTO prof = report.dimensions().stream()
                .filter(d -> "PROFITABILITY".equals(d.key())).findFirst().orElseThrow();
        assertThat(prof.status()).isEqualTo("STABLE");
        assertThat(prof.headlineValue()).isEqualTo("40.0% cash margin");

        HealthDimensionDTO liq = report.dimensions().stream()
                .filter(d -> "LIQUIDITY_COVERAGE".equals(d.key())).findFirst().orElseThrow();
        assertThat(liq.dataCoverage()).isEqualTo("PARTIAL");
        assertThat(liq.caveat()).contains("opening balances");

        HealthDimensionDTO fx = report.dimensions().stream()
                .filter(d -> "CURRENCY_EXPOSURE".equals(d.key())).findFirst().orElseThrow();
        assertThat(fx.status()).isEqualTo("NEEDS_ATTENTION"); // 50.0% >= 40%
        assertThat(fx.headlineValue()).isEqualTo("50.0% non-TND");

        AiHealthGuardianDTO reportAr = healthService.getHealthGuardian("nadia@afab.io", "ar");
        assertThat(reportAr.disclaimer()).contains("ملاحظات مالية استرشادية");
        HealthDimensionDTO profAr = reportAr.dimensions().stream()
                .filter(d -> "PROFITABILITY".equals(d.key())).findFirst().orElseThrow();
        assertThat(profAr.headlineValue()).contains("هامش نقدي");
        HealthDimensionDTO fxAr = reportAr.dimensions().stream()
                .filter(d -> "CURRENCY_EXPOSURE".equals(d.key())).findFirst().orElseThrow();
        assertThat(fxAr.headlineValue()).isEqualTo("50.0% بغير TND");
    }
}
