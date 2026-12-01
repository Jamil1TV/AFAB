package com.afab.finance.currency;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayHealth;
import com.afab.ai.gateway.AiModelGateway.GatewayMessage;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.*;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.notification.NotificationService;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import com.afab.user.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.regex.Pattern;

/**
 * Advanced Currency Intelligence Engine (Spec §09 + Pro Analytics):
 * - Deterministic ledger FX exposure & V22 snapshot provenance audit (settled vs. open/unsettled).
 * - Multi-shock (±1%, ±5%, ±10%, worst 30d historical drawdown) & custom pair stress testing.
 * - Real historical volatility metrics & per-transaction FX variance explanations.
 * - Cross-device DB-persisted FX alerts with in-app + email notifications.
 * - Optional cached Gemma 4 hedging/invoicing strategy narrative grounded in deterministic metrics & Business Memory.
 */
@Service
public class CurrencyIntelligenceService {

    private static final Logger log = LoggerFactory.getLogger(CurrencyIntelligenceService.class);
    private static final Duration AI_CACHE_TTL = Duration.ofMinutes(20);
    private static final Pattern THINK_BLOCK = Pattern.compile("(?is)<think>.*?</think>");
    private static final Set<String> VALID_ALERT_TYPES = Set.of(
            "TARGET_ABOVE", "TARGET_BELOW", "VOLATILITY_SPIKE_PCT", "EXPOSURE_THRESHOLD"
    );

    private record CachedNarrative(String text, String model, Instant expiresAt) {}

    private final CurrentBusinessService currentBusinessService;
    private final ExchangeRateService exchangeRateService;
    private final TransactionRepository transactionRepository;
    private final InvoiceRepository invoiceRepository;
    private final RecurringTransactionRepository recurringRepository;
    private final FxRateAlertRepository alertRepository;
    private final NotificationService notificationService;
    private final AiModelGateway modelGateway;
    private final AiProperties aiProperties;
    private final BusinessMemoryRepository memoryRepository;
    private final StringRedisTemplate redisTemplate;
    private final Executor aiExecutor;

    private final Map<String, CachedNarrative> localAiCache = new ConcurrentHashMap<>();
    private final Set<String> inFlightAi = ConcurrentHashMap.newKeySet();

    public CurrencyIntelligenceService(
            CurrentBusinessService currentBusinessService,
            ExchangeRateService exchangeRateService,
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            RecurringTransactionRepository recurringRepository,
            FxRateAlertRepository alertRepository
    ) {
        this(currentBusinessService, exchangeRateService, transactionRepository, invoiceRepository,
                recurringRepository, alertRepository, null, null, null, null, null, null);
    }

    @Autowired
    public CurrencyIntelligenceService(
            CurrentBusinessService currentBusinessService,
            ExchangeRateService exchangeRateService,
            TransactionRepository transactionRepository,
            InvoiceRepository invoiceRepository,
            RecurringTransactionRepository recurringRepository,
            FxRateAlertRepository alertRepository,
            @Autowired(required = false) NotificationService notificationService,
            @Autowired(required = false) AiModelGateway modelGateway,
            @Autowired(required = false) AiProperties aiProperties,
            @Autowired(required = false) BusinessMemoryRepository memoryRepository,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) @Qualifier("aiIndexExecutor") Executor aiExecutor
    ) {
        this.currentBusinessService = currentBusinessService;
        this.exchangeRateService = exchangeRateService;
        this.transactionRepository = transactionRepository;
        this.invoiceRepository = invoiceRepository;
        this.recurringRepository = recurringRepository;
        this.alertRepository = alertRepository;
        this.notificationService = notificationService;
        this.modelGateway = modelGateway;
        this.aiProperties = aiProperties;
        this.memoryRepository = memoryRepository;
        this.redisTemplate = redisTemplate;
        this.aiExecutor = aiExecutor;
    }

    @Transactional(readOnly = true)
    public CurrencyIntelligenceResponseDTO getIntelligence(String userEmail, String lang, boolean refreshAi) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return buildIntelligenceForBusiness(business, isArabic(lang), refreshAi);
    }

    @Transactional(readOnly = true)
    public CurrencyIntelligenceResponseDTO buildIntelligenceForBusiness(
            Business business,
            boolean isAr,
            boolean refreshAi
    ) {
        UUID bizId = business.getId();
        String baseCurrency = normalizeCurrency(business.getCurrency(), "USD");
        LocalDate today = LocalDate.now();
        LocalDate historyFloor = LocalDate.of(2000, 1, 1);

        List<Transaction> allCompletedTx = safeList(transactionRepository.findCompletedTransactionsForReport(
                bizId, historyFloor, today
        ));
        List<Invoice> allInvoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        List<RecurringTransaction> recurringRules = safeList(recurringRepository.findAllByBusinessId(bizId));

        BigDecimal settledTotalBase = BigDecimal.ZERO;
        BigDecimal settledForeignBase = BigDecimal.ZERO;
        long totalTxCount = 0;
        long foreignTxCount = 0;
        long liveFeedTxCount = 0;
        long manualRateTxCount = 0;
        long legacyUnknownTxCount = 0;

        Map<String, CurrencyAccumulator> accByCurrency = new LinkedHashMap<>();
        List<Transaction> recentForeignRaw = new ArrayList<>();

        for (Transaction tx : allCompletedTx) {
            totalTxCount++;
            String origCurr = normalizeCurrency(
                    tx.getOriginalCurrency() != null && !tx.getOriginalCurrency().isBlank()
                            ? tx.getOriginalCurrency()
                            : tx.getCurrency(),
                    baseCurrency
            );
            BigDecimal origAmt = safe(tx.getOriginalAmount() != null ? tx.getOriginalAmount() : tx.getAmount()).abs();
            BigDecimal baseAmt = safe(tx.getConvertedAmount() != null ? tx.getConvertedAmount() : tx.getAmount()).abs();
            settledTotalBase = settledTotalBase.add(baseAmt);

            if (!baseCurrency.equals(origCurr)) {
                foreignTxCount++;
                settledForeignBase = settledForeignBase.add(baseAmt);
                recentForeignRaw.add(tx);

                String src = tx.getFxRateSource() != null ? tx.getFxRateSource().toUpperCase(Locale.ROOT) : "LEGACY_UNKNOWN";
                if ("LIVE_FEED".equals(src)) liveFeedTxCount++;
                else if ("MANUAL_OVERRIDE".equals(src)) manualRateTxCount++;
                else legacyUnknownTxCount++;

                CurrencyAccumulator acc = accByCurrency.computeIfAbsent(origCurr, k -> new CurrencyAccumulator());
                acc.settledTxCount++;
                if ("INCOME".equalsIgnoreCase(tx.getType())) {
                    acc.settledInOrig = acc.settledInOrig.add(origAmt);
                    acc.settledInBase = acc.settledInBase.add(baseAmt);
                } else {
                    acc.settledOutOrig = acc.settledOutOrig.add(origAmt);
                    acc.settledOutBase = acc.settledOutBase.add(baseAmt);
                }
            }
        }

        // Open payable invoices in foreign currencies (SENT, UNPAID, PARTIALLY_PAID, OVERDUE)
        BigDecimal totalOpenForeignBase = BigDecimal.ZERO;
        long openForeignInvoicesCount = 0;
        for (Invoice inv : allInvoices) {
            InvoiceStatus eff = inv.computeEffectiveStatus(today);
            if (!eff.isPayable()) continue;
            BigDecimal outstandingOrig = safe(inv.getOutstandingBalance());
            if (outstandingOrig.compareTo(BigDecimal.ZERO) <= 0) continue;

            String invCurr = normalizeCurrency(inv.getCurrency(), baseCurrency);
            if (!baseCurrency.equals(invCurr)) {
                openForeignInvoicesCount++;
                CurrencyAccumulator acc = accByCurrency.computeIfAbsent(invCurr, k -> new CurrencyAccumulator());
                acc.openInvoiceCount++;
                if (eff == InvoiceStatus.OVERDUE) {
                    acc.overdueInvoiceCount++;
                }
                acc.openInvoicesOrig = acc.openInvoicesOrig.add(outstandingOrig);
            }
        }

        // Active recurring commitments in foreign currencies
        for (RecurringTransaction r : recurringRules) {
            if (!r.isActive() || r.getAmount() == null) continue;
            String recCurr = normalizeCurrency(r.getCurrency(), baseCurrency);
            if (!baseCurrency.equals(recCurr)) {
                CurrencyAccumulator acc = accByCurrency.computeIfAbsent(recCurr, k -> new CurrencyAccumulator());
                BigDecimal monthlyEq = toMonthlyEquivalent(r.getAmount().abs(), r.getFrequency().name());
                if ("INCOME".equalsIgnoreCase(r.getType())) {
                    acc.recMonthlyInOrig = acc.recMonthlyInOrig.add(monthlyEq);
                } else {
                    acc.recMonthlyOutOrig = acc.recMonthlyOutOrig.add(monthlyEq);
                }
            }
        }

        // Build per-currency exposure rows & shock matrices
        List<CurrencyExposureItemDTO> tempRows = new ArrayList<>();
        BigDecimal totalRecurringInBase = BigDecimal.ZERO;
        BigDecimal totalRecurringOutBase = BigDecimal.ZERO;
        BigDecimal totalSettledRevalDelta = BigDecimal.ZERO;
        double weightedVolNumerator = 0.0;
        double weightedVolDenominator = 0.0;

        for (Map.Entry<String, CurrencyAccumulator> entry : accByCurrency.entrySet()) {
            String curr = entry.getKey();
            CurrencyAccumulator acc = entry.getValue();

            BigDecimal spot = safeRate(curr, baseCurrency);
            DetailedHistoryResponseDTO hist30 = safeDetailedHistory(curr, baseCurrency, "1M");
            DetailedHistoryResponseDTO hist7 = safeDetailedHistory(curr, baseCurrency, "1W");

            double change24h = 0.0;
            if (hist7 != null && hist7.points() != null && hist7.points().size() >= 2) {
                double pLast = hist7.points().get(hist7.points().size() - 1).rate();
                double pPrev = hist7.points().get(hist7.points().size() - 2).rate();
                if (pPrev > 0) change24h = round2(((pLast - pPrev) / pPrev) * 100.0);
            }
            double change7d = hist7 != null ? hist7.changePercent() : 0.0;
            double change30d = hist30 != null ? hist30.changePercent() : 0.0;
            double annVol = hist30 != null ? hist30.annualizedVolatilityPct() : 0.0;
            double worstMove = hist30 != null ? -hist30.maxDrawdownPct() : -3.0;
            String rateSource = hist30 != null ? hist30.source() : "LIVE_FEED";
            boolean isSynthetic = hist30 == null || hist30.isSynthetic();

            BigDecimal settledTotalOrig = acc.settledInOrig.add(acc.settledOutOrig);
            BigDecimal settledTotalBaseCurr = acc.settledInBase.add(acc.settledOutBase);
            BigDecimal weightedBookedRate = settledTotalOrig.compareTo(BigDecimal.ZERO) > 0
                    ? settledTotalBaseCurr.divide(settledTotalOrig, 6, RoundingMode.HALF_UP)
                    : spot;

            // Signed settled economic revaluation: inflows at spot - booked, outflows negative if spot rises
            BigDecimal settledRevalDelta = acc.settledInOrig.multiply(spot).subtract(acc.settledInBase)
                    .subtract(acc.settledOutOrig.multiply(spot).subtract(acc.settledOutBase))
                    .setScale(2, RoundingMode.HALF_UP);
            totalSettledRevalDelta = totalSettledRevalDelta.add(settledRevalDelta);

            BigDecimal openInvBase = acc.openInvoicesOrig.multiply(spot).setScale(2, RoundingMode.HALF_UP);
            totalOpenForeignBase = totalOpenForeignBase.add(openInvBase);

            BigDecimal recAnnualInBase = acc.recMonthlyInOrig.multiply(BigDecimal.valueOf(12)).multiply(spot)
                    .setScale(2, RoundingMode.HALF_UP);
            BigDecimal recAnnualOutBase = acc.recMonthlyOutOrig.multiply(BigDecimal.valueOf(12)).multiply(spot)
                    .setScale(2, RoundingMode.HALF_UP);
            totalRecurringInBase = totalRecurringInBase.add(recAnnualInBase);
            totalRecurringOutBase = totalRecurringOutBase.add(recAnnualOutBase);
            BigDecimal recAnnualNetBase = recAnnualInBase.subtract(recAnnualOutBase).setScale(2, RoundingMode.HALF_UP);

            double volWeight = openInvBase.doubleValue() + recAnnualInBase.add(recAnnualOutBase).doubleValue()
                    + settledTotalBaseCurr.doubleValue() * 0.25;
            weightedVolNumerator += annVol * volWeight;
            weightedVolDenominator += volWeight;

            BigDecimal settledNetOrig = acc.settledInOrig.subtract(acc.settledOutOrig);
            BigDecimal settledNetBase = acc.settledInBase.subtract(acc.settledOutBase);

            List<FxShockPointDTO> shockMatrix = buildShockMatrix(
                    spot,
                    acc.openInvoicesOrig,
                    acc.recMonthlyInOrig.subtract(acc.recMonthlyOutOrig).multiply(BigDecimal.valueOf(12)),
                    settledNetOrig,
                    worstMove
            );

            tempRows.add(new CurrencyExposureItemDTO(
                    curr,
                    spot.setScale(6, RoundingMode.HALF_UP),
                    change24h,
                    change7d,
                    change30d,
                    annVol,
                    round2(worstMove),
                    rateSource,
                    isSynthetic,
                    acc.settledTxCount,
                    acc.settledInOrig.setScale(2, RoundingMode.HALF_UP),
                    acc.settledOutOrig.setScale(2, RoundingMode.HALF_UP),
                    settledNetOrig.setScale(2, RoundingMode.HALF_UP),
                    acc.settledInBase.setScale(2, RoundingMode.HALF_UP),
                    acc.settledOutBase.setScale(2, RoundingMode.HALF_UP),
                    settledNetBase.setScale(2, RoundingMode.HALF_UP),
                    weightedBookedRate.setScale(6, RoundingMode.HALF_UP),
                    settledRevalDelta,
                    acc.openInvoiceCount,
                    acc.overdueInvoiceCount,
                    acc.openInvoicesOrig.setScale(2, RoundingMode.HALF_UP),
                    openInvBase,
                    0.0,
                    acc.recMonthlyInOrig.setScale(2, RoundingMode.HALF_UP),
                    acc.recMonthlyOutOrig.setScale(2, RoundingMode.HALF_UP),
                    recAnnualNetBase,
                    shockMatrix
            ));
        }

        // Fill open exposure share % & sort highest exposure first
        final BigDecimal denomOpen = totalOpenForeignBase;
        List<CurrencyExposureItemDTO> exposures = tempRows.stream()
                .map(row -> new CurrencyExposureItemDTO(
                        row.currency(),
                        row.spotRateToBase(),
                        row.change24hPct(),
                        row.change7dPct(),
                        row.change30dPct(),
                        row.annualizedVolatilityPct(),
                        row.worst30dMovePct(),
                        row.rateSource(),
                        row.isSyntheticHistory(),
                        row.settledTxCount(),
                        row.settledInflowOriginal(),
                        row.settledOutflowOriginal(),
                        row.settledNetOriginal(),
                        row.settledInflowBase(),
                        row.settledOutflowBase(),
                        row.settledNetBase(),
                        row.weightedBookedRate(),
                        row.spotRevaluationDeltaBase(),
                        row.openInvoiceCount(),
                        row.overdueInvoiceCount(),
                        row.openInvoicesOriginal(),
                        row.openInvoicesBase(),
                        denomOpen.compareTo(BigDecimal.ZERO) > 0
                                ? round2(row.openInvoicesBase().divide(denomOpen, 4, RoundingMode.HALF_UP).doubleValue() * 100.0)
                                : 0.0,
                        row.recurringMonthlyInOriginal(),
                        row.recurringMonthlyOutOriginal(),
                        row.recurringAnnualNetBase(),
                        row.shockMatrix()
                ))
                .sorted((a, b) -> b.openInvoicesBase().add(b.settledInflowBase()).add(b.settledOutflowBase())
                        .compareTo(a.openInvoicesBase().add(a.settledInflowBase()).add(a.settledOutflowBase())))
                .toList();

        // Recent FX transactions (most recent first, max 15)
        recentForeignRaw.sort((a, b) -> b.getTransactionDate().compareTo(a.getTransactionDate()));
        List<RecentFxTransactionDTO> recentForeignTx = recentForeignRaw.stream()
                .limit(15)
                .map(tx -> toRecentFxTx(tx, baseCurrency))
                .toList();

        double foreignSharePct = settledTotalBase.compareTo(BigDecimal.ZERO) > 0
                ? round2(settledForeignBase.divide(settledTotalBase, 4, RoundingMode.HALF_UP).doubleValue() * 100.0)
                : 0.0;
        double weightedVol = weightedVolDenominator > 0 ? round2(weightedVolNumerator / weightedVolDenominator) : 0.0;

        String riskLevel;
        if (exposures.isEmpty()) {
            riskLevel = "LOW";
        } else if (foreignSharePct >= 45.0 || weightedVol >= 14.0 || totalOpenForeignBase.compareTo(BigDecimal.ZERO) > 0 && weightedVol >= 10.0) {
            riskLevel = "HIGH";
        } else if (foreignSharePct >= 20.0 || weightedVol >= 8.0 || openForeignInvoicesCount >= 2) {
            riskLevel = "ELEVATED";
        } else {
            riskLevel = "MODERATE";
        }

        List<String> memoryNotes = loadRelevantFxMemories(bizId);
        AiNarrativePair aiPair = resolvePortfolioAiBrief(
                business, baseCurrency, riskLevel, foreignSharePct,
                totalOpenForeignBase, totalRecurringInBase.subtract(totalRecurringOutBase),
                exposures, memoryNotes, isAr, refreshAi
        );

        String disclaimer = isAr
                ? "تحليلات العملات حتمية بالكامل وتستخدم لقطات الصرف التاريخية المحفوظة للمعاملات المسوّاة منفصلةً عن التعرض المفتوح للفواتير والالتزامات المتكررة."
                : "Currency metrics are deterministically computed from your stored ledger FX snapshots (settled history) separated from open foreign receivables and recurring commitments.";

        return new CurrencyIntelligenceResponseDTO(
                baseCurrency,
                Instant.now(),
                riskLevel,
                settledTotalBase.setScale(2, RoundingMode.HALF_UP),
                settledForeignBase.setScale(2, RoundingMode.HALF_UP),
                foreignSharePct,
                totalTxCount,
                foreignTxCount,
                liveFeedTxCount,
                manualRateTxCount,
                legacyUnknownTxCount,
                totalOpenForeignBase.setScale(2, RoundingMode.HALF_UP),
                openForeignInvoicesCount,
                totalRecurringInBase.setScale(2, RoundingMode.HALF_UP),
                totalRecurringOutBase.setScale(2, RoundingMode.HALF_UP),
                totalSettledRevalDelta.setScale(2, RoundingMode.HALF_UP),
                weightedVol,
                exposures,
                recentForeignTx,
                aiPair.text(),
                aiPair.model(),
                aiPair.status(),
                memoryNotes,
                disclaimer
        );
    }

    @Transactional(readOnly = true)
    public FxStressTestResponseDTO stressTest(String userEmail, FxStressTestRequest request, String lang) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        UUID bizId = business.getId();
        String baseCurrency = normalizeCurrency(business.getCurrency(), "USD");
        int horizonMonths = request != null && request.horizonMonths() != null
                ? Math.min(24, Math.max(1, request.horizonMonths()))
                : 12;

        CurrencyIntelligenceResponseDTO intel = buildIntelligenceForBusiness(business, isAr, false);
        Map<String, BigDecimal> requestedShocks = request != null && request.currencyShocksPct() != null
                ? request.currencyShocksPct()
                : Map.of();

        // Trailing 30d net profit in base currency for margin impact scaling
        LocalDate today = LocalDate.now();
        BigDecimal rev30 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", today.minusDays(29), today
        ));
        BigDecimal exp30 = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", today.minusDays(29), today
        ));
        BigDecimal trailingMonthlyProfit = rev30.subtract(exp30);

        List<FxStressTestLineDTO> lines = new ArrayList<>();
        BigDecimal totalOpenImpact = BigDecimal.ZERO;
        BigDecimal totalRecImpact = BigDecimal.ZERO;

        for (CurrencyExposureItemDTO exp : intel.exposures()) {
            BigDecimal shockPct = requestedShocks.getOrDefault(exp.currency(), BigDecimal.ZERO);
            if (shockPct == null) shockPct = BigDecimal.ZERO;
            double shockDbl = Math.max(-60.0, Math.min(100.0, shockPct.doubleValue()));
            BigDecimal pctMultiplier = BigDecimal.valueOf(shockDbl / 100.0);

            BigDecimal shockedRate = exp.spotRateToBase().multiply(BigDecimal.ONE.add(pctMultiplier))
                    .setScale(6, RoundingMode.HALF_UP);
            BigDecimal openImpact = exp.openInvoicesBase().multiply(pctMultiplier)
                    .setScale(2, RoundingMode.HALF_UP);

            // Recurring net annual scaled to selected horizon months
            BigDecimal recHorizonNetBase = exp.recurringAnnualNetBase()
                    .multiply(BigDecimal.valueOf(horizonMonths))
                    .divide(BigDecimal.valueOf(12), 4, RoundingMode.HALF_UP);
            BigDecimal recImpact = recHorizonNetBase.multiply(pctMultiplier)
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal combined = openImpact.add(recImpact).setScale(2, RoundingMode.HALF_UP);
            totalOpenImpact = totalOpenImpact.add(openImpact);
            totalRecImpact = totalRecImpact.add(recImpact);

            lines.add(new FxStressTestLineDTO(
                    exp.currency(),
                    round2(shockDbl),
                    exp.spotRateToBase(),
                    shockedRate,
                    exp.openInvoicesBase(),
                    openImpact,
                    recImpact,
                    combined
            ));
        }

        BigDecimal totalForward = totalOpenImpact.add(totalRecImpact).setScale(2, RoundingMode.HALF_UP);
        BigDecimal horizonBaselineProfit = trailingMonthlyProfit.multiply(BigDecimal.valueOf(horizonMonths));
        BigDecimal marginImpactPct = horizonBaselineProfit.abs().compareTo(BigDecimal.ONE) >= 0
                ? totalForward.divide(horizonBaselineProfit.abs(), 4, RoundingMode.HALF_UP)
                    .multiply(BigDecimal.valueOf(100)).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        String severity = totalForward.compareTo(BigDecimal.ZERO) < 0
                ? (marginImpactPct.abs().compareTo(new BigDecimal("15")) >= 0 ? "HIGH" : "WATCH")
                : "FAVORABLE";

        String summary = isAr
                ? String.format("أثر صدمة الصرف خلال %d شهراً على المستحقات المفتوحة والالتزامات المتكررة هو %s %s (%s من صافي الربح المقدّر).",
                    horizonMonths, totalForward.toPlainString(), baseCurrency, marginImpactPct.toPlainString() + "%")
                : String.format("Projected %d-month FX shock impact across open receivables & recurring flows is %s %s (%s%% vs baseline net flow).",
                    horizonMonths, totalForward.toPlainString(), baseCurrency, marginImpactPct.toPlainString());

        return new FxStressTestResponseDTO(
                baseCurrency,
                horizonMonths,
                totalForward,
                totalOpenImpact.setScale(2, RoundingMode.HALF_UP),
                totalRecImpact.setScale(2, RoundingMode.HALF_UP),
                marginImpactPct,
                severity,
                summary,
                lines
        );
    }

    @Transactional(readOnly = true)
    public TransactionFxExplanationDTO explainTransactionFx(String userEmail, UUID transactionId, String lang) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        Transaction tx = transactionRepository.findActiveById(transactionId)
                .filter(t -> t.getBusiness() != null && business.getId().equals(t.getBusiness().getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));

        String baseCurrency = normalizeCurrency(business.getCurrency(), "USD");
        String origCurrency = normalizeCurrency(tx.getOriginalCurrency() != null ? tx.getOriginalCurrency() : tx.getCurrency(), baseCurrency);
        BigDecimal origAmt = safe(tx.getOriginalAmount() != null ? tx.getOriginalAmount() : tx.getAmount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bookedBase = safe(tx.getConvertedAmount() != null ? tx.getConvertedAmount() : tx.getAmount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bookedRate = tx.getExchangeRate() != null && tx.getExchangeRate().compareTo(BigDecimal.ZERO) > 0
                ? tx.getExchangeRate()
                : (origAmt.compareTo(BigDecimal.ZERO) > 0
                        ? bookedBase.divide(origAmt, 6, RoundingMode.HALF_UP)
                        : BigDecimal.ONE);
        BigDecimal spotRate = safeRate(origCurrency, baseCurrency);
        BigDecimal currentSpotEq = origAmt.multiply(spotRate).setScale(2, RoundingMode.HALF_UP);

        BigDecimal rawDiff = currentSpotEq.subtract(bookedBase);
        BigDecimal signedReval = "INCOME".equalsIgnoreCase(tx.getType()) ? rawDiff : rawDiff.negate();
        double pctDiff = bookedRate.compareTo(BigDecimal.ZERO) > 0
                ? round2((spotRate.subtract(bookedRate).divide(bookedRate, 4, RoundingMode.HALF_UP).doubleValue()) * 100.0)
                : 0.0;

        String src = tx.getFxRateSource() != null ? tx.getFxRateSource() : "LEGACY_UNKNOWN";
        String deterministicExplanation;
        if (baseCurrency.equals(origCurrency)) {
            deterministicExplanation = isAr
                    ? String.format("تم تسجيل هذه المعاملة بالعملة الأساسية (%s) دون أي تحويل أو تعرض لمخاطر الصرف.", baseCurrency)
                    : String.format("Recorded directly in your base currency (%s) with zero FX conversion spread.", baseCurrency);
        } else if (isAr) {
            deterministicExplanation = String.format(
                    "سُجّلت هذه المعاملة (%s %s) بتاريخ %s بسعر صرف محفوظ %s (%s)، مما يعادل %s %s. بالسعر الفوري اليوم (%s)، كانت القيمة المعادلة %s %s (فرق %s %s / %s%%). لأن المعاملة مكتملة، هذا الفرق تاريخي مرجعي فقط ولا يعدل الدفتر.",
                    origAmt.toPlainString(), origCurrency, tx.getTransactionDate(),
                    bookedRate.toPlainString(), src, bookedBase.toPlainString(), baseCurrency,
                    spotRate.toPlainString(), currentSpotEq.toPlainString(), baseCurrency,
                    signedReval.toPlainString(), baseCurrency, pctDiff
            );
        } else {
            deterministicExplanation = String.format(
                    "This settled %s (%s %s on %s) locked an immutable FX snapshot of %s %s/%s (%s) = %s %s. At today's live spot rate (%s), it would translate to %s %s (%s %s / %+.2f%% mark-to-market reference variance).",
                    tx.getType().toLowerCase(Locale.ROOT), origAmt.toPlainString(), origCurrency, tx.getTransactionDate(),
                    bookedRate.toPlainString(), origCurrency, baseCurrency, src, bookedBase.toPlainString(), baseCurrency,
                    spotRate.toPlainString(), currentSpotEq.toPlainString(), baseCurrency,
                    signedReval.compareTo(BigDecimal.ZERO) >= 0 ? "+" + signedReval.toPlainString() : signedReval.toPlainString(),
                    baseCurrency, pctDiff
            );
        }

        return new TransactionFxExplanationDTO(
                tx.getId(),
                tx.getDescription(),
                tx.getType(),
                tx.getTransactionDate(),
                origAmt,
                origCurrency,
                baseCurrency,
                bookedRate.setScale(6, RoundingMode.HALF_UP),
                bookedBase,
                src,
                tx.getFxRateTimestamp(),
                spotRate.setScale(6, RoundingMode.HALF_UP),
                currentSpotEq,
                signedReval.setScale(2, RoundingMode.HALF_UP),
                pctDiff,
                deterministicExplanation,
                "deterministic-v1"
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Server-Persisted FX Rate, Volatility & Exposure Alerts
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public List<FxAlertDTO> listAlerts(String userEmail) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        List<FxRateAlert> alerts = alertRepository.findAllByBusinessIdOrderByCreatedAtDesc(business.getId());
        Map<String, BigDecimal> openExpByCurr = mapOpenExposureByCurrency(business);
        return alerts.stream().map(a -> toAlertDto(a, openExpByCurr)).toList();
    }

    @Transactional
    public FxAlertDTO createAlert(String userEmail, CreateFxAlertRequest req) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);

        String base = normalizeCurrency(req.baseCurrency(), normalizeCurrency(business.getCurrency(), "USD"));
        String target = normalizeCurrency(req.targetCurrency(), "USD".equals(base) ? "EUR" : "USD");
        String type = req.alertType() != null ? req.alertType().toUpperCase(Locale.ROOT).trim() : "TARGET_ABOVE";
        if (!VALID_ALERT_TYPES.contains(type)) {
            throw new IllegalArgumentException("Unsupported FX alert type: " + type);
        }
        if (req.thresholdValue() == null || req.thresholdValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Threshold value must be positive.");
        }

        FxRateAlert alert = new FxRateAlert();
        alert.setBusiness(business);
        alert.setUser(user);
        alert.setBaseCurrency(base);
        alert.setTargetCurrency(target);
        alert.setAlertType(type);
        alert.setThresholdValue(req.thresholdValue().setScale(6, RoundingMode.HALF_UP));
        alert.setNotifyEmail(req.notifyEmail() == null || req.notifyEmail());
        alert.setActive(true);
        alert.setCooldownHours(req.cooldownHours() != null ? Math.min(168, Math.max(1, req.cooldownHours())) : 12);
        alert.setNotes(req.notes() != null && !req.notes().isBlank() ? req.notes().trim() : null);

        FxRateAlert saved = alertRepository.save(alert);
        return toAlertDto(saved, mapOpenExposureByCurrency(business));
    }

    @Transactional
    public FxAlertDTO toggleAlert(String userEmail, UUID alertId, boolean active) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        FxRateAlert alert = alertRepository.findByIdAndBusinessId(alertId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("FX alert not found"));
        alert.setActive(active);
        return toAlertDto(alertRepository.save(alert), mapOpenExposureByCurrency(business));
    }

    @Transactional
    public void deleteAlert(String userEmail, UUID alertId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        FxRateAlert alert = alertRepository.findByIdAndBusinessId(alertId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("FX alert not found"));
        alertRepository.delete(alert);
    }

    @Transactional
    public FxAlertEvaluationSummaryDTO evaluateAlerts(String userEmail, String lang) {
        boolean isAr = isArabic(lang);
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        List<FxRateAlert> activeAlerts = alertRepository.findAllByBusinessIdAndActiveTrueOrderByCreatedAtDesc(business.getId());
        Map<String, BigDecimal> openExpByCurr = mapOpenExposureByCurrency(business);

        Instant now = Instant.now();
        List<UUID> triggeredIds = new ArrayList<>();

        for (FxRateAlert alert : activeAlerts) {
            if (alert.getLastTriggeredAt() != null
                    && Duration.between(alert.getLastTriggeredAt(), now).toHours() < alert.getCooldownHours()) {
                continue;
            }

            BigDecimal observed = observeValueForAlert(alert, openExpByCurr);
            boolean matched = switch (alert.getAlertType()) {
                case "TARGET_ABOVE", "VOLATILITY_SPIKE_PCT", "EXPOSURE_THRESHOLD" ->
                        observed.compareTo(alert.getThresholdValue()) >= 0;
                case "TARGET_BELOW" ->
                        observed.compareTo(alert.getThresholdValue()) <= 0;
                default -> false;
            };

            if (matched) {
                alert.setLastTriggeredAt(now);
                alert.setLastTriggerValue(observed);
                alertRepository.save(alert);
                triggeredIds.add(alert.getId());

                if (notificationService != null) {
                    String pair = alert.getBaseCurrency() + "/" + alert.getTargetCurrency();
                    String titleEn = "FX Alert Triggered: " + pair;
                    String titleAr = "تفعيل تنبيه الصرف: " + pair;
                    String msgEn = buildAlertNotificationMessage(alert, observed, false);
                    String msgAr = buildAlertNotificationMessage(alert, observed, true);

                    notificationService.notifyUserBilingual(
                            user,
                            "FX_RATE_ALERT",
                            "WARNING",
                            titleEn,
                            titleAr,
                            msgEn,
                            msgAr,
                            "/dashboard/currencies"
                    );
                    if (alert.isNotifyEmail()) {
                        notificationService.sendFxAlertEmailAsync(
                                user.getEmail(),
                                user.getFirstName(),
                                business.getName(),
                                isAr ? titleAr : titleEn,
                                isAr ? msgAr : msgEn,
                                isAr ? "ar" : "en"
                        );
                    }
                }
            }
        }

        List<FxAlertDTO> allDtos = alertRepository.findAllByBusinessIdOrderByCreatedAtDesc(business.getId())
                .stream()
                .map(a -> toAlertDto(a, openExpByCurr))
                .toList();

        return new FxAlertEvaluationSummaryDTO(activeAlerts.size(), triggeredIds.size(), triggeredIds, allDtos);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Helpers
    // ═══════════════════════════════════════════════════════════════════════

    private List<FxShockPointDTO> buildShockMatrix(
            BigDecimal spot,
            BigDecimal openInvOrig,
            BigDecimal recAnnualNetOrig,
            BigDecimal settledNetOrig,
            double worstMovePct
    ) {
        List<Double> levels = new ArrayList<>(List.of(-10.0, -5.0, -1.0, 1.0, 5.0, 10.0));
        double normalizedWorst = round2(worstMovePct);
        if (Math.abs(normalizedWorst) >= 0.5 && levels.stream().noneMatch(l -> Math.abs(l - normalizedWorst) < 0.25)) {
            levels.add(normalizedWorst);
        }

        List<FxShockPointDTO> out = new ArrayList<>(levels.size());
        for (double pct : levels) {
            BigDecimal mult = BigDecimal.valueOf(pct / 100.0);
            BigDecimal shockedSpot = spot.multiply(BigDecimal.ONE.add(mult)).setScale(6, RoundingMode.HALF_UP);
            BigDecimal openImpact = openInvOrig.multiply(spot).multiply(mult).setScale(2, RoundingMode.HALF_UP);
            BigDecimal recImpact = recAnnualNetOrig.multiply(spot).multiply(mult).setScale(2, RoundingMode.HALF_UP);
            BigDecimal totalForward = openImpact.add(recImpact).setScale(2, RoundingMode.HALF_UP);
            BigDecimal settledRef = settledNetOrig.multiply(spot).multiply(mult).setScale(2, RoundingMode.HALF_UP);
            String label = (pct == normalizedWorst ? "Worst 30d (" : "")
                    + (pct >= 0 ? "+" : "") + pct + "%"
                    + (pct == normalizedWorst ? ")" : "");
            out.add(new FxShockPointDTO(label, pct, shockedSpot, openImpact, recImpact, totalForward, settledRef));
        }
        return out;
    }

    private RecentFxTransactionDTO toRecentFxTx(Transaction tx, String baseCurrency) {
        String origCurr = normalizeCurrency(
                tx.getOriginalCurrency() != null && !tx.getOriginalCurrency().isBlank()
                        ? tx.getOriginalCurrency() : tx.getCurrency(),
                baseCurrency
        );
        BigDecimal origAmt = safe(tx.getOriginalAmount() != null ? tx.getOriginalAmount() : tx.getAmount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bookedAmt = safe(tx.getConvertedAmount() != null ? tx.getConvertedAmount() : tx.getAmount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bookedRate = tx.getExchangeRate() != null && tx.getExchangeRate().compareTo(BigDecimal.ZERO) > 0
                ? tx.getExchangeRate()
                : (origAmt.compareTo(BigDecimal.ZERO) > 0 ? bookedAmt.divide(origAmt, 6, RoundingMode.HALF_UP) : BigDecimal.ONE);
        BigDecimal spot = safeRate(origCurr, baseCurrency);
        BigDecimal spotEq = origAmt.multiply(spot).setScale(2, RoundingMode.HALF_UP);
        BigDecimal diff = spotEq.subtract(bookedAmt);
        BigDecimal reval = "INCOME".equalsIgnoreCase(tx.getType()) ? diff : diff.negate();
        double pctDiff = bookedRate.compareTo(BigDecimal.ZERO) > 0
                ? round2(spot.subtract(bookedRate).divide(bookedRate, 4, RoundingMode.HALF_UP).doubleValue() * 100.0)
                : 0.0;

        return new RecentFxTransactionDTO(
                tx.getId(),
                tx.getType(),
                tx.getDescription(),
                tx.getTransactionDate(),
                origAmt,
                origCurr,
                bookedAmt,
                baseCurrency,
                bookedRate.setScale(6, RoundingMode.HALF_UP),
                tx.getFxRateSource() != null ? tx.getFxRateSource() : "LEGACY_UNKNOWN",
                tx.getFxRateTimestamp(),
                spot.setScale(6, RoundingMode.HALF_UP),
                spotEq,
                reval.setScale(2, RoundingMode.HALF_UP),
                pctDiff
        );
    }

    private Map<String, BigDecimal> mapOpenExposureByCurrency(Business business) {
        String baseCurr = normalizeCurrency(business.getCurrency(), "USD");
        LocalDate today = LocalDate.now();
        Map<String, BigDecimal> map = new HashMap<>();
        for (Invoice inv : safeList(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId()))) {
            if (!inv.computeEffectiveStatus(today).isPayable()) continue;
            BigDecimal out = safe(inv.getOutstandingBalance());
            if (out.compareTo(BigDecimal.ZERO) <= 0) continue;
            String curr = normalizeCurrency(inv.getCurrency(), baseCurr);
            if (!curr.equals(baseCurr)) {
                BigDecimal baseVal = out.multiply(safeRate(curr, baseCurr)).setScale(2, RoundingMode.HALF_UP);
                map.merge(curr, baseVal, BigDecimal::add);
            }
        }
        return map;
    }

    private BigDecimal observeValueForAlert(FxRateAlert alert, Map<String, BigDecimal> openExpByCurr) {
        return switch (alert.getAlertType()) {
            case "VOLATILITY_SPIKE_PCT" -> {
                DetailedHistoryResponseDTO hist = safeDetailedHistory(alert.getBaseCurrency(), alert.getTargetCurrency(), "1W");
                if (hist != null && hist.points() != null && hist.points().size() >= 2) {
                    double p1 = hist.points().get(hist.points().size() - 1).rate();
                    double p0 = hist.points().get(hist.points().size() - 2).rate();
                    yield p0 > 0 ? BigDecimal.valueOf(Math.abs((p1 - p0) / p0) * 100.0).setScale(4, RoundingMode.HALF_UP) : BigDecimal.ZERO;
                }
                yield BigDecimal.ZERO;
            }
            case "EXPOSURE_THRESHOLD" -> openExpByCurr.getOrDefault(alert.getTargetCurrency(), BigDecimal.ZERO);
            default -> safeRate(alert.getBaseCurrency(), alert.getTargetCurrency()).setScale(6, RoundingMode.HALF_UP);
        };
    }

    private FxAlertDTO toAlertDto(FxRateAlert a, Map<String, BigDecimal> openExpByCurr) {
        BigDecimal observed = observeValueForAlert(a, openExpByCurr);
        return new FxAlertDTO(
                a.getId(),
                a.getBaseCurrency() + "/" + a.getTargetCurrency(),
                a.getBaseCurrency(),
                a.getTargetCurrency(),
                a.getAlertType(),
                a.getThresholdValue(),
                observed,
                a.isNotifyEmail(),
                a.isActive(),
                a.getCooldownHours(),
                a.getLastTriggeredAt(),
                a.getLastTriggerValue(),
                a.getNotes(),
                a.getCreatedAt()
        );
    }

    private String buildAlertNotificationMessage(FxRateAlert a, BigDecimal observed, boolean isAr) {
        String pair = a.getBaseCurrency() + "/" + a.getTargetCurrency();
        return switch (a.getAlertType()) {
            case "TARGET_BELOW" -> isAr
                    ? String.format("انخفض سعر %s إلى %s (الحد المستهدف %s).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString())
                    : String.format("%s dropped to %s (target <= %s).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString());
            case "VOLATILITY_SPIKE_PCT" -> isAr
                    ? String.format("سجل %s تقلباً بنسبة %s%% خلال 24 ساعة (تجاوز حد %s%%).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString())
                    : String.format("%s moved %s%% in 24h (threshold >= %s%%).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString());
            case "EXPOSURE_THRESHOLD" -> isAr
                    ? String.format("تجاوز التعرض المفتوح بعملة %s قيمة %s (الحالي: %s).", a.getTargetCurrency(), a.getThresholdValue().toPlainString(), observed.toPlainString())
                    : String.format("Open %s exposure reached %s (threshold >= %s).", a.getTargetCurrency(), observed.toPlainString(), a.getThresholdValue().toPlainString());
            default -> isAr
                    ? String.format("ارتفع سعر %s إلى %s (الحد المستهدف %s).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString())
                    : String.format("%s reached %s (target >= %s).", pair, observed.toPlainString(), a.getThresholdValue().toPlainString());
        };
    }

    private List<String> loadRelevantFxMemories(UUID businessId) {
        if (memoryRepository == null) return List.of();
        try {
            return memoryRepository.findByBusinessIdAndStatus(businessId, "APPROVED")
                    .stream()
                    .filter(m -> {
                        String hay = (m.getTitle() + " " + m.getContent()).toLowerCase(Locale.ROOT);
                        return hay.contains("eur") || hay.contains("usd") || hay.contains("tnd")
                                || hay.contains("fx") || hay.contains("currency") || hay.contains("hedge")
                                || hay.contains("invoice") || hay.contains("supplier") || hay.contains("export")
                                || hay.contains("عملة") || hay.contains("صرف") || hay.contains("مورد");
                    })
                    .limit(4)
                    .map(m -> m.getTitle() + ": " + m.getContent())
                    .toList();
        } catch (Exception e) {
            return List.of();
        }
    }

    private record AiNarrativePair(String text, String model, String status) {}

    private AiNarrativePair resolvePortfolioAiBrief(
            Business business,
            String baseCurrency,
            String riskLevel,
            double foreignSharePct,
            BigDecimal openForeignBase,
            BigDecimal recAnnualNetBase,
            List<CurrencyExposureItemDTO> exposures,
            List<String> memoryNotes,
            boolean isAr,
            boolean forceRefresh
    ) {
        if (exposures.isEmpty()) {
            return new AiNarrativePair(
                    isAr ? "جميع معاملاتك وفواتيرك مسجلة بالعملة الأساسية (" + baseCurrency + ") دون تعرض مفتوح للعملات الأجنبية حالياً."
                         : "All recorded ledger flows and open invoices are denominated in your base currency (" + baseCurrency + "), with no unhedged foreign currency exposure.",
                    "deterministic-v1",
                    "READY"
            );
        }

        if (modelGateway == null || aiProperties == null || !aiProperties.isEnabled()) {
            return new AiNarrativePair(null, null, "UNAVAILABLE");
        }

        String langKey = isAr ? "ar" : "en";
        String sig = Integer.toHexString(Objects.hash(baseCurrency, riskLevel, foreignSharePct, openForeignBase, recAnnualNetBase, exposures.size()));
        String cacheKey = "fx_brief:" + business.getId() + ":" + langKey + ":" + sig;

        if (!forceRefresh) {
            AiNarrativePair hit = getCached(cacheKey);
            if (hit != null) return hit;
        }

        if (aiExecutor != null) {
            if (!inFlightAi.add(cacheKey)) {
                return new AiNarrativePair(null, aiProperties.getChatModel(), "GENERATING");
            }
            String fallbackPrompt = buildFxPrompt(business, baseCurrency, riskLevel, foreignSharePct,
                    openForeignBase, recAnnualNetBase, exposures, memoryNotes, isAr);
            aiExecutor.execute(() -> {
                try {
                    GatewayHealth h = modelGateway.checkHealth();
                    if (!h.reachable() || !h.chatModelReady()) return;
                    GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                            aiProperties.getChatModel(),
                            List.of(
                                    GatewayMessage.system(isAr
                                            ? "أنت مستشار خزينة وصرف عملات عملي في منصة AFAB. قدّم تحليلاً موجزاً من 2-3 جمل بالأرقام المعطاة فقط، دون أي تنبؤ مضاربي بأسعار السوق."
                                            : "You are AFAB's practical treasury & FX advisor. Write 2-3 concise sentences grounded strictly in the provided figures—highlight operational FX risk controls without making speculative market predictions."),
                                    GatewayMessage.user(fallbackPrompt)
                            ),
                            List.of(),
                            4096,
                            320,
                            false
                    ));
                    if (res != null && res.content() != null && !res.content().isBlank()) {
                        String clean = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                        if (!clean.isBlank()) {
                            putCached(cacheKey, clean, aiProperties.getChatModel());
                        }
                    }
                } catch (Exception e) {
                    log.debug("Async FX AI advisor skipped: {}", e.getMessage());
                } finally {
                    inFlightAi.remove(cacheKey);
                }
            });
            return new AiNarrativePair(null, aiProperties.getChatModel(), "GENERATING");
        }
        return new AiNarrativePair(null, null, "UNAVAILABLE");
    }

    private String buildFxPrompt(
            Business business,
            String baseCurrency,
            String riskLevel,
            double foreignSharePct,
            BigDecimal openForeignBase,
            BigDecimal recAnnualNetBase,
            List<CurrencyExposureItemDTO> exposures,
            List<String> memoryNotes,
            boolean isAr
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("Business: ").append(business.getName()).append(" | Base: ").append(baseCurrency)
          .append(" | Risk: ").append(riskLevel)
          .append(" | Foreign Volume Share: ").append(foreignSharePct).append("%")
          .append(" | Open Foreign Receivables: ").append(openForeignBase).append(" ").append(baseCurrency)
          .append(" | Annual Recurring Net FX: ").append(recAnnualNetBase).append(" ").append(baseCurrency).append("\n");
        for (int i = 0; i < Math.min(4, exposures.size()); i++) {
            CurrencyExposureItemDTO e = exposures.get(i);
            sb.append("- ").append(e.currency()).append(": spot=").append(e.spotRateToBase())
              .append(", 30d=").append(e.change30dPct()).append("%, vol=").append(e.annualizedVolatilityPct())
              .append("%, openAR=").append(e.openInvoicesBase()).append(" ").append(baseCurrency)
              .append(", settledNet=").append(e.settledNetBase()).append(" ").append(baseCurrency).append("\n");
        }
        if (!memoryNotes.isEmpty()) {
            sb.append("Business Memory:\n");
            memoryNotes.forEach(m -> sb.append("- ").append(m).append("\n"));
        }
        sb.append(isAr ? "أجب بالعربية فقط في 2-3 جمل عملية واضحة." : "Respond in English in 2-3 concise practical sentences.");
        return sb.toString();
    }

    private AiNarrativePair getCached(String key) {
        CachedNarrative local = localAiCache.get(key);
        if (local != null && local.expiresAt().isAfter(Instant.now())) {
            return new AiNarrativePair(local.text(), local.model(), "READY");
        }
        if (redisTemplate != null) {
            try {
                String raw = redisTemplate.opsForValue().get("afab:ai:" + key);
                if (raw != null && raw.contains("|")) {
                    int idx = raw.indexOf('|');
                    String model = raw.substring(0, idx);
                    String text = raw.substring(idx + 1);
                    localAiCache.put(key, new CachedNarrative(text, model, Instant.now().plus(AI_CACHE_TTL)));
                    return new AiNarrativePair(text, model, "READY");
                }
            } catch (Exception ignored) {}
        }
        return null;
    }

    private void putCached(String key, String text, String model) {
        localAiCache.put(key, new CachedNarrative(text, model, Instant.now().plus(AI_CACHE_TTL)));
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set("afab:ai:" + key, model + "|" + text, AI_CACHE_TTL);
            } catch (Exception ignored) {}
        }
    }

    private BigDecimal safeRate(String from, String to) {
        try {
            return exchangeRateService.getRate(from, to);
        } catch (Exception e) {
            return BigDecimal.ONE;
        }
    }

    private DetailedHistoryResponseDTO safeDetailedHistory(String from, String to, String tf) {
        try {
            return exchangeRateService.getDetailedHistory(from, to, tf);
        } catch (Exception e) {
            return null;
        }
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

    private BigDecimal safe(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private String normalizeCurrency(String raw, String fallback) {
        return raw != null && !raw.isBlank() ? raw.toUpperCase(Locale.ROOT).trim() : fallback;
    }

    private boolean isArabic(String lang) {
        return lang != null && lang.trim().toLowerCase(Locale.ROOT).startsWith("ar");
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static class CurrencyAccumulator {
        long settledTxCount = 0;
        BigDecimal settledInOrig = BigDecimal.ZERO;
        BigDecimal settledOutOrig = BigDecimal.ZERO;
        BigDecimal settledInBase = BigDecimal.ZERO;
        BigDecimal settledOutBase = BigDecimal.ZERO;
        long openInvoiceCount = 0;
        long overdueInvoiceCount = 0;
        BigDecimal openInvoicesOrig = BigDecimal.ZERO;
        BigDecimal recMonthlyInOrig = BigDecimal.ZERO;
        BigDecimal recMonthlyOutOrig = BigDecimal.ZERO;
    }
}
