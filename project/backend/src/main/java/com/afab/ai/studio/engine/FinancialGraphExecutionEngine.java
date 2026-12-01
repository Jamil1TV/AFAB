package com.afab.ai.studio.engine;

import com.afab.ai.domain.AiStagedAttachment;
import com.afab.ai.dto.AiDecisionLabDTOs.MonthlyProjectionRowDTO;
import com.afab.ai.dto.AiDecisionLabDTOs.SensitivityDriverDTO;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.ai.studio.model.FinancialPortType;
import com.afab.ai.studio.model.StudioRuntimeValue.*;
import com.afab.customers.domain.Customer;
import com.afab.finance.currency.CurrencyIntelligenceDTOs.CurrencyExposureItemDTO;
import com.afab.finance.currency.ExchangeRateService.FxQuote;
import com.afab.finance.domain.Transaction;
import com.afab.invoices.domain.Invoice;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Deterministic topological DAG execution engine for AFAB Decision Flow Studio.
 * Executes all 36 registered node types using BigDecimal + reproducible seeded Monte Carlo,
 * enforcing currency preservation and capturing complete per-node audit traces.
 */
@Component
public class FinancialGraphExecutionEngine {

    public record NodeExecutionRecord(
            String nodeId,
            String nodeType,
            String nodeLabel,
            int executionOrder,
            String status,
            Map<String, Object> inputsSummary,
            Map<String, Object> outputsSummary,
            String formulaDescription,
            List<AiEvidenceItem> evidence,
            List<String> warnings,
            String errorMessage,
            long durationMs
    ) {}

    public record ExecutedStudioGraph(
            boolean succeeded,
            String errorMessage,
            SnapshotMetadataDTO snapshotMetadata,
            StudioRunResultPayloadDTO resultPayload,
            List<NodeExecutionRecord> nodeTraces,
            long monteCarloSeed,
            int monteCarloPaths
    ) {}

    private final DecisionStudioRegistry registry;
    private final SafeFormulaEvaluator formulaEvaluator;
    private final StudioSnapshotLoader snapshotLoader;

    public FinancialGraphExecutionEngine(
            DecisionStudioRegistry registry,
            SafeFormulaEvaluator formulaEvaluator,
            StudioSnapshotLoader snapshotLoader
    ) {
        this.registry = registry;
        this.formulaEvaluator = formulaEvaluator;
        this.snapshotLoader = snapshotLoader;
    }

    public ExecutedStudioGraph execute(
            StudioGraphDocument doc,
            GraphValidationReport validation,
            LoadedBusinessSnapshot snap,
            StudioVariant variant,
            Long requestedSeed,
            Integer requestedMcPaths,
            boolean isAr
    ) {
        long seed = requestedSeed != null && requestedSeed > 0
                ? requestedSeed
                : Math.abs((long) Objects.hash(snap.businessId(), doc.name(), snap.baseCurrency(), snap.horizonMonths()));
        if (seed == 0L) seed = 42L;
        int defaultMcPaths = requestedMcPaths != null ? Math.max(100, Math.min(5000, requestedMcPaths)) : 1000;

        SnapshotMetadataDTO snapshotMeta = buildSnapshotMeta(snap, isAr);

        if (validation == null || !validation.valid()) {
            String errSummary = validation != null && !validation.issues().isEmpty()
                    ? validation.issues().stream()
                        .filter(i -> "ERROR".equals(i.severity()))
                        .map(i -> isAr ? i.messageAr() : i.messageEn())
                        .findFirst().orElse("Validation failed")
                    : "Graph validation failed";
            return new ExecutedStudioGraph(false, errSummary, snapshotMeta, null, List.of(), seed, defaultMcPaths);
        }

        Map<String, StudioNode> nodeMap = new LinkedHashMap<>();
        for (StudioNode n : doc.nodes()) nodeMap.put(n.id(), n);

        Map<String, Map<String, StudioEdge>> incomingByNodeAndPort = new HashMap<>();
        if (doc.edges() != null) {
            for (StudioEdge e : doc.edges()) {
                incomingByNodeAndPort
                        .computeIfAbsent(e.targetNodeId(), k -> new HashMap<>())
                        .put(e.targetPortId(), e);
            }
        }

        Map<String, Map<String, Object>> variantOverrides = variant != null && variant.nodeParameterOverrides() != null
                ? variant.nodeParameterOverrides()
                : Map.of();

        // Runtime output store: nodeId -> (portId -> TypedPortValue)
        Map<String, Map<String, TypedPortValue>> outputsStore = new LinkedHashMap<>();
        List<NodeExecutionRecord> traces = new ArrayList<>();
        ScenarioResultVal primaryScenario = null;
        List<StudioKpiItemDTO> kpiItems = new ArrayList<>();
        Map<String, Object> customNodeOutputs = new LinkedHashMap<>();
        String collectedAiBrief = null;
        int executedMcPaths = defaultMcPaths;

        int order = 0;
        for (String nodeId : validation.topologicalOrder()) {
            order++;
            StudioNode rawNode = nodeMap.get(nodeId);
            if (rawNode == null) continue;
            NodeTypeDescriptor desc = registry.findNode(rawNode.type()).orElse(null);
            if (desc == null) continue;

            long tStartNs = System.nanoTime();
            String label = rawNode.label() != null && !rawNode.label().isBlank() ? rawNode.label() : desc.titleEn();

            if (Boolean.TRUE.equals(rawNode.disabled())) {
                traces.add(new NodeExecutionRecord(
                        nodeId, desc.type(), label, order, "SKIPPED",
                        Map.of(), Map.of(), "Node bypassed by user configuration", List.of(),
                        List.of("Node disabled/bypassed"), null, 0L
                ));
                continue;
            }

            // Merge base parameters + variant overrides
            Map<String, Object> mergedParams = mergeParameters(desc, rawNode.parameters(), variantOverrides.get(nodeId));

            // Collect resolved input port values from upstream nodes
            Map<String, TypedPortValue> inputs = new LinkedHashMap<>();
            Map<String, Object> inputsSummary = new LinkedHashMap<>();
            Map<String, StudioEdge> incomingEdges = incomingByNodeAndPort.getOrDefault(nodeId, Map.of());
            for (Map.Entry<String, StudioEdge> entry : incomingEdges.entrySet()) {
                StudioEdge e = entry.getValue();
                Map<String, TypedPortValue> srcOuts = outputsStore.get(e.sourceNodeId());
                if (srcOuts != null && srcOuts.containsKey(e.sourcePortId())) {
                    TypedPortValue val = srcOuts.get(e.sourcePortId());
                    inputs.put(entry.getKey(), val);
                    inputsSummary.put(entry.getKey(), summarizePort(val));
                }
            }

            try {
                List<String> warnings = new ArrayList<>();
                List<AiEvidenceItem> evidence = new ArrayList<>();
                StringBuilder formulaNote = new StringBuilder();

                Map<String, TypedPortValue> nodeOuts = executeSingleNode(
                        rawNode, desc, mergedParams, inputs, snap, seed, defaultMcPaths,
                        formulaNote, warnings, evidence, isAr
                );

                // Track MC path override & scenario outputs
                if ("afab.sim.monte_carlo".equals(desc.type())) {
                    executedMcPaths = intParam(mergedParams, "paths", defaultMcPaths);
                }
                for (TypedPortValue outVal : nodeOuts.values()) {
                    if (outVal.payload() instanceof ScenarioResultVal sr) {
                        primaryScenario = sr;
                    }
                }
                if ("afab.output.kpi_card".equals(desc.type())) {
                    StudioKpiItemDTO kpi = buildKpiItem(nodeId, label, mergedParams, inputs, isAr);
                    if (kpi != null) kpiItems.add(kpi);
                }
                if ("afab.ai.explain_brief".equals(desc.type()) && nodeOuts.containsKey("briefText")) {
                    Object b = nodeOuts.get("briefText").payload();
                    if (b != null) collectedAiBrief = String.valueOf(b);
                }

                Map<String, Object> outputsSummary = new LinkedHashMap<>();
                nodeOuts.forEach((k, v) -> outputsSummary.put(k, summarizePort(v)));
                customNodeOutputs.put(nodeId, outputsSummary);

                outputsStore.put(nodeId, nodeOuts);
                long durMs = Math.max(0L, (System.nanoTime() - tStartNs) / 1_000_000L);
                String status = warnings.isEmpty() ? "SUCCEEDED" : "WARNING";
                traces.add(new NodeExecutionRecord(
                        nodeId, desc.type(), label, order, status,
                        inputsSummary, outputsSummary, formulaNote.toString(), evidence, warnings, null, durMs
                ));
            } catch (Exception ex) {
                long durMs = Math.max(0L, (System.nanoTime() - tStartNs) / 1_000_000L);
                traces.add(new NodeExecutionRecord(
                        nodeId, desc.type(), label, order, "FAILED",
                        inputsSummary, Map.of(), "", List.of(), List.of(), ex.getMessage(), durMs
                ));
                return new ExecutedStudioGraph(
                        false,
                        "Node '" + label + "' (" + nodeId + ") failed: " + ex.getMessage(),
                        snapshotMeta,
                        null,
                        traces,
                        seed,
                        executedMcPaths
                );
            }
        }

        // Synthesize fallback scenario payload if graph ended at profitability/arithmetic without cashflow_projection
        if (primaryScenario == null) {
            primaryScenario = synthesizeBasicScenario(snap, kpiItems);
        }
        if (kpiItems.isEmpty() && primaryScenario != null) {
            kpiItems = buildDefaultKpiDeck(primaryScenario, isAr);
        }

        StudioRunResultPayloadDTO payload = new StudioRunResultPayloadDTO(
                primaryScenario.verdict(),
                primaryScenario.startingCash(),
                primaryScenario.startingCashSource(),
                primaryScenario.endingBaseline(),
                primaryScenario.endingScenario(),
                primaryScenario.netImpact(),
                primaryScenario.lowestCashPoint(),
                primaryScenario.lowestCashMonth(),
                primaryScenario.deficitProbabilityPct(),
                primaryScenario.p10Ending(),
                primaryScenario.p50Ending(),
                primaryScenario.p90Ending(),
                primaryScenario.breakevenMonth(),
                primaryScenario.requiredMonthlyUplift(),
                primaryScenario.runwayMonths(),
                primaryScenario.operatingMarginPct(),
                kpiItems,
                primaryScenario.rows(),
                primaryScenario.sensitivityDrivers(),
                customNodeOutputs,
                collectedAiBrief,
                collectedAiBrief != null ? "deterministic-trace-v1" : null,
                collectedAiBrief != null ? "READY" : "NONE"
        );

        return new ExecutedStudioGraph(true, null, snapshotMeta, payload, traces, seed, executedMcPaths);
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Execution Handlers for All 36 Registered Node Types
    // ═══════════════════════════════════════════════════════════════════════

    private Map<String, TypedPortValue> executeSingleNode(
            StudioNode node,
            NodeTypeDescriptor desc,
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            long seed,
            int defaultMcPaths,
            StringBuilder formulaNote,
            List<String> warnings,
            List<AiEvidenceItem> evidence,
            boolean isAr
    ) {
        String baseCurr = snap.baseCurrency();
        int horizon = snap.horizonMonths();
        Map<String, TypedPortValue> out = new LinkedHashMap<>();

        switch (desc.type()) {
            // ── A. Data Sources ──────────────────────────────────────────────
            case "afab.data.baseline" -> {
                int lookback = intParam(params, "lookbackMonths", 3);
                BigDecimal reserve = bdParam(params, "startingCashOverride", BigDecimal.ZERO).max(BigDecimal.ZERO);
                boolean isUserReserve = reserve.compareTo(BigDecimal.ZERO) > 0;

                BigDecimal avgRev = computeAverageTrailing(snap.historicalRevByYm(), lookback).max(snap.recurringMonthlyIn());
                BigDecimal avgExp = computeAverageTrailing(snap.historicalExpByYm(), lookback).max(snap.recurringMonthlyOut());

                MoneySeriesVal revSeries = uniformSeries(snap.startYm(), horizon, baseCurr, avgRev, false);
                MoneySeriesVal expSeries = uniformSeries(snap.startYm(), horizon, baseCurr, avgExp, false);

                formulaNote.append("Avg trailing ").append(lookback).append("m completed root transactions (INCOME=")
                        .append(avgRev).append(", EXPENSE=").append(avgExp).append(" ")
                        .append(baseCurr).append("); starting reserve=").append(reserve)
                        .append(isUserReserve ? " [USER_ASSUMPTION]" : " [NONE_FLOW_ONLY]");

                if (!isUserReserve) {
                    warnings.add(isAr ? "توقعات التدفقات النقدية فقط بدون رصيد بنكي افتتاحي"
                            : "Flow-only baseline: bank opening balance not included unless reserve entered.");
                }
                evidence.add(new AiEvidenceItem("SUMMARY", snap.businessId().toString(),
                        isAr ? "خط الأساس للأعمال" : "Business Trailing Baseline",
                        baseCurr,
                        avgRev.subtract(avgExp), baseCurr, snap.startYm().toString(), "/dashboard/reports"));

                DataTableVal tbl = new DataTableVal("Baseline Summary", baseCurr,
                        List.of("Metric", "Amount", "Currency", "Source"),
                        List.of(
                                Map.of("Metric", "Monthly Revenue Avg", "Amount", avgRev, "Currency", baseCurr, "Source", "LEDGER_ROOT_COMPLETED"),
                                Map.of("Metric", "Monthly Expense Avg", "Amount", avgExp, "Currency", baseCurr, "Source", "LEDGER_ROOT_COMPLETED"),
                                Map.of("Metric", "Starting Reserve Buffer", "Amount", reserve, "Currency", baseCurr, "Source", isUserReserve ? "USER_ASSUMPTION" : "NONE")
                        ));

                out.put("cashReserve", moneyPort(reserve, baseCurr, isUserReserve));
                out.put("monthlyRevenueSeries", seriesPort(revSeries));
                out.put("monthlyExpenseSeries", seriesPort(expSeries));
                out.put("baseCurrency", new TypedPortValue(FinancialPortType.CURRENCY_CODE, baseCurr, baseCurr, false));
                out.put("baselineTable", new TypedPortValue(FinancialPortType.DATA_TABLE, tbl, baseCurr, false));
            }
            case "afab.data.transactions" -> {
                String flowType = strParam(params, "flowType", "EXPENSE").toUpperCase(Locale.ROOT);
                String catKw = strParam(params, "categoryKeyword", "").trim().toLowerCase(Locale.ROOT);
                int lookback = intParam(params, "lookbackMonths", 6);
                LocalDate cutoff = LocalDate.now().minusMonths(lookback);
                BigDecimal total = BigDecimal.ZERO;
                List<Map<String, Object>> tableRows = new ArrayList<>();
                for (Transaction t : snap.recentTransactions()) {
                    if (t.getTransactionDate() != null && t.getTransactionDate().isBefore(cutoff)) continue;
                    if (!flowType.equalsIgnoreCase(t.getType())) continue;
                    String cname = t.getCategory() != null ? t.getCategory().getName() : "Uncategorized";
                    if (!catKw.isEmpty() && !cname.toLowerCase(Locale.ROOT).contains(catKw)) continue;
                    BigDecimal amt = safe(t.getConvertedAmount() != null ? t.getConvertedAmount() : t.getAmount());
                    total = total.add(amt);
                    if (tableRows.size() < 25) {
                        tableRows.add(Map.of(
                                "Date", String.valueOf(t.getTransactionDate()),
                                "Category", cname,
                                "Amount", amt,
                                "Currency", baseCurr
                        ));
                    }
                    if (evidence.size() < 3) {
                        evidence.add(new AiEvidenceItem("TRANSACTION", t.getId().toString(),
                                t.getDescription(), cname, amt, baseCurr, String.valueOf(t.getTransactionDate()), "/dashboard/transactions"));
                    }
                }
                BigDecimal monthlyAvg = total.divide(BigDecimal.valueOf(Math.max(1, lookback)), 2, RoundingMode.HALF_UP);
                formulaNote.append("Filtered COMPLETED root ").append(flowType).append(" over ").append(lookback)
                        .append("m (total=").append(total).append(", avg=").append(monthlyAvg).append(" ").append(baseCurr).append(")");
                out.put("monthlyTotalSeries", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, monthlyAvg, false)));
                out.put("totalAmount", moneyPort(total.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
                out.put("rows", new TypedPortValue(FinancialPortType.DATA_TABLE,
                        new DataTableVal("Transactions (" + flowType + ")", baseCurr, List.of("Date", "Category", "Amount", "Currency"), tableRows),
                        baseCurr, false));
            }
            case "afab.data.invoices" -> {
                String scope = strParam(params, "scope", "OPEN").toUpperCase(Locale.ROOT);
                LocalDate today = LocalDate.now();
                List<InvoiceRow> rows = new ArrayList<>();
                BigDecimal totalBase = BigDecimal.ZERO;
                Map<YearMonth, BigDecimal> sched = new HashMap<>();

                for (Invoice inv : snap.openInvoices()) {
                    boolean overdue = inv.getDueDate() != null && inv.getDueDate().isBefore(today);
                    if ("OVERDUE".equals(scope) && !overdue) continue;
                    String cur = normalizeCurrency(inv.getCurrency(), baseCurr);
                    FxQuote quote = snapshotLoader.resolvePinnedQuote(snap, cur);
                    BigDecimal orig = safe(inv.getOutstandingBalance());
                    BigDecimal inBase = orig.multiply(quote.rate()).setScale(2, RoundingMode.HALF_UP);
                    totalBase = totalBase.add(inBase);

                    YearMonth ym = inv.getDueDate() != null && !inv.getDueDate().isBefore(today)
                            ? YearMonth.from(inv.getDueDate())
                            : snap.startYm();
                    sched.merge(ym, inBase, BigDecimal::add);

                    int daysUntil = inv.getDueDate() != null ? (int) ChronoUnit.DAYS.between(today, inv.getDueDate()) : 0;
                    rows.add(new InvoiceRow(
                            inv.getId(),
                            inv.getCustomer() != null ? inv.getCustomer().getId() : null,
                            inv.getCustomer() != null ? inv.getCustomer().getName() : "Customer",
                            cur, orig, quote.rate(), inBase, ym.toString(), daysUntil
                    ));
                    if (evidence.size() < 3) {
                        evidence.add(new AiEvidenceItem("INVOICE", inv.getId().toString(),
                                inv.getInvoiceNumber(), cur, inBase, baseCurr,
                                inv.getDueDate() != null ? inv.getDueDate().toString() : "", "/dashboard/invoices"));
                    }
                }

                List<SeriesPoint> pts = new ArrayList<>(horizon);
                for (int i = 0; i < horizon; i++) {
                    YearMonth ym = snap.startYm().plusMonths(i);
                    pts.add(new SeriesPoint(ym.toString(), i + 1, sched.getOrDefault(ym, BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Loaded ").append(rows.size()).append(" ").append(scope).append(" invoices converted at pinned FX spot total=")
                        .append(totalBase).append(" ").append(baseCurr);

                out.put("invoices", new TypedPortValue(FinancialPortType.INVOICE_SET, new InvoiceSetVal(baseCurr, rows), baseCurr, false));
                out.put("totalOpenAr", moneyPort(totalBase.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
                out.put("arSchedule", seriesPort(new MoneySeriesVal(baseCurr, pts, false)));
            }
            case "afab.data.collections" -> {
                formulaNote.append("90-day invoice collections=").append(snap.collected90d()).append(" ").append(baseCurr)
                        .append(", avg overdue delay=").append(snap.avgCollectionDelayDays()).append("d");
                BigDecimal monthlyCol = snap.collected90d().divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
                out.put("collectedAmount", moneyPort(snap.collected90d(), baseCurr, false));
                out.put("collectionSeries", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, monthlyCol, false)));
                out.put("avgDelayDays", numberPort(snap.avgCollectionDelayDays(), false));
            }
            case "afab.data.customers" -> {
                int limit = intParam(params, "limitCount", 20);
                Map<UUID, BigDecimal> revByCust = new HashMap<>();
                Map<UUID, BigDecimal> arByCust = new HashMap<>();
                LocalDate cut90 = LocalDate.now().minusDays(90);
                BigDecimal totalCustRev = BigDecimal.ZERO;
                for (Invoice inv : snap.allInvoices()) {
                    if (inv.getCustomer() == null) continue;
                    UUID cid = inv.getCustomer().getId();
                    if (inv.getIssueDate() != null && !inv.getIssueDate().isBefore(cut90)) {
                        BigDecimal paid = safe(inv.getPaidAmount());
                        revByCust.merge(cid, paid, BigDecimal::add);
                    }
                    if (snap.openInvoices().contains(inv)) {
                        arByCust.merge(cid, safe(inv.getOutstandingBalance()), BigDecimal::add);
                    }
                }
                List<CustomerRow> cRows = new ArrayList<>();
                for (Customer c : snap.customers()) {
                    BigDecimal mEst = revByCust.getOrDefault(c.getId(), BigDecimal.ZERO).divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
                    totalCustRev = totalCustRev.add(mEst);
                    cRows.add(new CustomerRow(c.getId(), c.getName(), mEst, arByCust.getOrDefault(c.getId(), BigDecimal.ZERO), baseCurr));
                }
                cRows.sort((a, b) -> b.monthlyRevenueEst().compareTo(a.monthlyRevenueEst()));
                if (cRows.size() > limit) cRows = new ArrayList<>(cRows.subList(0, limit));

                BigDecimal topSharePct = BigDecimal.ZERO;
                if (!cRows.isEmpty() && totalCustRev.compareTo(BigDecimal.ZERO) > 0) {
                    topSharePct = cRows.get(0).monthlyRevenueEst().multiply(BigDecimal.valueOf(100))
                            .divide(totalCustRev, 2, RoundingMode.HALF_UP);
                }
                formulaNote.append("Analyzed ").append(cRows.size()).append(" active customers; top customer share=").append(topSharePct).append("%");
                out.put("customers", new TypedPortValue(FinancialPortType.CUSTOMER_SET, new CustomerSetVal(baseCurr, cRows), baseCurr, false));
                out.put("topCustomerSharePct", pctPort(topSharePct, false));
                out.put("totalCustomerRevenue", moneyPort(totalCustRev.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
            }
            case "afab.data.recurring" -> {
                formulaNote.append("Active monthly recurring rules: IN=").append(snap.recurringMonthlyIn())
                        .append(", OUT=").append(snap.recurringMonthlyOut()).append(" ").append(baseCurr);
                out.put("recurringInSeries", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, snap.recurringMonthlyIn(), false)));
                out.put("recurringOutSeries", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, snap.recurringMonthlyOut(), false)));
                out.put("netMonthlyRecurring", moneyPort(snap.recurringMonthlyIn().subtract(snap.recurringMonthlyOut()), baseCurr, false));
            }
            case "afab.data.budgets" -> {
                BigDecimal budgeted = snap.budgetSummary() != null ? safe(snap.budgetSummary().totalBudgeted()) : BigDecimal.ZERO;
                BigDecimal spent = snap.budgetSummary() != null ? safe(snap.budgetSummary().totalSpent()) : BigDecimal.ZERO;
                BigDecimal utilPct = budgeted.compareTo(BigDecimal.ZERO) > 0
                        ? spent.multiply(BigDecimal.valueOf(100)).divide(budgeted, 2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO;
                formulaNote.append("Active period budgets total=").append(budgeted).append(", spent=").append(spent)
                        .append(" ").append(baseCurr).append(" (").append(utilPct).append("%)");
                DataTableVal tbl = new DataTableVal("Budgets", baseCurr, List.of("Metric", "Value"),
                        List.of(Map.of("Metric", "Total Budget", "Value", budgeted), Map.of("Metric", "Spent", "Value", spent)));
                out.put("totalBudgeted", moneyPort(budgeted.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
                out.put("totalSpent", moneyPort(spent.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
                out.put("utilizationPct", pctPort(utilPct, false));
                out.put("budgetTable", new TypedPortValue(FinancialPortType.DATA_TABLE, tbl, baseCurr, false));
            }
            case "afab.data.fx_exposure" -> {
                String targetCurr = strParam(params, "targetCurrency", "EUR").toUpperCase(Locale.ROOT);
                FxQuote quote = snapshotLoader.resolvePinnedQuote(snap, targetCurr);
                BigDecimal exposureBase = BigDecimal.ZERO;
                List<Map<String, Object>> fxRows = new ArrayList<>();
                if (snap.fxIntelligence() != null && snap.fxIntelligence().exposures() != null) {
                    for (CurrencyExposureItemDTO e : snap.fxIntelligence().exposures()) {
                        if (targetCurr.equalsIgnoreCase(e.currency())) {
                            exposureBase = safe(e.openInvoicesBase()).add(safe(e.recurringAnnualNetBase()).divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP));
                        }
                        fxRows.add(Map.of(
                                "Currency", e.currency(),
                                "SpotToBase", e.spotRateToBase(),
                                "OpenARBase", e.openInvoicesBase(),
                                "Source", e.rateSource()
                        ));
                    }
                }
                formulaNote.append("Pinned FX ").append(targetCurr).append("->").append(baseCurr)
                        .append(" rate=").append(quote.rate()).append(" (source=").append(quote.source()).append(")");
                out.put("fxRate", new TypedPortValue(FinancialPortType.FX_RATE,
                        new FxRateVal(targetCurr, baseCurr, quote.rate(), quote.source(), quote.timestamp(), false), baseCurr, false));
                out.put("openFxExposure", moneyPort(exposureBase.setScale(2, RoundingMode.HALF_UP), baseCurr, false));
                out.put("fxExposureTable", new TypedPortValue(FinancialPortType.DATA_TABLE,
                        new DataTableVal("FX Exposure", baseCurr, List.of("Currency", "SpotToBase", "OpenARBase", "Source"), fxRows),
                        baseCurr, false));
            }
            case "afab.data.historical_trend" -> {
                String metric = strParam(params, "metric", "INCOME").toUpperCase(Locale.ROOT);
                boolean isIncome = "INCOME".equals(metric);
                BigDecimal mean = isIncome ? snap.trailing3mAvgRev() : snap.trailing3mAvgExp();
                BigDecimal sigma = isIncome ? snap.revSigma() : snap.expSigma();
                formulaNote.append("Historical 3m mean=").append(mean).append(" ").append(baseCurr)
                        .append(", sigma=").append(sigma).append(" (").append(snap.sigmaSource()).append(")");
                out.put("series", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, mean, false)));
                out.put("monthlyMean", moneyPort(mean, baseCurr, false));
                out.put("sigma", numberPort(sigma, false));
            }
            case "afab.data.imported_document" -> {
                String attStr = strParam(params, "attachmentId", "");
                BigDecimal fallbackAmt = bdParam(params, "monthlyFallbackAmount", BigDecimal.ZERO).max(BigDecimal.ZERO);
                UUID attId = parseUuid(attStr);
                AiStagedAttachment att = attId != null ? snap.scopedAttachments().get(attId) : null;
                List<Map<String, String>> previewRows = att != null ? extractSimpleCsvPreview(att.getExtractedText()) : List.of();
                BigDecimal avgImported = computeImportedMonthlyNet(previewRows, fallbackAmt);
                String fname = att != null ? att.getOriginalFilename() : "Manual Document Fallback";
                if (att == null) {
                    warnings.add(isAr ? "لم يتم العثور على مرفق؛ تم استخدام القيمة الاحتياطية."
                            : "No staged attachment linked; using manual fallback amount.");
                }
                formulaNote.append("Imported document snapshot from '").append(fname)
                        .append("' (monthly mapped=").append(avgImported).append(" ").append(baseCurr).append(")");

                List<Map<String, Object>> rowObjs = new ArrayList<>();
                previewRows.forEach(r -> rowObjs.add(new LinkedHashMap<>(r)));
                DocumentContextVal dcv = new DocumentContextVal(attId, fname, att != null ? att.getExtractedText() : "", previewRows, baseCurr);
                out.put("documentContext", new TypedPortValue(FinancialPortType.DOCUMENT_CONTEXT, dcv, baseCurr, true));
                out.put("table", new TypedPortValue(FinancialPortType.DATA_TABLE,
                        new DataTableVal("Imported Data: " + fname, baseCurr, List.of("Row"), rowObjs), baseCurr, true));
                out.put("mappedSeries", seriesPort(uniformSeries(snap.startYm(), horizon, baseCurr, avgImported, true)));
                out.put("totalMapped", moneyPort(avgImported.multiply(BigDecimal.valueOf(horizon)), baseCurr, true));
            }

            // ── B. Assumptions & Events ──────────────────────────────────────
            case "afab.assumption.cash_reserve" -> {
                BigDecimal amt = bdParam(params, "amount", BigDecimal.ZERO).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
                formulaNote.append("User hypothetical starting cash reserve = ").append(amt).append(" ").append(baseCurr);
                out.put("cashReserve", moneyPort(amt, baseCurr, true));
            }
            case "afab.assumption.revenue_change" -> {
                MoneySeriesVal baseSeries = requireSeries(inputs, "baseRevenue", snap.startYm(), horizon, baseCurr, snap.trailing3mAvgRev());
                BigDecimal changePct = bdParam(params, "changePct", BigDecimal.ZERO);
                BigDecimal extraMonthly = bdParam(params, "extraMonthlyAmount", BigDecimal.ZERO);
                int startM = intParam(params, "startMonth", 1);
                int ramp = intParam(params, "rampUpMonths", 0);
                int dur = intParam(params, "durationMonths", 0);

                BigDecimal mult = BigDecimal.ONE.add(changePct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP)).max(BigDecimal.ZERO);
                List<SeriesPoint> pts = new ArrayList<>(horizon);
                for (SeriesPoint p : baseSeries.points()) {
                    boolean active = p.monthIndex() >= startM && (dur <= 0 || p.monthIndex() < startM + dur);
                    BigDecimal val = active ? p.amount().multiply(mult) : p.amount();
                    if (active && extraMonthly.compareTo(BigDecimal.ZERO) > 0) {
                        if (ramp <= 0 || p.monthIndex() >= startM + ramp) {
                            val = val.add(extraMonthly);
                        } else {
                            BigDecimal frac = BigDecimal.valueOf(p.monthIndex() - startM + 1).divide(BigDecimal.valueOf(ramp + 1), 4, RoundingMode.HALF_UP);
                            val = val.add(extraMonthly.multiply(frac));
                        }
                    }
                    pts.add(new SeriesPoint(p.ym(), p.monthIndex(), val.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Applied ").append(changePct).append("% + ").append(extraMonthly).append(" ")
                        .append(baseSeries.currency()).append("/mo from M").append(startM);
                out.put("adjustedSeries", seriesPort(new MoneySeriesVal(baseSeries.currency(), pts, true)));
                out.put("deltaPct", pctPort(changePct, true));
                out.put("monthlyDelta", moneyPort(extraMonthly, baseSeries.currency(), true));
            }
            case "afab.assumption.expense_change" -> {
                MoneySeriesVal baseSeries = requireSeries(inputs, "baseExpenses", snap.startYm(), horizon, baseCurr, snap.trailing3mAvgExp());
                BigDecimal changePct = bdParam(params, "changePct", BigDecimal.ZERO);
                BigDecimal fixedDelta = bdParam(params, "fixedMonthlyDelta", BigDecimal.ZERO);
                BigDecimal oneTime = bdParam(params, "oneTimeCost", BigDecimal.ZERO).max(BigDecimal.ZERO);
                int oneTimeM = intParam(params, "oneTimeMonth", 1);
                int startM = intParam(params, "startMonth", 1);

                BigDecimal mult = BigDecimal.ONE.add(changePct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP)).max(BigDecimal.ZERO);
                List<SeriesPoint> pts = new ArrayList<>(horizon);
                for (SeriesPoint p : baseSeries.points()) {
                    BigDecimal val = p.monthIndex() >= startM ? p.amount().multiply(mult).add(fixedDelta) : p.amount();
                    if (p.monthIndex() == oneTimeM) val = val.add(oneTime);
                    pts.add(new SeriesPoint(p.ym(), p.monthIndex(), val.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Expense shift ").append(changePct).append("% + fixed ").append(fixedDelta)
                        .append(" + one-time ").append(oneTime).append(" at M").append(oneTimeM);
                out.put("adjustedSeries", seriesPort(new MoneySeriesVal(baseSeries.currency(), pts, true)));
                out.put("deltaPct", pctPort(changePct, true));
                out.put("oneTimeAmount", moneyPort(oneTime, baseSeries.currency(), true));
            }
            case "afab.assumption.hire_employee" -> {
                MoneySeriesVal baseExp = inputs.containsKey("baselineExpenses")
                        ? inputs.get("baselineExpenses").asMoneySeries()
                        : uniformSeries(snap.startYm(), horizon, baseCurr, snap.trailing3mAvgExp(), false);
                MoneySeriesVal baseRev = inputs.containsKey("baselineRevenue")
                        ? inputs.get("baselineRevenue").asMoneySeries()
                        : uniformSeries(snap.startYm(), horizon, baseCurr, snap.trailing3mAvgRev(), false);

                assertSameCurrency(baseExp.currency(), baseRev.currency());
                int headcount = Math.max(1, intParam(params, "headcount", 1));
                BigDecimal salary = bdParam(params, "monthlyGrossSalary", BigDecimal.valueOf(2500)).max(BigDecimal.ZERO);
                BigDecimal overheadPct = bdParam(params, "employerOverheadPct", BigDecimal.valueOf(15)).max(BigDecimal.ZERO);
                int startM = intParam(params, "startMonth", 1);
                BigDecimal onboarding = bdParam(params, "oneTimeOnboardingCost", BigDecimal.ZERO).max(BigDecimal.ZERO);
                BigDecimal uplift = bdParam(params, "expectedMonthlyRevenueUplift", BigDecimal.ZERO).max(BigDecimal.ZERO);
                int ramp = intParam(params, "rampUpMonths", 0);

                BigDecimal loadedPerHire = salary.multiply(BigDecimal.ONE.add(overheadPct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)));
                BigDecimal totalMonthlyHireCost = loadedPerHire.multiply(BigDecimal.valueOf(headcount)).setScale(2, RoundingMode.HALF_UP);

                List<SeriesPoint> adjExp = new ArrayList<>(horizon);
                List<SeriesPoint> adjRev = new ArrayList<>(horizon);
                List<SeriesPoint> hireOnly = new ArrayList<>(horizon);
                for (int i = 0; i < baseExp.points().size(); i++) {
                    SeriesPoint ep = baseExp.points().get(i);
                    SeriesPoint rp = i < baseRev.points().size() ? baseRev.points().get(i) : new SeriesPoint(ep.ym(), ep.monthIndex(), BigDecimal.ZERO);
                    BigDecimal hCost = ep.monthIndex() >= startM ? totalMonthlyHireCost : BigDecimal.ZERO;
                    if (ep.monthIndex() == startM) hCost = hCost.add(onboarding.multiply(BigDecimal.valueOf(headcount)));
                    BigDecimal uGain = (ep.monthIndex() >= startM && ep.monthIndex() > startM + ramp - 1) ? uplift : BigDecimal.ZERO;

                    hireOnly.add(new SeriesPoint(ep.ym(), ep.monthIndex(), hCost.setScale(2, RoundingMode.HALF_UP)));
                    adjExp.add(new SeriesPoint(ep.ym(), ep.monthIndex(), ep.amount().add(hCost).setScale(2, RoundingMode.HALF_UP)));
                    adjRev.add(new SeriesPoint(rp.ym(), rp.monthIndex(), rp.amount().add(uGain).setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Hire x").append(headcount).append(": ").append(totalMonthlyHireCost).append("/mo loaded from M").append(startM);
                out.put("adjustedExpenseSeries", seriesPort(new MoneySeriesVal(baseExp.currency(), adjExp, true)));
                out.put("adjustedRevenueSeries", seriesPort(new MoneySeriesVal(baseRev.currency(), adjRev, true)));
                out.put("hireCostOnlySeries", seriesPort(new MoneySeriesVal(baseExp.currency(), hireOnly, true)));
                out.put("monthlyLoadedCost", moneyPort(totalMonthlyHireCost, baseExp.currency(), true));
            }
            case "afab.assumption.customer_event" -> {
                MoneySeriesVal baseRev = requireSeries(inputs, "baseRevenue", snap.startYm(), horizon, baseCurr, snap.trailing3mAvgRev());
                CustomerSetVal cSet = inputs.containsKey("customers") ? inputs.get("customers").asCustomers() : null;
                String mode = strParam(params, "mode", "COLLECTION_DELAY").toUpperCase(Locale.ROOT);
                String custIdStr = strParam(params, "customerId", "");
                String custName = strParam(params, "customerName", "").trim();
                BigDecimal lostOverride = bdParam(params, "lostMonthlyRevenueOverride", BigDecimal.ZERO).max(BigDecimal.ZERO);
                int delayDays = "CHURN_LOSS".equals(mode) ? 0 : intParam(params, "delayDays", 0);

                BigDecimal lostMonthly = BigDecimal.ZERO;
                if ("CHURN_LOSS".equals(mode) || "BOTH".equals(mode)) {
                    if (lostOverride.compareTo(BigDecimal.ZERO) > 0) {
                        lostMonthly = lostOverride;
                    } else if (cSet != null && !cSet.customers().isEmpty()) {
                        lostMonthly = cSet.customers().stream()
                                .filter(c -> (custIdStr.isEmpty() && custName.isEmpty())
                                        || c.id().toString().equals(custIdStr)
                                        || (!custName.isEmpty() && c.name().toLowerCase(Locale.ROOT).contains(custName.toLowerCase(Locale.ROOT))))
                                .map(CustomerRow::monthlyRevenueEst)
                                .findFirst().orElse(cSet.customers().get(0).monthlyRevenueEst());
                    }
                }
                List<SeriesPoint> adj = new ArrayList<>(horizon);
                List<SeriesPoint> lostPts = new ArrayList<>(horizon);
                for (SeriesPoint p : baseRev.points()) {
                    adj.add(new SeriesPoint(p.ym(), p.monthIndex(), p.amount().subtract(lostMonthly).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)));
                    lostPts.add(new SeriesPoint(p.ym(), p.monthIndex(), lostMonthly.setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Customer event ").append(mode).append(": lostRev=").append(lostMonthly).append("/mo, delayDays=").append(delayDays);
                out.put("adjustedRevenueSeries", seriesPort(new MoneySeriesVal(baseRev.currency(), adj, true)));
                out.put("lostRevenueSeries", seriesPort(new MoneySeriesVal(baseRev.currency(), lostPts, true)));
                out.put("delayDays", new TypedPortValue(FinancialPortType.INTEGER, delayDays, null, true));
            }
            case "afab.assumption.marketing_price" -> {
                MoneySeriesVal baseRev = requireSeries(inputs, "baseRevenue", snap.startYm(), horizon, baseCurr, snap.trailing3mAvgRev());
                MoneySeriesVal baseExp = inputs.containsKey("baseExpenses")
                        ? inputs.get("baseExpenses").asMoneySeries()
                        : uniformSeries(snap.startYm(), horizon, baseCurr, snap.trailing3mAvgExp(), false);
                assertSameCurrency(baseRev.currency(), baseExp.currency());

                BigDecimal pricePct = bdParam(params, "priceChangePct", BigDecimal.ZERO);
                BigDecimal volPct = bdParam(params, "volumeChangePct", BigDecimal.ZERO);
                BigDecimal spend = bdParam(params, "monthlyCampaignSpend", BigDecimal.ZERO).max(BigDecimal.ZERO);
                BigDecimal lift = bdParam(params, "campaignMonthlyLift", BigDecimal.ZERO).max(BigDecimal.ZERO);
                int ramp = intParam(params, "rampUpMonths", 2);

                BigDecimal netMult = BigDecimal.ONE.add(pricePct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP))
                        .multiply(BigDecimal.ONE.add(volPct.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)))
                        .max(BigDecimal.ZERO);
                BigDecimal netEffectPct = netMult.subtract(BigDecimal.ONE).multiply(BigDecimal.valueOf(100)).setScale(2, RoundingMode.HALF_UP);

                List<SeriesPoint> revPts = new ArrayList<>(horizon);
                List<SeriesPoint> expPts = new ArrayList<>(horizon);
                for (int i = 0; i < baseRev.points().size(); i++) {
                    SeriesPoint rp = baseRev.points().get(i);
                    SeriesPoint ep = i < baseExp.points().size() ? baseExp.points().get(i) : new SeriesPoint(rp.ym(), rp.monthIndex(), BigDecimal.ZERO);
                    BigDecimal campRev = rp.monthIndex() > ramp ? lift : BigDecimal.ZERO;
                    revPts.add(new SeriesPoint(rp.ym(), rp.monthIndex(), rp.amount().multiply(netMult).add(campRev).setScale(2, RoundingMode.HALF_UP)));
                    expPts.add(new SeriesPoint(ep.ym(), ep.monthIndex(), ep.amount().add(spend).setScale(2, RoundingMode.HALF_UP)));
                }
                formulaNote.append("Price*Vol net effect=").append(netEffectPct).append("%, spend=").append(spend).append("/mo, lift=").append(lift);
                out.put("adjustedRevenueSeries", seriesPort(new MoneySeriesVal(baseRev.currency(), revPts, true)));
                out.put("adjustedExpenseSeries", seriesPort(new MoneySeriesVal(baseExp.currency(), expPts, true)));
                out.put("netPriceVolumePct", pctPort(netEffectPct, true));
            }
            case "afab.assumption.fx_shock" -> {
                String targetCurr = strParam(params, "targetCurrency", "EUR").toUpperCase(Locale.ROOT);
                BigDecimal shockPct = bdParam(params, "shockPct", BigDecimal.ZERO);
                FxRateVal baseFx = inputs.containsKey("baseFxRate") ? inputs.get("baseFxRate").asFxRate() : null;
                if (baseFx == null) {
                    FxQuote q = snapshotLoader.resolvePinnedQuote(snap, targetCurr);
                    baseFx = new FxRateVal(targetCurr, q.toCurrency(), q.rate(), q.source(), q.timestamp(), false);
                }
                BigDecimal mult = BigDecimal.ONE.add(shockPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP)).max(new BigDecimal("0.01"));
                BigDecimal shockedRate = baseFx.rate().multiply(mult).setScale(6, RoundingMode.HALF_UP);
                formulaNote.append("Hypothetical FX sensitivity ").append(shockPct).append("% on ")
                        .append(baseFx.fromCurrency()).append("->").append(baseFx.toCurrency())
                        .append(": ").append(baseFx.rate()).append(" -> ").append(shockedRate);
                out.put("fxRate", new TypedPortValue(FinancialPortType.FX_RATE,
                        new FxRateVal(baseFx.fromCurrency(), baseFx.toCurrency(), shockedRate, baseFx.source() + "_SHOCKED_" + shockPct + "%", baseFx.timestamp(), true),
                        baseFx.toCurrency(), true));
                out.put("shockPct", pctPort(shockPct, true));
                out.put("currency", new TypedPortValue(FinancialPortType.CURRENCY_CODE, baseFx.fromCurrency(), baseFx.fromCurrency(), true));
            }
            case "afab.assumption.tax_fee" -> {
                BigDecimal rate = bdParam(params, "effectiveRatePct", BigDecimal.valueOf(15)).max(BigDecimal.ZERO);
                BigDecimal fee = bdParam(params, "fixedMonthlyFee", BigDecimal.ZERO).max(BigDecimal.ZERO);
                formulaNote.append("User-supplied informational tax/fee rate=").append(rate).append("%, fee=").append(fee);
                warnings.add(isAr ? "نسبة الضريبة افتراضية استكشافية وليست استشارة ضريبية."
                        : "Informational user-supplied tax assumption only — not tax advice.");
                out.put("taxRatePct", pctPort(rate, true));
                out.put("feeAmount", moneyPort(fee, baseCurr, true));
            }

            // ── C. Formulas & Transformations ────────────────────────────────
            case "afab.formula.arithmetic" -> executeArithmeticNode(params, inputs, snap, formulaNote, out);
            case "afab.formula.fx_convert" -> executeFxConvertNode(inputs, snap, formulaNote, out);
            case "afab.formula.aggregate" -> executeAggregateNode(params, inputs, baseCurr, formulaNote, out);
            case "afab.formula.conditional" -> executeConditionalNode(params, inputs, snap, formulaNote, out);
            case "afab.formula.custom_expression" -> executeCustomExpressionNode(params, inputs, snap, formulaNote, out);

            // ── D. Finance Calculation Nodes ─────────────────────────────────
            case "afab.calc.cashflow_projection" -> executeCashflowProjection(params, inputs, snap, seed, defaultMcPaths, formulaNote, out);
            case "afab.calc.profitability" -> executeProfitability(inputs, snap, formulaNote, out);
            case "afab.calc.runway_breakeven" -> executeRunwayBreakeven(inputs, snap, formulaNote, out);
            case "afab.calc.fx_impact" -> executeFxImpact(inputs, snap, formulaNote, out);
            case "afab.calc.hiring_affordability" -> executeHiringAffordability(params, inputs, snap, seed, defaultMcPaths, formulaNote, out);

            // ── E. Simulation / Risk Nodes ───────────────────────────────────
            case "afab.sim.monte_carlo" -> executeMonteCarlo(params, inputs, snap, seed, defaultMcPaths, formulaNote, out);
            case "afab.sim.sensitivity" -> executeSensitivity(params, inputs, snap, formulaNote, out, isAr);
            case "afab.sim.compare_branches" -> executeCompareBranches(inputs, formulaNote, out);

            // ── F. AI Assistance Nodes (Deterministic ground summary here; Gemma chat/compose in Phase 4) ──
            case "afab.ai.explain_brief" -> {
                ScenarioResultVal sr = inputs.containsKey("scenarioResult") ? inputs.get("scenarioResult").asScenario() : null;
                String focus = strParam(params, "focusQuestion", "");
                String brief = sr == null
                        ? (isAr ? "لا توجد نتائج محاكاة كافية للتحليل." : "Connect a Scenario Result node to summarize metrics.")
                        : buildDeterministicBrief(sr, focus, isAr);
                formulaNote.append("Grounded narrative referencing deterministic server KPIs (verdict=").append(sr != null ? sr.verdict() : "NONE").append(")");
                out.put("briefText", new TypedPortValue(FinancialPortType.TEXT, brief, null, false));
                out.put("confidenceLabel", new TypedPortValue(FinancialPortType.TEXT, snap.sigmaSource().startsWith("HISTORICAL") ? "HIGH_EVIDENCE" : "MEDIUM_EVIDENCE", null, false));
            }
            case "afab.ai.recommend_levers" -> {
                ScenarioResultVal sr = inputs.containsKey("scenarioResult") ? inputs.get("scenarioResult").asScenario() : null;
                String rec = buildDeterministicRecommendations(sr, isAr);
                formulaNote.append("Generated grounded risk-mitigation summary (proposal-only, zero automatic ledger writes)");
                out.put("proposalSummary", new TypedPortValue(FinancialPortType.TEXT, rec, null, false));
            }

            // ── G. Output Nodes ──────────────────────────────────────────────
            case "afab.output.kpi_card" -> {
                if (inputs.containsKey("source")) {
                    TypedPortValue v = inputs.get("source");
                    if (v.asScenario() != null) {
                        out.put("scenarioResult", v);
                    }
                }
                formulaNote.append("Output KPI display bound to upstream verified output");
            }
            case "afab.output.chart_view", "afab.output.report_table" -> {
                formulaNote.append("Output sink bound to deterministic execution payload (").append(strParam(params, "chartType", "TABLE")).append(")");
            }
            default -> throw new IllegalStateException("No executor registered for node type: " + desc.type());
        }
        return out;
    }

    private void executeArithmeticNode(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        String op = strParam(params, "operation", "ADD").toUpperCase(Locale.ROOT);
        BigDecimal factor = bdParam(params, "factor", BigDecimal.ONE);
        TypedPortValue aPort = inputs.get("a");
        TypedPortValue bPort = inputs.get("b");
        if (aPort == null) throw new IllegalArgumentException("Input A is required");

        MoneySeriesVal sA = toSeries(aPort, snap);
        MoneySeriesVal sB = bPort != null ? toSeries(bPort, snap) : null;
        if (sA != null && sB != null) {
            assertSameCurrency(sA.currency(), sB.currency());
        }
        String outCurr = sA != null && sA.currency() != null ? sA.currency() : snap.baseCurrency();
        boolean userSupplied = aPort.userSuppliedAssumption() || (bPort != null && bPort.userSuppliedAssumption());

        List<SeriesPoint> pts = new ArrayList<>(snap.horizonMonths());
        BigDecimal scalarRatio = BigDecimal.ZERO;
        BigDecimal totalSum = BigDecimal.ZERO;

        for (int i = 0; i < snap.horizonMonths(); i++) {
            SeriesPoint pa = i < sA.points().size() ? sA.points().get(i) : new SeriesPoint(snap.startYm().plusMonths(i).toString(), i + 1, BigDecimal.ZERO);
            BigDecimal va = pa.amount();
            BigDecimal vb = sB != null && i < sB.points().size() ? sB.points().get(i).amount()
                    : (bPort != null && bPort.asNumber() != null ? bPort.asNumber() : BigDecimal.ZERO);

            BigDecimal res = switch (op) {
                case "ADD" -> va.add(vb);
                case "SUBTRACT" -> va.subtract(vb);
                case "SCALE" -> va.multiply(factor);
                case "RATIO_PCT" -> {
                    if (vb.compareTo(BigDecimal.ZERO) == 0) {
                        throw new IllegalArgumentException("Division by zero in RATIO_PCT (input B is 0).");
                    }
                    yield va.multiply(BigDecimal.valueOf(100)).divide(vb, 4, RoundingMode.HALF_UP);
                }
                default -> throw new IllegalArgumentException("Unsupported arithmetic operation: " + op);
            };
            res = res.setScale(2, RoundingMode.HALF_UP);
            pts.add(new SeriesPoint(pa.ym(), pa.monthIndex(), res));
            totalSum = totalSum.add(res);
            if ("RATIO_PCT".equals(op)) scalarRatio = scalarRatio.add(res);
        }
        if ("RATIO_PCT".equals(op)) {
            scalarRatio = scalarRatio.divide(BigDecimal.valueOf(Math.max(1, snap.horizonMonths())), 2, RoundingMode.HALF_UP);
        } else {
            scalarRatio = totalSum;
        }
        formulaNote.append("Arithmetic ").append(op).append(" (currency=").append(outCurr).append(", total=").append(totalSum).append(")");
        out.put("seriesResult", seriesPort(new MoneySeriesVal(outCurr, pts, userSupplied)));
        out.put("scalarResult", moneyPort(totalSum.setScale(2, RoundingMode.HALF_UP), outCurr, userSupplied));
        out.put("numberResult", numberPort(scalarRatio, userSupplied));
    }

    private void executeFxConvertNode(
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        TypedPortValue amtPort = inputs.get("amountOrSeries");
        FxRateVal fx = inputs.get("fxRate") != null ? inputs.get("fxRate").asFxRate() : null;
        if (amtPort == null || fx == null) {
            throw new IllegalArgumentException("Pinned FX Conversion requires both an amount/series and a pinned FX_RATE input.");
        }
        MoneySeriesVal ms = amtPort.asMoneySeries();
        if (ms != null) {
            if (!fx.fromCurrency().equalsIgnoreCase(ms.currency()) && !ms.currency().equalsIgnoreCase(fx.toCurrency())) {
                throw new IllegalArgumentException("CURRENCY_MISMATCH: Series is in " + ms.currency() + " but FX_RATE converts from " + fx.fromCurrency());
            }
            BigDecimal mult = ms.currency().equalsIgnoreCase(fx.toCurrency()) ? BigDecimal.ONE : fx.rate();
            List<SeriesPoint> converted = ms.points().stream()
                    .map(p -> new SeriesPoint(p.ym(), p.monthIndex(), p.amount().multiply(mult).setScale(2, RoundingMode.HALF_UP)))
                    .toList();
            BigDecimal tot = converted.stream().map(SeriesPoint::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            out.put("convertedSeries", seriesPort(new MoneySeriesVal(fx.toCurrency(), converted, ms.userSupplied() || fx.isShocked())));
            out.put("convertedMoney", moneyPort(tot, fx.toCurrency(), ms.userSupplied() || fx.isShocked()));
        } else {
            MoneyVal mv = amtPort.asMoney();
            if (mv == null) throw new IllegalArgumentException("Expected MONEY or MONEY_SERIES");
            if (!fx.fromCurrency().equalsIgnoreCase(mv.currency()) && !mv.currency().equalsIgnoreCase(fx.toCurrency())) {
                throw new IllegalArgumentException("CURRENCY_MISMATCH: Money is in " + mv.currency() + " but FX_RATE expects " + fx.fromCurrency());
            }
            BigDecimal mult = mv.currency().equalsIgnoreCase(fx.toCurrency()) ? BigDecimal.ONE : fx.rate();
            BigDecimal conv = mv.amount().multiply(mult).setScale(2, RoundingMode.HALF_UP);
            out.put("convertedMoney", moneyPort(conv, fx.toCurrency(), mv.userSupplied() || fx.isShocked()));
            out.put("convertedSeries", seriesPort(uniformSeries(snap.startYm(), snap.horizonMonths(), fx.toCurrency(), conv, mv.userSupplied() || fx.isShocked())));
        }
        out.put("appliedRate", new TypedPortValue(FinancialPortType.FX_RATE, fx, fx.toCurrency(), fx.isShocked()));
        formulaNote.append("Converted using pinned rate ").append(fx.rate()).append(" (").append(fx.source())
                .append(" @ ").append(fx.timestamp()).append(")");
    }

    private void executeAggregateNode(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            String baseCurr,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        TypedPortValue sPort = inputs.get("series");
        if (sPort == null || sPort.asMoneySeries() == null) {
            throw new IllegalArgumentException("Aggregate node expects a MONEY_SERIES input.");
        }
        MoneySeriesVal ms = sPort.asMoneySeries();
        String fn = strParam(params, "function", "SUM").toUpperCase(Locale.ROOT);
        int shift = intParam(params, "shiftMonths", 1);

        List<BigDecimal> vals = ms.points().stream().map(SeriesPoint::amount).toList();
        BigDecimal agg = switch (fn) {
            case "SUM" -> vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
            case "AVG" -> vals.isEmpty() ? BigDecimal.ZERO : vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(vals.size()), 2, RoundingMode.HALF_UP);
            case "MIN" -> vals.stream().min(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
            case "MAX" -> vals.stream().max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
            case "MEDIAN" -> {
                if (vals.isEmpty()) yield BigDecimal.ZERO;
                List<BigDecimal> sorted = vals.stream().sorted().toList();
                yield sorted.get(sorted.size() / 2);
            }
            default -> vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        };

        List<SeriesPoint> transformed = new ArrayList<>(ms.points().size());
        if ("SHIFT_MONTHS".equals(fn)) {
            for (int i = 0; i < ms.points().size(); i++) {
                int srcIdx = i - shift;
                BigDecimal v = srcIdx >= 0 && srcIdx < ms.points().size() ? ms.points().get(srcIdx).amount() : BigDecimal.ZERO;
                transformed.add(new SeriesPoint(ms.points().get(i).ym(), ms.points().get(i).monthIndex(), v));
            }
        } else if ("ROLLING_AVG".equals(fn)) {
            for (int i = 0; i < ms.points().size(); i++) {
                int lo = Math.max(0, i - 2);
                BigDecimal sum = BigDecimal.ZERO;
                for (int j = lo; j <= i; j++) sum = sum.add(ms.points().get(j).amount());
                transformed.add(new SeriesPoint(ms.points().get(i).ym(), ms.points().get(i).monthIndex(),
                        sum.divide(BigDecimal.valueOf(i - lo + 1), 2, RoundingMode.HALF_UP)));
            }
        } else {
            transformed.addAll(ms.points());
        }
        String curr = ms.currency() != null ? ms.currency() : baseCurr;
        formulaNote.append("Aggregate ").append(fn).append(" = ").append(agg).append(" ").append(curr);
        out.put("aggregatedMoney", moneyPort(agg.setScale(2, RoundingMode.HALF_UP), curr, ms.userSupplied()));
        out.put("aggregatedNumber", numberPort(agg.setScale(2, RoundingMode.HALF_UP), ms.userSupplied()));
        out.put("transformedSeries", seriesPort(new MoneySeriesVal(curr, transformed, ms.userSupplied())));
    }

    private void executeConditionalNode(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        TypedPortValue valPort = inputs.get("value");
        MoneySeriesVal sA = inputs.get("seriesA") != null ? inputs.get("seriesA").asMoneySeries() : null;
        MoneySeriesVal sB = inputs.get("seriesB") != null ? inputs.get("seriesB").asMoneySeries() : null;
        if (valPort == null || sA == null) {
            throw new IllegalArgumentException("Conditional node requires value and seriesA inputs.");
        }
        if (sB != null) assertSameCurrency(sA.currency(), sB.currency());
        BigDecimal tested = valPort.asNumber() != null ? valPort.asNumber() : BigDecimal.ZERO;
        BigDecimal threshold = bdParam(params, "threshold", BigDecimal.ZERO);
        String op = strParam(params, "operator", "GTE").toUpperCase(Locale.ROOT);
        boolean met = switch (op) {
            case "GT" -> tested.compareTo(threshold) > 0;
            case "GTE" -> tested.compareTo(threshold) >= 0;
            case "LT" -> tested.compareTo(threshold) < 0;
            case "LTE" -> tested.compareTo(threshold) <= 0;
            default -> tested.compareTo(threshold) >= 0;
        };
        MoneySeriesVal chosen = met ? sA : (sB != null ? sB : uniformSeries(snap.startYm(), snap.horizonMonths(), sA.currency(), BigDecimal.ZERO, true));
        formulaNote.append("Condition ").append(tested).append(" ").append(op).append(" ").append(threshold).append(" -> ").append(met);
        out.put("flag", new TypedPortValue(FinancialPortType.BOOLEAN, met, null, false));
        out.put("selectedSeries", seriesPort(chosen));
        out.put("clampedNumber", numberPort(tested.max(threshold), false));
    }

    private void executeCustomExpressionNode(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        String expr = strParam(params, "expression", "a");
        boolean dimensionless = boolParam(params, "outputAsPercentage", false);
        TypedPortValue aPort = inputs.get("a");
        TypedPortValue bPort = inputs.get("b");
        TypedPortValue cPort = inputs.get("c");

        MoneySeriesVal sA = aPort != null ? aPort.asMoneySeries() : null;
        MoneySeriesVal sB = bPort != null ? bPort.asMoneySeries() : null;

        // Enforce strict currency match if both inputs carry currency tags
        if (!dimensionless && aPort != null && bPort != null
                && aPort.currency() != null && bPort.currency() != null
                && (aPort.portType() == FinancialPortType.MONEY || aPort.portType() == FinancialPortType.MONEY_SERIES)
                && (bPort.portType() == FinancialPortType.MONEY || bPort.portType() == FinancialPortType.MONEY_SERIES)) {
            assertSameCurrency(aPort.currency(), bPort.currency());
        }

        String outCurr = aPort != null && aPort.currency() != null ? aPort.currency() : snap.baseCurrency();
        List<SeriesPoint> pts = new ArrayList<>(snap.horizonMonths());
        BigDecimal total = BigDecimal.ZERO;

        for (int i = 0; i < snap.horizonMonths(); i++) {
            YearMonth ym = snap.startYm().plusMonths(i);
            BigDecimal va = sA != null && i < sA.points().size() ? sA.points().get(i).amount()
                    : (aPort != null && aPort.asNumber() != null ? aPort.asNumber() : BigDecimal.ZERO);
            BigDecimal vb = sB != null && i < sB.points().size() ? sB.points().get(i).amount()
                    : (bPort != null && bPort.asNumber() != null ? bPort.asNumber() : BigDecimal.ZERO);
            BigDecimal vc = cPort != null && cPort.asNumber() != null ? cPort.asNumber() : BigDecimal.ZERO;

            Map<String, BigDecimal> vars = new HashMap<>();
            vars.put("a", va);
            vars.put("b", vb);
            vars.put("c", vc);
            vars.put("rate", vc);
            vars.put("month", BigDecimal.valueOf(i + 1));

            BigDecimal val = formulaEvaluator.evaluate(expr, vars).setScale(2, RoundingMode.HALF_UP);
            pts.add(new SeriesPoint(ym.toString(), i + 1, val));
            total = total.add(val);
        }
        BigDecimal avg = total.divide(BigDecimal.valueOf(Math.max(1, snap.horizonMonths())), 2, RoundingMode.HALF_UP);
        formulaNote.append("Safe AST Formula [").append(expr).append("] -> sum=").append(total).append(" avg=").append(avg);
        out.put("seriesResult", seriesPort(new MoneySeriesVal(outCurr, pts, true)));
        out.put("scalarResult", moneyPort(total.setScale(2, RoundingMode.HALF_UP), outCurr, true));
        out.put("numberResult", numberPort(avg, dimensionless || aPort != null));
    }

    private void executeCashflowProjection(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            long seed,
            int mcPaths,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        TypedPortValue scPort = inputs.get("startingCash");
        MoneyVal startCashVal = scPort != null && scPort.asMoney() != null
                ? scPort.asMoney()
                : new MoneyVal(BigDecimal.ZERO, snap.baseCurrency(), false);
        MoneySeriesVal inflow = requireSeries(inputs, "inflowSeries", snap.startYm(), snap.horizonMonths(), snap.baseCurrency(), snap.trailing3mAvgRev());
        MoneySeriesVal outflow = requireSeries(inputs, "outflowSeries", snap.startYm(), snap.horizonMonths(), snap.baseCurrency(), snap.trailing3mAvgExp());
        assertSameCurrency(startCashVal.currency(), inflow.currency());
        assertSameCurrency(inflow.currency(), outflow.currency());

        boolean includeInvoices = boolParam(params, "includeOpenInvoices", true);
        InvoiceSetVal invSet = includeInvoices && inputs.containsKey("invoices") ? inputs.get("invoices").asInvoices() : null;
        int delayDays = inputs.containsKey("delayDays") && inputs.get("delayDays").asNumber() != null
                ? Math.max(0, inputs.get("delayDays").asNumber().intValue()) : 0;

        String curr = inflow.currency();
        int months = snap.horizonMonths();
        YearMonth startYm = snap.startYm();
        LocalDate today = LocalDate.now();

        Map<YearMonth, BigDecimal> baseInvByYm = new HashMap<>();
        Map<YearMonth, BigDecimal> scenInvByYm = new HashMap<>();
        if (invSet != null) {
            for (InvoiceRow inv : invSet.invoices()) {
                YearMonth bYm = YearMonth.parse(inv.dueDateYm());
                baseInvByYm.merge(bYm, inv.outstandingBase(), BigDecimal::add);
                LocalDate shiftedDue = (inv.daysUntilDue() < 0 ? today : today.plusDays(inv.daysUntilDue())).plusDays(delayDays);
                scenInvByYm.merge(YearMonth.from(shiftedDue), inv.outstandingBase(), BigDecimal::add);
            }
        }

        BigDecimal baseMonthlyIn = snap.trailing3mAvgRev().max(snap.recurringMonthlyIn());
        BigDecimal baseMonthlyOut = snap.trailing3mAvgExp().max(snap.recurringMonthlyOut());
        double revSig = snap.revSigma().doubleValue();
        double expSig = snap.expSigma().doubleValue();

        double[] scenInArr = new double[months];
        double[] scenOutArr = new double[months];
        double[] baseInArr = new double[months];
        double[] baseOutArr = new double[months];
        List<SeriesPoint> netSeries = new ArrayList<>(months);

        for (int i = 0; i < months; i++) {
            YearMonth ym = startYm.plusMonths(i);
            BigDecimal bIn = baseMonthlyIn.add(baseInvByYm.getOrDefault(ym, BigDecimal.ZERO));
            BigDecimal sIn = (i < inflow.points().size() ? inflow.points().get(i).amount() : baseMonthlyIn)
                    .add(scenInvByYm.getOrDefault(ym, BigDecimal.ZERO));
            BigDecimal sOut = i < outflow.points().size() ? outflow.points().get(i).amount() : baseMonthlyOut;
            baseInArr[i] = bIn.doubleValue();
            baseOutArr[i] = baseMonthlyOut.doubleValue();
            scenInArr[i] = sIn.doubleValue();
            scenOutArr[i] = sOut.doubleValue();
            netSeries.add(new SeriesPoint(ym.toString(), i + 1, sIn.subtract(sOut).setScale(2, RoundingMode.HALF_UP)));
        }

        double startingCashD = startCashVal.amount().doubleValue();
        double[][] mcMatrix = runMonteCarloMatrix(scenInArr, scenOutArr, startingCashD, revSig, expSig, months, mcPaths, seed);
        ScenarioResultVal bundle = assembleScenarioBundle(
                curr, months, startYm, startCashVal.amount(),
                startCashVal.userSupplied() && startCashVal.amount().compareTo(BigDecimal.ZERO) > 0 ? "USER_ASSUMPTION" : "NONE_FLOW_ONLY",
                baseInArr, baseOutArr, scenInArr, scenOutArr, revSig, expSig, mcMatrix, mcPaths, snap
        );

        formulaNote.append("Cashflow DAG Projection (").append(months).append("m): endingScenario=")
                .append(bundle.endingScenario()).append(" ").append(curr).append(", verdict=").append(bundle.verdict());

        List<Map<String, Object>> tblRows = bundle.rows().stream()
                .map(r -> Map.<String, Object>of(
                        "Month", r.month(),
                        "BaselineNet", r.baselineNet(),
                        "ScenarioInflow", r.scenarioInflow(),
                        "ScenarioOutflow", r.scenarioOutflow(),
                        "CumulativeScenario", r.cumulativeScenario()
                ))
                .toList();

        out.put("scenarioResult", new TypedPortValue(FinancialPortType.SCENARIO_RESULT, bundle, curr, false));
        out.put("endingCash", moneyPort(bundle.endingScenario(), curr, false));
        out.put("lowestCash", moneyPort(bundle.lowestCashPoint(), curr, false));
        out.put("netCashSeries", seriesPort(new MoneySeriesVal(curr, netSeries, true)));
        out.put("projectionTable", new TypedPortValue(FinancialPortType.DATA_TABLE,
                new DataTableVal("Monthly Cash Projection", curr, List.of("Month", "BaselineNet", "ScenarioInflow", "ScenarioOutflow", "CumulativeScenario"), tblRows),
                curr, false));
    }

    private void executeProfitability(
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        MoneySeriesVal rev = inputs.get("inflowSeries").asMoneySeries();
        MoneySeriesVal exp = inputs.get("outflowSeries").asMoneySeries();
        assertSameCurrency(rev.currency(), exp.currency());
        BigDecimal taxPct = inputs.containsKey("taxPct") && inputs.get("taxPct").asNumber() != null
                ? inputs.get("taxPct").asNumber().max(BigDecimal.ZERO) : BigDecimal.ZERO;

        List<SeriesPoint> pts = new ArrayList<>();
        BigDecimal totalRev = BigDecimal.ZERO;
        BigDecimal totalNet = BigDecimal.ZERO;
        BigDecimal taxFactor = BigDecimal.ONE.subtract(taxPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP)).max(BigDecimal.ZERO);

        for (int i = 0; i < Math.min(rev.points().size(), exp.points().size()); i++) {
            SeriesPoint rp = rev.points().get(i);
            SeriesPoint ep = exp.points().get(i);
            BigDecimal ebit = rp.amount().subtract(ep.amount());
            BigDecimal net = ebit.compareTo(BigDecimal.ZERO) > 0 && taxPct.compareTo(BigDecimal.ZERO) > 0
                    ? ebit.multiply(taxFactor) : ebit;
            net = net.setScale(2, RoundingMode.HALF_UP);
            totalRev = totalRev.add(rp.amount());
            totalNet = totalNet.add(net);
            pts.add(new SeriesPoint(rp.ym(), rp.monthIndex(), net));
        }
        BigDecimal marginPct = totalRev.compareTo(BigDecimal.ZERO) > 0
                ? totalNet.multiply(BigDecimal.valueOf(100)).divide(totalRev, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        formulaNote.append("Profitability: net=").append(totalNet).append(" ").append(rev.currency())
                .append(", margin=").append(marginPct).append("% (tax/fee ").append(taxPct).append("%)");

        out.put("operatingProfit", moneyPort(totalNet.setScale(2, RoundingMode.HALF_UP), rev.currency(), rev.userSupplied() || exp.userSupplied()));
        out.put("operatingMarginPct", pctPort(marginPct, taxPct.compareTo(BigDecimal.ZERO) > 0));
        out.put("profitSeries", seriesPort(new MoneySeriesVal(rev.currency(), pts, rev.userSupplied())));
    }

    private void executeRunwayBreakeven(
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        ScenarioResultVal sr = inputs.get("scenarioResult").asScenario();
        BigDecimal avgBurn = sr.endingScenario().subtract(sr.startingCash())
                .divide(BigDecimal.valueOf(Math.max(1, sr.horizonMonths())), 2, RoundingMode.HALF_UP);
        BigDecimal runway = sr.runwayMonths() != null ? sr.runwayMonths() : BigDecimal.valueOf(sr.horizonMonths());
        formulaNote.append("Runway=").append(runway).append("m, breakeven=").append(sr.breakevenMonth() != null ? "M" + sr.breakevenMonth() : "None")
                .append(", reqUplift=").append(sr.requiredMonthlyUplift()).append("/mo");

        out.put("runwayMonths", numberPort(runway, false));
        out.put("breakevenMonth", new TypedPortValue(FinancialPortType.INTEGER, sr.breakevenMonth(), null, false));
        out.put("requiredUplift", moneyPort(sr.requiredMonthlyUplift(), sr.baseCurrency(), false));
        out.put("monthlyBurn", moneyPort(avgBurn, sr.baseCurrency(), false));
    }

    private void executeFxImpact(
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        FxRateVal fx = inputs.get("fxRate").asFxRate();
        InvoiceSetVal invSet = inputs.containsKey("invoices") ? inputs.get("invoices").asInvoices() : null;
        BigDecimal shockPct = inputs.containsKey("shockPct") && inputs.get("shockPct").asNumber() != null
                ? inputs.get("shockPct").asNumber() : BigDecimal.ZERO;
        BigDecimal shockMult = shockPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP);

        Map<YearMonth, BigDecimal> monthlyDelta = new HashMap<>();
        BigDecimal totalImpact = BigDecimal.ZERO;
        List<Map<String, Object>> tbl = new ArrayList<>();

        if (invSet != null) {
            for (InvoiceRow inv : invSet.invoices()) {
                if (!fx.fromCurrency().equalsIgnoreCase(inv.currency())) continue;
                BigDecimal delta = inv.outstandingBase().multiply(shockMult).setScale(2, RoundingMode.HALF_UP);
                totalImpact = totalImpact.add(delta);
                monthlyDelta.merge(YearMonth.parse(inv.dueDateYm()), delta, BigDecimal::add);
                tbl.add(Map.of("InvoiceCustomer", inv.customerName(), "Currency", inv.currency(), "OpenBase", inv.outstandingBase(), "ShockDelta", delta));
            }
        }
        // Add recurring foreign annual net prorated per month
        BigDecimal monthlyRecDelta = BigDecimal.ZERO;
        if (snap.fxIntelligence() != null && snap.fxIntelligence().exposures() != null) {
            for (CurrencyExposureItemDTO e : snap.fxIntelligence().exposures()) {
                if (fx.fromCurrency().equalsIgnoreCase(e.currency())) {
                    monthlyRecDelta = safe(e.recurringAnnualNetBase())
                            .divide(BigDecimal.valueOf(12), 4, RoundingMode.HALF_UP)
                            .multiply(shockMult).setScale(2, RoundingMode.HALF_UP);
                }
            }
        }

        List<SeriesPoint> pts = new ArrayList<>(snap.horizonMonths());
        for (int i = 0; i < snap.horizonMonths(); i++) {
            YearMonth ym = snap.startYm().plusMonths(i);
            BigDecimal mDelta = monthlyDelta.getOrDefault(ym, BigDecimal.ZERO).add(monthlyRecDelta).setScale(2, RoundingMode.HALF_UP);
            pts.add(new SeriesPoint(ym.toString(), i + 1, mDelta));
            totalImpact = totalImpact.add(monthlyRecDelta);
        }
        formulaNote.append("FX exposure impact on ").append(fx.fromCurrency()).append(" (").append(shockPct).append("%) = ")
                .append(totalImpact).append(" ").append(snap.baseCurrency());

        out.put("fxNetImpact", moneyPort(totalImpact.setScale(2, RoundingMode.HALF_UP), snap.baseCurrency(), fx.isShocked()));
        out.put("fxImpactSeries", seriesPort(new MoneySeriesVal(snap.baseCurrency(), pts, fx.isShocked())));
        out.put("fxImpactTable", new TypedPortValue(FinancialPortType.DATA_TABLE,
                new DataTableVal("FX Revaluation", snap.baseCurrency(), List.of("InvoiceCustomer", "Currency", "OpenBase", "ShockDelta"), tbl),
                snap.baseCurrency(), fx.isShocked()));
    }

    private void executeHiringAffordability(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            long seed,
            int mcPaths,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        executeCashflowProjection(Map.of("includeOpenInvoices", true), inputs, snap, seed, mcPaths, formulaNote, out);
        ScenarioResultVal sr = out.get("scenarioResult").asScenario();
        boolean affordable = !"DEFICIT_RISK".equals(sr.verdict()) && sr.lowestCashPoint().compareTo(BigDecimal.ZERO) >= 0;

        MoneySeriesVal hire = inputs.containsKey("hireCost") ? inputs.get("hireCost").asMoneySeries() : null;
        MoneySeriesVal inflow = inputs.get("inflowSeries").asMoneySeries();
        BigDecimal totalHire = hire != null ? hire.points().stream().map(SeriesPoint::amount).reduce(BigDecimal.ZERO, BigDecimal::add) : BigDecimal.ZERO;
        BigDecimal totalRev = inflow.points().stream().map(SeriesPoint::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal utilPct = totalRev.compareTo(BigDecimal.ZERO) > 0
                ? totalHire.multiply(BigDecimal.valueOf(100)).divide(totalRev, 2, RoundingMode.HALF_UP) : BigDecimal.ZERO;

        out.put("affordableFlag", new TypedPortValue(FinancialPortType.BOOLEAN, affordable, null, false));
        out.put("utilizationPct", pctPort(utilPct, true));
    }

    private void executeMonteCarlo(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            long defaultSeed,
            int defaultPaths,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        ScenarioResultVal sr = inputs.get("scenarioResult").asScenario();
        int paths = intParam(params, "paths", defaultPaths);
        paths = Math.max(100, Math.min(5000, paths));
        long seed = params.containsKey("seed") ? longParam(params, "seed", defaultSeed) : defaultSeed;
        double revSig = inputs.containsKey("revSigma") && inputs.get("revSigma").asNumber() != null
                ? inputs.get("revSigma").asNumber().doubleValue() : snap.revSigma().doubleValue();
        double expSig = inputs.containsKey("expSigma") && inputs.get("expSigma").asNumber() != null
                ? inputs.get("expSigma").asNumber().doubleValue() : snap.expSigma().doubleValue();

        int months = sr.horizonMonths();
        double[] baseIn = new double[months], baseOut = new double[months], scenIn = new double[months], scenOut = new double[months];
        for (int i = 0; i < months; i++) {
            MonthlyProjectionRowDTO r = sr.rows().get(i);
            baseIn[i] = r.baselineInflow().doubleValue();
            baseOut[i] = r.baselineOutflow().doubleValue();
            scenIn[i] = r.scenarioInflow().doubleValue();
            scenOut[i] = r.scenarioOutflow().doubleValue();
        }
        double[][] mcMatrix = runMonteCarloMatrix(scenIn, scenOut, sr.startingCash().doubleValue(), revSig, expSig, months, paths, seed);
        ScenarioResultVal enriched = assembleScenarioBundle(
                sr.baseCurrency(), months, YearMonth.parse(sr.baselineStartYm()), sr.startingCash(), sr.startingCashSource(),
                baseIn, baseOut, scenIn, scenOut, revSig, expSig, mcMatrix, paths, snap
        );

        formulaNote.append("Seeded Monte Carlo (paths=").append(paths).append(", seed=").append(seed)
                .append("): P10=").append(enriched.p10Ending()).append(", P50=").append(enriched.p50Ending())
                .append(", P90=").append(enriched.p90Ending()).append(", deficitProb=").append(enriched.deficitProbabilityPct()).append("%");

        out.put("enrichedResult", new TypedPortValue(FinancialPortType.SCENARIO_RESULT, enriched, sr.baseCurrency(), false));
        out.put("p10Ending", moneyPort(enriched.p10Ending(), sr.baseCurrency(), false));
        out.put("p50Ending", moneyPort(enriched.p50Ending(), sr.baseCurrency(), false));
        out.put("p90Ending", moneyPort(enriched.p90Ending(), sr.baseCurrency(), false));
        out.put("deficitProbabilityPct", pctPort(enriched.deficitProbabilityPct(), false));
    }

    private void executeSensitivity(
            Map<String, Object> params,
            Map<String, TypedPortValue> inputs,
            LoadedBusinessSnapshot snap,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out,
            boolean isAr
    ) {
        ScenarioResultVal sr = inputs.get("scenarioResult").asScenario();
        BigDecimal threshold = bdParam(params, "minCashThreshold", BigDecimal.ZERO);
        BigDecimal fxExp = inputs.containsKey("fxExposure") && inputs.get("fxExposure").asNumber() != null
                ? inputs.get("fxExposure").asNumber()
                : (snap.fxIntelligence() != null ? safe(snap.fxIntelligence().totalOpenForeignReceivablesBase()) : BigDecimal.ZERO);
        BigDecimal openAr = inputs.containsKey("openAr") && inputs.get("openAr").asNumber() != null
                ? inputs.get("openAr").asNumber() : snap.totalOpenAr();

        List<SensitivityDriverDTO> drivers = computeSensitivityDrivers(snap, sr.horizonMonths(), fxExp, openAr, isAr);
        boolean passed = sr.lowestCashPoint().compareTo(threshold) >= 0;
        String topDriver = drivers.isEmpty() ? "-" : drivers.get(0).label();

        ScenarioResultVal enriched = new ScenarioResultVal(
                sr.baseCurrency(), sr.horizonMonths(), sr.baselineStartYm(), sr.startingCash(), sr.startingCashSource(),
                sr.verdict(), sr.endingBaseline(), sr.endingScenario(), sr.netImpact(), sr.lowestCashPoint(),
                sr.lowestCashMonth(), sr.deficitProbabilityPct(), sr.p10Ending(), sr.p50Ending(), sr.p90Ending(),
                sr.breakevenMonth(), sr.requiredMonthlyUplift(), sr.runwayMonths(), sr.operatingMarginPct(),
                sr.rows(), drivers
        );
        List<Map<String, Object>> tbl = drivers.stream()
                .map(d -> Map.<String, Object>of(
                        "Driver", d.label(),
                        "Downside", d.downsideImpactEndingCash(),
                        "Upside", d.upsideImpactEndingCash(),
                        "Swing", d.maxSwingEndingCash()
                )).toList();

        formulaNote.append("Sensitivity ranking topDriver='").append(topDriver).append("', stressPassed=").append(passed);
        out.put("enrichedResult", new TypedPortValue(FinancialPortType.SCENARIO_RESULT, enriched, sr.baseCurrency(), false));
        out.put("sensitivityTable", new TypedPortValue(FinancialPortType.DATA_TABLE,
                new DataTableVal("Sensitivity Drivers", sr.baseCurrency(), List.of("Driver", "Downside", "Upside", "Swing"), tbl),
                sr.baseCurrency(), false));
        out.put("topDriver", new TypedPortValue(FinancialPortType.TEXT, topDriver, null, false));
        out.put("stressPassed", new TypedPortValue(FinancialPortType.BOOLEAN, passed, null, false));
    }

    private void executeCompareBranches(
            Map<String, TypedPortValue> inputs,
            StringBuilder formulaNote,
            Map<String, TypedPortValue> out
    ) {
        ScenarioResultVal a = inputs.get("branchA").asScenario();
        ScenarioResultVal b = inputs.get("branchB").asScenario();
        ScenarioResultVal c = inputs.containsKey("branchC") ? inputs.get("branchC").asScenario() : null;
        assertSameCurrency(a.baseCurrency(), b.baseCurrency());
        if (c != null) assertSameCurrency(a.baseCurrency(), c.baseCurrency());

        BigDecimal deltaAB = a.endingScenario().subtract(b.endingScenario()).setScale(2, RoundingMode.HALF_UP);
        String best = a.endingScenario().compareTo(b.endingScenario()) >= 0 ? "Branch A" : "Branch B";
        BigDecimal bestEnding = a.endingScenario().max(b.endingScenario());
        if (c != null && c.endingScenario().compareTo(bestEnding) > 0) {
            best = "Branch C";
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        rows.add(Map.of("Branch", "A", "EndingCash", a.endingScenario(), "LowestCash", a.lowestCashPoint(), "DeficitProb", a.deficitProbabilityPct()));
        rows.add(Map.of("Branch", "B", "EndingCash", b.endingScenario(), "LowestCash", b.lowestCashPoint(), "DeficitProb", b.deficitProbabilityPct()));
        if (c != null) {
            rows.add(Map.of("Branch", "C", "EndingCash", c.endingScenario(), "LowestCash", c.lowestCashPoint(), "DeficitProb", c.deficitProbabilityPct()));
        }

        formulaNote.append("Compared scenario branches (A vs B delta=").append(deltaAB).append(", strongest=").append(best).append(")");
        out.put("comparisonTable", new TypedPortValue(FinancialPortType.DATA_TABLE,
                new DataTableVal("Branch Comparison", a.baseCurrency(), List.of("Branch", "EndingCash", "LowestCash", "DeficitProb"), rows),
                a.baseCurrency(), false));
        out.put("deltaEnding", moneyPort(deltaAB, a.baseCurrency(), false));
        out.put("bestBranch", new TypedPortValue(FinancialPortType.TEXT, best, null, false));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Quantitative Simulation Math (Aligned Deterministically with AiDecisionLabService)
    // ═══════════════════════════════════════════════════════════════════════

    private double[][] runMonteCarloMatrix(
            double[] scenIn, double[] scenOut, double startingCash,
            double revSig, double expSig, int months, int paths, long seed
    ) {
        double[][] mcPaths = new double[months][paths + 1]; // last col = deficit paths indicator aggregate in row 0
        Random rng = new Random(seed);
        int deficitPathsCount = 0;

        for (int p = 0; p < paths; p++) {
            double cum = startingCash;
            boolean hitDeficit = false;
            for (int m = 0; m < months; m++) {
                double inDraw = Math.max(0.0, scenIn[m] + rng.nextGaussian() * revSig);
                double outDraw = Math.max(0.0, scenOut[m] + rng.nextGaussian() * expSig);
                cum += (inDraw - outDraw);
                mcPaths[m][p] = cum;
                if (cum < 0.0) hitDeficit = true;
            }
            if (hitDeficit) deficitPathsCount++;
        }
        mcPaths[0][paths] = deficitPathsCount;
        return mcPaths;
    }

    private ScenarioResultVal assembleScenarioBundle(
            String currency, int months, YearMonth startYm, BigDecimal startingCash, String startingCashSource,
            double[] baseInArr, double[] baseOutArr, double[] scenInArr, double[] scenOutArr,
            double revSig, double expSig, double[][] mcMatrix, int paths, LoadedBusinessSnapshot snap
    ) {
        int deficitCount = (int) Math.round(mcMatrix[0][paths]);
        BigDecimal deficitProb = BigDecimal.valueOf((deficitCount * 100.0) / paths).setScale(2, RoundingMode.HALF_UP);

        List<MonthlyProjectionRowDTO> rows = new ArrayList<>(months);
        double cumBase = startingCash.doubleValue();
        double cumScen = startingCash.doubleValue();
        double cumCons = startingCash.doubleValue();
        double cumOpt = startingCash.doubleValue();
        double lowestCash = Double.MAX_VALUE;
        String lowestMonth = startYm.toString();
        Integer breakevenMonth = null;
        boolean dippedBelowBaseline = false;

        BigDecimal totalScenRev = BigDecimal.ZERO;
        BigDecimal totalScenExp = BigDecimal.ZERO;
        BigDecimal p10End = BigDecimal.ZERO, p50End = BigDecimal.ZERO, p90End = BigDecimal.ZERO;

        for (int i = 0; i < months; i++) {
            YearMonth ym = startYm.plusMonths(i);
            double bIn = baseInArr[i], bOut = baseOutArr[i], bNet = bIn - bOut;
            cumBase += bNet;

            double sIn = scenInArr[i], sOut = scenOutArr[i], sNet = sIn - sOut;
            cumScen += sNet;
            totalScenRev = totalScenRev.add(BigDecimal.valueOf(sIn));
            totalScenExp = totalScenExp.add(BigDecimal.valueOf(sOut));

            double consNet = Math.max(0.0, sIn - 0.65 * revSig) - Math.max(0.0, sOut + 0.65 * expSig);
            double optNet = (sIn + 0.65 * revSig) - Math.max(0.0, sOut - 0.45 * expSig);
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

            double[] slice = Arrays.copyOf(mcMatrix[i], paths);
            Arrays.sort(slice);
            BigDecimal p10 = bd(slice[Math.min(paths - 1, (int) (paths * 0.10))]);
            BigDecimal p50 = bd(slice[Math.min(paths - 1, (int) (paths * 0.50))]);
            BigDecimal p90 = bd(slice[Math.min(paths - 1, (int) (paths * 0.90))]);
            if (i == months - 1) {
                p10End = p10;
                p50End = p50;
                p90End = p90;
            }

            rows.add(new MonthlyProjectionRowDTO(
                    ym.toString(), i + 1,
                    bd(bIn), bd(bOut), bd(bNet), bd(cumBase),
                    bd(sIn), bd(sOut), bd(sNet), bd(cumScen),
                    bd(cumCons), bd(cumOpt),
                    p10, p50, p90
            ));
        }

        BigDecimal endingBaseline = bd(cumBase);
        BigDecimal endingScenario = bd(cumScen);
        BigDecimal netImpact = endingScenario.subtract(endingBaseline).setScale(2, RoundingMode.HALF_UP);
        BigDecimal lowestCashBd = bd(lowestCash == Double.MAX_VALUE ? cumScen : lowestCash);

        BigDecimal shortfall = endingScenario.compareTo(BigDecimal.ZERO) < 0
                ? endingScenario.abs()
                : (netImpact.compareTo(BigDecimal.ZERO) < 0 ? netImpact.abs() : BigDecimal.ZERO);
        BigDecimal reqUplift = shortfall.divide(BigDecimal.valueOf(months), 2, RoundingMode.HALF_UP);

        BigDecimal avgScenNetPerMonth = endingScenario.subtract(startingCash).divide(BigDecimal.valueOf(months), 4, RoundingMode.HALF_UP);
        BigDecimal runwayMonths = null;
        if (avgScenNetPerMonth.compareTo(BigDecimal.ZERO) < 0 && startingCash.compareTo(BigDecimal.ZERO) > 0) {
            runwayMonths = startingCash.divide(avgScenNetPerMonth.abs(), 1, RoundingMode.HALF_UP);
        } else if (lowestCashBd.compareTo(BigDecimal.ZERO) >= 0) {
            runwayMonths = BigDecimal.valueOf(months).setScale(1, RoundingMode.HALF_UP);
        }

        String verdict;
        if (lowestCashBd.compareTo(BigDecimal.ZERO) < 0 || deficitProb.doubleValue() >= 50.0) {
            verdict = "DEFICIT_RISK";
        } else if (endingScenario.compareTo(endingBaseline.multiply(new BigDecimal("0.45"))) < 0 || deficitProb.doubleValue() >= 20.0) {
            verdict = "TIGHT";
        } else {
            verdict = "AFFORDABLE";
        }

        BigDecimal marginPct = totalScenRev.compareTo(BigDecimal.ZERO) > 0
                ? totalScenRev.subtract(totalScenExp).multiply(BigDecimal.valueOf(100)).divide(totalScenRev, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<SensitivityDriverDTO> drivers = computeSensitivityDrivers(
                snap, months,
                snap.fxIntelligence() != null ? safe(snap.fxIntelligence().totalOpenForeignReceivablesBase()) : BigDecimal.ZERO,
                snap.totalOpenAr(), false
        );

        return new ScenarioResultVal(
                currency, months, startYm.toString(), startingCash, startingCashSource,
                verdict, endingBaseline, endingScenario, netImpact, lowestCashBd, lowestMonth,
                deficitProb, p10End, p50End, p90End, breakevenMonth, reqUplift, runwayMonths,
                marginPct, rows, drivers
        );
    }

    private List<SensitivityDriverDTO> computeSensitivityDrivers(
            LoadedBusinessSnapshot snap, int months, BigDecimal fxOpenBase, BigDecimal openAr, boolean isAr
    ) {
        BigDecimal baseIn = snap.trailing3mAvgRev().max(snap.recurringMonthlyIn());
        BigDecimal baseOut = snap.trailing3mAvgExp().max(snap.recurringMonthlyOut());
        List<SensitivityDriverDTO> list = new ArrayList<>();

        BigDecimal rev10 = baseIn.multiply(new BigDecimal("0.10")).multiply(BigDecimal.valueOf(months)).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO("REVENUE_VOLATILITY",
                isAr ? "تذبذب الإيرادات (±10%)" : "Revenue Swing (±10%)", rev10.negate(), rev10, rev10.multiply(BigDecimal.valueOf(2))));

        BigDecimal exp10 = baseOut.multiply(new BigDecimal("0.10")).multiply(BigDecimal.valueOf(months)).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO("EXPENSE_CREEP",
                isAr ? "تغير المصروفات التشغيلية (±10%)" : "Operating Cost Drift (±10%)", exp10.negate(), exp10, exp10.multiply(BigDecimal.valueOf(2))));

        BigDecimal fx5 = fxOpenBase.multiply(new BigDecimal("0.05")).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO("FX_EXPOSURE",
                isAr ? "تقلبات العملات الأجنبية (±5%)" : "Foreign Currency Exposure (±5%)", fx5.negate(), fx5, fx5.multiply(BigDecimal.valueOf(2))));

        BigDecimal ar25 = openAr.multiply(new BigDecimal("0.25")).setScale(2, RoundingMode.HALF_UP);
        list.add(new SensitivityDriverDTO("RECEIVABLES_SLIPPAGE",
                isAr ? "تأخر تحصيل 25% من الفواتير" : "25% Open Receivables Slippage", ar25.negate(), BigDecimal.ZERO, ar25));

        list.sort((a, b) -> b.maxSwingEndingCash().compareTo(a.maxSwingEndingCash()));
        return list;
    }

    private ScenarioResultVal synthesizeBasicScenario(LoadedBusinessSnapshot snap, List<StudioKpiItemDTO> kpis) {
        BigDecimal rev = snap.trailing3mAvgRev().max(snap.recurringMonthlyIn());
        BigDecimal exp = snap.trailing3mAvgExp().max(snap.recurringMonthlyOut());
        double[] inArr = new double[snap.horizonMonths()], outArr = new double[snap.horizonMonths()];
        Arrays.fill(inArr, rev.doubleValue());
        Arrays.fill(outArr, exp.doubleValue());
        double[][] mc = runMonteCarloMatrix(inArr, outArr, 0.0, snap.revSigma().doubleValue(), snap.expSigma().doubleValue(), snap.horizonMonths(), 1000, 42L);
        return assembleScenarioBundle(
                snap.baseCurrency(), snap.horizonMonths(), snap.startYm(), BigDecimal.ZERO, "NONE_FLOW_ONLY",
                inArr, outArr, inArr, outArr, snap.revSigma().doubleValue(), snap.expSigma().doubleValue(), mc, 1000, snap
        );
    }

    private SnapshotMetadataDTO buildSnapshotMeta(LoadedBusinessSnapshot snap, boolean isAr) {
        FxQuote q = snap.pinnedFxQuotes().values().stream().findFirst().orElse(null);
        String coverage = isAr
                ? "لقطة مالية للقراءة فقط: متوسط آخر 3 أشهر، الالتزامات المتكررة، والفواتير المفتوحة (بدون أرصدة بنوك أو فواتير موردين ما لم يُدخل احتياطي)."
                : "Read-only ledger snapshot: trailing completed transactions, active recurring rules & open AR (bank balances & AP bills excluded unless cash reserve entered).";
        String disclaimer = isAr
                ? "مخرجات النمذجة استكشافية لدعم القرار المالي ولا تمثل استشارة محاسبية أو ضريبية أو قانونية."
                : "Scenario projections are quantitative decision-support tools and not professional accounting, tax, lending, or legal advice.";
        return new SnapshotMetadataDTO(
                snap.businessName(), snap.baseCurrency(), snap.startYm().toString(), snap.horizonMonths(),
                snap.snapshotTimestamp(), q != null ? q.source() : "IDENTITY", q != null ? q.timestamp() : snap.snapshotTimestamp(),
                snap.trailing3mAvgRev(), snap.trailing3mAvgExp(), snap.recurringMonthlyIn(), snap.recurringMonthlyOut(),
                snap.totalOpenAr(), snap.sigmaSource(), coverage, disclaimer
        );
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private StudioKpiItemDTO buildKpiItem(String nodeId, String label, Map<String, Object> params, Map<String, TypedPortValue> inputs, boolean isAr) {
        TypedPortValue v = inputs.get("source");
        if (v == null) return null;
        String metric = strParam(params, "metric", "ENDING_SCENARIO");
        if (v.asScenario() != null) {
            ScenarioResultVal sr = v.asScenario();
            return switch (metric) {
                case "NET_IMPACT" -> new StudioKpiItemDTO(nodeId + "_impact", isAr ? "الأثر الصافي" : label, label,
                        sr.netImpact(), sr.netImpact().toPlainString() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.netImpact().compareTo(BigDecimal.ZERO) >= 0 ? "POSITIVE" : "NEGATIVE", nodeId, false);
                case "LOWEST_CASH" -> new StudioKpiItemDTO(nodeId + "_lowest", label, label,
                        sr.lowestCashPoint(), sr.lowestCashPoint().toPlainString() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.lowestCashPoint().compareTo(BigDecimal.ZERO) >= 0 ? "POSITIVE" : "NEGATIVE", nodeId, false);
                case "DEFICIT_PROB" -> new StudioKpiItemDTO(nodeId + "_def", label, label,
                        sr.deficitProbabilityPct(), sr.deficitProbabilityPct().toPlainString() + "%", null, "PCT",
                        sr.deficitProbabilityPct().doubleValue() >= 30 ? "NEGATIVE" : "POSITIVE", nodeId, false);
                case "VALUE_AT_RISK_P10" -> new StudioKpiItemDTO(nodeId + "_p10", label, label,
                        sr.p10Ending(), sr.p10Ending().toPlainString() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.p10Ending().compareTo(BigDecimal.ZERO) >= 0 ? "NEUTRAL" : "WARNING", nodeId, false);
                case "RUNWAY_MONTHS" -> new StudioKpiItemDTO(nodeId + "_run", label, label,
                        sr.runwayMonths() != null ? sr.runwayMonths() : BigDecimal.ZERO,
                        (sr.runwayMonths() != null ? sr.runwayMonths().toPlainString() : "-") + (isAr ? " شهر" : " mo"),
                        null, "MONTHS", "NEUTRAL", nodeId, false);
                default -> new StudioKpiItemDTO(nodeId + "_end", label, label,
                        sr.endingScenario(), sr.endingScenario().toPlainString() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        "DEFICIT_RISK".equals(sr.verdict()) ? "NEGATIVE" : "POSITIVE", nodeId, false);
            };
        }
        BigDecimal num = v.asNumber() != null ? v.asNumber() : BigDecimal.ZERO;
        String curr = v.currency();
        String unit = v.portType() == FinancialPortType.PERCENTAGE ? "PCT" : (v.portType() == FinancialPortType.MONEY ? "MONEY" : "NUMBER");
        return new StudioKpiItemDTO(nodeId + "_custom", label, label, num,
                curr != null ? num.toPlainString() + " " + curr : num.toPlainString(), curr, unit, "NEUTRAL", nodeId, v.userSuppliedAssumption());
    }

    private List<StudioKpiItemDTO> buildDefaultKpiDeck(ScenarioResultVal sr, boolean isAr) {
        return List.of(
                new StudioKpiItemDTO("endingScenario", "Ending Scenario Cash", "الرصيد النهائي", sr.endingScenario(),
                        sr.endingScenario() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.endingScenario().compareTo(BigDecimal.ZERO) >= 0 ? "POSITIVE" : "NEGATIVE", "engine", false),
                new StudioKpiItemDTO("netImpact", "Net Impact vs Baseline", "الأثر الصافي", sr.netImpact(),
                        sr.netImpact() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.netImpact().compareTo(BigDecimal.ZERO) >= 0 ? "POSITIVE" : "WARNING", "engine", false),
                new StudioKpiItemDTO("deficitProbability", "Deficit Probability", "احتمال العجز", sr.deficitProbabilityPct(),
                        sr.deficitProbabilityPct() + "%", null, "PCT",
                        sr.deficitProbabilityPct().doubleValue() >= 30 ? "NEGATIVE" : "POSITIVE", "engine", false),
                new StudioKpiItemDTO("lowestCash", "Lowest Cash Point", "أدنى سيولة", sr.lowestCashPoint(),
                        sr.lowestCashPoint() + " " + sr.baseCurrency(), sr.baseCurrency(), "MONEY",
                        sr.lowestCashPoint().compareTo(BigDecimal.ZERO) >= 0 ? "NEUTRAL" : "NEGATIVE", "engine", false)
        );
    }

    private String buildDeterministicBrief(ScenarioResultVal sr, String focus, boolean isAr) {
        if (isAr) {
            return String.format("حالة النموذج: %s. النقد النهائي المتوقع %s %s (بفارق %s %s عن الأساس)، وأدنى نقطة سيولة %s %s في %s مع احتمال عجز %.1f%%.",
                    sr.verdict(), sr.endingScenario(), sr.baseCurrency(), sr.netImpact(), sr.baseCurrency(),
                    sr.lowestCashPoint(), sr.baseCurrency(), sr.lowestCashMonth(), sr.deficitProbabilityPct().doubleValue());
        }
        return String.format("Model verdict: %s. Projected ending cash is %s %s (net delta %s %s vs baseline), with a trough of %s %s in %s and %.1f%% Monte Carlo deficit probability.%s",
                sr.verdict(), sr.endingScenario(), sr.baseCurrency(), sr.netImpact(), sr.baseCurrency(),
                sr.lowestCashPoint(), sr.baseCurrency(), sr.lowestCashMonth(), sr.deficitProbabilityPct().doubleValue(),
                focus != null && !focus.isBlank() ? " Focus area noted: " + focus : "");
    }

    private String buildDeterministicRecommendations(ScenarioResultVal sr, boolean isAr) {
        if (sr == null) return isAr ? "شغّل المحاكاة للحصول على توصيات." : "Run a simulation first to generate levers.";
        if (isAr) {
            return String.format("مطلوب رفع الدخل الشهري بمقدار %s %s أو خفض النفقات المتغيرة لتقليص احتمال العجز (%.1f%%).",
                    sr.requiredMonthlyUplift(), sr.baseCurrency(), sr.deficitProbabilityPct().doubleValue());
        }
        return String.format("Target a monthly uplift or cost offset of %s %s to restore baseline parity and lower %.1f%% deficit risk.",
                sr.requiredMonthlyUplift(), sr.baseCurrency(), sr.deficitProbabilityPct().doubleValue());
    }

    private Map<String, Object> mergeParameters(NodeTypeDescriptor desc, Map<String, Object> base, Map<String, Object> overrides) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (NodeParameterSpec p : desc.parameters()) {
            if (p.defaultValue() != null) out.put(p.key(), p.defaultValue());
        }
        if (base != null) out.putAll(base);
        if (overrides != null) out.putAll(overrides);
        return out;
    }

    private void assertSameCurrency(String c1, String c2) {
        if (c1 != null && c2 != null && !c1.equalsIgnoreCase(c2)) {
            throw new IllegalArgumentException("CURRENCY_MISMATCH: Cannot combine " + c1 + " and " + c2 + " without Pinned FX Conversion.");
        }
    }

    private MoneySeriesVal toSeries(TypedPortValue port, LoadedBusinessSnapshot snap) {
        if (port.asMoneySeries() != null) return port.asMoneySeries();
        if (port.asMoney() != null) {
            MoneyVal m = port.asMoney();
            return uniformSeries(snap.startYm(), snap.horizonMonths(), m.currency(), m.amount(), m.userSupplied());
        }
        if (port.asNumber() != null) {
            return uniformSeries(snap.startYm(), snap.horizonMonths(), snap.baseCurrency(), port.asNumber(), port.userSuppliedAssumption());
        }
        return null;
    }

    private MoneySeriesVal requireSeries(Map<String, TypedPortValue> inputs, String key, YearMonth startYm, int horizon, String fallbackCurr, BigDecimal fallbackVal) {
        TypedPortValue p = inputs.get(key);
        if (p != null && p.asMoneySeries() != null) return p.asMoneySeries();
        return uniformSeries(startYm, horizon, fallbackCurr, fallbackVal, false);
    }

    private MoneySeriesVal uniformSeries(YearMonth startYm, int horizon, String curr, BigDecimal val, boolean userSupplied) {
        List<SeriesPoint> pts = new ArrayList<>(horizon);
        BigDecimal clean = val != null ? val.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        for (int i = 0; i < horizon; i++) {
            pts.add(new SeriesPoint(startYm.plusMonths(i).toString(), i + 1, clean));
        }
        return new MoneySeriesVal(curr, pts, userSupplied);
    }

    private BigDecimal computeAverageTrailing(Map<YearMonth, BigDecimal> hist, int lookback) {
        if (hist == null || hist.isEmpty()) return BigDecimal.ZERO;
        List<BigDecimal> all = new ArrayList<>(hist.values());
        int n = Math.max(1, Math.min(lookback, all.size()));
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = all.size() - n; i < all.size(); i++) {
            sum = sum.add(safe(all.get(i)));
        }
        return sum.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
    }

    private List<Map<String, String>> extractSimpleCsvPreview(String text) {
        if (text == null || text.isBlank()) return List.of();
        String[] lines = text.split("\\r?\\n");
        if (lines.length < 2) return List.of();
        String[] headers = lines[0].split("[,;\\t]");
        List<Map<String, String>> rows = new ArrayList<>();
        for (int r = 1; r < Math.min(lines.length, 50); r++) {
            if (lines[r].isBlank()) continue;
            String[] cols = lines[r].split("[,;\\t]");
            Map<String, String> row = new LinkedHashMap<>();
            for (int c = 0; c < Math.min(headers.length, cols.length); c++) {
                row.put(headers[c].trim(), cols[c].trim());
            }
            rows.add(row);
        }
        return rows;
    }

    private BigDecimal computeImportedMonthlyNet(List<Map<String, String>> rows, BigDecimal fallback) {
        if (rows == null || rows.isEmpty()) return fallback;
        BigDecimal sum = BigDecimal.ZERO;
        int matched = 0;
        for (Map<String, String> r : rows) {
            for (Map.Entry<String, String> en : r.entrySet()) {
                String k = en.getKey().toLowerCase(Locale.ROOT);
                if (k.contains("amount") || k.contains("value") || k.contains("total") || k.contains("net") || k.contains("montant")) {
                    try {
                        sum = sum.add(new BigDecimal(en.getValue().replaceAll("[^0-9.-]", "")));
                        matched++;
                        break;
                    } catch (Exception ignored) {}
                }
            }
        }
        return matched > 0 ? sum.divide(BigDecimal.valueOf(Math.max(1, matched / 1)), 2, RoundingMode.HALF_UP) : fallback;
    }

    private Map<String, Object> summarizePort(TypedPortValue val) {
        if (val == null || val.payload() == null) return Map.of();
        if (val.payload() instanceof MoneyVal m) {
            return Map.of("type", "MONEY", "amount", m.amount(), "currency", m.currency(), "userSupplied", m.userSupplied());
        }
        if (val.payload() instanceof MoneySeriesVal ms) {
            BigDecimal sum = ms.points().stream().map(SeriesPoint::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            return Map.of("type", "MONEY_SERIES", "months", ms.points().size(), "totalSum", sum, "currency", ms.currency());
        }
        if (val.payload() instanceof FxRateVal fx) {
            return Map.of("type", "FX_RATE", "pair", fx.fromCurrency() + "->" + fx.toCurrency(), "rate", fx.rate(), "source", fx.source());
        }
        if (val.payload() instanceof ScenarioResultVal sr) {
            return Map.of("type", "SCENARIO_RESULT", "verdict", sr.verdict(), "endingScenario", sr.endingScenario(),
                    "deficitProbPct", sr.deficitProbabilityPct(), "currency", sr.baseCurrency());
        }
        if (val.payload() instanceof DataTableVal dt) {
            return Map.of("type", "DATA_TABLE", "title", dt.title(), "rowCount", dt.rows().size());
        }
        if (val.payload() instanceof InvoiceSetVal is) {
            return Map.of("type", "INVOICE_SET", "count", is.invoices().size(), "baseCurrency", is.baseCurrency());
        }
        if (val.payload() instanceof CustomerSetVal cs) {
            return Map.of("type", "CUSTOMER_SET", "count", cs.customers().size());
        }
        return Map.of("type", val.portType().name(), "value", String.valueOf(val.payload()));
    }

    private TypedPortValue moneyPort(BigDecimal amt, String curr, boolean user) {
        return new TypedPortValue(FinancialPortType.MONEY, new MoneyVal(amt.setScale(2, RoundingMode.HALF_UP), curr, user), curr, user);
    }

    private TypedPortValue pctPort(BigDecimal pct, boolean user) {
        return new TypedPortValue(FinancialPortType.PERCENTAGE, pct.setScale(2, RoundingMode.HALF_UP), null, user);
    }

    private TypedPortValue numberPort(BigDecimal num, boolean user) {
        return new TypedPortValue(FinancialPortType.NUMBER, num.setScale(2, RoundingMode.HALF_UP), null, user);
    }

    private TypedPortValue seriesPort(MoneySeriesVal series) {
        return new TypedPortValue(FinancialPortType.MONEY_SERIES, series, series.currency(), series.userSupplied());
    }

    private String strParam(Map<String, Object> p, String key, String def) {
        Object v = p.get(key);
        return v != null ? String.valueOf(v) : def;
    }

    private int intParam(Map<String, Object> p, String key, int def) {
        Object v = p.get(key);
        if (v == null) return def;
        try { return Integer.parseInt(String.valueOf(v).split("\\.")[0]); } catch (Exception e) { return def; }
    }

    private long longParam(Map<String, Object> p, String key, long def) {
        Object v = p.get(key);
        if (v == null) return def;
        try { return Long.parseLong(String.valueOf(v).split("\\.")[0]); } catch (Exception e) { return def; }
    }

    private boolean boolParam(Map<String, Object> p, String key, boolean def) {
        Object v = p.get(key);
        return v != null ? Boolean.parseBoolean(String.valueOf(v)) : def;
    }

    private BigDecimal bdParam(Map<String, Object> p, String key, BigDecimal def) {
        Object v = p.get(key);
        if (v == null || String.valueOf(v).isBlank()) return def;
        try { return new BigDecimal(String.valueOf(v)); } catch (Exception e) { return def; }
    }

    private UUID parseUuid(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try { return UUID.fromString(raw.trim()); } catch (Exception e) { return null; }
    }

    private BigDecimal bd(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal safe(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private String normalizeCurrency(String raw, String fallback) {
        return raw != null && !raw.isBlank() ? raw.trim().toUpperCase(Locale.ROOT) : fallback;
    }
}
