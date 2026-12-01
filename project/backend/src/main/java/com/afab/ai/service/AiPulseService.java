package com.afab.ai.service;

import com.afab.ai.domain.AiInsight;
import com.afab.ai.domain.AiInsightFeedback;
import com.afab.ai.domain.AiInsightFeedbackRepository;
import com.afab.ai.domain.AiInsightRepository;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.dto.AiInsightDTO;
import com.afab.ai.dto.AiInsightFeedbackRequest;
import com.afab.ai.dto.AiInsightStatusRequest;
import com.afab.ai.dto.AiPulseDTO;
import com.afab.ai.dto.AiPulseDTO.PulseAlert;
import com.afab.ai.dto.AiWeeklyBriefingDTO;
import com.afab.ai.dto.AiWeeklyBriefingDTO.BriefingHighlight;
import com.afab.ai.rag.AiVectorRepository;
import com.afab.budgets.dto.BudgetDTO;
import com.afab.budgets.dto.BudgetSummaryDTO;
import com.afab.budgets.service.BudgetService;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.BusinessMember;
import com.afab.business.BusinessMemberRepository;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.finance.domain.Transaction;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.notification.NotificationService;
import com.afab.receipts.repository.ReceiptRepository;
import com.afab.user.User;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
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
 * AFAB Pulse v2: Deterministic financial anomaly, leak, burn-rate, data-quality detector,
 * persistent insight feed with non-resurrecting dismiss/snooze & feedback loop, and weekly briefing.
 */
@Service
public class AiPulseService {

    public static final String ANALYSIS_VERSION = "pulse-v2.0";
    private static final Set<String> ALLOWED_FEEDBACK_TYPES = Set.of(
            "USEFUL", "NOT_RELEVANT", "WRONG_CATEGORY", "ALREADY_KNOWN"
    );
    private static final Set<String> ALLOWED_MUTABLE_STATUSES = Set.of(
            "ACTIVE", "ACKNOWLEDGED", "DISMISSED", "SNOOZED"
    );

    private final CurrentBusinessService currentBusinessService;
    private final TransactionRepository transactionRepository;
    private final BudgetService budgetService;
    private final InvoiceRepository invoiceRepository;
    private final ReceiptRepository receiptRepository;
    private final AiInsightRepository insightRepository;
    private final AiInsightFeedbackRepository feedbackRepository;
    private final BusinessMemoryRepository memoryRepository;
    private final ObjectMapper objectMapper;
    private final NotificationService notificationService;
    private final BusinessMemberRepository businessMemberRepository;
    private final AiPulseNarrativeService narrativeService;

    public AiPulseService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            BudgetService budgetService,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository
    ) {
        this(
                currentBusinessService,
                transactionRepository,
                budgetService,
                invoiceRepository,
                receiptRepository,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );
    }

    public AiPulseService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            BudgetService budgetService,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            AiInsightRepository insightRepository,
            AiInsightFeedbackRepository feedbackRepository,
            BusinessMemoryRepository memoryRepository,
            ObjectMapper objectMapper
    ) {
        this(
                currentBusinessService,
                transactionRepository,
                budgetService,
                invoiceRepository,
                receiptRepository,
                insightRepository,
                feedbackRepository,
                memoryRepository,
                objectMapper,
                null,
                null,
                null
        );
    }

    public AiPulseService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            BudgetService budgetService,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            AiInsightRepository insightRepository,
            AiInsightFeedbackRepository feedbackRepository,
            BusinessMemoryRepository memoryRepository,
            ObjectMapper objectMapper,
            NotificationService notificationService,
            BusinessMemberRepository businessMemberRepository
    ) {
        this(
                currentBusinessService,
                transactionRepository,
                budgetService,
                invoiceRepository,
                receiptRepository,
                insightRepository,
                feedbackRepository,
                memoryRepository,
                objectMapper,
                notificationService,
                businessMemberRepository,
                null
        );
    }

    @Autowired
    public AiPulseService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            BudgetService budgetService,
            InvoiceRepository invoiceRepository,
            ReceiptRepository receiptRepository,
            @Autowired(required = false) AiInsightRepository insightRepository,
            @Autowired(required = false) AiInsightFeedbackRepository feedbackRepository,
            @Autowired(required = false) BusinessMemoryRepository memoryRepository,
            @Autowired(required = false) ObjectMapper objectMapper,
            @Autowired(required = false) NotificationService notificationService,
            @Autowired(required = false) BusinessMemberRepository businessMemberRepository,
            @Autowired(required = false) AiPulseNarrativeService narrativeService
    ) {
        this.currentBusinessService = currentBusinessService;
        this.transactionRepository = transactionRepository;
        this.budgetService = budgetService;
        this.invoiceRepository = invoiceRepository;
        this.receiptRepository = receiptRepository;
        this.insightRepository = insightRepository;
        this.feedbackRepository = feedbackRepository;
        this.memoryRepository = memoryRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper().findAndRegisterModules();
        this.notificationService = notificationService;
        this.businessMemberRepository = businessMemberRepository;
        this.narrativeService = narrativeService;
    }

    @Transactional
    public AiPulseDTO getPulse(String userEmail) {
        return getPulse(userEmail, "en");
    }

    @Transactional
    public AiPulseDTO getPulse(String userEmail, String lang) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return buildPulseForBusiness(business, lang);
    }

    @Transactional
    public AiPulseDTO buildPulseForBusiness(Business business) {
        return buildPulseForBusiness(business, "en");
    }

    @Transactional
    public AiPulseDTO buildPulseForBusiness(Business business, String lang) {
        boolean isAr = AiPulseLocalizer.isArabic(lang);
        LocalDate today = LocalDate.now();
        YearMonth ym = YearMonth.from(today);
        LocalDate monthStart = ym.atDay(1);
        LocalDate monthEnd = ym.atEndOfMonth();
        String currency = resolveCurrency(business);

        BigDecimal monthRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                business.getId(), "INCOME", monthStart, monthEnd));
        BigDecimal monthExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                business.getId(), "EXPENSE", monthStart, monthEnd));
        BigDecimal monthNet = monthRev.subtract(monthExp);

        ScanOutcome scan = scanCandidates(business, today);
        List<AiInsight> synced = persistAndSync(business, scan.candidates(), lang);

        List<PulseAlert> activeAlerts = synced.stream()
                .filter(ins -> "ACTIVE".equals(ins.getStatus()) || "ACKNOWLEDGED".equals(ins.getStatus()))
                .sorted(Comparator
                        .comparingInt((AiInsight a) -> severityRank(a.getSeverity()))
                        .thenComparing(AiInsight::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(8)
                .map(ins -> AiPulseLocalizer.toPulseAlert(
                        ins,
                        readCalculation(ins.getCalculationJson()),
                        readEvidence(ins.getEvidenceJson()),
                        isAr
                ))
                .toList();

        int highCount = (int) activeAlerts.stream().filter(a -> "HIGH".equals(a.severity())).count();
        int medCount = (int) activeAlerts.stream().filter(a -> "MEDIUM".equals(a.severity())).count();
        int infoCount = (int) activeAlerts.stream().filter(a -> "INFO".equals(a.severity())).count();

        return new AiPulseDTO(
                currency,
                Instant.now(),
                highCount,
                medCount,
                infoCount,
                monthRev.setScale(2, RoundingMode.HALF_UP),
                monthExp.setScale(2, RoundingMode.HALF_UP),
                monthNet.setScale(2, RoundingMode.HALF_UP),
                scan.overdueTotal().setScale(2, RoundingMode.HALF_UP),
                scan.overdueCount(),
                scan.missingReceiptCount(),
                activeAlerts
        );
    }

    @Transactional
    public List<AiInsightDTO> listInsights(String userEmail, String statusFilter) {
        return listInsights(userEmail, statusFilter, "en");
    }

    @Transactional
    public List<AiInsightDTO> listInsights(String userEmail, String statusFilter, String lang) {
        boolean isAr = AiPulseLocalizer.isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        String normalized = normalizeFilterStatus(statusFilter);
        List<AiInsight> rows;
        if ("ALL".equals(normalized) || "ACTIVE".equals(normalized) || "VISIBLE".equals(normalized)) {
            rows = persistAndSync(business, scanCandidates(business, LocalDate.now()).candidates(), lang);
        } else if (insightRepository != null) {
            rows = safeList(insightRepository.findByBusinessIdAndStatusOrderByUpdatedAtDesc(business.getId(), normalized));
        } else {
            rows = List.of();
        }

        List<BusinessMemory> approvedMemories = narrativeService != null
                ? narrativeService.loadApprovedMemories(business.getId())
                : List.of();

        return rows.stream()
                .filter(ins -> switch (normalized) {
                    case "ALL" -> true;
                    case "ACTIVE" -> "ACTIVE".equals(ins.getStatus()) || "ACKNOWLEDGED".equals(ins.getStatus());
                    default -> normalized.equals(ins.getStatus());
                })
                .sorted(Comparator
                        .comparingInt((AiInsight a) -> severityRank(a.getSeverity()))
                        .thenComparing(AiInsight::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(ins -> toDTO(business.getId(), ins, isAr, approvedMemories))
                .toList();
    }

    @Transactional
    public List<AiInsightDTO> refreshInsights(String userEmail) {
        return refreshInsights(userEmail, "en");
    }

    @Transactional
    public List<AiInsightDTO> refreshInsights(String userEmail, String lang) {
        boolean isAr = AiPulseLocalizer.isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        List<AiInsight> rows = persistAndSync(business, scanCandidates(business, LocalDate.now()).candidates(), lang);
        List<BusinessMemory> approvedMemories = narrativeService != null
                ? narrativeService.loadApprovedMemories(business.getId())
                : List.of();
        return rows.stream()
                .filter(ins -> "ACTIVE".equals(ins.getStatus()) || "ACKNOWLEDGED".equals(ins.getStatus()))
                .sorted(Comparator
                        .comparingInt((AiInsight a) -> severityRank(a.getSeverity()))
                        .thenComparing(AiInsight::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(ins -> toDTO(business.getId(), ins, isAr, approvedMemories))
                .toList();
    }

    @Transactional
    public AiInsightDTO submitInsightFeedback(String userEmail, UUID insightId, AiInsightFeedbackRequest request) {
        return submitInsightFeedback(userEmail, insightId, request, "en");
    }

    @Transactional
    public AiInsightDTO submitInsightFeedback(
            String userEmail,
            UUID insightId,
            AiInsightFeedbackRequest request,
            String lang
    ) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);

        if (insightRepository == null) {
            throw new IllegalStateException("Insight repository unavailable");
        }
        AiInsight insight = insightRepository.findByIdAndBusinessId(insightId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Insight not found: " + insightId));

        String fbType = request.getFeedbackType().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_FEEDBACK_TYPES.contains(fbType)) {
            throw new IllegalArgumentException("Unsupported feedbackType: " + request.getFeedbackType());
        }

        if (feedbackRepository != null) {
            AiInsightFeedback fb = new AiInsightFeedback();
            fb.setBusiness(business);
            fb.setInsight(insight);
            fb.setUser(user);
            fb.setFeedbackType(fbType);
            fb.setNote(request.getNote() != null ? request.getNote().trim() : null);
            feedbackRepository.save(fb);
        }

        if (Boolean.TRUE.equals(request.getDismiss())
                || "NOT_RELEVANT".equals(fbType)
                || "ALREADY_KNOWN".equals(fbType)) {
            insight.setStatus("DISMISSED");
            insight.setSnoozedUntil(null);
        } else if (request.getSnoozeDays() != null && request.getSnoozeDays() > 0) {
            int days = Math.min(90, request.getSnoozeDays());
            insight.setStatus("SNOOZED");
            insight.setSnoozedUntil(Instant.now().plus(days, ChronoUnit.DAYS));
        } else if ("USEFUL".equals(fbType)) {
            insight.setStatus("ACKNOWLEDGED");
            insight.setSnoozedUntil(null);
        }

        AiInsight saved = insightRepository.save(insight);
        if (saved == null) saved = insight;

        if (Boolean.TRUE.equals(request.getSaveToMemory()) && memoryRepository != null) {
            String note = request.getNote() != null && !request.getNote().isBlank()
                    ? request.getNote().trim()
                    : insight.getTitle() + " (" + fbType + ")";
            String title = ("Pulse context: " + insight.getTitle());
            if (title.length() > 160) {
                title = title.substring(0, 157) + "...";
            }
            String content = note + " — Source insight [" + insight.getKind() + "]: " + insight.getSummary();
            String hash = AiVectorRepository.sha256Hex(title + "\n" + content);
            boolean exists = safeList(memoryRepository.findAllVisibleByBusinessId(business.getId())).stream()
                    .anyMatch(m -> hash.equals(m.getContentHash()));
            if (!exists) {
                BusinessMemory mem = new BusinessMemory();
                mem.setBusiness(business);
                mem.setMemoryType("TRANSACTION_CONTEXT");
                mem.setTitle(title);
                mem.setContent(content);
                mem.setContentHash(hash);
                mem.setSourceType("PULSE_FEEDBACK");
                mem.setSourceId(saved.getId());
                mem.setStatus("PROPOSED");
                mem.setVisibility("BUSINESS");
                mem.setCreatedBy(user.getId());
                memoryRepository.save(mem);
            }
        }

        return toDTO(business.getId(), saved, AiPulseLocalizer.isArabic(lang));
    }

    @Transactional
    public AiInsightDTO updateInsightStatus(String userEmail, UUID insightId, AiInsightStatusRequest request) {
        return updateInsightStatus(userEmail, insightId, request, "en");
    }

    @Transactional
    public AiInsightDTO updateInsightStatus(
            String userEmail,
            UUID insightId,
            AiInsightStatusRequest request,
            String lang
    ) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);

        if (insightRepository == null) {
            throw new IllegalStateException("Insight repository unavailable");
        }
        AiInsight insight = insightRepository.findByIdAndBusinessId(insightId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Insight not found: " + insightId));

        String nextStatus = request.getStatus().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_MUTABLE_STATUSES.contains(nextStatus)) {
            throw new IllegalArgumentException("Unsupported status: " + request.getStatus());
        }

        insight.setStatus(nextStatus);
        if ("SNOOZED".equals(nextStatus)) {
            int days = (request.getSnoozeDays() != null && request.getSnoozeDays() > 0)
                    ? Math.min(90, request.getSnoozeDays())
                    : 7;
            insight.setSnoozedUntil(Instant.now().plus(days, ChronoUnit.DAYS));
        } else {
            insight.setSnoozedUntil(null);
        }

        AiInsight saved = insightRepository.save(insight);
        return toDTO(business.getId(), saved != null ? saved : insight, AiPulseLocalizer.isArabic(lang));
    }

    @Transactional(readOnly = true)
    public AiWeeklyBriefingDTO getWeeklyBriefing(String userEmail) {
        return getWeeklyBriefing(userEmail, "en", false);
    }

    @Transactional(readOnly = true)
    public AiWeeklyBriefingDTO getWeeklyBriefing(String userEmail, String lang) {
        return getWeeklyBriefing(userEmail, lang, false);
    }

    @Transactional(readOnly = true)
    public AiWeeklyBriefingDTO getWeeklyBriefing(String userEmail, String lang, boolean forceAiRefresh) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return buildWeeklyBriefingForBusiness(business, lang, forceAiRefresh);
    }

    public AiWeeklyBriefingDTO buildWeeklyBriefingForBusiness(Business business) {
        return buildWeeklyBriefingForBusiness(business, "en", false);
    }

    public AiWeeklyBriefingDTO buildWeeklyBriefingForBusiness(Business business, String lang) {
        return buildWeeklyBriefingForBusiness(business, lang, false);
    }

    public AiWeeklyBriefingDTO buildWeeklyBriefingForBusiness(Business business, String lang, boolean forceAiRefresh) {
        boolean isAr = AiPulseLocalizer.isArabic(lang);
        UUID bizId = business.getId();
        String currency = resolveCurrency(business);
        LocalDate today = LocalDate.now();
        LocalDate weekStart = today.minusDays(6);
        LocalDate prevStart = weekStart.minusDays(7);
        LocalDate prevEnd = weekStart.minusDays(1);

        BigDecimal weekRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", weekStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "INCOME", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal weekExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", weekStart, today)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevExp = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                bizId, "EXPENSE", prevStart, prevEnd)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal weekNet = weekRev.subtract(weekExp).setScale(2, RoundingMode.HALF_UP);
        BigDecimal prevNet = prevRev.subtract(prevExp).setScale(2, RoundingMode.HALF_UP);

        BigDecimal revDeltaPct = pctDelta(weekRev, prevRev);
        BigDecimal expDeltaPct = pctDelta(weekExp, prevExp);

        long txCount = transactionRepository.countCompletedByBusinessAndTypeAndDateRange(bizId, "INCOME", weekStart, today)
                + transactionRepository.countCompletedByBusinessAndTypeAndDateRange(bizId, "EXPENSE", weekStart, today);

        List<Object[]> weekCats = transactionRepository.findCategoryBreakdownByType(bizId, "EXPENSE", weekStart, today);
        String topCat = null;
        BigDecimal topCatAmt = BigDecimal.ZERO;
        if (weekCats != null && !weekCats.isEmpty()) {
            topCat = String.valueOf(weekCats.get(0)[0]);
            topCatAmt = (weekCats.get(0)[2] instanceof BigDecimal bd ? bd : BigDecimal.ZERO)
                    .setScale(2, RoundingMode.HALF_UP);
        }

        List<Invoice> allInvoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        int overdueCount = 0;
        BigDecimal overdueTotal = BigDecimal.ZERO;
        for (Invoice inv : allInvoices) {
            if (inv.computeEffectiveStatus(today) == InvoiceStatus.OVERDUE) {
                overdueCount++;
                overdueTotal = overdueTotal.add(safe(inv.getOutstandingBalance()));
            }
        }
        overdueTotal = overdueTotal.setScale(2, RoundingMode.HALF_UP);

        List<CandidateInsight> candidates = scanCandidates(business, today).candidates();
        int highAlerts = (int) candidates.stream().filter(c -> "HIGH".equals(c.severity())).count();
        int medAlerts = (int) candidates.stream().filter(c -> "MEDIUM".equals(c.severity())).count();

        List<BriefingHighlight> highlights = new ArrayList<>();
        if (revDeltaPct != null) {
            highlights.add(AiPulseLocalizer.revenueDeltaHighlight(revDeltaPct, weekRev, prevRev, currency, isAr));
        }
        if (topCat != null && topCatAmt.compareTo(BigDecimal.ZERO) > 0) {
            highlights.add(AiPulseLocalizer.topSpendHighlight(topCat, topCatAmt, currency, isAr));
        }
        if (overdueCount > 0) {
            highlights.add(AiPulseLocalizer.overdueHighlight(overdueCount, overdueTotal, currency, isAr));
        }
        for (CandidateInsight c : candidates) {
            if (highlights.size() >= 5) break;
            if ("OVERDUE_INVOICES".equals(c.kind())) continue;
            AiInsight transientIns = toTransientEntity(business, c);
            AiPulseLocalizer.LocalizedText txt = AiPulseLocalizer.formatInsight(transientIns, c.calculation(), c.evidence(), isAr);
            highlights.add(new BriefingHighlight(
                    c.kind(),
                    c.severity(),
                    txt.title(),
                    txt.summary(),
                    txt.copilotPrompt()
            ));
        }

        String displayTopCat = (isAr && topCat != null) ? AiPulseLocalizer.categoryDisplayAr(topCat) : topCat;
        String coverageNote = AiPulseLocalizer.formatCoverageNote(weekStart, today, isAr);
        List<BusinessMemory> approvedMemories = narrativeService != null
                ? narrativeService.loadApprovedMemories(bizId)
                : List.of();
        AiPulseNarrativeService.NarrativeResult narrative = narrativeService != null
                ? narrativeService.resolveWeeklyNarrative(
                        bizId,
                        business.getName(),
                        currency,
                        weekStart,
                        today,
                        weekRev,
                        prevRev,
                        weekExp,
                        prevExp,
                        weekNet,
                        overdueCount,
                        overdueTotal,
                        displayTopCat,
                        highAlerts,
                        highlights,
                        approvedMemories,
                        isAr,
                        forceAiRefresh
                )
                : AiPulseNarrativeService.NarrativeResult.unavailable();

        return new AiWeeklyBriefingDTO(
                currency,
                weekStart,
                today,
                prevStart,
                prevEnd,
                weekRev,
                prevRev,
                revDeltaPct,
                weekExp,
                prevExp,
                expDeltaPct,
                weekNet,
                prevNet,
                txCount,
                overdueCount,
                overdueTotal,
                highAlerts,
                medAlerts,
                displayTopCat,
                topCatAmt,
                coverageNote,
                Instant.now(),
                highlights,
                narrative.text(),
                narrative.model(),
                narrative.status()
        );
    }

    // -------------------------------------------------------------------------
    // Deterministic 9-Signal Scanner
    // -------------------------------------------------------------------------

    ScanOutcome scanCandidates(Business business, LocalDate today) {
        UUID bizId = business.getId();
        String currency = resolveCurrency(business);
        YearMonth ym = YearMonth.from(today);
        LocalDate monthStart = ym.atDay(1);

        List<CandidateInsight> out = new ArrayList<>();

        // 1. Category Spending Spikes (>30% above 3-month trailing average)
        LocalDate trailStart = ym.minusMonths(3).atDay(1);
        LocalDate trailEnd = ym.minusMonths(1).atEndOfMonth();
        List<Object[]> currentCats = transactionRepository.findCategoryBreakdownByType(bizId, "EXPENSE", monthStart, today);
        List<Object[]> trailingCats = transactionRepository.findCategoryBreakdownByType(bizId, "EXPENSE", trailStart, trailEnd);
        Map<String, BigDecimal> trailingAvgByCat = new HashMap<>();
        if (trailingCats != null) {
            for (Object[] row : trailingCats) {
                String cat = String.valueOf(row[0]);
                BigDecimal sum3m = row[2] instanceof BigDecimal bd ? bd : BigDecimal.ZERO;
                trailingAvgByCat.put(cat, sum3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP));
            }
        }
        List<Transaction> recentExpenses = safeList(transactionRepository.searchTransactionsWithCategory(
                bizId, "EXPENSE", today.minusDays(30), today, null, PageRequest.of(0, 80)
        ));
        if (currentCats != null) {
            for (Object[] row : currentCats) {
                String cat = String.valueOf(row[0]);
                BigDecimal currAmt = row[2] instanceof BigDecimal bd ? bd : BigDecimal.ZERO;
                BigDecimal avgAmt = trailingAvgByCat.getOrDefault(cat, BigDecimal.ZERO);
                if (avgAmt.compareTo(new BigDecimal("25")) >= 0 && currAmt.compareTo(avgAmt) > 0) {
                    BigDecimal deltaAmt = currAmt.subtract(avgAmt);
                    BigDecimal pctUp = deltaAmt
                            .divide(avgAmt, 4, RoundingMode.HALF_UP)
                            .multiply(BigDecimal.valueOf(100))
                            .setScale(0, RoundingMode.HALF_UP);
                    if (pctUp.compareTo(new BigDecimal("30")) >= 0 && deltaAmt.compareTo(new BigDecimal("30")) >= 0) {
                        String sev = pctUp.compareTo(new BigDecimal("60")) >= 0 ? "HIGH" : "MEDIUM";
                        List<AiEvidenceItem> ev = recentExpenses.stream()
                                .filter(t -> t.getTransactionDate() != null && !t.getTransactionDate().isBefore(monthStart))
                                .filter(t -> cat.equalsIgnoreCase(categoryLabel(t)))
                                .sorted(Comparator.comparing((Transaction t) -> safe(t.getAmount())).reversed())
                                .limit(4)
                                .map(t -> toTxEvidence(t, currency, "/dashboard/expenses"))
                                .toList();
                        if (!ev.isEmpty()) {
                            Map<String, Object> calc = new LinkedHashMap<>();
                            calc.put("currentSpend", currAmt.setScale(2, RoundingMode.HALF_UP));
                            calc.put("threeMonthAverage", avgAmt);
                            calc.put("deltaPercent", pctUp);
                            calc.put("category", cat);
                            out.add(new CandidateInsight(
                                    "spike-" + slug(cat),
                                    "SPENDING_SPIKE",
                                    sev,
                                    cat + " spend up " + pctUp.toPlainString() + "% vs 3-mo avg",
                                    "Spent " + currAmt.setScale(2, RoundingMode.HALF_UP) + " " + currency
                                            + " this month vs " + avgAmt + " " + currency + " 3-month average.",
                                    monthStart,
                                    today,
                                    true,
                                    currAmt.setScale(2, RoundingMode.HALF_UP),
                                    currency,
                                    "current_vs_3m_average",
                                    calc,
                                    ev,
                                    ev.size() >= 2 ? "HIGH" : "MEDIUM",
                                    "PARTIAL_PERIOD",
                                    "Inspect top " + cat + " transactions for one-off or recurring increases.",
                                    "Analyze Spike",
                                    "Analyze why my " + cat + " spending jumped " + pctUp.toPlainString() + "% this month compared to the last 3 months.",
                                    "/dashboard/expenses"
                            ));
                        }
                    }
                }
            }
        }

        // 2. Fair Same-Elapsed-Days Revenue Slowdown
        int elapsedDays = today.getDayOfMonth();
        if (elapsedDays >= 5) {
            YearMonth prevYm = ym.minusMonths(1);
            LocalDate prevMonthStart = prevYm.atDay(1);
            LocalDate prevComparableEnd = prevYm.atDay(Math.min(elapsedDays, prevYm.lengthOfMonth()));
            BigDecimal mtdRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "INCOME", monthStart, today));
            BigDecimal prevComparableRev = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "INCOME", prevMonthStart, prevComparableEnd));
            if (prevComparableRev.compareTo(new BigDecimal("100")) >= 0 && mtdRev.compareTo(prevComparableRev) < 0) {
                BigDecimal dropPct = prevComparableRev.subtract(mtdRev)
                        .divide(prevComparableRev, 4, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(100))
                        .setScale(1, RoundingMode.HALF_UP);
                if (dropPct.compareTo(new BigDecimal("15")) >= 0) {
                    List<Transaction> recentIncome = safeList(transactionRepository.searchTransactionsWithCategory(
                            bizId, "INCOME", monthStart, today, null, PageRequest.of(0, 5)
                    ));
                    List<AiEvidenceItem> ev = new ArrayList<>();
                    for (Transaction t : recentIncome) {
                        ev.add(toTxEvidence(t, currency, "/dashboard/revenue"));
                    }
                    if (ev.isEmpty()) {
                        ev.add(new AiEvidenceItem(
                                "REPORT",
                                "rev-mtd-" + ym,
                                "MTD Revenue vs Prior Month (" + elapsedDays + "d)",
                                mtdRev.setScale(2, RoundingMode.HALF_UP) + " vs " + prevComparableRev.setScale(2, RoundingMode.HALF_UP),
                                mtdRev.setScale(2, RoundingMode.HALF_UP),
                                currency,
                                today.toString(),
                                "/dashboard/revenue"
                        ));
                    }
                    Map<String, Object> calc = new LinkedHashMap<>();
                    calc.put("mtdRevenue", mtdRev.setScale(2, RoundingMode.HALF_UP));
                    calc.put("priorMonthSameDaysRevenue", prevComparableRev.setScale(2, RoundingMode.HALF_UP));
                    calc.put("elapsedDays", elapsedDays);
                    calc.put("dropPercent", dropPct);
                    out.add(new CandidateInsight(
                            "revenue-slowdown-" + ym,
                            "REVENUE_SLOWDOWN",
                            dropPct.compareTo(new BigDecimal("35")) >= 0 ? "HIGH" : "MEDIUM",
                            "Revenue down " + dropPct.toPlainString() + "% over first " + elapsedDays + " days",
                            "Collected " + mtdRev.setScale(2, RoundingMode.HALF_UP) + " " + currency
                                    + " in days 1-" + elapsedDays + " vs " + prevComparableRev.setScale(2, RoundingMode.HALF_UP)
                                    + " " + currency + " during the same completed days last month.",
                            monthStart,
                            today,
                            true,
                            mtdRev.setScale(2, RoundingMode.HALF_UP),
                            currency,
                            "same_elapsed_days_mom",
                            calc,
                            ev,
                            "MEDIUM",
                            "PARTIAL_PERIOD",
                            "Review pending invoices and recent customer receipts.",
                            "Review Revenue",
                            "Compare my month-to-date revenue over the first " + elapsedDays + " days against last month.",
                            "/dashboard/revenue"
                    ));
                }
            }
        }

        // Load 180-day expense baseline for Unusual Transaction + Category Inconsistency
        List<Transaction> baselineExpenses = safeList(transactionRepository.searchTransactionsWithCategory(
                bizId, "EXPENSE", today.minusDays(180), today, null, PageRequest.of(0, 200)
        ));
        Map<String, List<BigDecimal>> amountsByCat = new HashMap<>();
        Map<String, Map<String, Integer>> catCountsByDesc = new HashMap<>();
        Map<String, UUID> catIdByName = new HashMap<>();

        for (Transaction tx : baselineExpenses) {
            if (!"COMPLETED".equalsIgnoreCase(tx.getStatus()) || tx.getAmount() == null) continue;
            if (tx.getTransactionDate() != null && tx.getTransactionDate().isBefore(today.minusDays(30))) {
                String catName = categoryLabel(tx);
                amountsByCat.computeIfAbsent(catName, k -> new ArrayList<>()).add(tx.getAmount());
                if (tx.getCategory() != null) {
                    catIdByName.put(catName, tx.getCategory().getId());
                    String descKey = normalizeDesc(tx.getDescription());
                    if (!descKey.isEmpty()) {
                        catCountsByDesc.computeIfAbsent(descKey, k -> new HashMap<>())
                                .merge(catName, 1, Integer::sum);
                    }
                }
            }
        }

        // 3. Unusual Transaction (amount >= 2.5x category median & >= 100 above median, >= 5 samples)
        int unusualCount = 0;
        for (Transaction tx : recentExpenses) {
            if (unusualCount >= 2) break;
            if (!"COMPLETED".equalsIgnoreCase(tx.getStatus()) || tx.getAmount() == null || tx.getId() == null) continue;
            String catName = categoryLabel(tx);
            List<BigDecimal> hist = amountsByCat.get(catName);
            if (hist == null || hist.size() < 5) continue;
            BigDecimal med = median(hist);
            if (med.compareTo(BigDecimal.ZERO) <= 0) continue;
            BigDecimal threshold = med.multiply(new BigDecimal("2.5"));
            if (tx.getAmount().compareTo(threshold) >= 0 && tx.getAmount().subtract(med).compareTo(new BigDecimal("100")) >= 0) {
                unusualCount++;
                Map<String, Object> calc = new LinkedHashMap<>();
                calc.put("transactionAmount", tx.getAmount().setScale(2, RoundingMode.HALF_UP));
                calc.put("categoryMedian", med.setScale(2, RoundingMode.HALF_UP));
                calc.put("sampleSize", hist.size());
                calc.put("transactionDescription", tx.getDescription());
                calc.put("category", catName);
                out.add(new CandidateInsight(
                        "unusual-tx-" + tx.getId().toString().substring(0, 8),
                        "UNUSUAL_TRANSACTION",
                        "MEDIUM",
                        "Unusual amount needs review: " + tx.getDescription(),
                        "Recorded " + tx.getAmount().setScale(2, RoundingMode.HALF_UP) + " " + currency
                                + " in " + catName + " (historical median is " + med.setScale(2, RoundingMode.HALF_UP)
                                + " " + currency + " across " + hist.size() + " entries). Review if this was a one-off purchase.",
                        tx.getTransactionDate(),
                        tx.getTransactionDate(),
                        false,
                        tx.getAmount().setScale(2, RoundingMode.HALF_UP),
                        currency,
                        "category_median_outlier",
                        calc,
                        List.of(toTxEvidence(tx, currency, "/dashboard/transactions")),
                        "HIGH",
                        "FULL_LEDGER",
                        "Confirm whether this was an exceptional expense or needs a Business Memory note.",
                        "Inspect Entry",
                        "Inspect the unusual expense '" + tx.getDescription() + "' of " + tx.getAmount().setScale(2, RoundingMode.HALF_UP) + " " + currency + " and ask if I should remember it as a one-off.",
                        "/dashboard/transactions"
                ));
            }
        }

        // 4. Potential Duplicate Expenses within 3 days
        Set<String> flaggedDupKeys = new HashSet<>();
        for (int i = 0; i < recentExpenses.size(); i++) {
            Transaction a = recentExpenses.get(i);
            if (a.getAmount() == null || a.getTransactionDate() == null || a.getDescription() == null) continue;
            for (int j = i + 1; j < recentExpenses.size(); j++) {
                Transaction b = recentExpenses.get(j);
                if (b.getAmount() == null || b.getTransactionDate() == null || b.getDescription() == null) continue;
                if (a.getAmount().compareTo(b.getAmount()) == 0
                        && Math.abs(ChronoUnit.DAYS.between(a.getTransactionDate(), b.getTransactionDate())) <= 3
                        && a.getDescription().trim().equalsIgnoreCase(b.getDescription().trim())) {
                    String dupKey = a.getDescription().trim().toLowerCase(Locale.ROOT) + "::" + a.getAmount().stripTrailingZeros().toPlainString();
                    if (flaggedDupKeys.add(dupKey)) {
                        Map<String, Object> calc = new LinkedHashMap<>();
                        calc.put("amount", a.getAmount().setScale(2, RoundingMode.HALF_UP));
                        calc.put("daysApart", Math.abs(ChronoUnit.DAYS.between(a.getTransactionDate(), b.getTransactionDate())));
                        calc.put("description", a.getDescription());
                        out.add(new CandidateInsight(
                                "dup-" + slug(a.getDescription()) + "-" + a.getAmount().stripTrailingZeros().toPlainString(),
                                "DUPLICATE_EXPENSE",
                                "MEDIUM",
                                "Possible duplicate (needs review): " + a.getDescription(),
                                "Two " + a.getAmount().setScale(2, RoundingMode.HALF_UP) + " " + currency + " charges within 3 days ("
                                        + b.getTransactionDate() + " & " + a.getTransactionDate() + "). Nothing has been deleted.",
                                b.getTransactionDate().isBefore(a.getTransactionDate()) ? b.getTransactionDate() : a.getTransactionDate(),
                                b.getTransactionDate().isAfter(a.getTransactionDate()) ? b.getTransactionDate() : a.getTransactionDate(),
                                false,
                                a.getAmount().setScale(2, RoundingMode.HALF_UP),
                                currency,
                                "exact_amount_desc_3d_window",
                                calc,
                                List.of(
                                        toTxEvidence(a, currency, "/dashboard/transactions"),
                                        toTxEvidence(b, currency, "/dashboard/transactions")
                                ),
                                "HIGH",
                                "FULL_LEDGER",
                                "Verify both receipts; remove one manually only if billed twice.",
                                "Check Duplicate",
                                "Search my recent transactions for '" + a.getDescription() + "' and check if there is a duplicate charge.",
                                "/dashboard/transactions"
                        ));
                    }
                }
            }
        }

        // 5. Category Inconsistency (merchant/description usually in another category >=75% across >=2 past entries)
        int mismatchCount = 0;
        for (Transaction tx : recentExpenses) {
            if (mismatchCount >= 2) break;
            if (tx.getCategory() == null || tx.getId() == null) continue;
            String descKey = normalizeDesc(tx.getDescription());
            Map<String, Integer> histCats = catCountsByDesc.get(descKey);
            if (histCats == null || histCats.isEmpty()) continue;
            int totalPast = histCats.values().stream().mapToInt(Integer::intValue).sum();
            if (totalPast < 2) continue;
            Map.Entry<String, Integer> top = histCats.entrySet().stream()
                    .max(Map.Entry.comparingByValue()).orElse(null);
            if (top == null) continue;
            String expectedCat = top.getKey();
            String currentCat = tx.getCategory().getName();
            if (!expectedCat.equalsIgnoreCase(currentCat) && top.getValue() * 4 >= totalPast * 3) {
                mismatchCount++;
                Map<String, Object> calc = new LinkedHashMap<>();
                calc.put("currentCategory", currentCat);
                calc.put("historicalCategory", expectedCat);
                calc.put("historicalCount", top.getValue());
                calc.put("totalMatches", totalPast);
                calc.put("description", tx.getDescription());
                out.add(new CandidateInsight(
                        "cat-mismatch-" + tx.getId().toString().substring(0, 8),
                        "CATEGORY_INCONSISTENCY",
                        "MEDIUM",
                        "Category check needed: " + tx.getDescription(),
                        "Marked as '" + currentCat + "', whereas " + top.getValue() + " of " + totalPast
                                + " previous entries were categorized under '" + expectedCat + "'.",
                        tx.getTransactionDate(),
                        tx.getTransactionDate(),
                        false,
                        safe(tx.getAmount()).setScale(2, RoundingMode.HALF_UP),
                        currency,
                        "historical_merchant_category_mode",
                        calc,
                        List.of(toTxEvidence(tx, currency, "/dashboard/transactions")),
                        "MEDIUM",
                        "FULL_LEDGER",
                        "Review the transaction category or confirm this exception.",
                        "Review Category",
                        "Why is '" + tx.getDescription() + "' categorized under '" + currentCat + "' instead of '" + expectedCat + "'?",
                        "/dashboard/transactions"
                ));
            }
        }

        // 6. Expenses Missing Receipts (last 60 days)
        int missingReceiptCount = 0;
        BigDecimal missingReceiptTotal = BigDecimal.ZERO;
        List<AiEvidenceItem> missingReceiptEvidence = new ArrayList<>();
        List<Transaction> scanReceipts = safeList(transactionRepository.searchTransactionsWithCategory(
                bizId, "EXPENSE", today.minusDays(60), today, null, PageRequest.of(0, 50)
        ));
        for (Transaction tx : scanReceipts) {
            boolean hasReceipt = (tx.getReceiptUrl() != null && !tx.getReceiptUrl().isBlank())
                    || !receiptRepository.findActiveByBusinessIdAndTransactionId(bizId, tx.getId()).isEmpty();
            if (!hasReceipt) {
                missingReceiptCount++;
                missingReceiptTotal = missingReceiptTotal.add(safe(tx.getAmount()));
                if (missingReceiptEvidence.size() < 5) {
                    missingReceiptEvidence.add(toTxEvidence(tx, currency, "/dashboard/transactions"));
                }
            }
        }
        if (missingReceiptCount > 0) {
            Map<String, Object> calc = new LinkedHashMap<>();
            calc.put("missingReceiptCount", missingReceiptCount);
            calc.put("missingReceiptTotal", missingReceiptTotal.setScale(2, RoundingMode.HALF_UP));
            calc.put("windowDays", 60);
            out.add(new CandidateInsight(
                    "missing-receipts",
                    "MISSING_RECEIPTS",
                    missingReceiptCount >= 5 ? "MEDIUM" : "INFO",
                    missingReceiptCount + " expense(s) missing receipts",
                    "Totaling " + missingReceiptTotal.setScale(2, RoundingMode.HALF_UP) + " " + currency
                            + " over the last 60 days without attached proof.",
                    today.minusDays(60),
                    today,
                    false,
                    missingReceiptTotal.setScale(2, RoundingMode.HALF_UP),
                    currency,
                    "missing_receipt_count_60d",
                    calc,
                    missingReceiptEvidence,
                    "HIGH",
                    "FULL_LEDGER",
                    "Upload receipt photos in Transactions or drag them directly into Copilot.",
                    "Review Missing",
                    "Show me all expenses missing receipts in the last 60 days.",
                    "/dashboard/transactions"
            ));
        }

        // 7. Data-Quality Drift (uncategorized completed root transactions in last 90 days)
        List<Transaction> scanQuality = safeList(transactionRepository.searchTransactionsWithCategory(
                bizId, null, today.minusDays(90), today, null, PageRequest.of(0, 120)
        ));
        int uncatCount = 0;
        List<AiEvidenceItem> uncatEvidence = new ArrayList<>();
        for (Transaction tx : scanQuality) {
            if (tx.getCategory() == null && "COMPLETED".equalsIgnoreCase(tx.getStatus())) {
                uncatCount++;
                if (uncatEvidence.size() < 5) {
                    uncatEvidence.add(toTxEvidence(tx, currency, "/dashboard/transactions"));
                }
            }
        }
        int totalScanned = Math.max(1, scanQuality.size());
        int uncatPct = (uncatCount * 100) / totalScanned;
        if (uncatCount >= 3 || (scanQuality.size() >= 6 && uncatPct >= 15)) {
            Map<String, Object> calc = new LinkedHashMap<>();
            calc.put("uncategorizedCount", uncatCount);
            calc.put("scannedCount", scanQuality.size());
            calc.put("uncategorizedPercent", uncatPct);
            out.add(new CandidateInsight(
                    "data-quality-uncategorized",
                    "DATA_QUALITY_DRIFT",
                    uncatPct >= 25 ? "MEDIUM" : "INFO",
                    uncatCount + " transaction(s) have no category",
                    uncatPct + "% of recent entries lack a category, which makes spend breakdowns and budget alerts incomplete.",
                    today.minusDays(90),
                    today,
                    false,
                    BigDecimal.valueOf(uncatCount),
                    currency,
                    "uncategorized_ratio_90d",
                    calc,
                    uncatEvidence,
                    "HIGH",
                    "PARTIAL_CATEGORIES",
                    "Assign categories so Pulse and Copilot insights stay accurate.",
                    "Fix Categories",
                    "List my uncategorized transactions from the last 90 days and suggest categories for each.",
                    "/dashboard/transactions"
            ));
        }

        // 8. Budget Burn-Rate Velocity
        BudgetSummaryDTO budgets = budgetService.buildSummaryForBusiness(business, today);
        if (budgets != null && budgets.budgets() != null) {
            for (BudgetDTO b : budgets.budgets()) {
                if (b.startDate() == null || b.endDate() == null || b.budgetAmount().compareTo(BigDecimal.ZERO) <= 0) {
                    continue;
                }
                List<AiEvidenceItem> ev = List.of(new AiEvidenceItem(
                        "BUDGET",
                        b.id() != null ? b.id().toString() : "budget",
                        b.name(),
                        b.actualSpending().setScale(2, RoundingMode.HALF_UP) + " / " + b.budgetAmount().setScale(2, RoundingMode.HALF_UP) + " " + currency,
                        b.actualSpending(),
                        currency,
                        b.endDate().toString(),
                        "/dashboard/expenses"
                ));
                if ("OVER_BUDGET".equalsIgnoreCase(b.alertLevel())) {
                    Map<String, Object> calc = new LinkedHashMap<>();
                    calc.put("actualSpending", b.actualSpending().setScale(2, RoundingMode.HALF_UP));
                    calc.put("budgetAmount", b.budgetAmount().setScale(2, RoundingMode.HALF_UP));
                    calc.put("percentageConsumed", b.percentageConsumed().setScale(1, RoundingMode.HALF_UP));
                    calc.put("budgetName", b.name());
                    out.add(new CandidateInsight(
                            "budget-over-" + b.id().toString().substring(0, 8),
                            "BUDGET_BURN",
                            "HIGH",
                            "Over budget: " + b.name(),
                            "Consumed " + b.percentageConsumed().setScale(1, RoundingMode.HALF_UP) + "% ("
                                    + b.actualSpending().setScale(2, RoundingMode.HALF_UP) + " / "
                                    + b.budgetAmount().setScale(2, RoundingMode.HALF_UP) + " " + currency + ").",
                            b.startDate(),
                            b.endDate(),
                            today.isBefore(b.endDate()),
                            b.overBudgetAmount(),
                            currency,
                            "budget_actual_vs_limit",
                            calc,
                            ev,
                            "HIGH",
                            "FULL_LEDGER",
                            "Review expenses under this budget category.",
                            "Inspect Budget",
                            "Inspect the '" + b.name() + "' budget overrun and list the transactions pushing it over limit.",
                            "/dashboard/expenses"
                    ));
                } else {
                    long totalDays = Math.max(1, ChronoUnit.DAYS.between(b.startDate(), b.endDate()) + 1);
                    long elapsedDaysBudget = Math.max(0, ChronoUnit.DAYS.between(b.startDate(), today) + 1);
                    if (elapsedDaysBudget >= 3 && elapsedDaysBudget < totalDays && b.actualSpending().compareTo(BigDecimal.ZERO) > 0) {
                        BigDecimal dailyBurn = b.actualSpending().divide(BigDecimal.valueOf(elapsedDaysBudget), 4, RoundingMode.HALF_UP);
                        BigDecimal projectedSpend = dailyBurn.multiply(BigDecimal.valueOf(totalDays));
                        if (projectedSpend.compareTo(b.budgetAmount()) > 0 && dailyBurn.compareTo(BigDecimal.ZERO) > 0) {
                            int projectedFullDay = b.budgetAmount().divide(dailyBurn, 0, RoundingMode.CEILING).intValue();
                            Map<String, Object> calc = new LinkedHashMap<>();
                            calc.put("dailyBurnRate", dailyBurn.setScale(2, RoundingMode.HALF_UP));
                            calc.put("projectedSpend", projectedSpend.setScale(2, RoundingMode.HALF_UP));
                            calc.put("projectedExhaustDay", Math.min((int) totalDays, projectedFullDay));
                            calc.put("budgetName", b.name());
                            out.add(new CandidateInsight(
                                    "budget-vel-" + b.id().toString().substring(0, 8),
                                    "BUDGET_BURN",
                                    "MEDIUM",
                                    "Fast burn rate on " + b.name(),
                                    "At current pace (" + dailyBurn.setScale(2, RoundingMode.HALF_UP) + " " + currency
                                            + "/day), this budget hits 100% by day " + Math.min((int) totalDays, projectedFullDay) + ".",
                                    b.startDate(),
                                    b.endDate(),
                                    true,
                                    projectedSpend.setScale(2, RoundingMode.HALF_UP),
                                    currency,
                                    "budget_daily_velocity",
                                    calc,
                                    ev,
                                    "MEDIUM",
                                    "PARTIAL_PERIOD",
                                    "Pace upcoming spend to stay within target.",
                                    "Analyze Pace",
                                    "Analyze the burn rate of my '" + b.name() + "' budget and show top transactions driving it.",
                                    "/dashboard/expenses"
                            ));
                        }
                    }
                }
            }
        }

        // 9. Overdue Invoice Aging
        List<Invoice> allInvoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        int overdueCount = 0;
        BigDecimal overdueTotal = BigDecimal.ZERO;
        Invoice topOverdue = null;
        long topOverdueDays = 0;
        List<AiEvidenceItem> overdueEvidence = new ArrayList<>();
        for (Invoice inv : allInvoices) {
            if (inv.computeEffectiveStatus(today) == InvoiceStatus.OVERDUE) {
                overdueCount++;
                BigDecimal outAmt = safe(inv.getOutstandingBalance());
                overdueTotal = overdueTotal.add(outAmt);
                long days = inv.getDueDate() != null ? Math.max(1, ChronoUnit.DAYS.between(inv.getDueDate(), today)) : 1;
                if (topOverdue == null || outAmt.compareTo(safe(topOverdue.getOutstandingBalance())) > 0) {
                    topOverdue = inv;
                    topOverdueDays = days;
                }
                if (overdueEvidence.size() < 5) {
                    String cust = inv.getCustomer() != null ? inv.getCustomer().getName() : "Customer";
                    overdueEvidence.add(new AiEvidenceItem(
                            "INVOICE",
                            inv.getId() != null ? inv.getId().toString() : inv.getInvoiceNumber(),
                            inv.getInvoiceNumber() + " (" + cust + ")",
                            days + "d overdue",
                            outAmt.setScale(2, RoundingMode.HALF_UP),
                            inv.getCurrency() != null ? inv.getCurrency() : currency,
                            inv.getDueDate() != null ? inv.getDueDate().toString() : "",
                            "/dashboard/invoices"
                    ));
                }
            }
        }
        if (overdueCount > 0 && topOverdue != null) {
            String custName = topOverdue.getCustomer() != null ? topOverdue.getCustomer().getName() : "Customer";
            Map<String, Object> calc = new LinkedHashMap<>();
            calc.put("overdueCount", overdueCount);
            calc.put("overdueTotal", overdueTotal.setScale(2, RoundingMode.HALF_UP));
            calc.put("topOverdueDays", topOverdueDays);
            calc.put("topInvoiceNumber", topOverdue.getInvoiceNumber());
            calc.put("topCustomerName", custName);
            out.add(new CandidateInsight(
                    "overdue-invoices",
                    "OVERDUE_INVOICES",
                    "HIGH",
                    overdueCount + " overdue invoice(s) (" + overdueTotal.setScale(2, RoundingMode.HALF_UP) + " " + currency + ")",
                    "Largest overdue: " + topOverdue.getInvoiceNumber() + " (" + custName + ", " + topOverdueDays + "d overdue).",
                    topOverdue.getDueDate(),
                    today,
                    false,
                    overdueTotal.setScale(2, RoundingMode.HALF_UP),
                    currency,
                    "overdue_invoice_aging",
                    calc,
                    overdueEvidence,
                    "HIGH",
                    "FULL_LEDGER",
                    "Send a polite Email or WhatsApp payment reminder for overdue balances.",
                    "Draft Reminder",
                    "Draft a polite payment reminder (Email & WhatsApp) for overdue invoice " + topOverdue.getInvoiceNumber() + ".",
                    "/dashboard/invoices"
            ));
        }

        return new ScanOutcome(out, overdueCount, overdueTotal, missingReceiptCount);
    }

    // -------------------------------------------------------------------------
    // Persistence Sync with Non-Resurrecting Dismiss & Snooze Guard
    // -------------------------------------------------------------------------

    List<AiInsight> persistAndSync(Business business, List<CandidateInsight> candidates) {
        return persistAndSync(business, candidates, "en");
    }

    List<AiInsight> persistAndSync(Business business, List<CandidateInsight> candidates, String lang) {
        if (insightRepository == null) {
            return candidates.stream().map(c -> toTransientEntity(business, c)).toList();
        }
        Instant now = Instant.now();
        List<AiInsight> existingList = safeList(insightRepository.findByBusinessIdOrderByUpdatedAtDesc(business.getId()));
        Map<String, AiInsight> byFp = new LinkedHashMap<>();
        for (AiInsight existing : existingList) {
            if (existing.getFingerprint() != null) {
                byFp.put(existing.getFingerprint(), existing);
            }
        }

        Set<String> seenFingerprints = new HashSet<>();
        List<AiInsight> result = new ArrayList<>();
        List<AiInsight> newlyAlertedHigh = new ArrayList<>();
        for (CandidateInsight c : candidates) {
            seenFingerprints.add(c.fingerprint());
            String evidenceHash = computeEvidenceHash(c);
            AiInsight entity = byFp.get(c.fingerprint());

            if (entity == null) {
                entity = new AiInsight();
                entity.setBusiness(business);
                entity.setFingerprint(c.fingerprint());
                entity.setStatus("ACTIVE");
            } else {
                String currentStatus = entity.getStatus() != null ? entity.getStatus().toUpperCase(Locale.ROOT) : "ACTIVE";
                boolean sameEvidence = evidenceHash.equals(entity.getEvidenceHash());
                boolean snoozeActive = "SNOOZED".equals(currentStatus)
                        && entity.getSnoozedUntil() != null
                        && entity.getSnoozedUntil().isAfter(now);
                boolean dismissed = "DISMISSED".equals(currentStatus);

                if ((dismissed || snoozeActive) && sameEvidence) {
                    // Preserve user suppression while underlying evidence is unchanged.
                    result.add(entity);
                    continue;
                }
                if ("RESOLVED".equals(currentStatus)
                        || ("SNOOZED".equals(currentStatus) && !snoozeActive)
                        || !sameEvidence) {
                    entity.setStatus("ACTIVE");
                    entity.setSnoozedUntil(null);
                }
            }

            applyCandidate(entity, c, evidenceHash);
            boolean shouldNotifyHigh = notificationService != null
                    && "HIGH".equalsIgnoreCase(entity.getSeverity())
                    && "ACTIVE".equalsIgnoreCase(entity.getStatus())
                    && !evidenceHash.equals(entity.getNotifiedEvidenceHash());
            if (shouldNotifyHigh) {
                entity.setNotifiedEvidenceHash(evidenceHash);
                entity.setNotifiedAt(now);
            }
            AiInsight saved = insightRepository.save(entity);
            AiInsight finalEntity = saved != null ? saved : entity;
            if (shouldNotifyHigh) {
                newlyAlertedHigh.add(finalEntity);
            }
            result.add(finalEntity);
        }

        for (AiInsight existing : existingList) {
            if (existing.getFingerprint() != null && !seenFingerprints.contains(existing.getFingerprint())) {
                String st = existing.getStatus();
                if ("ACTIVE".equals(st) || "ACKNOWLEDGED".equals(st) || "SNOOZED".equals(st)) {
                    existing.setStatus("RESOLVED");
                    existing.setSnoozedUntil(null);
                    AiInsight saved = insightRepository.save(existing);
                    result.add(saved != null ? saved : existing);
                } else {
                    result.add(existing);
                }
            }
        }

        if (!newlyAlertedHigh.isEmpty()) {
            dispatchHighAlertNotifications(business, newlyAlertedHigh, lang);
        }
        return result;
    }

    private void dispatchHighAlertNotifications(
            Business business,
            List<AiInsight> highInsights,
            String lang
    ) {
        if (notificationService == null || highInsights == null || highInsights.isEmpty()) {
            return;
        }
        Map<UUID, User> recipients = new LinkedHashMap<>();
        if (businessMemberRepository != null && business.getId() != null) {
            for (BusinessMember m : safeList(businessMemberRepository.findAllActiveMembersWithUserByBusinessId(business.getId()))) {
                if (m.getUser() != null && m.getUser().getId() != null) {
                    recipients.put(m.getUser().getId(), m.getUser());
                }
            }
        }
        if (business.getUser() != null && business.getUser().getId() != null) {
            recipients.putIfAbsent(business.getUser().getId(), business.getUser());
        }
        if (recipients.isEmpty()) {
            return;
        }

        boolean isAr = AiPulseLocalizer.isArabic(lang);
        List<String> emailSummaries = new ArrayList<>();
        for (AiInsight ins : highInsights) {
            Map<String, Object> calc = readCalculation(ins.getCalculationJson());
            List<AiEvidenceItem> evEn = readEvidence(ins.getEvidenceJson());
            List<AiEvidenceItem> evAr = AiPulseLocalizer.localizeEvidence(evEn, true);
            AiPulseLocalizer.LocalizedText enTxt = AiPulseLocalizer.formatInsight(ins, calc, evEn, false);
            AiPulseLocalizer.LocalizedText arTxt = AiPulseLocalizer.formatInsight(ins, calc, evAr, true);

            emailSummaries.add(isAr
                    ? (arTxt.title() + " — " + arTxt.summary())
                    : (enTxt.title() + " — " + enTxt.summary()));

            for (User recipient : recipients.values()) {
                if (Boolean.FALSE.equals(recipient.getEnableAiInsights())) {
                    continue;
                }
                notificationService.notifyUserBilingual(
                        recipient,
                        "PULSE_HIGH_ALERT",
                        "HIGH",
                        enTxt.title(),
                        arTxt.title(),
                        enTxt.summary(),
                        arTxt.summary(),
                        "/dashboard/pulse"
                );
            }
        }

        if (emailSummaries.isEmpty()) {
            return;
        }
        String bizName = business.getName() != null ? business.getName() : "AFAB";
        for (User recipient : recipients.values()) {
            if (Boolean.FALSE.equals(recipient.getEnableAiInsights())) {
                continue;
            }
            if (recipient.getEmail() != null && !recipient.getEmail().isBlank()) {
                notificationService.sendPulseDigestEmailAsync(
                        recipient.getEmail(),
                        recipient.getFirstName(),
                        bizName,
                        emailSummaries,
                        lang
                );
            }
        }
    }

    private AiInsight toTransientEntity(Business business, CandidateInsight c) {
        AiInsight entity = new AiInsight();
        entity.setId(UUID.nameUUIDFromBytes((business.getId() + ":" + c.fingerprint()).getBytes()));
        entity.setBusiness(business);
        entity.setFingerprint(c.fingerprint());
        entity.setStatus("ACTIVE");
        applyCandidate(entity, c, computeEvidenceHash(c));
        return entity;
    }

    private void applyCandidate(AiInsight entity, CandidateInsight c, String evidenceHash) {
        entity.setEvidenceHash(evidenceHash);
        entity.setKind(c.kind());
        entity.setSeverity(c.severity());
        entity.setTitle(truncate(c.title(), 255));
        entity.setSummary(c.summary());
        entity.setPeriodFrom(c.periodFrom());
        entity.setPeriodTo(c.periodTo());
        entity.setPeriodIncomplete(c.periodIncomplete());
        entity.setMetricValue(c.metricValue());
        entity.setCurrency(c.currency());
        entity.setCalculationMethod(truncate(c.calculationMethod(), 64));
        entity.setCalculationJson(writeJson(c.calculation(), "{}"));
        entity.setEvidenceJson(writeJson(c.evidence(), "[]"));
        entity.setEvidenceStrength(c.evidenceStrength());
        entity.setDataCoverage(c.dataCoverage());
        entity.setRecommendedNextStep(truncate(c.recommendedNextStep(), 255));
        entity.setActionLabel(truncate(c.actionLabel(), 80));
        entity.setCopilotPrompt(c.copilotPrompt());
        entity.setHref(truncate(c.href(), 255));
        entity.setAnalysisVersion(ANALYSIS_VERSION);
        entity.setExpiresAt(Instant.now().plus(14, ChronoUnit.DAYS));
    }

    private String computeEvidenceHash(CandidateInsight c) {
        List<String> ids = c.evidence().stream()
                .map(e -> e.type() + ":" + e.id())
                .sorted()
                .toList();
        String metric = c.metricValue() != null ? c.metricValue().stripTrailingZeros().toPlainString() : "null";
        return AiVectorRepository.sha256Hex(c.kind() + "|" + metric + "|" + String.join(",", ids));
    }

    private AiInsightDTO toDTO(UUID bizId, AiInsight ins) {
        return toDTO(bizId, ins, false);
    }

    private AiInsightDTO toDTO(UUID bizId, AiInsight ins, boolean isAr) {
        List<BusinessMemory> memories = narrativeService != null
                ? narrativeService.loadApprovedMemories(bizId)
                : List.of();
        return toDTO(bizId, ins, isAr, memories);
    }

    private AiInsightDTO toDTO(
            UUID bizId,
            AiInsight ins,
            boolean isAr,
            List<BusinessMemory> approvedMemories
    ) {
        Map<String, Object> calc = readCalculation(ins.getCalculationJson());
        List<AiEvidenceItem> ev = AiPulseLocalizer.localizeEvidence(readEvidence(ins.getEvidenceJson()), isAr);
        AiPulseLocalizer.LocalizedText txt = AiPulseLocalizer.formatInsight(ins, calc, ev, isAr);
        AiPulseNarrativeService.MemoryMatch memMatch = narrativeService != null
                ? narrativeService.matchMemoryForInsight(ins, calc, ev, approvedMemories, isAr)
                : null;
        String lastFb = null;
        long fbCount = 0L;
        if (feedbackRepository != null && ins.getId() != null) {
            List<AiInsightFeedback> list = safeList(
                    feedbackRepository.findByBusinessIdAndInsightIdOrderByCreatedAtDesc(bizId, ins.getId()));
            fbCount = list.size();
            if (!list.isEmpty()) {
                lastFb = list.get(0).getFeedbackType();
            }
        }
        return new AiInsightDTO(
                ins.getId(),
                ins.getFingerprint(),
                ins.getKind(),
                ins.getSeverity(),
                txt.title(),
                txt.summary(),
                ins.getPeriodFrom(),
                ins.getPeriodTo(),
                ins.isPeriodIncomplete(),
                ins.getMetricValue(),
                ins.getCurrency(),
                ins.getCalculationMethod(),
                calc,
                ev,
                ins.getEvidenceStrength(),
                ins.getDataCoverage(),
                txt.recommendedNextStep(),
                txt.actionLabel(),
                txt.copilotPrompt(),
                ins.getHref(),
                ins.getAnalysisVersion(),
                ins.getStatus(),
                ins.getSnoozedUntil(),
                ins.getExpiresAt(),
                ins.getCreatedAt(),
                ins.getUpdatedAt(),
                lastFb,
                fbCount,
                memMatch != null ? memMatch.memoryId() : null,
                memMatch != null ? memMatch.memoryType() : null,
                memMatch != null ? memMatch.memoryTitle() : null,
                memMatch != null ? memMatch.annotation() : null
        );
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private AiEvidenceItem toTxEvidence(Transaction tx, String fallbackCurrency, String href) {
        String curr = tx.getCurrency() != null && !tx.getCurrency().isBlank() ? tx.getCurrency() : fallbackCurrency;
        return new AiEvidenceItem(
                "TRANSACTION",
                tx.getId() != null ? tx.getId().toString() : "tx",
                tx.getDescription() != null ? tx.getDescription() : "Transaction",
                categoryLabel(tx),
                safe(tx.getAmount()).setScale(2, RoundingMode.HALF_UP),
                curr,
                tx.getTransactionDate() != null ? tx.getTransactionDate().toString() : "",
                href
        );
    }

    private String categoryLabel(Transaction tx) {
        return tx.getCategory() != null && tx.getCategory().getName() != null
                ? tx.getCategory().getName()
                : "Uncategorized";
    }

    private String normalizeDesc(String raw) {
        if (raw == null) return "";
        return raw.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\u0600-\\u06ff]+", " ").trim();
    }

    private BigDecimal median(List<BigDecimal> values) {
        if (values == null || values.isEmpty()) return BigDecimal.ZERO;
        List<BigDecimal> sorted = new ArrayList<>(values);
        sorted.sort(Comparator.naturalOrder());
        int n = sorted.size();
        if (n % 2 == 1) return sorted.get(n / 2);
        return sorted.get(n / 2 - 1).add(sorted.get(n / 2)).divide(BigDecimal.valueOf(2), 4, RoundingMode.HALF_UP);
    }

    private BigDecimal pctDelta(BigDecimal curr, BigDecimal prev) {
        if (prev == null || prev.compareTo(BigDecimal.ZERO) == 0) {
            return null;
        }
        return curr.subtract(prev)
                .divide(prev.abs(), 4, RoundingMode.HALF_UP)
                .multiply(BigDecimal.valueOf(100))
                .setScale(1, RoundingMode.HALF_UP);
    }

    private String normalizeFilterStatus(String raw) {
        if (raw == null || raw.isBlank()) return "ACTIVE";
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private String slug(String s) {
        return (s != null ? s : "item").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "-").replaceAll("-+", "-");
    }

    private String resolveCurrency(Business business) {
        return business.getCurrency() != null && !business.getCurrency().isBlank() ? business.getCurrency() : "USD";
    }

    private int severityRank(String sev) {
        return switch (sev != null ? sev : "") {
            case "HIGH" -> 0;
            case "MEDIUM" -> 1;
            default -> 2;
        };
    }

    private BigDecimal safe(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }

    private String writeJson(Object obj, String fallback) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return fallback;
        }
    }

    private Map<String, Object> readCalculation(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private List<AiEvidenceItem> readEvidence(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    record CandidateInsight(
            String fingerprint,
            String kind,
            String severity,
            String title,
            String summary,
            LocalDate periodFrom,
            LocalDate periodTo,
            boolean periodIncomplete,
            BigDecimal metricValue,
            String currency,
            String calculationMethod,
            Map<String, Object> calculation,
            List<AiEvidenceItem> evidence,
            String evidenceStrength,
            String dataCoverage,
            String recommendedNextStep,
            String actionLabel,
            String copilotPrompt,
            String href
    ) {}

    record ScanOutcome(
            List<CandidateInsight> candidates,
            int overdueCount,
            BigDecimal overdueTotal,
            int missingReceiptCount
    ) {}
}
