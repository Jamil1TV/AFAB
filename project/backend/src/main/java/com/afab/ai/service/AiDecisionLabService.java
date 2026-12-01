package com.afab.ai.service;

import com.afab.ai.config.AiProperties;
import com.afab.ai.domain.AiScenario;
import com.afab.ai.domain.AiScenarioRepository;
import com.afab.ai.domain.BusinessMemory;
import com.afab.ai.domain.BusinessMemoryRepository;
import com.afab.ai.dto.AiDecisionLabDTOs.*;
import com.afab.ai.gateway.AiModelGateway;
import com.afab.ai.gateway.AiModelGateway.GatewayChatRequest;
import com.afab.ai.gateway.AiModelGateway.GatewayChatResponse;
import com.afab.ai.gateway.AiModelGateway.GatewayHealth;
import com.afab.ai.gateway.AiModelGateway.GatewayMessage;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.customers.domain.Customer;
import com.afab.customers.repository.CustomerRepository;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.CurrencyExposureItemDTO;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.CurrencyIntelligenceResponseDTO;
import com.afab.finance.currency.CurrencyIntelligenceService;
import com.afab.finance.repository.TransactionRepository;
import com.afab.invoices.domain.Invoice;
import com.afab.invoices.domain.InvoiceStatus;
import com.afab.invoices.repository.InvoiceRepository;
import com.afab.recurring.domain.RecurringTransaction;
import com.afab.recurring.repository.RecurringTransactionRepository;
import com.afab.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.time.YearMonth;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.regex.Pattern;

/**
 * Advanced Decision Lab Engine (Spec §07 + Monte Carlo, Sensitivity Drivers & Forecast-vs-Actual):
 * - Hydrates live ledger baselines, real customer AR, expense categories & FX exposure.
 * - Supports 7 guided scenario presets + multi-lever CUSTOM_COMPOSITE mode.
 * - Runs deterministic Conservative / Base / Optimistic bands + 1,000-path seeded Monte Carlo distribution (P10/P50/P90).
 * - Computes Break-Even Monthly Uplift, Lowest Cash Trough, Runway (optional user reserve override), and Sensitivity Drivers.
 * - Persists scenarios (`ai_scenarios`), compares up to 4 scenarios, tracks Plan vs. Actuals over elapsed months,
 *   and synthesizes optional cached Gemma 4 executive briefs cross-checked with Business Memory.
 */
@Service
public class AiDecisionLabService {

    private static final Logger log = LoggerFactory.getLogger(AiDecisionLabService.class);
    private static final int MONTE_CARLO_PATHS = 1000;
    private static final Duration AI_CACHE_TTL = Duration.ofMinutes(20);
    private static final Pattern THINK_BLOCK = Pattern.compile("(?is)<think>.*?</think>");

    public static final Set<String> VALID_PRESETS = Set.of(
            "HIRE_EMPLOYEE",
            "REVENUE_DROP",
            "OPERATING_COST_INCREASE",
            "LOSE_MAJOR_CUSTOMER",
            "CURRENCY_SHOCK",
            "PAYMENT_DELAY",
            "CUSTOM_COMPOSITE"
    );

    private record CachedBrief(String text, String model, Instant expiresAt) {}

    private record LedgerBaseline(
            String baseCurrency,
            BigDecimal avgMonthlyRev,
            BigDecimal avgMonthlyExp,
            BigDecimal recMonthlyIn,
            BigDecimal recMonthlyOut,
            BigDecimal totalOpenAr,
            BigDecimal revSigma,
            BigDecimal expSigma,
            String sigmaSource,
            List<Invoice> openInvoices,
            List<Customer> customers,
            CurrencyIntelligenceResponseDTO fxIntel
    ) {}

    private final CurrentBusinessService currentBusinessService;
    private final TransactionRepository transactionRepository;
    private final RecurringTransactionRepository recurringRepository;
    private final InvoiceRepository invoiceRepository;
    private final CustomerRepository customerRepository;
    private final AiScenarioRepository scenarioRepository;
    private final CurrencyIntelligenceService currencyIntelligenceService;
    private final AiModelGateway modelGateway;
    private final AiProperties aiProperties;
    private final BusinessMemoryRepository memoryRepository;
    private final StringRedisTemplate redisTemplate;
    private final Executor aiExecutor;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    private final Map<String, CachedBrief> localBriefCache = new ConcurrentHashMap<>();
    private final Set<String> inFlightBriefs = ConcurrentHashMap.newKeySet();

    public AiDecisionLabService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            RecurringTransactionRepository recurringRepository,
            InvoiceRepository invoiceRepository,
            CustomerRepository customerRepository,
            AiScenarioRepository scenarioRepository,
            CurrencyIntelligenceService currencyIntelligenceService
    ) {
        this(currentBusinessService, transactionRepository, recurringRepository, invoiceRepository,
                customerRepository, scenarioRepository, currencyIntelligenceService,
                null, null, null, null, null);
    }

    @Autowired
    public AiDecisionLabService(
            CurrentBusinessService currentBusinessService,
            TransactionRepository transactionRepository,
            RecurringTransactionRepository recurringRepository,
            InvoiceRepository invoiceRepository,
            CustomerRepository customerRepository,
            AiScenarioRepository scenarioRepository,
            @Autowired(required = false) CurrencyIntelligenceService currencyIntelligenceService,
            @Autowired(required = false) AiModelGateway modelGateway,
            @Autowired(required = false) AiProperties aiProperties,
            @Autowired(required = false) BusinessMemoryRepository memoryRepository,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) @Qualifier("aiIndexExecutor") Executor aiExecutor
    ) {
        this.currentBusinessService = currentBusinessService;
        this.transactionRepository = transactionRepository;
        this.recurringRepository = recurringRepository;
        this.invoiceRepository = invoiceRepository;
        this.customerRepository = customerRepository;
        this.scenarioRepository = scenarioRepository;
        this.currencyIntelligenceService = currencyIntelligenceService;
        this.modelGateway = modelGateway;
        this.aiProperties = aiProperties;
        this.memoryRepository = memoryRepository;
        this.redisTemplate = redisTemplate;
        this.aiExecutor = aiExecutor;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Context Hydration
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public DecisionLabContextDTO getContext(String userEmail, String lang) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        LedgerBaseline base = loadBaseline(business);
        LocalDate today = LocalDate.now();
        YearMonth currentYm = YearMonth.from(today);

        // Customer revenue & open receivables mapping
        Map<UUID, BigDecimal> openByCustomer = new HashMap<>();
        Map<UUID, String> currByCustomer = new HashMap<>();
        for (Invoice inv : base.openInvoices()) {
            if (inv.getCustomer() == null) continue;
            UUID cid = inv.getCustomer().getId();
            openByCustomer.merge(cid, safe(inv.getOutstandingBalance()), BigDecimal::add);
            if (inv.getCurrency() != null) currByCustomer.putIfAbsent(cid, inv.getCurrency().toUpperCase(Locale.ROOT));
        }

        // Paid revenue per customer over last 90d from invoices
        Map<UUID, BigDecimal> paid3mByCustomer = new HashMap<>();
        LocalDate threeMonthsAgo = today.minusDays(90);
        for (Invoice inv : safeList(invoiceRepository.findAllByBusinessIdWithCustomer(business.getId()))) {
            if (inv.getCustomer() == null) continue;
            if (inv.getIssueDate() != null && !inv.getIssueDate().isBefore(threeMonthsAgo) && safe(inv.getPaidAmount()).compareTo(BigDecimal.ZERO) > 0) {
                paid3mByCustomer.merge(inv.getCustomer().getId(), safe(inv.getPaidAmount()), BigDecimal::add);
            }
        }

        List<ScenarioCustomerOptionDTO> customerOptions = base.customers().stream()
                .map(c -> {
                    BigDecimal paid3m = paid3mByCustomer.getOrDefault(c.getId(), BigDecimal.ZERO);
                    BigDecimal estMonthly = paid3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
                    BigDecimal openAr = openByCustomer.getOrDefault(c.getId(), BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
                    return new ScenarioCustomerOptionDTO(
                            c.getId(),
                            c.getName(),
                            estMonthly,
                            openAr,
                            currByCustomer.getOrDefault(c.getId(), base.baseCurrency())
                    );
                })
                .sorted((a, b) -> b.openReceivables().add(b.estimatedMonthlyRevenue().multiply(BigDecimal.valueOf(3)))
                        .compareTo(a.openReceivables().add(a.estimatedMonthlyRevenue().multiply(BigDecimal.valueOf(3)))))
                .limit(20)
                .toList();

        List<ScenarioCurrencyOptionDTO> currencyOptions = base.fxIntel() != null
                ? base.fxIntel().exposures().stream()
                    .map(e -> new ScenarioCurrencyOptionDTO(
                            e.currency(), e.spotRateToBase(), e.openInvoicesBase(), e.recurringAnnualNetBase()
                    ))
                    .toList()
                : List.of();

        List<Object[]> rawCats = safeList(transactionRepository.findExpenseCategoryBreakdown(
                business.getId(),
                currentYm.minusMonths(3).atDay(1),
                currentYm.minusMonths(1).atEndOfMonth()
        ));
        List<ScenarioCategoryOptionDTO> topCategories = new ArrayList<>();
        for (int i = 0; i < Math.min(8, rawCats.size()); i++) {
            Object[] row = rawCats.get(i);
            String cname = row[0] != null ? String.valueOf(row[0]) : "Expense";
            BigDecimal sum3m = row[2] instanceof BigDecimal bd ? bd : new BigDecimal(String.valueOf(row[2]));
            topCategories.add(new ScenarioCategoryOptionDTO(
                    null, cname, sum3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP)
            ));
        }

        String coverageNote = isAr
                ? "الطبقة أ: التوقعات تعتمد على متوسط الدخل والمصروفات لآخر 3 أشهر، والالتزامات المتكررة، والمستحقات المفتوحة (لا تشمل أرصدة البنوك الافتتاحية وفواتير الموردين ما لم تُدخل رصيداً افتراضياً للمحاكاة)."
                : "Layer A scope: projections use trailing completed ledger flows, active recurring commitments & open invoices (bank opening balances & AP bills excluded unless a simulation cash buffer is entered).";

        return new DecisionLabContextDTO(
                base.baseCurrency(),
                base.avgMonthlyRev(),
                base.avgMonthlyExp(),
                base.recMonthlyIn(),
                base.recMonthlyOut(),
                base.totalOpenAr(),
                base.revSigma(),
                base.expSigma(),
                base.sigmaSource(),
                customerOptions,
                currencyOptions,
                topCategories,
                coverageNote
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Ad-hoc Simulation + Save / Read / Compare / Forecast-vs-Actual
    // ═══════════════════════════════════════════════════════════════════════

    @Transactional(readOnly = true)
    public DecisionLabSimulationResultDTO simulateAdHoc(String userEmail, DecisionLabSimulationRequest req, String lang) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        return executeSimulation(business, null, req, YearMonth.from(LocalDate.now()), isAr, Boolean.TRUE.equals(req.refreshAi()));
    }

    @Transactional
    public DecisionLabSimulationResultDTO saveScenario(String userEmail, DecisionLabSimulationRequest req, String lang) {
        boolean isAr = isArabic(lang);
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);

        YearMonth startYm = YearMonth.from(LocalDate.now());
        DecisionLabSimulationResultDTO computed = executeSimulation(
                business, null, req, startYm, isAr, Boolean.TRUE.equals(req.refreshAi())
        );

        AiScenario entity = new AiScenario();
        entity.setBusiness(business);
        entity.setCreatedBy(user);
        entity.setName(computed.name());
        entity.setPresetType(computed.presetType());
        entity.setBaseCurrency(computed.baseCurrency());
        entity.setHorizonMonths(computed.horizonMonths());
        entity.setBaselineStartYm(startYm.toString());
        entity.setVerdict(computed.verdict());
        entity.setEndingBaseline(computed.endingBaseline());
        entity.setEndingScenario(computed.endingScenario());
        entity.setNetImpact(computed.netScenarioImpact());
        entity.setLowestCashPoint(computed.lowestCashPoint());
        entity.setDeficitProbabilityPct(computed.deficitProbabilityPct());
        entity.setBreakevenMonth(computed.breakevenMonth());
        entity.setRunwayMonths(computed.runwayMonths());
        entity.setAiModel(computed.aiModel());
        if ("READY".equals(computed.aiBriefStatus()) && computed.aiBrief() != null) {
            if (isAr) entity.setAiBriefAr(computed.aiBrief());
            else entity.setAiBriefEn(computed.aiBrief());
        }
        try {
            entity.setAssumptionsJson(objectMapper.writeValueAsString(computed.normalizedAssumptions()));
            entity.setResultsJson(objectMapper.writeValueAsString(computed.monthlyProjections()));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize scenario state", e);
        }

        AiScenario saved = scenarioRepository.save(entity);
        return getScenario(userEmail, saved.getId(), lang, false);
    }

    @Transactional(readOnly = true)
    public List<ScenarioSummaryDTO> listScenarios(String userEmail, boolean archived) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        List<AiScenario> rows = archived
                ? scenarioRepository.findAllByBusinessIdAndArchivedTrueOrderByUpdatedAtDesc(business.getId())
                : scenarioRepository.findAllByBusinessIdAndArchivedFalseOrderByPinnedDescUpdatedAtDesc(business.getId());
        return rows.stream().map(this::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public DecisionLabSimulationResultDTO getScenario(String userEmail, UUID scenarioId, String lang, boolean refreshAi) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiScenario entity = scenarioRepository.findByIdAndBusinessId(scenarioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Scenario not found"));

        DecisionLabSimulationRequest assumptions;
        try {
            assumptions = objectMapper.readValue(entity.getAssumptionsJson(), DecisionLabSimulationRequest.class);
        } catch (Exception e) {
            assumptions = new DecisionLabSimulationRequest(
                    entity.getName(), entity.getPresetType(), entity.getHorizonMonths(),
                    null, null, null, null, null, null, null, null, null, null,
                    null, null, null, null, null, null, refreshAi
            );
        }

        YearMonth startYm = YearMonth.parse(entity.getBaselineStartYm());
        return executeSimulation(business, entity, assumptions, startYm, isAr, refreshAi);
    }

    @Transactional
    public ScenarioSummaryDTO updateScenario(String userEmail, UUID scenarioId, UpdateScenarioRequest req) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiScenario entity = scenarioRepository.findByIdAndBusinessId(scenarioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Scenario not found"));
        if (req.name() != null && !req.name().isBlank()) {
            entity.setName(req.name().trim());
        }
        if (req.pinned() != null) {
            entity.setPinned(req.pinned());
        }
        if (req.archived() != null) {
            entity.setArchived(req.archived());
        }
        return toSummary(scenarioRepository.save(entity));
    }

    @Transactional
    public void deleteScenario(String userEmail, UUID scenarioId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiScenario entity = scenarioRepository.findByIdAndBusinessId(scenarioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Scenario not found"));
        scenarioRepository.delete(entity);
    }

    @Transactional(readOnly = true)
    public CompareScenariosResponseDTO compareScenarios(String userEmail, CompareScenariosRequest req, String lang) {
        boolean isAr = isArabic(lang);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        if (req == null || req.scenarioIds() == null || req.scenarioIds().size() < 2 || req.scenarioIds().size() > 4) {
            throw new IllegalArgumentException("Select between 2 and 4 scenarios to compare.");
        }
        List<AiScenario> entities = scenarioRepository.findAllByIdInAndBusinessId(req.scenarioIds(), business.getId());
        if (entities.size() < 2) {
            throw new IllegalArgumentException("Matching scenarios not found.");
        }

        List<DecisionLabSimulationResultDTO> simulated = new ArrayList<>();
        int maxHorizon = 1;
        for (AiScenario sc : entities) {
            DecisionLabSimulationRequest assumptions;
            try {
                assumptions = objectMapper.readValue(sc.getAssumptionsJson(), DecisionLabSimulationRequest.class);
            } catch (Exception e) {
                assumptions = new DecisionLabSimulationRequest(
                        sc.getName(), sc.getPresetType(), sc.getHorizonMonths(),
                        null, null, null, null, null, null, null, null, null, null,
                        null, null, null, null, null, null, false
                );
            }
            DecisionLabSimulationResultDTO res = executeSimulation(
                    business, sc, assumptions, YearMonth.parse(sc.getBaselineStartYm()), isAr, false
            );
            simulated.add(res);
            maxHorizon = Math.max(maxHorizon, res.horizonMonths());
        }

        List<CompareScenarioSeriesPointDTO> chart = new ArrayList<>(maxHorizon);
        for (int i = 0; i < maxHorizon; i++) {
            String monthLabel = null;
            BigDecimal baseCum = BigDecimal.ZERO;
            List<ScenarioComparisonValueDTO> values = new ArrayList<>();
            for (DecisionLabSimulationResultDTO sim : simulated) {
                MonthlyProjectionRowDTO row = i < sim.monthlyProjections().size()
                        ? sim.monthlyProjections().get(i)
                        : sim.monthlyProjections().get(sim.monthlyProjections().size() - 1);
                if (monthLabel == null) {
                    monthLabel = row.month();
                    baseCum = row.cumulativeBaseline();
                }
                values.add(new ScenarioComparisonValueDTO(sim.scenarioId(), sim.name(), row.cumulativeScenario()));
            }
            chart.add(new CompareScenarioSeriesPointDTO(monthLabel, baseCum, values));
        }

        List<ScenarioSummaryDTO> summaries = entities.stream().map(this::toSummary).toList();
        ComparisonBrief brief = resolveComparisonAiBrief(business, simulated, isAr, Boolean.TRUE.equals(req.refreshAi()));

        return new CompareScenariosResponseDTO(
                normalizeCurrency(business.getCurrency(), "USD"),
                maxHorizon,
                summaries,
                chart,
                brief.text(),
                brief.model(),
                brief.status()
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Core Deterministic + Probabilistic Monte Carlo Execution Engine
    // ═══════════════════════════════════════════════════════════════════════

    private DecisionLabSimulationResultDTO executeSimulation(
            Business business,
            AiScenario persisted,
            DecisionLabSimulationRequest rawReq,
            YearMonth startYm,
            boolean isAr,
            boolean forceAiRefresh
    ) {
        LedgerBaseline base = loadBaseline(business);
        String currency = base.baseCurrency();
        String preset = normalizePreset(rawReq != null ? rawReq.presetType() : null);
        int months = clampInt(rawReq != null ? rawReq.horizonMonths() : null, 6, 1, 12);

        BigDecimal startingCash = rawReq != null && rawReq.startingCashOverride() != null
                ? rawReq.startingCashOverride().max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        String startingCashSource = (rawReq != null && rawReq.startingCashOverride() != null && rawReq.startingCashOverride().compareTo(BigDecimal.ZERO) > 0)
                ? "USER_ASSUMPTION" : "NONE_FLOW_ONLY";

        BigDecimal extraMonthlyExp = nonNeg(rawReq != null ? rawReq.extraMonthlyExpense() : null);
        BigDecimal overheadPct = nonNeg(rawReq != null ? rawReq.employerOverheadPct() : null);
        BigDecimal loadedMonthlyExtraExp = extraMonthlyExp.multiply(
                BigDecimal.ONE.add(overheadPct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP))
        );
        int startMonth = clampInt(rawReq != null ? rawReq.startMonth() : null, 1, 1, months);
        BigDecimal oneTimeExp = nonNeg(rawReq != null ? rawReq.oneTimeExpense() : null);
        int oneTimeMonth = clampInt(rawReq != null ? rawReq.oneTimeExpenseMonth() : null, startMonth, 1, months);
        BigDecimal extraMonthlyRev = nonNeg(rawReq != null ? rawReq.extraMonthlyRevenue() : null);
        int revRampMonths = clampInt(rawReq != null ? rawReq.revenueRampMonths() : null, 0, 0, months);
        BigDecimal revChangePct = rawReq != null && rawReq.revenueChangePct() != null
                ? rawReq.revenueChangePct().max(BigDecimal.valueOf(-95)).min(BigDecimal.valueOf(200))
                : BigDecimal.ZERO;
        BigDecimal expChangePct = rawReq != null && rawReq.expenseChangePct() != null
                ? rawReq.expenseChangePct().max(BigDecimal.valueOf(-80)).min(BigDecimal.valueOf(200))
                : BigDecimal.ZERO;
        UUID affectedCustomerId = rawReq != null ? rawReq.affectedCustomerId() : null;
        String affectedCustomerName = rawReq != null && rawReq.affectedCustomerName() != null
                ? rawReq.affectedCustomerName().trim() : null;
        int delayDays = clampInt(rawReq != null ? rawReq.delayedCustomerPaymentDays() : null, 0, 0, 180);
        BigDecimal lostCustMonthlyRevOverride = rawReq != null ? nonNeg(rawReq.lostCustomerMonthlyRevenueOverride()) : BigDecimal.ZERO;
        String fxCurr = rawReq != null && rawReq.fxShockCurrency() != null && !rawReq.fxShockCurrency().isBlank()
                ? rawReq.fxShockCurrency().toUpperCase(Locale.ROOT).trim() : null;
        BigDecimal fxShockPct = rawReq != null && rawReq.fxShockPct() != null
                ? rawReq.fxShockPct().max(BigDecimal.valueOf(-60)).min(BigDecimal.valueOf(100))
                : BigDecimal.ZERO;

        String defaultName = persisted != null ? persisted.getName()
                : buildDefaultScenarioName(preset, affectedCustomerName, fxCurr, fxShockPct, months, isAr);
        String finalName = (rawReq != null && rawReq.name() != null && !rawReq.name().isBlank())
                ? rawReq.name().trim() : defaultName;

        DecisionLabSimulationRequest normalized = new DecisionLabSimulationRequest(
                finalName, preset, months,
                startingCashSource.equals("USER_ASSUMPTION") ? startingCash : null,
                extraMonthlyExp, overheadPct, startMonth, oneTimeExp, oneTimeMonth,
                extraMonthlyRev, revRampMonths, revChangePct, expChangePct,
                affectedCustomerId, affectedCustomerName, delayDays,
                lostCustMonthlyRevOverride.compareTo(BigDecimal.ZERO) > 0 ? lostCustMonthlyRevOverride : null,
                fxCurr, fxShockPct.compareTo(BigDecimal.ZERO) != 0 ? fxShockPct : null,
                false
        );

        // Compute customer revenue loss if LOSE_MAJOR_CUSTOMER
        BigDecimal customerLostMonthlyRev = BigDecimal.ZERO;
        if ("LOSE_MAJOR_CUSTOMER".equals(preset) || "CUSTOM_COMPOSITE".equals(preset)) {
            if (lostCustMonthlyRevOverride.compareTo(BigDecimal.ZERO) > 0) {
                customerLostMonthlyRev = lostCustMonthlyRevOverride;
            } else if (affectedCustomerId != null || (affectedCustomerName != null && !affectedCustomerName.isBlank())) {
                customerLostMonthlyRev = estimateCustomerMonthlyRevenue(business.getId(), affectedCustomerId, affectedCustomerName);
            }
        }

        // Compute monthly FX recurring impact if fxCurr & fxShockPct set
        BigDecimal fxMonthlyRecDelta = BigDecimal.ZERO;
        BigDecimal fxShockMultiplier = fxShockPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP);
        if (fxCurr != null && fxShockPct.compareTo(BigDecimal.ZERO) != 0 && base.fxIntel() != null) {
            for (CurrencyExposureItemDTO exp : base.fxIntel().exposures()) {
                if (fxCurr.equalsIgnoreCase(exp.currency())) {
                    BigDecimal monthlyRecNetBase = exp.recurringAnnualNetBase()
                            .divide(BigDecimal.valueOf(12), 4, RoundingMode.HALF_UP);
                    fxMonthlyRecDelta = monthlyRecNetBase.multiply(fxShockMultiplier).setScale(2, RoundingMode.HALF_UP);
                }
            }
        }

        // Bucket invoices for baseline vs scenario
        LocalDate today = LocalDate.now();
        Map<YearMonth, BigDecimal> baseInvoicesByYm = new HashMap<>();
        Map<YearMonth, BigDecimal> scenInvoicesByYm = new HashMap<>();
        for (Invoice inv : base.openInvoices()) {
            BigDecimal out = safe(inv.getOutstandingBalance());
            if (out.compareTo(BigDecimal.ZERO) <= 0) continue;

            // Convert invoice into base currency if denominated in foreign currency
            String invCurr = normalizeCurrency(inv.getCurrency(), currency);
            BigDecimal spotToBase = BigDecimal.ONE;
            if (!invCurr.equals(currency) && base.fxIntel() != null) {
                spotToBase = base.fxIntel().exposures().stream()
                        .filter(e -> e.currency().equalsIgnoreCase(invCurr))
                        .map(CurrencyExposureItemDTO::spotRateToBase)
                        .findFirst().orElse(BigDecimal.ONE);
            }
            BigDecimal outBase = out.multiply(spotToBase).setScale(2, RoundingMode.HALF_UP);

            LocalDate due = inv.getDueDate() != null ? inv.getDueDate() : today;
            YearMonth baseYm = due.isBefore(today) ? startYm : YearMonth.from(due);
            baseInvoicesByYm.merge(baseYm, outBase, BigDecimal::add);

            boolean matchesCustomer = matchesCustomer(inv, affectedCustomerId, affectedCustomerName);
            // If losing customer, drop unpaid open invoices from that customer too? Conservative option: drop open uncollected invoices if customer lost!
            if (("LOSE_MAJOR_CUSTOMER".equals(preset)) && matchesCustomer) {
                continue;
            }

            LocalDate shiftedDue = due;
            if (delayDays > 0 && (matchesCustomer || ("PAYMENT_DELAY".equals(preset) && affectedCustomerId == null && (affectedCustomerName == null || affectedCustomerName.isBlank())))) {
                shiftedDue = (due.isBefore(today) ? today : due).plusDays(delayDays);
            } else if (due.isBefore(today)) {
                shiftedDue = today;
            }

            BigDecimal fxAdjOut = outBase;
            if (fxCurr != null && fxCurr.equalsIgnoreCase(invCurr) && fxShockPct.compareTo(BigDecimal.ZERO) != 0) {
                fxAdjOut = outBase.multiply(BigDecimal.ONE.add(fxShockMultiplier)).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            }
            scenInvoicesByYm.merge(YearMonth.from(shiftedDue), fxAdjOut, BigDecimal::add);
        }

        BigDecimal baseMonthlyIn = base.avgMonthlyRev().max(base.recMonthlyIn()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal baseMonthlyOut = base.avgMonthlyExp().max(base.recMonthlyOut()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal revMult = BigDecimal.ONE.add(revChangePct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)).max(BigDecimal.ZERO);
        BigDecimal expMult = BigDecimal.ONE.add(expChangePct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)).max(BigDecimal.ZERO);

        // Build deterministic monthly arrays + Monte Carlo seeded random draws
        double[] monthlyMeanIn = new double[months];
        double[] monthlyMeanOut = new double[months];
        double[] baseInArr = new double[months];
        double[] baseOutArr = new double[months];

        for (int i = 0; i < months; i++) {
            int mNum = i + 1;
            YearMonth ym = startYm.plusMonths(i);

            BigDecimal bIn = baseMonthlyIn.add(baseInvoicesByYm.getOrDefault(ym, BigDecimal.ZERO)).setScale(2, RoundingMode.HALF_UP);
            BigDecimal bOut = baseMonthlyOut.setScale(2, RoundingMode.HALF_UP);
            baseInArr[i] = bIn.doubleValue();
            baseOutArr[i] = bOut.doubleValue();

            BigDecimal sIn = baseMonthlyIn.multiply(revMult).subtract(customerLostMonthlyRev).max(BigDecimal.ZERO);
            if (mNum >= startMonth && mNum > revRampMonths) {
                sIn = sIn.add(extraMonthlyRev);
            }
            sIn = sIn.add(fxMonthlyRecDelta).max(BigDecimal.ZERO);
            sIn = sIn.add(scenInvoicesByYm.getOrDefault(ym, BigDecimal.ZERO)).setScale(2, RoundingMode.HALF_UP);

            BigDecimal sOut = baseMonthlyOut.multiply(expMult);
            if (mNum >= startMonth) {
                sOut = sOut.add(loadedMonthlyExtraExp);
            }
            if (mNum == oneTimeMonth) {
                sOut = sOut.add(oneTimeExp);
            }
            sOut = sOut.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

            monthlyMeanIn[i] = sIn.doubleValue();
            monthlyMeanOut[i] = sOut.doubleValue();
        }

        // Monte Carlo simulation (1,000 deterministic seeded paths using empirical revSigma & expSigma)
        double[][] mcPaths = new double[months][MONTE_CARLO_PATHS];
        long seed = Objects.hash(business.getId(), preset, months, startingCash, extraMonthlyExp, revChangePct, expChangePct, fxShockPct, delayDays);
        Random rng = new Random(seed);
        double revSig = base.revSigma().doubleValue();
        double expSig = base.expSigma().doubleValue();
        int deficitPathsCount = 0;

        for (int p = 0; p < MONTE_CARLO_PATHS; p++) {
            double cum = startingCash.doubleValue();
            boolean hitDeficit = false;
            for (int m = 0; m < months; m++) {
                double inDraw = Math.max(0.0, monthlyMeanIn[m] + rng.nextGaussian() * revSig);
                double outDraw = Math.max(0.0, monthlyMeanOut[m] + rng.nextGaussian() * expSig);
                cum += (inDraw - outDraw);
                mcPaths[m][p] = cum;
                if (cum < 0.0) hitDeficit = true;
            }
            if (hitDeficit) deficitPathsCount++;
        }

        double deficitProb = round2((deficitPathsCount * 100.0) / MONTE_CARLO_PATHS);

        // Assemble monthly rows + track KPIs
        List<MonthlyProjectionRowDTO> rows = new ArrayList<>(months);
        double cumBase = startingCash.doubleValue();
        double cumScen = startingCash.doubleValue();
        double cumCons = startingCash.doubleValue();
        double cumOpt = startingCash.doubleValue();
        double lowestCash = Double.MAX_VALUE;
        String lowestMonth = startYm.toString();
        Integer breakevenMonth = null;
        boolean dippedBelowBaseline = false;

        for (int i = 0; i < months; i++) {
            YearMonth ym = startYm.plusMonths(i);
            double bIn = baseInArr[i];
            double bOut = baseOutArr[i];
            double bNet = bIn - bOut;
            cumBase += bNet;

            double sIn = monthlyMeanIn[i];
            double sOut = monthlyMeanOut[i];
            double sNet = sIn - sOut;
            cumScen += sNet;

            // Conservative: -0.65 sigma rev & +0.65 sigma exp; Optimistic: +0.65 sigma rev & -0.45 sigma exp
            double consNet = Math.max(0, sIn - 0.65 * revSig) - Math.max(0, sOut + 0.65 * expSig);
            double optNet = (sIn + 0.65 * revSig) - Math.max(0, sOut - 0.45 * expSig);
            cumCons += consNet;
            cumOpt += optNet;

            if (cumScen < lowestCash) {
                lowestCash = cumScen;
                lowestMonth = ym.toString();
            }
            if (cumScen < cumBase - 0.01) dippedBelowBaseline = true;
            if (dippedBelowBaseline && breakevenMonth == null && cumScen >= cumBase) {
                breakevenMonth = i + 1;
            }

            double[] sortedMonth = mcPaths[i].clone();
            Arrays.sort(sortedMonth);
            double p10 = sortedMonth[(int) (MONTE_CARLO_PATHS * 0.10)];
            double p50 = sortedMonth[(int) (MONTE_CARLO_PATHS * 0.50)];
            double p90 = sortedMonth[(int) (MONTE_CARLO_PATHS * 0.90)];

            rows.add(new MonthlyProjectionRowDTO(
                    ym.toString(),
                    i + 1,
                    bd(bIn), bd(bOut), bd(bNet), bd(cumBase),
                    bd(sIn), bd(sOut), bd(sNet), bd(cumScen),
                    bd(cumCons), bd(cumOpt),
                    bd(p10), bd(p50), bd(p90)
            ));
        }

        double[] endingSorted = mcPaths[months - 1].clone();
        Arrays.sort(endingSorted);
        BigDecimal valueAtRiskP10 = bd(endingSorted[(int) (MONTE_CARLO_PATHS * 0.10)]);

        BigDecimal endingBaseline = bd(cumBase);
        BigDecimal endingScenario = bd(cumScen);
        BigDecimal netImpact = endingScenario.subtract(endingBaseline).setScale(2, RoundingMode.HALF_UP);
        BigDecimal lowestCashBd = bd(lowestCash == Double.MAX_VALUE ? cumScen : lowestCash);

        // Required monthly revenue uplift to cover deficit OR return to baseline parity
        BigDecimal shortfall = endingScenario.compareTo(BigDecimal.ZERO) < 0
                ? endingScenario.abs()
                : (netImpact.compareTo(BigDecimal.ZERO) < 0 ? netImpact.abs() : BigDecimal.ZERO);
        BigDecimal reqUplift = shortfall.divide(BigDecimal.valueOf(months), 2, RoundingMode.HALF_UP);

        // Runway estimate (if average monthly burn > 0)
        BigDecimal avgScenNetPerMonth = endingScenario.subtract(startingCash).divide(BigDecimal.valueOf(months), 4, RoundingMode.HALF_UP);
        BigDecimal runwayMonths = null;
        if (avgScenNetPerMonth.compareTo(BigDecimal.ZERO) < 0 && startingCash.compareTo(BigDecimal.ZERO) > 0) {
            runwayMonths = startingCash.divide(avgScenNetPerMonth.abs(), 1, RoundingMode.HALF_UP);
        } else if (lowestCashBd.compareTo(BigDecimal.ZERO) >= 0) {
            runwayMonths = BigDecimal.valueOf(months).setScale(1, RoundingMode.HALF_UP);
        }

        String verdict;
        if (lowestCashBd.compareTo(BigDecimal.ZERO) < 0 || deficitProb >= 50.0) {
            verdict = "DEFICIT_RISK";
        } else if (endingScenario.compareTo(endingBaseline.multiply(new BigDecimal("0.45"))) < 0 || deficitProb >= 20.0) {
            verdict = "TIGHT";
        } else {
            verdict = "AFFORDABLE";
        }

        // Sensitivity drivers ranking
        List<SensitivityDriverDTO> drivers = computeSensitivityDrivers(
                base, baseMonthlyIn, baseMonthlyOut, months, endingScenario, isAr
        );

        // Forecast vs Actual reconciliation (when viewing an existing saved scenario whose months have started)
        List<ForecastVsActualRowDTO> forecastVsActual = persisted != null
                ? computeForecastVsActual(business.getId(), rows)
                : List.of();

        // AI Strategic Brief (stored in DB on saved scenario OR Redis/local cache on ad-hoc)
        BriefResolution aiBriefRes = resolveScenarioAiBrief(
                business, persisted, finalName, preset, currency, months,
                endingBaseline, endingScenario, netImpact, lowestCashBd,
                deficitProb, breakevenMonth, reqUplift, drivers, isAr, forceAiRefresh
        );

        String copilotPrompt = isAr
                ? String.format("حلّل سيناريو '%s' (%d أشهر): الفارق الصافي %s %s واحتمال العجز %s%%. ما هي أهم رافعتين لتقليل المخاطر؟",
                    finalName, months, netImpact.toPlainString(), currency, deficitProb)
                : String.format("Analyze my '%s' (%d-month Decision Lab scenario): net impact %s %s, lowest cash %s %s, deficit probability %.1f%%. What two levers improve resilience most?",
                    finalName, months, netImpact.toPlainString(), currency, lowestCashBd.toPlainString(), currency, deficitProb);

        String dataCoverageNote = isAr
                ? ("USER_ASSUMPTION".equals(startingCashSource)
                        ? "يشمل رصيد نقدي افتراضي للمحاكاة فقط (" + startingCash + " " + currency + ")؛ لا تزال أرصدة البنوك الحية وفواتير الموردين خارج النطاق."
                        : "تدفقات نقدية فقط (بدون رصيد بنكي افتتاحي أو فواتير موردين) مبنية على معاملات مكتملة، التزامات متكررة، وفواتير عملاء مفتوحة.")
                : ("USER_ASSUMPTION".equals(startingCashSource)
                        ? "Includes user-entered simulation cash buffer (" + startingCash + " " + currency + "); live bank balances & supplier AP bills remain excluded."
                        : "Flow-only projection from completed transactions, recurring commitments & open invoices (bank balances & AP bills excluded).");

        return new DecisionLabSimulationResultDTO(
                persisted != null ? persisted.getId() : null,
                finalName,
                preset,
                currency,
                months,
                startYm.toString(),
                verdict,
                startingCash,
                startingCashSource,
                endingBaseline,
                endingScenario,
                netImpact,
                lowestCashBd,
                lowestMonth,
                BigDecimal.valueOf(deficitProb).setScale(2, RoundingMode.HALF_UP),
                valueAtRiskP10,
                breakevenMonth,
                reqUplift,
                runwayMonths,
                base.sigmaSource(),
                aiBriefRes.text(),
                aiBriefRes.model(),
                aiBriefRes.status(),
                copilotPrompt,
                dataCoverageNote,
                normalized,
                rows,
                drivers,
                forecastVsActual,
                persisted != null && persisted.isPinned(),
                persisted != null && persisted.isArchived(),
                persisted != null ? persisted.getCreatedAt() : Instant.now(),
                persisted != null ? persisted.getUpdatedAt() : Instant.now()
        );
    }

    private List<SensitivityDriverDTO> computeSensitivityDrivers(
            LedgerBaseline base,
            BigDecimal baseMonthlyIn,
            BigDecimal baseMonthlyOut,
            int months,
            BigDecimal currentEnding,
            boolean isAr
    ) {
        List<SensitivityDriverDTO> list = new ArrayList<>();

        // 1. Revenue +/- 10%
        BigDecimal revDelta10 = baseMonthlyIn.multiply(new BigDecimal("0.10")).multiply(BigDecimal.valueOf(months)).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO(
                "REVENUE_VOLATILITY",
                isAr ? "تذبذب الإيرادات (±10%)" : "Revenue Swing (±10%)",
                revDelta10.negate(), revDelta10, revDelta10.multiply(BigDecimal.valueOf(2))
        ));

        // 2. Operating Expenses +/- 10%
        BigDecimal expDelta10 = baseMonthlyOut.multiply(new BigDecimal("0.10")).multiply(BigDecimal.valueOf(months)).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO(
                "EXPENSE_CREEP",
                isAr ? "تغير المصروفات التشغيلية (±10%)" : "Operating Cost Drift (±10%)",
                expDelta10.negate(), expDelta10, expDelta10.multiply(BigDecimal.valueOf(2))
        ));

        // 3. Exposed FX shock +/- 5%
        BigDecimal totalOpenFxBase = base.fxIntel() != null ? base.fxIntel().totalOpenForeignReceivablesBase() : BigDecimal.ZERO;
        BigDecimal recFxHorizon = base.fxIntel() != null
                ? base.fxIntel().recurringAnnualForeignInBase().subtract(base.fxIntel().recurringAnnualForeignOutBase()).abs()
                    .multiply(BigDecimal.valueOf(months)).divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal fxSwing5 = totalOpenFxBase.add(recFxHorizon).multiply(new BigDecimal("0.05")).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO(
                "FX_EXPOSURE",
                isAr ? "تقلبات العملات الأجنبية (±5%)" : "Foreign Currency Exposure (±5%)",
                fxSwing5.negate(), fxSwing5, fxSwing5.multiply(BigDecimal.valueOf(2))
        ));

        // 4. Receivables Non-Collection / Severe Delay Risk (25% of open AR delayed past horizon)
        BigDecimal arRisk = base.totalOpenAr().multiply(new BigDecimal("0.25")).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO(
                "RECEIVABLES_SLIPPAGE",
                isAr ? "تأخر تحصيل 25% من الفواتير المفتوحة" : "25% Open Receivables Slippage",
                arRisk.negate(), BigDecimal.ZERO, arRisk
        ));

        list.sort((a, b) -> b.maxSwingEndingCash().compareTo(a.maxSwingEndingCash()));
        return list;
    }

    private List<ForecastVsActualRowDTO> computeForecastVsActual(UUID businessId, List<MonthlyProjectionRowDTO> projected) {
        YearMonth currentYm = YearMonth.from(LocalDate.now());
        List<ForecastVsActualRowDTO> rows = new ArrayList<>();
        for (MonthlyProjectionRowDTO p : projected) {
            YearMonth ym = YearMonth.parse(p.month());
            if (ym.isAfter(currentYm)) continue;
            LocalDate start = ym.atDay(1);
            LocalDate end = ym.equals(currentYm) ? LocalDate.now() : ym.atEndOfMonth();

            BigDecimal actIn = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    businessId, "INCOME", start, end
            )).setScale(2, RoundingMode.HALF_UP);
            BigDecimal actOut = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    businessId, "EXPENSE", start, end
            )).setScale(2, RoundingMode.HALF_UP);
            BigDecimal actNet = actIn.subtract(actOut).setScale(2, RoundingMode.HALF_UP);
            BigDecimal netVariance = actNet.subtract(p.scenarioNet()).setScale(2, RoundingMode.HALF_UP);

            rows.add(new ForecastVsActualRowDTO(
                    p.month(),
                    p.scenarioInflow(),
                    actIn,
                    p.scenarioOutflow(),
                    actOut,
                    p.scenarioNet(),
                    actNet,
                    netVariance,
                    ym.isBefore(currentYm)
            ));
        }
        return rows;
    }

    private LedgerBaseline loadBaseline(Business business) {
        UUID bizId = business.getId();
        String currency = normalizeCurrency(business.getCurrency(), "USD");
        YearMonth currentYm = YearMonth.from(LocalDate.now());

        // Trailing 6 complete months for variance (sigma) + last 3 complete months for run-rate avg
        List<Double> revSamples = new ArrayList<>(6);
        List<Double> expSamples = new ArrayList<>(6);
        BigDecimal sumRev3m = BigDecimal.ZERO;
        BigDecimal sumExp3m = BigDecimal.ZERO;

        for (int back = 1; back <= 6; back++) {
            YearMonth ym = currentYm.minusMonths(back);
            BigDecimal r = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "INCOME", ym.atDay(1), ym.atEndOfMonth()
            ));
            BigDecimal e = safe(transactionRepository.sumCompletedAmountByBusinessAndTypeAndDateRange(
                    bizId, "EXPENSE", ym.atDay(1), ym.atEndOfMonth()
            ));
            if (back <= 3) {
                sumRev3m = sumRev3m.add(r);
                sumExp3m = sumExp3m.add(e);
            }
            if (r.compareTo(BigDecimal.ZERO) > 0 || e.compareTo(BigDecimal.ZERO) > 0) {
                revSamples.add(r.doubleValue());
                expSamples.add(e.doubleValue());
            }
        }

        BigDecimal avgRev = sumRev3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
        BigDecimal avgExp = sumExp3m.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);

        String sigmaSource;
        BigDecimal revSigma;
        BigDecimal expSigma;
        if (revSamples.size() >= 3) {
            sigmaSource = "HISTORICAL_6M_SIGMA";
            revSigma = bd(sampleStdDev(revSamples));
            expSigma = bd(sampleStdDev(expSamples));
        } else {
            sigmaSource = "FALLBACK_CV_12PCT";
            revSigma = avgRev.multiply(new BigDecimal("0.12")).setScale(2, RoundingMode.HALF_UP);
            expSigma = avgExp.multiply(new BigDecimal("0.12")).setScale(2, RoundingMode.HALF_UP);
        }

        List<RecurringTransaction> recurringRules = safeList(recurringRepository.findAllByBusinessId(bizId));
        BigDecimal recIn = BigDecimal.ZERO;
        BigDecimal recOut = BigDecimal.ZERO;
        for (RecurringTransaction r : recurringRules) {
            if (!r.isActive() || r.getAmount() == null) continue;
            BigDecimal m = toMonthlyEquivalent(r.getAmount(), r.getFrequency().name());
            if ("INCOME".equalsIgnoreCase(r.getType())) recIn = recIn.add(m);
            else recOut = recOut.add(m);
        }

        List<Invoice> allInvoices = safeList(invoiceRepository.findAllByBusinessIdWithCustomer(bizId));
        List<Invoice> openInvoices = new ArrayList<>();
        BigDecimal totalOpenAr = BigDecimal.ZERO;
        LocalDate today = LocalDate.now();
        for (Invoice inv : allInvoices) {
            InvoiceStatus eff = inv.computeEffectiveStatus(today);
            if (!eff.isPayable()) continue;
            BigDecimal out = safe(inv.getOutstandingBalance());
            if (out.compareTo(BigDecimal.ZERO) > 0) {
                openInvoices.add(inv);
                totalOpenAr = totalOpenAr.add(out);
            }
        }

        List<Customer> customers = safeList(customerRepository.findAllActiveByBusinessId(bizId));
        CurrencyIntelligenceResponseDTO fxIntel = currencyIntelligenceService != null
                ? currencyIntelligenceService.buildIntelligenceForBusiness(business, false, false)
                : null;

        return new LedgerBaseline(
                currency,
                avgRev,
                avgExp,
                recIn.setScale(2, RoundingMode.HALF_UP),
                recOut.setScale(2, RoundingMode.HALF_UP),
                totalOpenAr.setScale(2, RoundingMode.HALF_UP),
                revSigma,
                expSigma,
                sigmaSource,
                openInvoices,
                customers,
                fxIntel
        );
    }

    private BigDecimal estimateCustomerMonthlyRevenue(UUID businessId, UUID customerId, String customerName) {
        LocalDate cutoff = LocalDate.now().minusDays(90);
        BigDecimal totalPaid90 = BigDecimal.ZERO;
        for (Invoice inv : safeList(invoiceRepository.findAllByBusinessIdWithCustomer(businessId))) {
            if (!matchesCustomer(inv, customerId, customerName)) continue;
            if (inv.getIssueDate() != null && !inv.getIssueDate().isBefore(cutoff)) {
                totalPaid90 = totalPaid90.add(safe(inv.getTotalAmount()));
            }
        }
        return totalPaid90.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
    }

    private boolean matchesCustomer(Invoice inv, UUID customerId, String customerName) {
        if (inv.getCustomer() == null) return false;
        if (customerId != null && customerId.equals(inv.getCustomer().getId())) return true;
        return customerName != null && !customerName.isBlank()
                && inv.getCustomer().getName() != null
                && inv.getCustomer().getName().toLowerCase(Locale.ROOT).contains(customerName.toLowerCase(Locale.ROOT));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Gemma 4 Strategic Decision Brief & Comparison Narrative
    // ═══════════════════════════════════════════════════════════════════════

    private record BriefResolution(String text, String model, String status) {}
    private record ComparisonBrief(String text, String model, String status) {}

    private BriefResolution resolveScenarioAiBrief(
            Business business,
            AiScenario persisted,
            String name,
            String preset,
            String currency,
            int months,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netImpact,
            BigDecimal lowestCash,
            double deficitProb,
            Integer breakevenMonth,
            BigDecimal reqUplift,
            List<SensitivityDriverDTO> drivers,
            boolean isAr,
            boolean forceRefresh
    ) {
        if (persisted != null && !forceRefresh) {
            String stored = isAr ? persisted.getAiBriefAr() : persisted.getAiBriefEn();
            if (stored != null && !stored.isBlank()) {
                return new BriefResolution(stored, persisted.getAiModel(), "READY");
            }
        }
        if (modelGateway == null || aiProperties == null || !aiProperties.isEnabled()) {
            return new BriefResolution(null, null, "UNAVAILABLE");
        }

        String sig = Integer.toHexString(Objects.hash(name, preset, currency, months, endingScenario, lowestCash, deficitProb));
        String cacheKey = "decision_brief:" + business.getId() + ":" + (isAr ? "ar" : "en") + ":" + sig;
        if (!forceRefresh) {
            BriefResolution hit = readCachedBrief(cacheKey);
            if (hit != null) return hit;
        }

        if (aiExecutor != null) {
            if (!inFlightBriefs.add(cacheKey)) {
                return new BriefResolution(null, aiProperties.getChatModel(), "GENERATING");
            }
            List<String> memories = loadDecisionMemories(business.getId());
            StringBuilder prompt = new StringBuilder();
            prompt.append("Business: ").append(business.getName()).append(" | Scenario: ").append(name)
                  .append(" (").append(preset).append(", ").append(months).append("m, ").append(currency).append(")\n")
                  .append("Baseline Ending: ").append(endingBaseline).append(" | Scenario Ending: ").append(endingScenario)
                  .append(" | Net Delta: ").append(netImpact).append(" | Lowest Trough: ").append(lowestCash)
                  .append(" | Monte Carlo Deficit Risk: ").append(deficitProb).append("%")
                  .append(" | Monthly Revenue Uplift Needed: ").append(reqUplift)
                  .append(" | Breakeven Month: ").append(breakevenMonth != null ? breakevenMonth : "None within horizon").append("\n");
            if (!drivers.isEmpty()) {
                prompt.append("Top sensitivity driver: ").append(drivers.get(0).label())
                      .append(" (swing ").append(drivers.get(0).maxSwingEndingCash()).append(" ").append(currency).append(")\n");
            }
            if (!memories.isEmpty()) {
                prompt.append("Business Memory Constraints:\n");
                memories.forEach(m -> prompt.append("- ").append(m).append("\n"));
            }
            prompt.append(isAr ? "اكتب ملخص قرار تنفيذي موجز (2-3 جمل) بالعربية فقط مع توصية عملية واضحة." : "Write a crisp 2-3 sentence executive decision brief in English with one concrete mitigation lever.");

            aiExecutor.execute(() -> {
                try {
                    GatewayHealth h = modelGateway.checkHealth();
                    if (!h.reachable() || !h.chatModelReady()) return;
                    GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                            aiProperties.getChatModel(),
                            List.of(
                                    GatewayMessage.system(isAr
                                            ? "أنت المدير المالي الذكي لمنصة AFAB Decision Lab. لا تغيّر أي أرقام معطاة."
                                            : "You are AFAB Decision Lab's CFO strategist. Never alter any provided figures."),
                                    GatewayMessage.user(prompt.toString())
                            ),
                            List.of(), 4096, 300, false
                    ));
                    if (res != null && res.content() != null && !res.content().isBlank()) {
                        String clean = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                        if (!clean.isBlank()) {
                            writeCachedBrief(cacheKey, clean, aiProperties.getChatModel());
                        }
                    }
                } catch (Exception e) {
                    log.debug("Async Decision Lab brief failed cleanly: {}", e.getMessage());
                } finally {
                    inFlightBriefs.remove(cacheKey);
                }
            });
            return new BriefResolution(null, aiProperties.getChatModel(), "GENERATING");
        }
        return new BriefResolution(null, null, "UNAVAILABLE");
    }

    private ComparisonBrief resolveComparisonAiBrief(
            Business business,
            List<DecisionLabSimulationResultDTO> simulated,
            boolean isAr,
            boolean forceRefresh
    ) {
        if (modelGateway == null || aiProperties == null || !aiProperties.isEnabled()) {
            return new ComparisonBrief(null, null, "UNAVAILABLE");
        }
        String sig = Integer.toHexString(simulated.stream().map(DecisionLabSimulationResultDTO::scenarioId).toList().hashCode());
        String cacheKey = "decision_compare:" + business.getId() + ":" + (isAr ? "ar" : "en") + ":" + sig;
        if (!forceRefresh) {
            BriefResolution hit = readCachedBrief(cacheKey);
            if (hit != null) return new ComparisonBrief(hit.text(), hit.model(), "READY");
        }

        if (aiExecutor != null) {
            if (!inFlightBriefs.add(cacheKey)) {
                return new ComparisonBrief(null, aiProperties.getChatModel(), "GENERATING");
            }
            StringBuilder p = new StringBuilder("Compare these strategic cashflow scenarios for " + business.getName() + ":\n");
            for (DecisionLabSimulationResultDTO s : simulated) {
                p.append("- ").append(s.name()).append(": verdict=").append(s.verdict())
                 .append(", ending=").append(s.endingScenario()).append(" ").append(s.baseCurrency())
                 .append(", trough=").append(s.lowestCashPoint()).append(", deficitProb=").append(s.deficitProbabilityPct()).append("%\n");
            }
            p.append(isAr ? "أجب بالعربية في 2-3 جمل تحدد أي سيناريو أكثر أماناً ولماذا." : "Compare tradeoffs cleanly in 2-3 English sentences naming the lowest-risk path.");

            aiExecutor.execute(() -> {
                try {
                    GatewayHealth h = modelGateway.checkHealth();
                    if (!h.reachable() || !h.chatModelReady()) return;
                    GatewayChatResponse res = modelGateway.chat(new GatewayChatRequest(
                            aiProperties.getChatModel(),
                            List.of(
                                    GatewayMessage.system(isAr ? "أنت مستشار مالي موضوعي في AFAB." : "You are an objective AFAB financial strategist."),
                                    GatewayMessage.user(p.toString())
                            ),
                            List.of(), 4096, 280, false
                    ));
                    if (res != null && res.content() != null && !res.content().isBlank()) {
                        String clean = THINK_BLOCK.matcher(res.content()).replaceAll("").trim();
                        if (!clean.isBlank()) {
                            writeCachedBrief(cacheKey, clean, aiProperties.getChatModel());
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    inFlightBriefs.remove(cacheKey);
                }
            });
            return new ComparisonBrief(null, aiProperties.getChatModel(), "GENERATING");
        }
        return new ComparisonBrief(null, null, "UNAVAILABLE");
    }

    private BriefResolution readCachedBrief(String key) {
        CachedBrief local = localBriefCache.get(key);
        if (local != null && local.expiresAt().isAfter(Instant.now())) {
            return new BriefResolution(local.text(), local.model(), "READY");
        }
        if (redisTemplate != null) {
            try {
                String raw = redisTemplate.opsForValue().get("afab:ai:" + key);
                if (raw != null && raw.contains("|")) {
                    int idx = raw.indexOf('|');
                    String m = raw.substring(0, idx);
                    String txt = raw.substring(idx + 1);
                    localBriefCache.put(key, new CachedBrief(txt, m, Instant.now().plus(AI_CACHE_TTL)));
                    return new BriefResolution(txt, m, "READY");
                }
            } catch (Exception ignored) {}
        }
        return null;
    }

    private void writeCachedBrief(String key, String text, String model) {
        localBriefCache.put(key, new CachedBrief(text, model, Instant.now().plus(AI_CACHE_TTL)));
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set("afab:ai:" + key, model + "|" + text, AI_CACHE_TTL);
            } catch (Exception ignored) {}
        }
    }

    private List<String> loadDecisionMemories(UUID businessId) {
        if (memoryRepository == null) return List.of();
        try {
            return memoryRepository.findByBusinessIdAndStatus(businessId, "APPROVED")
                    .stream()
                    .filter(m -> Set.of("DECISION_HISTORY", "OPERATIONAL_CONSTRAINT", "BUSINESS_PROFILE").contains(m.getMemoryType()))
                    .limit(4)
                    .map(m -> m.getTitle() + ": " + m.getContent())
                    .toList();
        } catch (Exception e) {
            return List.of();
        }
    }

    private ScenarioSummaryDTO toSummary(AiScenario s) {
        return new ScenarioSummaryDTO(
                s.getId(),
                s.getName(),
                s.getPresetType(),
                s.getBaseCurrency(),
                s.getHorizonMonths(),
                s.getBaselineStartYm(),
                s.getVerdict(),
                s.getEndingBaseline(),
                s.getEndingScenario(),
                s.getNetImpact(),
                s.getLowestCashPoint(),
                s.getDeficitProbabilityPct(),
                s.getBreakevenMonth(),
                s.getRunwayMonths(),
                s.isPinned(),
                s.isArchived(),
                s.getCreatedAt(),
                s.getUpdatedAt()
        );
    }

    private String buildDefaultScenarioName(String preset, String custName, String fxCurr, BigDecimal fxPct, int months, boolean isAr) {
        return switch (preset) {
            case "HIRE_EMPLOYEE" -> isAr ? "توظيف موظف جديد (" + months + " أشهر)" : "Hire New Employee (" + months + "m)";
            case "REVENUE_DROP" -> isAr ? "سيناريو تراجع الإيرادات (" + months + " أشهر)" : "Revenue Drop Stress Test (" + months + "m)";
            case "OPERATING_COST_INCREASE" -> isAr ? "زيادة المصروفات التشغيلية (" + months + " أشهر)" : "Operating Cost Increase (" + months + "m)";
            case "LOSE_MAJOR_CUSTOMER" -> isAr
                    ? "فقدان عميل رئيسي" + (custName != null ? ": " + custName : "")
                    : "Lose Major Customer" + (custName != null ? ": " + custName : "");
            case "CURRENCY_SHOCK" -> isAr
                    ? "صدمة سعر الصرف " + (fxCurr != null ? fxCurr : "FX") + " (" + fxPct + "%)"
                    : "FX Shock " + (fxCurr != null ? fxCurr : "Portfolio") + " (" + fxPct + "%)";
            case "PAYMENT_DELAY" -> isAr
                    ? "تأخر تحصيل الفواتير" + (custName != null ? ": " + custName : "")
                    : "Payment Delay Impact" + (custName != null ? ": " + custName : "");
            default -> isAr ? "محاكاة استراتيجية مركبة (" + months + " أشهر)" : "Composite Strategy Simulation (" + months + "m)";
        };
    }

    private String normalizePreset(String raw) {
        if (raw == null || raw.isBlank()) return "CUSTOM_COMPOSITE";
        String up = raw.toUpperCase(Locale.ROOT).trim();
        return VALID_PRESETS.contains(up) ? up : "CUSTOM_COMPOSITE";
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

    private BigDecimal safe(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private BigDecimal nonNeg(BigDecimal val) {
        return val != null ? val.max(BigDecimal.ZERO) : BigDecimal.ZERO;
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private int clampInt(Integer val, int def, int min, int max) {
        if (val == null) return def;
        return Math.min(max, Math.max(min, val));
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
}
