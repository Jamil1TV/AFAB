package com.afab.ai.service;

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

    private final CurrentBusinessService currentBusinessService;
    private final TransactionRepository transactionRepository;
    private final InvoiceRepository invoiceRepository;
    private final ReceiptRepository receiptRepository;
    private final RecurringTransactionRepository recurringRepository;

    public AiFinancialHealthService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            RecurringTransactionRepository recurringRepository
    ) {
        this.currentBusinessService = currentBusinessService;
        this.transactionRepository = transactionRepository;
        this.invoiceRepository = invoiceRepository;
        this.receiptRepository = receiptRepository;
        this.recurringRepository = recurringRepository;
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO getHealthGuardian(String userEmail) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return buildHealthForBusiness(business);
    }

    @Transactional(readOnly = true)
    public AiHealthGuardianDTO buildHealthForBusiness(Business business) {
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
        dimensions.add(buildRevenueStability(bizId, baseCurrency, period30Start, today, prior30Start, prior30End, recent90Tx));
        dimensions.add(buildExpenseControl(bizId, baseCurrency, period30Start, today, prior30Start, prior30End, recent90Tx, recurringRules));
        dimensions.add(buildTransactionQuality(bizId, baseCurrency, period90Start, today, recent90Tx));
        dimensions.add(buildProfitability(bizId, baseCurrency, period90Start, today, period30Start, prior30Start, prior30End, recent90Tx));
        dimensions.add(buildLiquidityCoverage(baseCurrency, period30Start, today, invoices, recurringRules));
        dimensions.add(buildCurrencyExposure(baseCurrency, period90Start, today, recent90Tx));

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
                DISCLAIMER,
                dimensions
        );
    }

    private HealthDimensionDTO buildRevenueStability(
            UUID bizId,
            String currency,
            LocalDate currStart,
            LocalDate today,
            LocalDate prevStart,
            LocalDate prevEnd,
            List<Transaction> recent90Tx
    ) {
        BigDecimal currRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", currStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);

        if (currRev.compareTo(BigDecimal.ZERO) == 0 && prevRev.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "REVENUE_STABILITY",
                    "NO_DATA",
                    "No revenue recorded",
                    "No completed income transactions in the last 60 days.",
                    "(Last 30d Revenue - Prior 30d Revenue) / Prior 30d Revenue",
                    prevStart,
                    today,
                    "NO_DATA",
                    "Record completed income transactions to unlock stability analysis.",
                    Map.of("current30dRevenue", currRev, "prior30dRevenue", prevRev),
                    List.of(),
                    "Explain what income records AFAB needs to measure my revenue stability."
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
                .map(t -> toTxEvidence(t, currency, "/dashboard/revenue"))
                .toList();

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("current30dRevenue", currRev);
        metrics.put("prior30dRevenue", prevRev);
        metrics.put("variancePercent", variancePct);

        String sign = variancePct.compareTo(BigDecimal.ZERO) >= 0 ? "+" : "";
        return new HealthDimensionDTO(
                "REVENUE_STABILITY",
                status,
                sign + variancePct.toPlainString() + "% MoM",
                "Last 30 days: " + currRev + " " + currency + " vs prior 30 days: " + prevRev + " " + currency + ".",
                "Cash-basis 30-day revenue compared against the preceding 30-day window.",
                prevStart,
                today,
                "PARTIAL",
                "Measures ledger cash receipts; seasonal businesses may see expected variance.",
                metrics,
                ev,
                "Explain my 30-day revenue stability compared to the previous 30 days."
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
            List<RecurringTransaction> recurringRules
    ) {
        BigDecimal currExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", currStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);

        if (currExp.compareTo(BigDecimal.ZERO) == 0 && prevExp.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "EXPENSE_CONTROL",
                    "NO_DATA",
                    "No expenses recorded",
                    "No completed expense transactions found in the last 60 days.",
                    "(Last 30d Expense - Prior 30d Expense) / Prior 30d Expense",
                    prevStart,
                    today,
                    "NO_DATA",
                    "Record completed expenses to track spend growth and recurring load.",
                    Map.of("current30dExpenses", currExp, "prior30dExpenses", prevExp),
                    List.of(),
                    "Summarize my expense control trend."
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
                .map(t -> toTxEvidence(t, currency, "/dashboard/expenses"))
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
                sign + growthPct.toPlainString() + "% spend",
                "Last 30 days: " + currExp + " " + currency + " (recurring baseline ~" + monthlyRecurringOut + " " + currency + "/mo).",
                "30-day completed expenses vs preceding 30 days plus active recurring commitments.",
                prevStart,
                today,
                "FULL",
                null,
                metrics,
                ev,
                "Show which expense categories drove my spending over the last 30 days."
        );
    }

    private HealthDimensionDTO buildTransactionQuality(
            UUID bizId,
            String currency,
            LocalDate periodStart,
            LocalDate today,
            List<Transaction> recent90Tx
    ) {
        if (recent90Tx.isEmpty()) {
            return new HealthDimensionDTO(
                    "TRANSACTION_QUALITY",
                    "NO_DATA",
                    "No transactions",
                    "No active transactions in the last 90 days to evaluate bookkeeping quality.",
                    "Uncategorized ratio + Missing-receipt ratio over 90 days",
                    periodStart,
                    today,
                    "NO_DATA",
                    "Record transactions first to monitor categorization and receipt completeness.",
                    Map.of("totalTransactions", 0),
                    List.of(),
                    "Audit my transaction categorization and missing receipts."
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
                ev.add(toTxEvidence(tx, currency, "/dashboard/transactions"));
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
                categorizedPct + "% categorized",
                uncategorized + " of " + total + " transactions uncategorized; " + missingReceipts + " expense(s) without receipts.",
                "Percentage of 90-day transactions with categories and receipts attached.",
                periodStart,
                today,
                "FULL",
                uncategorized > 0 ? "Uncategorized items weaken category budgets and Pulse alerts." : null,
                metrics,
                ev,
                "Show me uncategorized transactions and expenses missing receipts."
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
            List<Transaction> recent90Tx
    ) {
        BigDecimal rev90 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", period90Start, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal exp90 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", period90Start, today)).setScale(2, RoundingMode.HALF_UP);

        if (rev90.compareTo(BigDecimal.ZERO) == 0 && exp90.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "PROFITABILITY",
                    "NO_DATA",
                    "No operating activity",
                    "No completed income or expense records over the last 90 days.",
                    "(Cash Income - Cash Expenses) / Cash Income",
                    period90Start,
                    today,
                    "NO_DATA",
                    "Cash-basis operating margin will appear once revenue and expenses are recorded.",
                    Map.of("revenue90d", rev90, "expenses90d", exp90),
                    List.of(),
                    "Summarize my 90-day profit & loss."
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
                ? marginPct.toPlainString() + "% cash margin"
                : net90 + " " + currency + " net";
        return new HealthDimensionDTO(
                "PROFITABILITY",
                status,
                headline,
                "90-day cash operating result: " + net90 + " " + currency + " (" + rev90 + " income - " + exp90 + " expenses).",
                "Cash-basis operating profit & margin matching AFAB P&L definitions over 90 days.",
                period90Start,
                today,
                "FULL",
                "Reflects cash-basis completed ledger transactions rather than accrual accounting.",
                metrics,
                recent90Tx.stream().limit(3).map(t -> toTxEvidence(t, currency, "/dashboard/reports")).toList(),
                "Analyze my 90-day cash operating margin and key drivers."
        );
    }

    private HealthDimensionDTO buildLiquidityCoverage(
            String currency,
            LocalDate periodStart,
            LocalDate today,
            List<Invoice> invoices,
            List<RecurringTransaction> recurringRules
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
                    String cust = inv.getCustomer() != null ? inv.getCustomer().getName() : "Customer";
                    ev.add(new AiEvidenceItem(
                            "INVOICE",
                            inv.getId() != null ? inv.getId().toString() : inv.getInvoiceNumber(),
                            inv.getInvoiceNumber() + " (" + cust + ")",
                            eff.name(),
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
                    "Partial data unavailable",
                    "No open receivables or active recurring expense commitments are recorded yet; bank opening balances & AP bills are not stored in AFAB.",
                    "Open & overdue invoice receivables vs 30-day recurring commitments (partial ledger scope)",
                    periodStart,
                    today,
                    "NO_DATA",
                    "True cash runway requires bank account opening balances and supplier AP bills.",
                    Map.of("openInvoicesCount", 0, "activeRecurringExpenseCount", 0),
                    List.of(),
                    "Call get_data_coverage and explain what is missing for true cash runway."
            );
        }

        String status = overdueCount > 0 ? "NEEDS_ATTENTION"
                : (monthlyRecurringOut.compareTo(unpaidReceivables) > 0 ? "WATCH" : "STABLE");

        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("openReceivables", unpaidReceivables);
        metrics.put("overdueReceivables", overdueReceivables);
        metrics.put("overdueInvoicesCount", overdueCount);
        metrics.put("monthlyRecurringCommitments", monthlyRecurringOut);

        return new HealthDimensionDTO(
                "LIQUIDITY_COVERAGE",
                status,
                overdueCount > 0 ? overdueCount + " overdue (" + overdueReceivables + " " + currency + ")" : unpaidReceivables + " " + currency + " AR",
                "Open receivables: " + unpaidReceivables + " " + currency + "; 30-day recurring obligations: " + monthlyRecurringOut + " " + currency + ".",
                "Receivables aging vs recurring obligations; excludes bank balances & unrecorded supplier bills.",
                periodStart,
                today,
                "PARTIAL",
                "Partial coverage: bank opening balances and supplier AP bills are not yet tracked in AFAB.",
                metrics,
                ev,
                "Run a 90-day cashflow forecast simulation and check overdue invoice risk."
        );
    }

    private HealthDimensionDTO buildCurrencyExposure(
            String baseCurrency,
            LocalDate periodStart,
            LocalDate today,
            List<Transaction> recent90Tx
    ) {
        if (recent90Tx.isEmpty()) {
            return new HealthDimensionDTO(
                    "CURRENCY_EXPOSURE",
                    "NO_DATA",
                    "No FX activity",
                    "No completed transactions in the last 90 days to evaluate multi-currency share.",
                    "Non-base currency share of 90-day volume using stored FX snapshots",
                    periodStart,
                    today,
                    "NO_DATA",
                    "Record transactions in foreign currencies to inspect FX exposure.",
                    Map.of("baseCurrency", baseCurrency),
                    List.of(),
                    "Explain my currency exposure across recorded transactions."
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
                    ev.add(toTxEvidence(tx, baseCurrency, "/dashboard/currencies"));
                }
            }
        }

        if (totalBaseVolume.compareTo(BigDecimal.ZERO) == 0) {
            return new HealthDimensionDTO(
                    "CURRENCY_EXPOSURE",
                    "NO_DATA",
                    "No FX volume",
                    "No completed transaction amounts in the last 90 days.",
                    "Non-base currency share of 90-day volume",
                    periodStart,
                    today,
                    "NO_DATA",
                    null,
                    Map.of("baseCurrency", baseCurrency),
                    List.of(),
                    "Summarize my multi-currency transaction exposure."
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
                foreignSharePct.toPlainString() + "% non-" + baseCurrency,
                foreignCount == 0
                        ? "100% of recent volume is settled in " + baseCurrency + "."
                        : foreignCount + " transaction(s) across " + String.join(", ", foreignCurrencies) + " represent " + foreignSharePct + "% of 90-day volume.",
                "Sum of converted base amounts for non-" + baseCurrency + " transactions divided by total 90-day volume.",
                periodStart,
                today,
                fallbackSnapshotCount > 0 ? "PARTIAL" : "FULL",
                fallbackSnapshotCount > 0 ? fallbackSnapshotCount + " transaction(s) rely on legacy/fallback FX snapshots." : null,
                metrics,
                ev,
                "Analyze my foreign currency exposure and recent FX transactions."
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

    private AiEvidenceItem toTxEvidence(Transaction tx, String fallbackCurrency, String href) {
        String curr = tx.getCurrency() != null && !tx.getCurrency().isBlank() ? tx.getCurrency() : fallbackCurrency;
        return new AiEvidenceItem(
                "TRANSACTION",
                tx.getId() != null ? tx.getId().toString() : "tx",
                tx.getDescription() != null ? tx.getDescription() : "Transaction",
                tx.getCategory() != null ? tx.getCategory().getName() : "Uncategorized",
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
