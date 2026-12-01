package com.afab.ai.studio.engine;

import com.afab.ai.domain.AiStagedAttachment;
import com.afab.ai.domain.AiStagedAttachmentRepository;
import com.afab.budgets.dto.BudgetSummaryDTO;
import com.afab.budgets.service.BudgetService;
import com.afab.business.Business;
import com.afab.customers.domain.Customer;
import com.afab.customers.repository.CustomerRepository;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.CurrencyExposureItemDTO;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.CurrencyIntelligenceResponseDTO;
import com.afab.finance.currency.CurrencyIntelligenceService;
import com.afab.finance.currency.ExchangeRateService;
import com.afab.finance.currency.ExchangeRateService.FxQuote;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Loads a consistent, strictly tenant-scoped, read-only ledger snapshot for a studio execution run.
 * Pins FX quotes, historical variance sigma, open receivables, recurring commitments, budgets, and attachments
 * without mutating any live financial entity.
 */
@Service
public class StudioSnapshotLoader {

    public record LoadedBusinessSnapshot(
            UUID businessId,
            String businessName,
            String baseCurrency,
            YearMonth startYm,
            int horizonMonths,
            Instant snapshotTimestamp,
            BigDecimal trailing3mAvgRev,
            BigDecimal trailing3mAvgExp,
            BigDecimal recurringMonthlyIn,
            BigDecimal recurringMonthlyOut,
            BigDecimal totalOpenAr,
            BigDecimal revSigma,
            BigDecimal expSigma,
            String sigmaSource,
            List<YearMonth> historicalMonths,
            Map<YearMonth, BigDecimal> historicalRevByYm,
            Map<YearMonth, BigDecimal> historicalExpByYm,
            List<Invoice> openInvoices,
            List<Invoice> allInvoices,
            List<Customer> customers,
            List<Transaction> recentTransactions,
            BudgetSummaryDTO budgetSummary,
            CurrencyIntelligenceResponseDTO fxIntelligence,
            Map<String, FxQuote> pinnedFxQuotes,
            Map<UUID, AiStagedAttachment> scopedAttachments,
            BigDecimal collected90d,
            BigDecimal avgCollectionDelayDays
    ) {}

    private final TransactionRepository transactionRepository;
    private final InvoiceRepository invoiceRepository;
    private final RecurringTransactionRepository recurringRepository;
    private final CustomerRepository customerRepository;
    private final BudgetService budgetService;
    private final CurrencyIntelligenceService currencyIntelligenceService;
    private final ExchangeRateService exchangeRateService;
    private final AiStagedAttachmentRepository stagedAttachmentRepository;

    public StudioSnapshotLoader(
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            RecurringTransactionRepository recurringRepository,
            CustomerRepository customerRepository,
            BudgetService budgetService,
            CurrencyIntelligenceService currencyIntelligenceService,
            ExchangeRateService exchangeRateService,
            AiStagedAttachmentRepository stagedAttachmentRepository
    ) {
        this.transactionRepository = transactionRepository;
        this.invoiceRepository = invoiceRepository;
        this.recurringRepository = recurringRepository;
        this.customerRepository = customerRepository;
        this.budgetService = budgetService;
        this.currencyIntelligenceService = currencyIntelligenceService;
        this.exchangeRateService = exchangeRateService;
        this.stagedAttachmentRepository = stagedAttachmentRepository;
    }

    @Transactional(readOnly = true)
    public LoadedBusinessSnapshot loadReadOnlySnapshot(
            Business business,
            int horizonMonths,
            String overrideBaseCurrency,
            Collection<UUID> requestedAttachmentIds
    ) {
        UUID bizId = business.getId();
        String baseCurr = normalizeCurrency(
                overrideBaseCurrency != null && !overrideBaseCurrency.isBlank() ? overrideBaseCurrency : business.getCurrency(),
                "USD"
        );
        Instant snapshotTs = Instant.now();
        LocalDate today = LocalDate.now();
        YearMonth currentYm = YearMonth.from(today);

        // Trailing 12 completed months of cash-basis root transactions
        List<YearMonth> histMonths = new ArrayList<>(12);
        Map<YearMonth, BigDecimal> revByYm = new LinkedHashMap<>();
        Map<YearMonth, BigDecimal> expByYm = new LinkedHashMap<>();
        List<Double> revSamples6m = new ArrayList<>(6);
        List<Double> expSamples6m = new ArrayList<>(6);
        BigDecimal sumRev3m = BigDecimal.ZERO;
        BigDecimal sumExp3m = BigDecimal.ZERO;

        for (int back = 12; back >= 1; back--) {
            YearMonth ym = currentYm.minusMonths(back);
            histMonths.add(ym);
            BigDecimal r = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "INCOME", ym.atDay(1), ym.atEndOfMonth()
            ));
            BigDecimal e = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "EXPENSE", ym.atDay(1), ym.atEndOfMonth()
            ));
            revByYm.put(ym, r);
            expByYm.put(ym, e);
            if (back <= 3) {
                sumRev3m = sumRev3m.add(r);
                sumExp3m = sumExp3m.add(e);
            }
            if (back <= 6 && (r.compareTo(BigDecimal.ZERO) > 0 || e.compareTo(BigDecimal.ZERO) > 0)) {
                revSamples6m.add(r.doubleValue());
                expSamples6m.add(e.doubleValue());
            }
        }

        BigDecimal avgRev3m = sumRev3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
        BigDecimal avgExp3m = sumExp3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);

        String sigmaSource;
        BigDecimal revSigma;
        BigDecimal expSigma;
        if (revSamples6m.size() >= 3) {
            sigmaSource = "HISTORICAL_6M_SIGMA";
            revSigma = bd(sampleStdDev(revSamples6m));
            expSigma = bd(sampleStdDev(expSamples6m));
        } else {
            sigmaSource = "FALLBACK_CV_12PCT";
            revSigma = avgRev3m.multiply(new BigDecimal("0.12")).setScale(2, RoundingMode.HALF_UP);
            expSigma = avgExp3m.multiply(new BigDecimal("0.12")).setScale(2, RoundingMode.HALF_UP);
        }

        // Recurring commitments normalized to monthly
        BigDecimal recIn = BigDecimal.ZERO;
        BigDecimal recOut = BigDecimal.ZERO;
        for (RecurringTransaction rt : safeList(recurringRepository.findAllByBusinessId(bizId))) {
            if (!rt.isActive() || rt.getAmount() == null) continue;
            BigDecimal m = toMonthlyEquivalent(rt.getAmount(), rt.getFrequency().name());
            if ("INCOME".equalsIgnoreCase(rt.getType())) recIn = recIn.add(m);
            else recOut = recOut.add(m);
        }

        // Invoices + Receivables timing
        List<Invoice> allInvoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        List<Invoice> openInvoices = new ArrayList<>();
        BigDecimal totalOpenAr = BigDecimal.ZERO;
        BigDecimal collected90d = BigDecimal.ZERO;
        LocalDate cutoff90 = today.minusDays(90);
        long delayDaysSum = 0L;
        long overdueCount = 0L;

        for (Invoice inv : allInvoices) {
            InvoiceStatus eff = inv.computeEffectiveStatus(today);
            if (inv.getIssueDate() != null && !inv.getIssueDate().isBefore(cutoff90)) {
                collected90d = collected90d.add(safe(inv.getPaidAmount()));
            }
            if (eff.isPayable()) {
                BigDecimal out = safe(inv.getOutstandingBalance());
                if (out.compareTo(BigDecimal.ZERO) > 0) {
                    openInvoices.add(inv);
                    totalOpenAr = totalOpenAr.add(out);
                    if (inv.getDueDate() != null && inv.getDueDate().isBefore(today)) {
                        delayDaysSum += ChronoUnit.DAYS.between(inv.getDueDate(), today);
                        overdueCount++;
                    }
                }
            }
        }
        BigDecimal avgDelay = overdueCount > 0
                ? BigDecimal.valueOf(delayDaysSum).divide(BigDecimal.valueOf(overdueCount), 1, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<Customer> customers = safeList(customerRepository.findAllActiveByBusinessId(bizId));
        List<Transaction> recentTx = safeList(transactionRepository.findTopActiveRootTransactionsWithCategory(bizId, PageRequest.of(0, 120)));

        BudgetSummaryDTO budgetSummary = budgetService != null
                ? budgetService.buildSummaryForBusiness(business, today)
                : null;

        CurrencyIntelligenceResponseDTO fxIntel = currencyIntelligenceService != null
                ? currencyIntelligenceService.buildIntelligenceForBusiness(business, false, false)
                : null;

        Map<String, FxQuote> pinnedQuotes = new LinkedHashMap<>();
        pinnedQuotes.put(baseCurr, new FxQuote(baseCurr, baseCurr, BigDecimal.ONE.setScale(6, RoundingMode.HALF_UP), "IDENTITY", snapshotTs));
        if (fxIntel != null && fxIntel.exposures() != null) {
            for (CurrencyExposureItemDTO exp : fxIntel.exposures()) {
                String c = normalizeCurrency(exp.currency(), baseCurr);
                pinnedQuotes.put(c, new FxQuote(c, baseCurr, exp.spotRateToBase(), exp.rateSource(), snapshotTs));
            }
        }
        // Ensure common quote lookup helper works smoothly
        if (exchangeRateService != null) {
            for (String common : List.of("USD", "EUR", "GBP", "TND")) {
                if (!pinnedQuotes.containsKey(common)) {
                    try {
                        pinnedQuotes.put(common, exchangeRateService.getRateQuote(common, baseCurr));
                    } catch (Exception ignored) {}
                }
            }
        }

        Map<UUID, AiStagedAttachment> attachments = new LinkedHashMap<>();
        if (stagedAttachmentRepository != null && requestedAttachmentIds != null && !requestedAttachmentIds.isEmpty()) {
            for (AiStagedAttachment att : stagedAttachmentRepository.findAllByIdInAndBusinessId(bizId, requestedAttachmentIds)) {
                attachments.put(att.getId(), att);
            }
        }

        return new LoadedBusinessSnapshot(
                bizId,
                business.getName(),
                baseCurr,
                currentYm,
                Math.max(1, Math.min(24, horizonMonths)),
                snapshotTs,
                avgRev3m,
                avgExp3m,
                recIn.setScale(2, RoundingMode.HALF_UP),
                recOut.setScale(2, RoundingMode.HALF_UP),
                totalOpenAr.setScale(2, RoundingMode.HALF_UP),
                revSigma,
                expSigma,
                sigmaSource,
                histMonths,
                revByYm,
                expByYm,
                openInvoices,
                allInvoices,
                customers,
                recentTx,
                budgetSummary,
                fxIntel,
                pinnedQuotes,
                attachments,
                collected90d.setScale(2, RoundingMode.HALF_UP),
                avgDelay
        );
    }

    public FxQuote resolvePinnedQuote(LoadedBusinessSnapshot snap, String fromCurrency) {
        String c = normalizeCurrency(fromCurrency, snap.baseCurrency());
        FxQuote q = snap.pinnedFxQuotes().get(c);
        if (q != null) return q;
        if (exchangeRateService != null) {
            try {
                return exchangeRateService.getRateQuote(c, snap.baseCurrency());
            } catch (Exception ignored) {}
        }
        return new FxQuote(c, snap.baseCurrency(), BigDecimal.ONE, "IDENTITY_UNRESOLVED", snap.snapshotTimestamp());
    }

    private BigDecimal toMonthlyEquivalent(BigDecimal amount, String frequency) {
        if (frequency == null) return amount;
        return switch (frequency.toUpperCase(Locale.ROOT)) {
            case "DAILY" -> amount.multiply(BigDecimal.valueOf(30));
            case "WEEKLY" -> amount.multiply(new BigDecimal("4.3333"));
            case "BIWEEKLY" -> amount.multiply(new BigDecimal("2.1667"));
            case "QUARTERLY" -> amount.divide(BigDecimal.valueOf(3), 4, RoundingMode.HALF_UP);
            case "YEARLY", "ANNUAL" -> amount.divide(BigDecimal.valueOf(12), 4, RoundingMode.HALF_UP);
            default -> amount;
        };
    }

    private double sampleStdDev(List<Double> values) {
        if (values.size() < 2) return 0.0;
        double mean = values.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
        double sumSq = 0.0;
        for (double v : values) {
            double d = v - mean;
            sumSq += d * d;
        }
        return Math.sqrt(sumSq / (values.size() - 1));
    }

    private BigDecimal bd(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal safe(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private String normalizeCurrency(String raw, String fallback) {
        return raw != null && !raw.isBlank() ? raw.trim().toUpperCase(Locale.ROOT) : fallback;
    }
}
