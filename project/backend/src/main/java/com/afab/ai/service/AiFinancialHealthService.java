package com.afab.ai.service;

import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.dto.AiHealthGuardianDTO;
import com.afab.ai.dto.AiHealthGuardianDTO.HealthDimensionDTO;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.receipts.repository.ReceiptRepository;
import com.afab.recurring.domain.RecurrenceFrequency;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/**
 * Financial Health Guardian (Section 08):
 * Transparent 6-dimension diagnostic with deterministic BigDecimal formulas, explicit data-coverage caveats,
 * non-advisory observation framing, and explicit distinction between "NO_DATA" and "0".
 */
@Service
public class AiFinancialHealthService {

    public static final String ANALYSIS_VERSION = "guardian-v1.0";
    private static final String DISCLAIMER =
            "Informational financial observations computed deterministically from your AFAB ledger — not regulated accounting, tax, lending, or investment advice.";
    private static final String DISCLAIMER_AR =
            "ملاحظات مالية استرشادية محسوبة بشكل حتمي من دفتر AFAB الخاص بك — وليست استشارات محاسبية أو ضريبية أو تمويلية أو استثمارية منظمة.";

    private final CurrentBusinessService currentBusinessService;
    private final TransactionRepository transactionRepository;
    private final InvoiceRepository invoiceRepository;
    private final ReceiptRepository receiptRepository;
    private final RecurringTransactionRepository recurringRepository;
    private final AiPulseNarrativeService narrativeService;

    public AiFinancialHealthService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            RecurringTransactionRepository recurringRepository
    ) {
        this(
                currentBusinessService,
                transactionRepository,
                invoiceRepository,
                receiptRepository,
                recurringRepository,
                null
        );
    }

    @Autowired
    public AiFinancialHealthService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            RecurringTransactionRepository recurringRepository,
            @Autowired(required = false) AiPulseNarrativeService narrativeService
    ) {
        this.currentBusinessService = currentBusinessService;
        this.transactionRepository = transactionRepository;
        this.invoiceRepository = invoiceRepository;
        this.receiptRepository = receiptRepository;
        this.recurringRepository = recurringRepository;
        this.narrativeService = narrativeService;
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO getHealthGuardian(String userEmail) {
        return getHealthGuardian(userEmail, "en", false);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO getHealthGuardian(String userEmail, String lang) {
        return getHealthGuardian(userEmail, lang, false);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO getHealthGuardian(String userEmail, String lang, boolean forceAiRefresh) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return buildHealthForBusiness(business, AiPulseLocalizer.isArabic(lang), forceAiRefresh);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO buildHealthForBusiness(Business business) {
        return buildHealthForBusiness(business, false, false);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO buildHealthForBusiness(Business business, boolean isAr) {
        return buildHealthForBusiness(business, isAr, false);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO buildHealthForBusiness(Business business, boolean isAr, boolean forceAiRefresh) {
        UUID bizId = business.getId();
        String baseCurrency = business.getCurrency() != null && !business.getCurrency().isBlank()
                ? business.getCurrency().toUpperCase(Locale.ROOT)
                : "USD";
        LocalDate today = LocalDate.now();
        LocalDate period90Start = today.minusDays(89);
        LocalDate period30Start = today.minusDays(29);
        LocalDate prior30Start = today.minusDays(59);
        LocalDate prior30End = today.minusDays(30);

        List<Transaction> recent90Tx = safeList(transactionRepository.searchTransactionsWithCategory(
                bizId, null, period90Start, today, null, PageRequest.of(0, 200)
        ));
        List<Invoice> invoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        List<RecurringTransaction> recurringRules = safeList(recurringRepository.findAllByBusinessId(bizId));

        List<HealthDimensionDTO> dimensions = new ArrayList<>(6);
        dimensions.add(buildRevenueStability(bizId, baseCurrency, period30Start, today, prior30Start, prior30End, recent90Tx, isAr));
        dimensions.add(buildExpenseControl(bizId, baseCurrency, period30Start, today, prior30Start, prior30End, recent90Tx, recurringRules, isAr));
        dimensions.add(buildTransactionQuality(bizId, baseCurrency, period90Start, today, recent90Tx, isAr));
        dimensions.add(buildProfitability(bizId, baseCurrency, period90Start, today, period30Start, prior30Start, prior30End, recent90Tx, isAr));
        dimensions.add(buildLiquidityCoverage(baseCurrency, period30Start, today, invoices, recurringRules, isAr));
        dimensions.add(buildCurrencyExposure(baseCurrency, period90Start, today, recent90Tx, isAr));

        int stable = 0;
        int watch = 0;
        int attention = 0;
        int noData = 0;
        for (HealthDimensionDTO d : dimensions) {
            switch (d.status()) {
                case "STABLE" -> stable++;
                case "WATCH" -> watch++;
                case "NEEDS_ATTENTION" -> attention++;
                default -> noData++;
            }
        }
        int covered = dimensions.size() - noData;
        String overallStatus;
        if (covered == 0) {
            overallStatus = "INSUFFICIENT_DATA";
        } else if (attention > 0) {
            overallStatus = "NEEDS_ATTENTION";
        } else if (watch > 0) {
            overallStatus = "WATCH";
        } else {
            overallStatus = "STABLE";
        }

        List<BusinessMemory> memories = narrativeService != null
                ? narrativeService.loadApprovedMemories(bizId)
                : List.of();
        AiPulseNarrativeService.NarrativeResult diagnosis = narrativeService != null
                ? narrativeService.resolveHealthDiagnosis(
                        bizId,
                        business.getName(),
                        baseCurrency,
                        overallStatus,
                        covered,
                        dimensions.size(),
                        dimensions,
                        memories,
                        isAr,
                        forceAiRefresh
                )
                : AiPulseNarrativeService.NarrativeResult.unavailable();

        return new AiHealthGuardianDTO(
                baseCurrency,
                Instant.now(),
                ANALYSIS_VERSION,
                overallStatus,
                covered,
                dimensions.size(),
                stable,
                watch,
                attention,
                noData,
                isAr ? DISCLAIMER_AR : DISCLAIMER,
                dimensions,
                diagnosis.text(),
                diagnosis.model(),
                diagnosis.status()
        );
    }

    private HealthDimensionDTO buildRevenueStability(
            UUID bizId,
            String currency,
            LocalDate currStart,
            LocalDate today,
            LocalDate prevStart,
            LocalDate prevEnd,
            List<Transaction> recent90Tx,
            boolean isAr
    ) {
        BigDecimal currRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", currStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);

        if (currRev.compareTo(BigDecimal.ZERO) == 0 && prevRev.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "REVENUE_STABILITY",
                    "NO_DATA",
                    isAr ? "لا توجد إيرادات مسجلة" : "No revenue recorded",
                    isAr ? "لا توجد معاملات دخل مكتملة خلال آخر 60 يوماً." : "No completed income transactions in the last 60 days.",
                    isAr ? "(إيرادات آخر 30 يوماً - إيرادات 30 يوماً السابقة) / إيرادات 30 يوماً السابقة" : "(Last 30d Revenue - Prior 30d Revenue) / Prior 30d Revenue",
                    prevStart,
                    today,
                    "NO_DATA",
                    isAr ? "سجّل معاملات دخل مكتملة لتفعيل تحليل استقرار الإيرادات." : "Record completed income transactions to unlock stability analysis.",
                    Map.of("current30dRevenue", currRev, "prior30dRevenue", prevRev),
                    List.of(),
                    isAr ? "اشرح لي بيانات الدخل التي يحتاجها AFAB لقياس استقرار الإيرادات." : "Explain what income records AFAB needs to measure my revenue stability."
            );
        }

        BigDecimal variancePct = prevRev.compareTo(BigDecimal.ZERO) > 0
                ? currRev.subtract(prevRev).divide(prevRev, 4, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).setScale(1, RoundingMode.HALF_UP)
                : new BigDecimal("100.0");

        String status;
        if (prevRev.compareTo(BigDecimal.ZERO) == 0) {
            status = "WATCH";
        } else if (variancePct.compareTo(new BigDecimal("-25")) <= 0) {
            status = "NEEDS_ATTENTION";
        } else if (variancePct.compareTo(new BigDecimal("-10")) <= 0) {
            status = "WATCH";
        } else {
            status = "STABLE";
        }

        List<AiEvidenceItem> ev = recent90Tx.stream()
                .filter(t -> "INCOME".equalsIgnoreCase(t.getType()))
                .limit(3)
                .map(t -> toTxEvidence(t, currency, "/dashboard/revenue", isAr))
                .toList();

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("current30dRevenue", currRev);
        metrics.put("prior30dRevenue", prevRev);
        metrics.put("variancePercent", variancePct);

        String sign = variancePct.compareTo(BigDecimal.ZERO) >= 0 ? "+" : "";
        return new HealthDimensionDTO(
                "REVENUE_STABILITY",
                status,
                isAr ? (sign + variancePct.toPlainString() + "% شهرياً") : (sign + variancePct.toPlainString() + "% MoM"),
                isAr
                        ? ("آخر 30 يوماً: " + currRev + " " + currency + " مقابل " + prevRev + " " + currency + " في الـ 30 يوماً السابقة.")
                        : ("Last 30 days: " + currRev + " " + currency + " vs prior 30 days: " + prevRev + " " + currency + "."),
                isAr
                        ? "مقارنة إيرادات آخر 30 يوماً على أساس نقدي بفترة الـ 30 يوماً السابقة."
                        : "Cash-basis 30-day revenue compared against the preceding 30-day window.",
                prevStart,
                today,
                "PARTIAL",
                isAr
                        ? "يقيس المتحصلات النقدية في الدفتر؛ قد تشهد الأنشطة الموسمية تقلبات طبيعية."
                        : "Measures ledger cash receipts; seasonal businesses may see expected variance.",
                metrics,
                ev,
                isAr ? "اشرح لي استقرار إيراداتي خلال آخر 30 يوماً مقارنةً بالفترة السابقة." : "Explain my 30-day revenue stability compared to the previous 30 days."
        );
    }

    private HealthDimensionDTO buildExpenseControl(
            UUID bizId,
            String currency,
            LocalDate currStart,
            LocalDate today,
            LocalDate prevStart,
            LocalDate prevEnd,
            List<Transaction> recent90Tx,
            List<RecurringTransaction> recurringRules,
            boolean isAr
    ) {
        BigDecimal currExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", currStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);

        if (currExp.compareTo(BigDecimal.ZERO) == 0 && prevExp.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "EXPENSE_CONTROL",
                    "NO_DATA",
                    isAr ? "لا توجد مصروفات مسجلة" : "No expenses recorded",
                    isAr ? "لا توجد معاملات مصروفات مكتملة خلال آخر 60 يوماً." : "No completed expense transactions found in the last 60 days.",
                    isAr ? "(مصروفات آخر 30 يوماً - مصروفات 30 يوماً السابقة) / مصروفات 30 يوماً السابقة" : "(Last 30d Expense - Prior 30d Expense) / Prior 30d Expense",
                    prevStart,
                    today,
                    "NO_DATA",
                    isAr ? "سجّل المصروفات المكتملة لمتابعة نمو الإنفاق والالتزامات المتكررة." : "Record completed expenses to track spend growth and recurring load.",
                    Map.of("current30dExpenses", currExp, "prior30dExpenses", prevExp),
                    List.of(),
                    isAr ? "لخّص اتجاه ضبط المصروفات في شركتي." : "Summarize my expense control trend."
            );
        }

        BigDecimal growthPct = prevExp.compareTo(BigDecimal.ZERO) > 0
                ? currExp.subtract(prevExp).divide(prevExp, 4, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).setScale(1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        BigDecimal monthlyRecurringOut = BigDecimal.ZERO;
        for (RecurringTransaction r : recurringRules) {
            if (r.isActive() && "EXPENSE".equalsIgnoreCase(r.getType())) {
                monthlyRecurringOut = monthlyRecurringOut.add(monthlyEquivalent(r.getAmount(), r.getFrequency()));
            }
        }
        monthlyRecurringOut = monthlyRecurringOut.setScale(2, RoundingMode.HALF_UP);

        String status;
        if (prevExp.compareTo(BigDecimal.ZERO) > 0 && growthPct.compareTo(new BigDecimal("25")) >= 0) {
            status = "NEEDS_ATTENTION";
        } else if (prevExp.compareTo(BigDecimal.ZERO) > 0 && growthPct.compareTo(new BigDecimal("10")) >= 0) {
            status = "WATCH";
        } else {
            status = "STABLE";
        }

        List<AiEvidenceItem> ev = recent90Tx.stream()
                .filter(t -> "EXPENSE".equalsIgnoreCase(t.getType()))
                .sorted(Comparator.comparing((Transaction t) -> safe(t.getAmount())).reversed())
                .limit(3)
                .map(t -> toTxEvidence(t, currency, "/dashboard/expenses", isAr))
                .toList();

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("current30dExpenses", currExp);
        metrics.put("prior30dExpenses", prevExp);
        metrics.put("growthPercent", growthPct);
        metrics.put("activeMonthlyRecurringExpenses", monthlyRecurringOut);

        String sign = growthPct.compareTo(BigDecimal.ZERO) >= 0 ? "+" : "";
        return new HealthDimensionDTO(
                "EXPENSE_CONTROL",
                status,
                isAr ? (sign + growthPct.toPlainString() + "% إنفاق") : (sign + growthPct.toPlainString() + "% spend"),
                isAr
                        ? ("آخر 30 يوماً: " + currExp + " " + currency + " (الأساس المتكرر ~" + monthlyRecurringOut + " " + currency + "/شهر).")
                        : ("Last 30 days: " + currExp + " " + currency + " (recurring baseline ~" + monthlyRecurringOut + " " + currency + "/mo)."),
                isAr
                        ? "مقارنة مصروفات آخر 30 يوماً بالـ 30 يوماً السابقة بالإضافة إلى الالتزامات المتكررة النشطة."
                        : "30-day completed expenses vs preceding 30 days plus active recurring commitments.",
                prevStart,
                today,
                "FULL",
                null,
                metrics,
                ev,
                isAr ? "اعرض الفئات التي قادت مصروفاتي خلال آخر 30 يوماً." : "Show which expense categories drove my spending over the last 30 days."
        );
    }

    private HealthDimensionDTO buildTransactionQuality(
            UUID bizId,
            String currency,
            LocalDate periodStart,
            LocalDate today,
            List<Transaction> recent90Tx,
            boolean isAr
    ) {
        if (recent90Tx.isEmpty()) {
            return new HealthDimensionDTO(
                    "TRANSACTION_QUALITY",
                    "NO_DATA",
                    isAr ? "لا توجد معاملات" : "No transactions",
                    isAr ? "لا توجد معاملات نشطة خلال آخر 90 يوماً لتقييم جودة السجلات." : "No active transactions in the last 90 days to evaluate bookkeeping quality.",
                    isAr ? "نسبة غير المصنفة + نسبة المصروفات بدون إيصالات خلال 90 يوماً" : "Uncategorized ratio + Missing-receipt ratio over 90 days",
                    periodStart,
                    today,
                    "NO_DATA",
                    isAr ? "سجّل المعاملات أولاً لمراقبة اكتمال التصنيف والإيصالات." : "Record transactions first to monitor categorization and receipt completeness.",
                    Map.of("totalTransactions", 0),
                    List.of(),
                    isAr ? "افحص تصنيف المعاملات والإيصالات الناقصة." : "Audit my transaction categorization and missing receipts."
            );
        }

        int total = recent90Tx.size();
        int uncategorized = 0;
        int expensesCount = 0;
        int missingReceipts = 0;
        List<AiEvidenceItem> ev = new ArrayList<>();
        for (Transaction tx : recent90Tx) {
            boolean missingCat = tx.getCategory() == null;
            boolean missingRec = false;
            if (missingCat) uncategorized++;
            if ("EXPENSE".equalsIgnoreCase(tx.getType())) {
                expensesCount++;
                boolean hasRec = (tx.getReceiptUrl() != null && !tx.getReceiptUrl().isBlank())
                        || !receiptRepository.findActiveByBusinessIdAndTransactionId(bizId, tx.getId()).isEmpty();
                if (!hasRec) {
                    missingReceipts++;
                    missingRec = true;
                }
            }
            if ((missingCat || missingRec) && ev.size() < 4) {
                ev.add(toTxEvidence(tx, currency, "/dashboard/transactions", isAr));
            }
        }

        int categorizedPct = ((total - uncategorized) * 100) / total;
        int receiptPct = expensesCount > 0 ? ((expensesCount - missingReceipts) * 100) / expensesCount : 100;

        String status;
        if (categorizedPct < 70 || (expensesCount >= 3 && receiptPct < 40)) {
            status = "NEEDS_ATTENTION";
        } else if (categorizedPct < 90 || (expensesCount >= 3 && receiptPct < 75)) {
            status = "WATCH";
        } else {
            status = "STABLE";
        }

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("totalTransactions90d", total);
        metrics.put("uncategorizedCount", uncategorized);
        metrics.put("categorizedPercent", categorizedPct);
        metrics.put("expensesCount90d", expensesCount);
        metrics.put("missingReceiptsCount", missingReceipts);
        metrics.put("receiptCoveragePercent", receiptPct);

        return new HealthDimensionDTO(
                "TRANSACTION_QUALITY",
                status,
                isAr ? (categorizedPct + "% مصنّفة") : (categorizedPct + "% categorized"),
                isAr
                        ? (uncategorized + " من أصل " + total + " معاملات غير مصنفة؛ و" + missingReceipts + " مصروفات بدون إيصالات.")
                        : (uncategorized + " of " + total + " transactions uncategorized; " + missingReceipts + " expense(s) without receipts."),
                isAr
                        ? "نسبة معاملات آخر 90 يوماً التي تحتوي على تصنيف وإيصالات مرفقة."
                        : "Percentage of 90-day transactions with categories and receipts attached.",
                periodStart,
                today,
                "FULL",
                uncategorized > 0
                        ? (isAr ? "تُضعف البنود غير المصنفة دقة ميزانيات الفئات وتنبيهات النبض." : "Uncategorized items weaken category budgets and Pulse alerts.")
                        : null,
                metrics,
                ev,
                isAr ? "اعرض المعاملات غير المصنفة والمصروفات التي ينقصها إيصال." : "Show me uncategorized transactions and expenses missing receipts."
        );
    }

    private HealthDimensionDTO buildProfitability(
            UUID bizId,
            String currency,
            LocalDate period90Start,
            LocalDate today,
            LocalDate curr30Start,
            LocalDate prev30Start,
            LocalDate prev30End,
            List<Transaction> recent90Tx,
            boolean isAr
    ) {
        BigDecimal rev90 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", period90Start, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal exp90 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", period90Start, today)).setScale(2, RoundingMode.HALF_UP);

        if (rev90.compareTo(BigDecimal.ZERO) == 0 && exp90.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "PROFITABILITY",
                    "NO_DATA",
                    isAr ? "لا يوجد نشاط تشغيلي" : "No operating activity",
                    isAr ? "لا توجد سجلات دخل أو مصروفات مكتملة خلال آخر 90 يوماً." : "No completed income or expense records over the last 90 days.",
                    isAr ? "(الدخل النقدي - المصروفات النقدية) / الدخل النقدي" : "(Cash Income - Cash Expenses) / Cash Income",
                    period90Start,
                    today,
                    "NO_DATA",
                    isAr ? "سيظهر هامش التشغيل النقدي بمجرد تسجيل الإيرادات والمصروفات." : "Cash-basis operating margin will appear once revenue and expenses are recorded.",
                    Map.of("revenue90d", rev90, "expenses90d", exp90),
                    List.of(),
                    isAr ? "لخّص الأرباح والخسائر لآخر 90 يوماً." : "Summarize my 90-day profit & loss."
            );
        }

        BigDecimal net90 = rev90.subtract(exp90).setScale(2, RoundingMode.HALF_UP);
        BigDecimal marginPct = rev90.compareTo(BigDecimal.ZERO) > 0
                ? net90.divide(rev90, 4, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100)).setScale(1, RoundingMode.HALF_UP)
                : null;

        String status;
        if (net90.compareTo(BigDecimal.ZERO) < 0 || (marginPct != null && marginPct.compareTo(BigDecimal.ZERO) < 0)) {
            status = "NEEDS_ATTENTION";
        } else if (marginPct == null || marginPct.compareTo(new BigDecimal("10")) < 0) {
            status = "WATCH";
        } else {
            status = "STABLE";
        }

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("revenue90d", rev90);
        metrics.put("expenses90d", exp90);
        metrics.put("netResult90d", net90);
        if (marginPct != null) {
            metrics.put("cashOperatingMarginPercent", marginPct);
        }

        String headline = marginPct != null
                ? (isAr ? marginPct.toPlainString() + "% هامش نقدي" : marginPct.toPlainString() + "% cash margin")
                : (isAr ? net90 + " " + currency + " صافي" : net90 + " " + currency + " net");
        return new HealthDimensionDTO(
                "PROFITABILITY",
                status,
                headline,
                isAr
                        ? ("نتيجة التشغيل النقدي لآخر 90 يوماً: " + net90 + " " + currency + " (" + rev90 + " دخل - " + exp90 + " مصروفات).")
                        : ("90-day cash operating result: " + net90 + " " + currency + " (" + rev90 + " income - " + exp90 + " expenses)."),
                isAr
                        ? "صافي الربح وهامش التشغيل النقدي المطابق لتعريف قائمة الدخل في AFAB خلال 90 يوماً."
                        : "Cash-basis operating profit & margin matching AFAB P&L definitions over 90 days.",
                period90Start,
                today,
                "FULL",
                isAr
                        ? "يعكس المعاملات النقدية المكتملة في الدفتر وليس محاسبة الاستحقاق."
                        : "Reflects cash-basis completed ledger transactions rather than accrual accounting.",
                metrics,
                recent90Tx.stream().limit(3).map(t -> toTxEvidence(t, currency, "/dashboard/reports", isAr)).toList(),
                isAr ? "حلّل هامش التشغيل النقدي لآخر 90 يوماً وأهم العوامل المؤثرة فيه." : "Analyze my 90-day cash operating margin and key drivers."
        );
    }

    private HealthDimensionDTO buildLiquidityCoverage(
            String currency,
            LocalDate periodStart,
            LocalDate today,
            List<Invoice> invoices,
            List<RecurringTransaction> recurringRules,
            boolean isAr
    ) {
        BigDecimal unpaidReceivables = BigDecimal.ZERO;
        BigDecimal overdueReceivables = BigDecimal.ZERO;
        int openInvoices = 0;
        int overdueCount = 0;
        List<AiEvidenceItem> ev = new ArrayList<>();

        for (Invoice inv : invoices) {
            InvoiceStatus eff = inv.computeEffectiveStatus(today);
            if (eff == InvoiceStatus.SENT || eff == InvoiceStatus.PARTIALLY_PAID || eff == InvoiceStatus.OVERDUE) {
                openInvoices++;
                BigDecimal out = safe(inv.getOutstandingBalance());
                unpaidReceivables = unpaidReceivables.add(out);
                if (eff == InvoiceStatus.OVERDUE) {
                    overdueCount++;
                    overdueReceivables = overdueReceivables.add(out);
                }
                if (ev.size() < 4) {
                    String cust = inv.getCustomer() != null ? inv.getCustomer().getName() : (isAr ? "عميل" : "Customer");
                    String statusLabel = !isAr ? eff.name() : switch (eff) {
                        case OVERDUE -> "متأخرة";
                        case PARTIALLY_PAID -> "مدفوعة جزئياً";
                        case SENT -> "مُرسلة";
                        default -> eff.name();
                    };
                    ev.add(new AiEvidenceItem(
                            "INVOICE",
                            inv.getId() != null ? inv.getId().toString() : inv.getInvoiceNumber(),
                            inv.getInvoiceNumber() + " (" + cust + ")",
                            statusLabel,
                            out.setScale(2, RoundingMode.HALF_UP),
                            inv.getCurrency() != null ? inv.getCurrency() : currency,
                            inv.getDueDate() != null ? inv.getDueDate().toString() : "",
                            "/dashboard/invoices"
                    ));
                }
            }
        }

        BigDecimal monthlyRecurringOut = BigDecimal.ZERO;
        int activeRecurringCount = 0;
        for (RecurringTransaction r : recurringRules) {
            if (r.isActive() && "EXPENSE".equalsIgnoreCase(r.getType())) {
                activeRecurringCount++;
                monthlyRecurringOut = monthlyRecurringOut.add(monthlyEquivalent(r.getAmount(), r.getFrequency()));
            }
        }
        unpaidReceivables = unpaidReceivables.setScale(2, RoundingMode.HALF_UP);
        overdueReceivables = overdueReceivables.setScale(2, RoundingMode.HALF_UP);
        monthlyRecurringOut = monthlyRecurringOut.setScale(2, RoundingMode.HALF_UP);

        if (openInvoices == 0 && activeRecurringCount == 0) {
            return new HealthDimensionDTO(
                    "LIQUIDITY_COVERAGE",
                    "NO_DATA",
                    isAr ? "بيانات السيولة غير مكتملة" : "Partial data unavailable",
                    isAr
                            ? "لا توجد مستحقات مفتوحة أو التزامات مصروفات متكررة نشطة بعد؛ أرصدة البنوك الافتتاحية وفواتير الموردين غير مسجلة في AFAB."
                            : "No open receivables or active recurring expense commitments are recorded yet; bank opening balances & AP bills are not stored in AFAB.",
                    isAr
                            ? "مقارنة مستحقات الفواتير المفتوحة والمتأخرة بالتزامات الـ 30 يوماً المتكررة (نطاق دفتر جزئي)"
                            : "Open & overdue invoice receivables vs 30-day recurring commitments (partial ledger scope)",
                    periodStart,
                    today,
                    "NO_DATA",
                    isAr
                            ? "يتطلب قياس المدرج النقدي الحقيقي أرصدة البنوك الافتتاحية وفواتير الموردين الآجلة."
                            : "True cash runway requires bank account opening balances and supplier AP bills.",
                    Map.of("openInvoicesCount", 0, "activeRecurringExpenseCount", 0),
                    List.of(),
                    isAr ? "تحقق من تغطية البيانات واشرح ما ينقص لقياس المدرج النقدي الحقيقي." : "Call get_data_coverage and explain what is missing for true cash runway."
            );
        }

        String status = overdueCount > 0 ? "NEEDS_ATTENTION"
                : (monthlyRecurringOut.compareTo(unpaidReceivables) > 0 ? "WATCH" : "STABLE");

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("openReceivables", unpaidReceivables);
        metrics.put("overdueReceivables", overdueReceivables);
        metrics.put("overdueInvoicesCount", overdueCount);
        metrics.put("monthlyRecurringCommitments", monthlyRecurringOut);

        String headline = overdueCount > 0
                ? (isAr ? overdueCount + " متأخرة (" + overdueReceivables + " " + currency + ")" : overdueCount + " overdue (" + overdueReceivables + " " + currency + ")")
                : (isAr ? unpaidReceivables + " " + currency + " مستحقات" : unpaidReceivables + " " + currency + " AR");

        return new HealthDimensionDTO(
                "LIQUIDITY_COVERAGE",
                status,
                headline,
                isAr
                        ? ("المستحقات المفتوحة: " + unpaidReceivables + " " + currency + "؛ التزامات 30 يوماً المتكررة: " + monthlyRecurringOut + " " + currency + ".")
                        : ("Open receivables: " + unpaidReceivables + " " + currency + "; 30-day recurring obligations: " + monthlyRecurringOut + " " + currency + "."),
                isAr
                        ? "مقارنة أعمار الذمم المدينة بالالتزامات المتكررة؛ باستثناء أرصدة البنوك وفواتير الموردين غير المسجلة."
                        : "Receivables aging vs recurring obligations; excludes bank balances & unrecorded supplier bills.",
                periodStart,
                today,
                "PARTIAL",
                isAr
                        ? "تغطية جزئية: أرصدة البنوك الافتتاحية وفواتير الموردين غير متتبعة بعد في AFAB."
                        : "Partial coverage: bank opening balances and supplier AP bills are not yet tracked in AFAB.",
                metrics,
                ev,
                isAr ? "شغّل محاكاة توقعات التدفق النقدي لـ 90 يوماً وافحص مخاطر الفواتير المتأخرة." : "Run a 90-day cashflow forecast simulation and check overdue invoice risk."
        );
    }

    private HealthDimensionDTO buildCurrencyExposure(
            String baseCurrency,
            LocalDate periodStart,
            LocalDate today,
            List<Transaction> recent90Tx,
            boolean isAr
    ) {
        if (recent90Tx.isEmpty()) {
            return new HealthDimensionDTO(
                    "CURRENCY_EXPOSURE",
                    "NO_DATA",
                    isAr ? "لا يوجد نشاط عملات" : "No FX activity",
                    isAr ? "لا توجد معاملات مكتملة خلال آخر 90 يوماً لتقييم حصة العملات الأجنبية." : "No completed transactions in the last 90 days to evaluate multi-currency share.",
                    isAr ? "حصة العملات غير الأساسية من حجم 90 يوماً باستخدام لقطات الصرف المخزنة" : "Non-base currency share of 90-day volume using stored FX snapshots",
                    periodStart,
                    today,
                    "NO_DATA",
                    isAr ? "سجّل معاملات بعملات أجنبية لفحص التعرض لمخاطر الصرف." : "Record transactions in foreign currencies to inspect FX exposure.",
                    Map.of("baseCurrency", baseCurrency),
                    List.of(),
                    isAr ? "اشرح تعرض شركتي لمخاطر العملات عبر المعاملات المسجلة." : "Explain my currency exposure across recorded transactions."
            );
        }

        BigDecimal totalBaseVolume = BigDecimal.ZERO;
        BigDecimal foreignBaseVolume = BigDecimal.ZERO;
        int foreignCount = 0;
        int fallbackSnapshotCount = 0;
        Set<String> foreignCurrencies = new TreeSet<>();
        List<AiEvidenceItem> ev = new ArrayList<>();

        for (Transaction tx : recent90Tx) {
            if (!"COMPLETED".equalsIgnoreCase(tx.getStatus())) continue;
            BigDecimal baseAmt = safe(tx.getConvertedAmount() != null ? tx.getConvertedAmount() : tx.getAmount()).abs();
            totalBaseVolume = totalBaseVolume.add(baseAmt);

            String origCurr = tx.getOriginalCurrency() != null && !tx.getOriginalCurrency().isBlank()
                    ? tx.getOriginalCurrency().toUpperCase(Locale.ROOT)
                    : (tx.getCurrency() != null ? tx.getCurrency().toUpperCase(Locale.ROOT) : baseCurrency);

            if (!baseCurrency.equalsIgnoreCase(origCurr)) {
                foreignCount++;
                foreignCurrencies.add(origCurr);
                foreignBaseVolume = foreignBaseVolume.add(baseAmt);
                if ("LEGACY_UNKNOWN".equalsIgnoreCase(tx.getFxRateSource())
                        || "FALLBACK".equalsIgnoreCase(tx.getFxRateSource())) {
                    fallbackSnapshotCount++;
                }
                if (ev.size() < 4) {
                    ev.add(toTxEvidence(tx, baseCurrency, "/dashboard/currencies", isAr));
                }
            }
        }

        if (totalBaseVolume.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "CURRENCY_EXPOSURE",
                    "NO_DATA",
                    isAr ? "لا يوجد حجم بالعملات" : "No FX volume",
                    isAr ? "لا توجد مبالغ معاملات مكتملة خلال آخر 90 يوماً." : "No completed transaction amounts in the last 90 days.",
                    isAr ? "حصة العملات غير الأساسية من حجم 90 يوماً" : "Non-base currency share of 90-day volume",
                    periodStart,
                    today,
                    "NO_DATA",
                    null,
                    Map.of("baseCurrency", baseCurrency),
                    List.of(),
                    isAr ? "لخّص تعرض معاملاتي للعملات الأجنبية." : "Summarize my multi-currency transaction exposure."
            );
        }

        BigDecimal foreignSharePct = foreignBaseVolume
                .divide(totalBaseVolume, 4, RoundingMode.HALF_UP)
                .multiply(BigDecimal.valueOf(100))
                .setScale(1, RoundingMode.HALF_UP);

        String status;
        if (foreignSharePct.compareTo(new BigDecimal("40")) >= 0 || fallbackSnapshotCount >= 3) {
            status = "NEEDS_ATTENTION";
        } else if (foreignSharePct.compareTo(new BigDecimal("15")) >= 0 || foreignCount > 0) {
            status = "WATCH";
        } else {
            status = "STABLE";
        }

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("baseCurrency", baseCurrency);
        metrics.put("foreignVolumeSharePercent", foreignSharePct);
        metrics.put("foreignTransactionsCount", foreignCount);
        metrics.put("foreignCurrencies", List.copyOf(foreignCurrencies));
        metrics.put("fallbackSnapshotCount", fallbackSnapshotCount);

        return new HealthDimensionDTO(
                "CURRENCY_EXPOSURE",
                status,
                isAr ? (foreignSharePct.toPlainString() + "% بغير " + baseCurrency) : (foreignSharePct.toPlainString() + "% non-" + baseCurrency),
                foreignCount == 0
                        ? (isAr ? "100% من الحجم الأخير تمت تسويته بعملة " + baseCurrency + "." : "100% of recent volume is settled in " + baseCurrency + ".")
                        : (isAr
                            ? (foreignCount + " معاملات بعملات " + String.join("، ", foreignCurrencies) + " تمثّل " + foreignSharePct + "% من حجم 90 يوماً.")
                            : (foreignCount + " transaction(s) across " + String.join(", ", foreignCurrencies) + " represent " + foreignSharePct + "% of 90-day volume.")),
                isAr
                        ? ("مجموع المبالغ المحولة بعملة الأساس للمعاملات بغير " + baseCurrency + " مقسوماً على إجمالي حجم 90 يوماً.")
                        : ("Sum of converted base amounts for non-" + baseCurrency + " transactions divided by total 90-day volume."),
                periodStart,
                today,
                fallbackSnapshotCount > 0 ? "PARTIAL" : "FULL",
                fallbackSnapshotCount > 0
                        ? (isAr ? (fallbackSnapshotCount + " معاملات تعتمد على أسعار صرف احتياطية أو قديمة.") : (fallbackSnapshotCount + " transaction(s) rely on legacy/fallback FX snapshots."))
                        : null,
                metrics,
                ev,
                isAr ? "حلّل تعرضي للعملات الأجنبية وأحدث معاملات الصرف." : "Analyze my foreign currency exposure and recent FX transactions."
        );
    }

    private BigDecimal monthlyEquivalent(BigDecimal amount, RecurrenceFrequency freq) {
        BigDecimal safeAmt = safe(amount);
        if (freq == null) return safeAmt;
        return switch (freq) {
            case WEEKLY -> safeAmt.multiply(new BigDecimal("4.33"));
            case MONTHLY -> safeAmt;
            case QUARTERLY -> safeAmt.divide(BigDecimal.valueOf(3), 4, RoundingMode.HALF_UP);
            case YEARLY -> safeAmt.divide(BigDecimal.valueOf(12), 4, RoundingMode.HALF_UP);
        };
    }

    private AiEvidenceItem toTxEvidence(Transaction tx, String fallbackCurrency, String href, boolean isAr) {
        String curr = tx.getCurrency() != null && !tx.getCurrency().isBlank() ? tx.getCurrency() : fallbackCurrency;
        String catSub = tx.getCategory() != null ? tx.getCategory().getName() : (isAr ? "غير مصنف" : "Uncategorized");
        return new AiEvidenceItem(
                "TRANSACTION",
                tx.getId() != null ? tx.getId().toString() : "tx",
                tx.getDescription() != null ? tx.getDescription() : (isAr ? "معاملة" : "Transaction"),
                catSub,
                safe(tx.getAmount()).setScale(2, RoundingMode.HALF_UP),
                curr,
                tx.getTransactionDate() != null ? tx.getTransactionDate().toString() : "",
                href
        );
    }

    private BigDecimal safe(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }
}
