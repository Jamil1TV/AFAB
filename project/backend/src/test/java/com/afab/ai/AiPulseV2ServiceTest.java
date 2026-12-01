package com.afab.ai;

import com.afab.ai.domain.AiInsight;
import com.afab.ai.domain.AiInsightFeedback;
import com.afab.ai.domain.AiInsightFeedbackRepository;
import com.afab.ai.domain.AiInsightRepository;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiInsightDTO;
import com.afab.ai.dto.AiInsightFeedbackRequest;
import com.afab.ai.dto.AiWeeklyBriefingDTO;
import com.afab.ai.service.AiPulseService;
import com.afab.budgets.service.BudgetService;
import com.afab.business.Business;
import com.afab.business.BusinessMemberRepository;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.domain.Category;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.notification.NotificationService;
import com.afab.receipts.repository.ReceiptRepository;
import com.afab.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiPulseV2ServiceTest {

    @Mock private CurrentBusinessService currentBusinessService;
    @Mock private TransactionRepository transactionRepository;
    @Mock private BudgetService budgetService;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private ReceiptRepository receiptRepository;
    @Mock private AiInsightRepository insightRepository;
    @Mock private AiInsightFeedbackRepository feedbackRepository;
    @Mock private BusinessMemoryRepository memoryRepository;

    private AiPulseService pulseService;
    private User owner;
    private Business business;

    @BeforeEach
    void setUp() {
        pulseService = new AiPulseService(
                currentBusinessService,
                transactionRepository,
                budgetService,
                invoiceRepository,
                receiptRepository,
                insightRepository,
                feedbackRepository,
                memoryRepository,
                new ObjectMapper().findAndRegisterModules()
        );
        owner = new User("Sam", "Owner", "sam@afab.io", "hash");
        owner.setId(UUID.randomUUID());
        business = new Business(owner, "Tunis Logistics", "TND");
        business.setId(UUID.randomUUID());

        lenient().when(currentBusinessService.getCurrentUser("sam@afab.io")).thenReturn(owner);
        lenient().when(currentBusinessService.getCurrentBusiness("sam@afab.io")).thenReturn(business);
        lenient().when(budgetService.buildSummaryForBusiness(eq(business), any())).thenReturn(null);
        lenient().when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of());
        lenient().when(receiptRepository.findActiveByBusinessIdAndTransactionId(eq(business.getId()), any()))
                .thenReturn(List.of());
        lenient().when(insightRepository.save(any(AiInsight.class))).thenAnswer(inv -> {
            AiInsight i = inv.getArgument(0);
            if (i.getId() == null) i.setId(UUID.randomUUID());
            return i;
        });
    }

    @Test
    void detectsUnusualTransactionCategoryInconsistencyDataQualityDriftAndDismissDoesNotResurrect() {
        LocalDate today = LocalDate.now();
        Category fuel = new Category("Fuel", "EXPENSE", "fuel", "#f59e0b");
        fuel.setId(UUID.randomUUID());
        Category travel = new Category("Travel", "EXPENSE", "plane", "#3b82f6");
        travel.setId(UUID.randomUUID());

        // 5 baseline Fuel transactions (~100 TND each) older than 30 days for outlier & mismatch detection
        Transaction b1 = tx("Total Station", new BigDecimal("95"), fuel, today.minusDays(45), "https://receipts/1");
        Transaction b2 = tx("Total Station", new BigDecimal("100"), fuel, today.minusDays(60), "https://receipts/2");
        Transaction b3 = tx("Oil Change", new BigDecimal("105"), fuel, today.minusDays(75), "https://receipts/3");
        Transaction b4 = tx("Fuel Topup", new BigDecimal("100"), fuel, today.minusDays(90), "https://receipts/4");
        Transaction b5 = tx("Fuel Topup", new BigDecimal("100"), fuel, today.minusDays(120), "https://receipts/5");

        // Recent unusual Fuel entry (600 >= 2.5*100) + Category inconsistency (Total Station marked Travel) + 3 uncategorized
        Transaction recentUnusual = tx("Diesel Bulk Order", new BigDecimal("600"), fuel, today.minusDays(3), null);
        Transaction recentMismatch = tx("Total Station", new BigDecimal("110"), travel, today.minusDays(4), "https://receipts/m");
        Transaction uncat1 = tx("Misc Cash 1", new BigDecimal("25"), null, today.minusDays(5), "https://receipts/u1");
        Transaction uncat2 = tx("Misc Cash 2", new BigDecimal("30"), null, today.minusDays(6), "https://receipts/u2");
        Transaction uncat3 = tx("Misc Cash 3", new BigDecimal("35"), null, today.minusDays(7), "https://receipts/u3");

        List<Transaction> recent30 = List.of(recentUnusual, recentMismatch, uncat1, uncat2, uncat3);
        List<Transaction> baseline180 = List.of(b1, b2, b3, b4, b5, recentUnusual, recentMismatch);
        List<Transaction> quality90 = List.of(recentUnusual, recentMismatch, uncat1, uncat2, uncat3);

        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(eq(business.getId()), anyString(), any(), any()))
                .thenReturn(BigDecimal.ZERO);
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(30)), eq(today), isNull(), any()))
                .thenReturn(recent30);
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(180)), eq(today), isNull(), any()))
                .thenReturn(baseline180);
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), eq("EXPENSE"), eq(today.minusDays(60)), eq(today), isNull(), any()))
                .thenReturn(recent30);
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), isNull(), eq(today.minusDays(90)), eq(today), isNull(), any()))
                .thenReturn(quality90);
        when(insightRepository.findByBusinessIdOrderByUpdatedAtDesc(business.getId())).thenReturn(List.of());

        List<AiInsightDTO> firstScan = pulseService.listInsights("sam@afab.io", "ACTIVE");
        assertThat(firstScan).extracting(AiInsightDTO::kind)
                .contains("UNUSUAL_TRANSACTION", "CATEGORY_INCONSISTENCY", "DATA_QUALITY_DRIFT", "MISSING_RECEIPTS");

        // Now simulate user dismissing the DATA_QUALITY_DRIFT insight with unchanged evidence -> must NOT resurrect
        AiInsightDTO driftDto = firstScan.stream()
                .filter(i -> "DATA_QUALITY_DRIFT".equals(i.kind()))
                .findFirst().orElseThrow();

        AiInsight storedDrift = new AiInsight();
        storedDrift.setId(driftDto.id());
        storedDrift.setBusiness(business);
        storedDrift.setFingerprint(driftDto.fingerprint());
        storedDrift.setKind(driftDto.kind());
        storedDrift.setSeverity(driftDto.severity());
        storedDrift.setTitle(driftDto.title());
        storedDrift.setSummary(driftDto.summary());
        storedDrift.setCalculationMethod(driftDto.calculationMethod());
        storedDrift.setStatus("ACTIVE");
        // Compute same hash by letting persistAndSync compare; capture exact saved entity hash via previous sync
        ArgumentCaptor<AiInsight> saveCaptor = ArgumentCaptor.forClass(AiInsight.class);
        verify(insightRepository, atLeastOnce()).save(saveCaptor.capture());
        AiInsight savedDrift = saveCaptor.getAllValues().stream()
                .filter(i -> "data-quality-uncategorized".equals(i.getFingerprint()))
                .findFirst().orElseThrow();

        when(insightRepository.findByIdAndBusinessId(savedDrift.getId(), business.getId()))
                .thenReturn(Optional.of(savedDrift));
        when(feedbackRepository.findByBusinessIdAndInsightIdOrderByCreatedAtDesc(business.getId(), savedDrift.getId()))
                .thenReturn(List.of());
        when(memoryRepository.findAllVisibleByBusinessId(business.getId()))
                .thenReturn(List.of());

        AiInsightFeedbackRequest fbReq = new AiInsightFeedbackRequest();
        fbReq.setFeedbackType("ALREADY_KNOWN");
        fbReq.setNote("Pending weekly accountant batch");
        fbReq.setDismiss(true);
        fbReq.setSaveToMemory(true);

        AiInsightDTO afterDismiss = pulseService.submitInsightFeedback("sam@afab.io", savedDrift.getId(), fbReq);
        assertThat(afterDismiss.status()).isEqualTo("DISMISSED");

        ArgumentCaptor<BusinessMemory> memCaptor = ArgumentCaptor.forClass(BusinessMemory.class);
        verify(memoryRepository).save(memCaptor.capture());
        assertThat(memCaptor.getValue().getStatus()).isEqualTo("PROPOSED");
        verify(feedbackRepository).save(any(AiInsightFeedback.class));

        // Next sync with unchanged evidence keeps status DISMISSED (never appears in ACTIVE list)
        when(insightRepository.findByBusinessIdOrderByUpdatedAtDesc(business.getId()))
                .thenReturn(List.of(savedDrift));
        List<AiInsightDTO> secondScan = pulseService.listInsights("sam@afab.io", "ACTIVE");
        assertThat(secondScan).noneMatch(i -> "data-quality-uncategorized".equals(i.fingerprint()));
    }

    @Test
    void computesWeeklyBriefingWithDeterministicDeltas() {
        LocalDate today = LocalDate.now();
        LocalDate weekStart = today.minusDays(6);
        LocalDate prevStart = weekStart.minusDays(7);
        LocalDate prevEnd = weekStart.minusDays(1);

        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(business.getId(), "INCOME", weekStart, today))
                .thenReturn(new BigDecimal("2400.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(business.getId(), "INCOME", prevStart, prevEnd))
                .thenReturn(new BigDecimal("2000.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(business.getId(), "EXPENSE", weekStart, today))
                .thenReturn(new BigDecimal("900.00"));
        when(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(business.getId(), "EXPENSE", prevStart, prevEnd))
                .thenReturn(new BigDecimal("1000.00"));
        when(transactionRepository.countCompletedByBusinessAndTypeAndDateRange(eq(business.getId()), anyString(), eq(weekStart), eq(today)))
                .thenReturn(6L);
        when(transactionRepository.findCategoryBreakdownByType(business.getId(), "EXPENSE", weekStart, today))
                .thenReturn(List.<Object[]>of(new Object[]{"Fuel", "#f59e0b", new BigDecimal("520.00")}));
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), any(), any(), any(), isNull(), any()))
                .thenReturn(List.of());

        AiWeeklyBriefingDTO briefing = pulseService.getWeeklyBriefing("sam@afab.io");
        assertThat(briefing.currency()).isEqualTo("TND");
        assertThat(briefing.weekRevenue()).isEqualByComparingTo("2400.00");
        assertThat(briefing.revenueDeltaPct()).isEqualByComparingTo("20.0");
        assertThat(briefing.expenseDeltaPct()).isEqualByComparingTo("-10.0");
        assertThat(briefing.weekNet()).isEqualByComparingTo("1500.00");
        assertThat(briefing.topExpenseCategory()).isEqualTo("Fuel");
        assertThat(briefing.highlights()).isNotEmpty();

        AiWeeklyBriefingDTO briefingAr = pulseService.getWeeklyBriefing("sam@afab.io", "ar");
        assertThat(briefingAr.dataCoverageNote()).contains("تستند هذه الأرقام");
        assertThat(briefingAr.highlights().get(0).headline()).contains("إيرادات 7 أيام");
    }

    @Test
    void dispatchesHighAlertInAppAndEmailOnceAndTranslatesToArabic() {
        NotificationService notificationService = mock(NotificationService.class);
        BusinessMemberRepository memberRepository = mock(BusinessMemberRepository.class);
        AiPulseService notifyingPulse = new AiPulseService(
                currentBusinessService,
                transactionRepository,
                budgetService,
                invoiceRepository,
                receiptRepository,
                insightRepository,
                feedbackRepository,
                memoryRepository,
                new ObjectMapper().findAndRegisterModules(),
                notificationService,
                memberRepository
        );

        LocalDate today = LocalDate.now();
        Invoice overdueInv = mock(Invoice.class);
        when(overdueInv.getId()).thenReturn(UUID.randomUUID());
        when(overdueInv.getInvoiceNumber()).thenReturn("INV-900");
        when(overdueInv.getOutstandingBalance()).thenReturn(new BigDecimal("1250.00"));
        when(overdueInv.getCurrency()).thenReturn("TND");
        when(overdueInv.getDueDate()).thenReturn(today.minusDays(8));
        when(overdueInv.computeEffectiveStatus(today)).thenReturn(InvoiceStatus.OVERDUE);
        when(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId())).thenReturn(List.of(overdueInv));
        when(transactionRepository.searchTransactionsWithCategory(eq(business.getId()), any(), any(), any(), isNull(), any()))
                .thenReturn(List.of());
        when(memberRepository.findAllActiveMembersWithUserByBusinessId(business.getId())).thenReturn(List.of());
        when(insightRepository.findByBusinessIdOrderByUpdatedAtDesc(business.getId())).thenReturn(List.of());

        List<AiInsight> persisted = new java.util.ArrayList<>();
        when(insightRepository.save(any(AiInsight.class))).thenAnswer(inv -> {
            AiInsight i = inv.getArgument(0);
            if (i.getId() == null) i.setId(UUID.randomUUID());
            persisted.add(i);
            return i;
        });

        List<AiInsightDTO> arInsights = notifyingPulse.listInsights("sam@afab.io", "ACTIVE", "ar");
        assertThat(arInsights).isNotEmpty();
        AiInsightDTO overdueDto = arInsights.stream()
                .filter(i -> "OVERDUE_INVOICES".equals(i.kind()))
                .findFirst().orElseThrow();
        assertThat(overdueDto.title()).contains("فواتير متأخرة");
        assertThat(overdueDto.summary()).contains("INV-900");

        verify(notificationService, times(1)).notifyUserBilingual(
                eq(owner),
                eq("PULSE_HIGH_ALERT"),
                eq("HIGH"),
                contains("overdue invoice"),
                contains("فواتير متأخرة"),
                anyString(),
                contains("INV-900"),
                eq("/dashboard/pulse")
        );
        verify(notificationService, times(1)).sendPulseDigestEmailAsync(
                eq("sam@afab.io"),
                eq("Sam"),
                eq("Tunis Logistics"),
                anyList(),
                eq("ar")
        );

        // Second scan with unchanged evidence must not resend notifications or email
        when(insightRepository.findByBusinessIdOrderByUpdatedAtDesc(business.getId())).thenReturn(List.copyOf(persisted));
        notifyingPulse.listInsights("sam@afab.io", "ACTIVE", "ar");
        verifyNoMoreInteractions(notificationService);
    }

    private Transaction tx(String desc, BigDecimal amount, Category category, LocalDate date, String receiptUrl) {
        Transaction t = new Transaction();
        t.setId(UUID.randomUUID());
        t.setBusiness(business);
        t.setType("EXPENSE");
        t.setStatus("COMPLETED");
        t.setDescription(desc);
        t.setAmount(amount);
        t.setCurrency("TND");
        t.setCategory(category);
        t.setTransactionDate(date);
        t.setReceiptUrl(receiptUrl);
        return t;
    }
}
