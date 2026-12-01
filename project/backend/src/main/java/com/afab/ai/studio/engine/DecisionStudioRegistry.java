package com.afab.ai.studio.engine;

import com.afab.ai.domain.AiScenario;
import com.afab.ai.dto.AiDecisionLabDTOs.DecisionLabSimulationRequest;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import static com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.model.FinancialPortType;
import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.*;

/**
 * Single authoritative registry of all executable AFAB Decision Flow Studio node types,
 * typed port compatibility rules, 8 runnable industry templates, and legacy Decision Lab converters.
 */
@Component
public class DecisionStudioRegistry {

    private final Map<String, NodeTypeDescriptor> registry = new LinkedHashMap<>();
    private final List<StudioTemplateDescriptor> templates = new ArrayList<>();

    @PostConstruct
    public void init() {
        if (registry.isEmpty()) {
            registerAllNodes();
            registerTemplates();
        }
    }

    public DecisionStudioRegistry() {
        init();
    }

    public Optional<NodeTypeDescriptor> findNode(String type) {
        return type == null ? Optional.empty() : Optional.ofNullable(registry.get(type));
    }

    public List<NodeTypeDescriptor> listNodes() {
        return List.copyOf(registry.values());
    }

    public List<StudioTemplateDescriptor> listTemplates() {
        return List.copyOf(templates);
    }

    public Optional<StudioTemplateDescriptor> findTemplate(String key) {
        if (key == null) return Optional.empty();
        return templates.stream().filter(t -> t.key().equalsIgnoreCase(key.trim())).findFirst();
    }

    public NodeCatalogResponse buildCatalog() {
        List<PortCompatibilityRuleDTO> compat = new ArrayList<>();
        for (FinancialPortType src : FinancialPortType.values()) {
            List<FinancialPortType> targets = new ArrayList<>();
            for (FinancialPortType dst : FinancialPortType.values()) {
                if (FinancialPortType.isTypeCompatible(src, dst, List.of())) {
                    targets.add(dst);
                }
            }
            compat.add(new PortCompatibilityRuleDTO(src, targets));
        }
        return new NodeCatalogResponse(
                CURRENT_SCHEMA_VERSION,
                MAX_NODES,
                MAX_EDGES,
                listNodes(),
                compat,
                listTemplates()
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Legacy Quick-Builder Preset -> Graph Adapter
    // ═══════════════════════════════════════════════════════════════════════

    public StudioGraphDocument convertLegacyScenario(AiScenario scenario, DecisionLabSimulationRequest req) {
        String baseCurr = scenario != null ? scenario.getBaseCurrency() : "USD";
        int horizon = req != null && req.horizonMonths() != null ? req.horizonMonths()
                : (scenario != null ? scenario.getHorizonMonths() : 6);
        String name = scenario != null ? scenario.getName()
                : (req != null && req.name() != null ? req.name() : "Imported Decision Lab Scenario");
        String preset = req != null && req.presetType() != null ? req.presetType().toUpperCase(Locale.ROOT)
                : (scenario != null ? scenario.getPresetType().toUpperCase(Locale.ROOT) : "CUSTOM_COMPOSITE");

        List<StudioNode> nodes = new ArrayList<>();
        List<StudioEdge> edges = new ArrayList<>();

        double x0 = 60, x1 = 380, x2 = 720, x3 = 1040, x4 = 1360;
        nodes.add(node("n-base", "afab.data.baseline", "Business Baseline", x0, 120,
                Map.of("lookbackMonths", 3, "startingCashOverride", num(req != null ? req.startingCashOverride() : null, 0)),
                "finance-source"));

        String eventInPort = "monthlyExpenseSeries";
        String eventOutPort = "outflowSeries";
        String projInPort = "outflowSeries";

        String inflowSourceNode = "n-base";
        String inflowSourcePort = "monthlyRevenueSeries";
        String outflowSourceNode = "n-base";
        String outflowSourcePort = "monthlyExpenseSeries";
        String delaySourceNode = null;
        String invoicesSourceNode = "n-invoices";

        nodes.add(node("n-invoices", "afab.data.invoices", "Open AR Invoices", x0, 340,
                Map.of("scope", "OPEN"), "finance-source"));

        if ("HIRE_EMPLOYEE".equals(preset)) {
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("monthlyGrossSalary", num(req != null ? req.extraMonthlyExpense() : null, 3000));
            p.put("employerOverheadPct", num(req != null ? req.employerOverheadPct() : null, 15));
            p.put("startMonth", numInt(req != null ? req.startMonth() : null, 1));
            p.put("oneTimeOnboardingCost", num(req != null ? req.oneTimeExpense() : null, 500));
            p.put("expectedMonthlyRevenueUplift", num(req != null ? req.extraMonthlyRevenue() : null, 0));
            p.put("rampUpMonths", numInt(req != null ? req.revenueRampMonths() : null, 2));
            nodes.add(node("n-hire", "afab.assumption.hire_employee", "Hire Employee Event", x1, 220, p, "assumption"));
            edges.add(edge("e-h1", "n-base", "monthlyExpenseSeries", "n-hire", "baselineExpenses"));
            edges.add(edge("e-h2", "n-base", "monthlyRevenueSeries", "n-hire", "baselineRevenue"));
            inflowSourceNode = "n-hire";
            inflowSourcePort = "adjustedRevenueSeries";
            outflowSourceNode = "n-hire";
            outflowSourcePort = "adjustedExpenseSeries";
        } else if ("REVENUE_DROP".equals(preset)) {
            nodes.add(node("n-rev", "afab.assumption.revenue_change", "Revenue Shock", x1, 100,
                    Map.of("changePct", num(req != null ? req.revenueChangePct() : null, -20),
                            "extraMonthlyAmount", num(req != null ? req.extraMonthlyRevenue() : null, 0),
                            "startMonth", numInt(req != null ? req.startMonth() : null, 1),
                            "rampUpMonths", numInt(req != null ? req.revenueRampMonths() : null, 0)),
                    "assumption"));
            edges.add(edge("e-r1", "n-base", "monthlyRevenueSeries", "n-rev", "baseRevenue"));
            inflowSourceNode = "n-rev";
            inflowSourcePort = "adjustedSeries";

            if (req != null && req.expenseChangePct() != null && req.expenseChangePct().compareTo(BigDecimal.ZERO) != 0) {
                nodes.add(node("n-exp", "afab.assumption.expense_change", "Expense Defense", x1, 310,
                        Map.of("changePct", req.expenseChangePct(),
                                "fixedMonthlyDelta", num(req.extraMonthlyExpense(), 0),
                                "oneTimeCost", num(req.oneTimeExpense(), 0),
                                "oneTimeMonth", numInt(req.oneTimeExpenseMonth(), 1),
                                "startMonth", numInt(req.startMonth(), 1)),
                        "assumption"));
                edges.add(edge("e-e1", "n-base", "monthlyExpenseSeries", "n-exp", "baseExpenses"));
                outflowSourceNode = "n-exp";
                outflowSourcePort = "adjustedSeries";
            }
        } else if ("LOSE_MAJOR_CUSTOMER".equals(preset) || "PAYMENT_DELAY".equals(preset)) {
            Map<String, Object> cp = new LinkedHashMap<>();
            cp.put("mode", "LOSE_MAJOR_CUSTOMER".equals(preset) ? "CHURN_LOSS" : "COLLECTION_DELAY");
            cp.put("customerId", req != null && req.affectedCustomerId() != null ? req.affectedCustomerId().toString() : "");
            cp.put("customerName", req != null && req.affectedCustomerName() != null ? req.affectedCustomerName() : "");
            cp.put("lostMonthlyRevenueOverride", num(req != null ? req.lostCustomerMonthlyRevenueOverride() : null, 0));
            cp.put("delayDays", numInt(req != null ? req.delayedCustomerPaymentDays() : null, 45));
            nodes.add(node("n-cust-ev", "afab.assumption.customer_event", "Customer Event", x1, 220, cp, "assumption"));
            edges.add(edge("e-c1", "n-base", "monthlyRevenueSeries", "n-cust-ev", "baseRevenue"));
            inflowSourceNode = "n-cust-ev";
            inflowSourcePort = "adjustedRevenueSeries";
            delaySourceNode = "n-cust-ev";
        } else {
            // Operating cost, FX shock, or composite
            if (req != null && req.revenueChangePct() != null && req.revenueChangePct().compareTo(BigDecimal.ZERO) != 0) {
                nodes.add(node("n-rev", "afab.assumption.revenue_change", "Revenue Lever", x1, 80,
                        Map.of("changePct", req.revenueChangePct(), "extraMonthlyAmount", num(req.extraMonthlyRevenue(), 0),
                                "startMonth", numInt(req.startMonth(), 1), "rampUpMonths", numInt(req.revenueRampMonths(), 0)),
                        "assumption"));
                edges.add(edge("e-cr", "n-base", "monthlyRevenueSeries", "n-rev", "baseRevenue"));
                inflowSourceNode = "n-rev";
                inflowSourcePort = "adjustedSeries";
            }
            nodes.add(node("n-exp", "afab.assumption.expense_change", "Cost & CapEx Lever", x1, 260,
                    Map.of("changePct", num(req != null ? req.expenseChangePct() : null, 0),
                            "fixedMonthlyDelta", num(req != null ? req.extraMonthlyExpense() : null, 0),
                            "oneTimeCost", num(req != null ? req.oneTimeExpense() : null, 0),
                            "oneTimeMonth", numInt(req != null ? req.oneTimeExpenseMonth() : null, 1),
                            "startMonth", numInt(req != null ? req.startMonth() : null, 1)),
                    "assumption"));
            edges.add(edge("e-ce", "n-base", "monthlyExpenseSeries", "n-exp", "baseExpenses"));
            outflowSourceNode = "n-exp";
            outflowSourcePort = "adjustedSeries";
        }

        nodes.add(node("n-proj", "afab.calc.cashflow_projection", "Cash Flow Projection", x2, 160,
                Map.of("includeOpenInvoices", true), "calculation"));
        edges.add(edge("e-p1", "n-base", "cashReserve", "n-proj", "startingCash"));
        edges.add(edge("e-p2", inflowSourceNode, inflowSourcePort, "n-proj", "inflowSeries"));
        edges.add(edge("e-p3", outflowSourceNode, outflowSourcePort, "n-proj", "outflowSeries"));
        edges.add(edge("e-p4", invoicesSourceNode, "invoices", "n-proj", "invoices"));
        if (delaySourceNode != null) {
            edges.add(edge("e-p5", delaySourceNode, "delayDays", "n-proj", "delayDays"));
        }

        nodes.add(node("n-mc", "afab.sim.monte_carlo", "Monte Carlo (1,000 Paths)", x3, 120,
                Map.of("paths", 1000, "seed", 42), "simulation"));
        edges.add(edge("e-mc", "n-proj", "scenarioResult", "n-mc", "scenarioResult"));

        nodes.add(node("n-sens", "afab.sim.sensitivity", "Sensitivity Drivers", x3, 320,
                Map.of("minCashThreshold", 0), "simulation"));
        edges.add(edge("e-s1", "n-mc", "enrichedResult", "n-sens", "scenarioResult"));

        nodes.add(node("n-out-kpi", "afab.output.kpi_card", "Scenario Verdict KPI", x4, 80,
                Map.of("metric", "ENDING_SCENARIO"), "output"));
        nodes.add(node("n-out-chart", "afab.output.chart_view", "Cashflow & Monte Carlo Chart", x4, 240,
                Map.of("chartType", "FAN_AREA"), "output"));
        nodes.add(node("n-out-table", "afab.output.report_table", "Monthly Cash Projection Table", x4, 400,
                Map.of("includeForecastVsActual", true), "output"));

        edges.add(edge("e-ok", "n-sens", "enrichedResult", "n-out-kpi", "source"));
        edges.add(edge("e-oc", "n-sens", "enrichedResult", "n-out-chart", "scenarioResult"));
        edges.add(edge("e-ot", "n-sens", "enrichedResult", "n-out-table", "scenarioResult"));

        return new StudioGraphDocument(
                CURRENT_SCHEMA_VERSION,
                null,
                name,
                baseCurr,
                new TimeHorizonSpec("MONTH", Math.max(1, Math.min(24, horizon))),
                nodes,
                edges,
                List.of(),
                List.of(),
                List.of(
                        new StudioVariant("var-base", "Base Case", "BASE", "Primary assumptions", Map.of())
                ),
                new GraphMetadata(scenario != null ? "legacy-scenario" : "blank", preset, "", scenario != null ? scenario.getId() : null)
        );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Registration of All 36 Executable Node Types (Categories A -> G)
    // ═══════════════════════════════════════════════════════════════════════

    private void registerAllNodes() {
        // ── Category A: Live AFAB Data Sources ────────────────────────────────
        reg(new NodeTypeDescriptor(
                "afab.data.baseline", 1, "DATA_SOURCE", "finance-source",
                "Business Baseline", "خط الأساس للأعمال",
                "Loads trailing ledger revenue/expense averages, recurring commitments, and optional hypothetical cash reserve.",
                "تحميل متوسطات الإيرادات والمصروفات، الالتزامات المتكررة، واحتياطي نقدي افتراضي اختياري.",
                false, false,
                List.of(),
                List.of(
                        outPort("cashReserve", FinancialPortType.MONEY, "Starting Cash Reserve", "الاحتياطي النقدي الافتتاحي"),
                        outPort("monthlyRevenueSeries", FinancialPortType.MONEY_SERIES, "Baseline Revenue Series", "سلسلة الإيرادات الأساسية"),
                        outPort("monthlyExpenseSeries", FinancialPortType.MONEY_SERIES, "Baseline Expense Series", "سلسلة المصروفات الأساسية"),
                        outPort("baseCurrency", FinancialPortType.CURRENCY_CODE, "Base Currency", "العملة الأساسية"),
                        outPort("baselineTable", FinancialPortType.DATA_TABLE, "Baseline Summary Table", "جدول ملخص الأساس")
                ),
                List.of(
                        param("lookbackMonths", "INTEGER", "Lookback Months", "أشهر المرجع التاريخي",
                                "Completed trailing months used for run-rate average (1-12).", "عدد الأشهر المكتملة لحساب المتوسط.", 3, 1.0, 12.0, false, List.of()),
                        param("startingCashOverride", "NUMBER", "Optional Starting Cash Buffer", "رصيد نقدي افتراضي اختياري",
                                "Hypothetical starting cash (Layer A flow-only if 0).", "رصيد نقدي افتراضي للمحاكاة (0 = تدفقات فقط).", 0.0, 0.0, 1000000000.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.transactions", 1, "DATA_SOURCE", "finance-source",
                "Transactions Stream", "تدفق المعاملات",
                "Aggregates completed transactions by type (INCOME, EXPENSE, NET) over trailing months.",
                "تجميع المعاملات المكتملة حسب النوع خلال الأشهر الماضية.",
                false, false,
                List.of(),
                List.of(
                        outPort("monthlyTotalSeries", FinancialPortType.MONEY_SERIES, "Monthly Flow Series", "سلسلة التدفقات الشهرية"),
                        outPort("totalAmount", FinancialPortType.MONEY, "Period Total", "الإجمالي"),
                        outPort("rows", FinancialPortType.DATA_TABLE, "Transactions Summary", "ملخص المعاملات")
                ),
                List.of(
                        param("flowType", "ENUM", "Transaction Type", "نوع المعاملة", "INCOME or EXPENSE", "إيرادات أو مصروفات", "EXPENSE", null, null, true,
                                List.of(opt("INCOME", "Income", "إيرادات"), opt("EXPENSE", "Expenses", "مصروفات"))),
                        param("categoryKeyword", "STRING", "Category Filter (Optional)", "تصفية الفئة (اختياري)", "Case-insensitive category match.", "تصفية حسب اسم الفئة.", "", null, null, false, List.of()),
                        param("lookbackMonths", "INTEGER", "Lookback Months", "أشهر المرجع", "Trailing months (1-24).", "عدد الأشهر الماضية.", 6, 1.0, 24.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.invoices", 1, "DATA_SOURCE", "finance-source",
                "Invoices & Receivables", "الفواتير والمستحقات",
                "Reads payable/open or overdue customer invoices and expected collection timing.",
                "قراءة فواتير العملاء المفتوحة أو المتأخرة ومواعيد تحصيلها.",
                false, false,
                List.of(),
                List.of(
                        outPort("invoices", FinancialPortType.INVOICE_SET, "Open Invoices Set", "مجموعة الفواتير"),
                        outPort("totalOpenAr", FinancialPortType.MONEY, "Total Open Receivables", "إجمالي المستحقات المفتوحة"),
                        outPort("arSchedule", FinancialPortType.MONEY_SERIES, "Scheduled AR Cash-In", "جدول تحصيل المستحقات")
                ),
                List.of(
                        param("scope", "ENUM", "Invoice Filter", "نطاق الفواتير", "All payable or overdue only.", "كل المفتوحة أو المتأخرة فقط.", "OPEN", null, null, true,
                                List.of(opt("OPEN", "All Payable Open Invoices", "كافة الفواتير المستحقة"), opt("OVERDUE", "Overdue Only", "المتأخرة فقط")))
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.collections", 1, "DATA_SOURCE", "finance-source",
                "Payments & Collections", "التحصيلات والمدفوعات",
                "Analyzes settled customer payments and historical days-sales-outstanding timing.",
                "تحليل التحصيلات المكتملة ومتوسط فترة التحصيل.",
                false, false,
                List.of(),
                List.of(
                        outPort("collectedAmount", FinancialPortType.MONEY, "Total Collected (90d)", "إجمالي المحصل (90 يوم)"),
                        outPort("collectionSeries", FinancialPortType.MONEY_SERIES, "Monthly Collections", "التحصيلات الشهرية"),
                        outPort("avgDelayDays", FinancialPortType.NUMBER, "Avg Collection Delay (Days)", "متوسط التأخير بالأيام")
                ),
                List.of(
                        param("lookbackDays", "INTEGER", "Lookback Days", "فترة التحليل (أيام)", "Trailing collection window.", "نافذة التحليل بالأيام.", 90, 30.0, 365.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.customers", 1, "DATA_SOURCE", "finance-source",
                "Customers & Concentration", "العملاء والتركّز الإيرادي",
                "Loads top active customers, estimated monthly share, and concentration risk.",
                "تحميل كبار العملاء وحصة التركّز الإيرادي لكل عميل.",
                false, false,
                List.of(),
                List.of(
                        outPort("customers", FinancialPortType.CUSTOMER_SET, "Customer Portfolio", "محفظة العملاء"),
                        outPort("topCustomerSharePct", FinancialPortType.PERCENTAGE, "Top Customer Share %", "حصة العميل الأكبر %"),
                        outPort("totalCustomerRevenue", FinancialPortType.MONEY, "Attributed Monthly Revenue", "الإيراد الشهري للعملاء")
                ),
                List.of(
                        param("limitCount", "INTEGER", "Top N Customers", "عدد كبار العملاء", "Max customers to rank.", "الحد الأقصى للعملاء.", 20, 1.0, 50.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.recurring", 1, "DATA_SOURCE", "finance-source",
                "Recurring Commitments", "الالتزامات المتكررة",
                "Loads active recurring income & expense schedules normalized to monthly run-rate.",
                "تحميل الالتزامات والإيرادات المتكررة المحولة إلى معدل شهري.",
                false, false,
                List.of(),
                List.of(
                        outPort("recurringInSeries", FinancialPortType.MONEY_SERIES, "Recurring Inflow Series", "سلسلة الدخل المتكرر"),
                        outPort("recurringOutSeries", FinancialPortType.MONEY_SERIES, "Recurring Outflow Series", "سلسلة المصروفات المتكررة"),
                        outPort("netMonthlyRecurring", FinancialPortType.MONEY, "Net Monthly Recurring", "صافي المتكرر الشهري")
                ),
                List.of(
                        param("activeOnly", "BOOLEAN", "Active Rules Only", "القواعد النشطة فقط", "Exclude paused rules.", "استثناء القواعد الموقوفة.", true, null, null, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.budgets", 1, "DATA_SOURCE", "finance-source",
                "Budgets & Utilization", "الميزانيات ومعدل الاستهلاك",
                "Reads active business budgets, current period spend, and utilization ratio.",
                "قراءة الميزانيات النشطة ونسبة الإنفاق الحالية.",
                false, false,
                List.of(),
                List.of(
                        outPort("totalBudgeted", FinancialPortType.MONEY, "Total Budget Limit", "إجمالي الميزانية المخصصة"),
                        outPort("totalSpent", FinancialPortType.MONEY, "Current Period Spend", "الإنفاق الفعلي الحالي"),
                        outPort("utilizationPct", FinancialPortType.PERCENTAGE, "Budget Utilization %", "نسبة استهلاك الميزانية %"),
                        outPort("budgetTable", FinancialPortType.DATA_TABLE, "Budgets Breakdown", "تفاصيل الميزانيات")
                ),
                List.of()
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.fx_exposure", 1, "DATA_SOURCE", "finance-source",
                "FX Exposure & Spot Rates", "التعرض للعملات وأسعار الصرف",
                "Reads live FX quote (pinned source & timestamp) and open foreign-currency receivables/recurring exposure.",
                "جلب سعر الصرف الفوري مع المصدر والتوقيت والتعرض المفتوح للعملات الأجنبية.",
                false, false,
                List.of(),
                List.of(
                        outPort("fxRate", FinancialPortType.FX_RATE, "Pinned FX Quote", "سعر الصرف الموثق"),
                        outPort("openFxExposure", FinancialPortType.MONEY, "Open FX Exposure (Base)", "التعرض المفتوح بالعملة الأساسية"),
                        outPort("fxExposureTable", FinancialPortType.DATA_TABLE, "FX Exposure Breakdown", "جدول تعرض العملات")
                ),
                List.of(
                        param("targetCurrency", "CURRENCY", "Foreign Currency", "العملة الأجنبية", "ISO currency code e.g. EUR, USD, TND.", "رمز العملة الأجنبية مثل EUR أو USD.", "EUR", null, null, true, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.historical_trend", 1, "DATA_SOURCE", "finance-source",
                "Historical Trend & Volatility", "الاتجاه التاريخي والتذبذب",
                "Computes trailing completed monthly mean and empirical standard deviation (sigma).",
                "حساب المتوسط الشهري التاريخي والانحراف المعياري للتذبذب.",
                false, false,
                List.of(),
                List.of(
                        outPort("series", FinancialPortType.MONEY_SERIES, "Trailing Mean Series", "سلسلة المتوسط التاريخي"),
                        outPort("monthlyMean", FinancialPortType.MONEY, "Monthly Mean", "المتوسط الشهري"),
                        outPort("sigma", FinancialPortType.NUMBER, "Empirical Sigma", "الانحراف المعياري (Sigma)")
                ),
                List.of(
                        param("metric", "ENUM", "Flow Metric", "المؤشر", "INCOME or EXPENSE historical window.", "إيرادات أو مصروفات.", "INCOME", null, null, true,
                                List.of(opt("INCOME", "Revenue", "الإيرادات"), opt("EXPENSE", "Expenses", "المصروفات")))
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.data.imported_document", 1, "DATA_SOURCE", "finance-source",
                "Imported File Snapshot", "بيانات ملف مستورد",
                "Loads mapped tabular inflows/outflows from a confirmed staged CSV/XLSX/PDF upload without modifying live records.",
                "استخدام بيانات مستخرجة ومعتمدة من ملف دون تعديل السجلات الحية.",
                false, false,
                List.of(),
                List.of(
                        outPort("documentContext", FinancialPortType.DOCUMENT_CONTEXT, "Document Context", "سياق المستند"),
                        outPort("table", FinancialPortType.DATA_TABLE, "Mapped Rows Table", "جدول البيانات المستوردة"),
                        outPort("mappedSeries", FinancialPortType.MONEY_SERIES, "Mapped Cash Series", "سلسلة التدفق المستوردة"),
                        outPort("totalMapped", FinancialPortType.MONEY, "Net Imported Total", "صافي المستورد")
                ),
                List.of(
                        param("attachmentId", "UUID", "Staged Attachment ID", "معرف الملف المرفق", "Staged attachment UUID from upload wizard.", "معرف الملف المحفوظ مؤقتاً.", "", null, null, false, List.of()),
                        param("monthlyFallbackAmount", "NUMBER", "Manual Preview Monthly Amount", "قيمة شهرية بديلة", "Fallback if attachment preview rows lack numeric column.", "قيمة احتياطية إذا لم يوجد عمود رقمي.", 0.0, 0.0, 1000000000.0, false, List.of())
                )
        ));

        // ── Category B: Assumption & Event Nodes ──────────────────────────────
        reg(new NodeTypeDescriptor(
                "afab.assumption.cash_reserve", 1, "ASSUMPTION", "assumption",
                "Cash Reserve Override", "تعديل الاحتياطي النقدي",
                "User-supplied opening cash reserve buffer for runway and deficit modeling (hypothetical).",
                "رصيد احتياطي نقدي افتراضي يدخله المستخدم لحساب الملاءة المالية.",
                true, true,
                List.of(),
                List.of(
                        outPort("cashReserve", FinancialPortType.MONEY, "Starting Reserve", "الرصيد الافتتاحي")
                ),
                List.of(
                        param("amount", "NUMBER", "Reserve Amount", "مبلغ الاحتياطي", "Hypothetical opening reserve in studio base currency.", "الرصيد الافتراضي بالعملة الأساسية.", 15000.0, 0.0, 1000000000.0, true, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.revenue_change", 1, "ASSUMPTION", "assumption",
                "Revenue Growth / Drop", "نمو أو تراجع الإيرادات",
                "Applies percentage shift, extra monthly revenue with ramp-up, and optional seasonal wave to revenue.",
                "تطبيق نسبة تغير أو دخل إضافي متدرج أو موسمية على سلسلة الإيرادات.",
                true, true,
                List.of(inPortReq("baseRevenue", FinancialPortType.MONEY_SERIES, "Input Revenue Series", "سلسلة الإيرادات المدخلة")),
                List.of(
                        outPort("adjustedSeries", FinancialPortType.MONEY_SERIES, "Adjusted Revenue Series", "سلسلة الإيرادات المعدلة"),
                        outPort("deltaPct", FinancialPortType.PERCENTAGE, "Revenue Change %", "نسبة التغير %"),
                        outPort("monthlyDelta", FinancialPortType.MONEY, "Incremental Monthly Revenue", "التغير الشهري")
                ),
                List.of(
                        param("changePct", "PERCENTAGE", "Revenue Change %", "نسبة تغير الإيرادات %", "-95% to +200%.", "من -95% إلى +200%.", 0.0, -95.0, 200.0, false, List.of()),
                        param("extraMonthlyAmount", "NUMBER", "Extra Monthly Revenue", "دخل شهري إضافي", "Fixed additional inflow starting after ramp.", "دخل إضافي ثابت بعد فترة التدرج.", 0.0, 0.0, 1000000000.0, false, List.of()),
                        param("startMonth", "INTEGER", "Start Month", "شهر البداية", "Month index (1-24).", "رقم الشهر.", 1, 1.0, 24.0, false, List.of()),
                        param("rampUpMonths", "INTEGER", "Ramp-Up Months", "أشهر التدرج", "Months before extra revenue activates.", "أشهر التأهيل.", 0, 0.0, 24.0, false, List.of()),
                        param("durationMonths", "INTEGER", "Active Duration (0=All)", "مدة التأثير (0=طوال الفترة)", "Months shock stays active.", "عدد أشهر سريان التأثير.", 0, 0.0, 24.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.expense_change", 1, "ASSUMPTION", "assumption",
                "Expense / Inflation / CapEx", "تغير المصروفات والتضخم والرأسمال",
                "Applies operating expense growth/cut, fixed monthly delta, and optional one-time CapEx purchase.",
                "تطبيق تضخم أو خفض للمصروفات أو نفقة رأسمالية لمرة واحدة.",
                true, true,
                List.of(inPortReq("baseExpenses", FinancialPortType.MONEY_SERIES, "Input Expense Series", "سلسلة المصروفات المدخلة")),
                List.of(
                        outPort("adjustedSeries", FinancialPortType.MONEY_SERIES, "Adjusted Expense Series", "سلسلة المصروفات المعدلة"),
                        outPort("deltaPct", FinancialPortType.PERCENTAGE, "Expense Change %", "نسبة التغير %"),
                        outPort("oneTimeAmount", FinancialPortType.MONEY, "One-Time Cost", "التكلفة لمرة واحدة")
                ),
                List.of(
                        param("changePct", "PERCENTAGE", "Expense Inflation / Change %", "نسبة التغير %", "-80% to +200%.", "من -80% إلى +200%.", 0.0, -80.0, 200.0, false, List.of()),
                        param("fixedMonthlyDelta", "NUMBER", "Fixed Monthly Cost Delta", "زيادة شهرية ثابتة", "Added monthly fixed operating expense.", "زيادة شهرية ثابتة.", 0.0, -100000000.0, 1000000000.0, false, List.of()),
                        param("oneTimeCost", "NUMBER", "One-Time CapEx / Fee", "مصروف لمرة واحدة", "Non-recurring purchase.", "مبلغ لمرة واحدة.", 0.0, 0.0, 1000000000.0, false, List.of()),
                        param("oneTimeMonth", "INTEGER", "One-Time Month", "شهر المصروف الطارئ", "Month index (1-24).", "الشهر.", 1, 1.0, 24.0, false, List.of()),
                        param("startMonth", "INTEGER", "Start Month", "شهر البداية", "Month index (1-24).", "شهر البداية.", 1, 1.0, 24.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.hire_employee", 1, "ASSUMPTION", "assumption",
                "Hire Employee / Payroll", "توظيف موظف والأعباء",
                "Models gross monthly salary, employer overhead %, onboarding cost, start month, and revenue ramp.",
                "نمذجة الراتب والأعباء الاجتماعية وتكلفة التوظيف وتاريخ البدء وعائد الإنتاجية.",
                true, true,
                List.of(
                        inPortOpt("baselineExpenses", FinancialPortType.MONEY_SERIES, "Baseline Expenses", "المصروفات الأساسية"),
                        inPortOpt("baselineRevenue", FinancialPortType.MONEY_SERIES, "Baseline Revenue", "الإيرادات الأساسية")
                ),
                List.of(
                        outPort("adjustedExpenseSeries", FinancialPortType.MONEY_SERIES, "Expenses + Loaded Hire", "المصروفات مع التوظيف"),
                        outPort("adjustedRevenueSeries", FinancialPortType.MONEY_SERIES, "Revenue + Uplift", "الإيرادات مع العائد"),
                        outPort("hireCostOnlySeries", FinancialPortType.MONEY_SERIES, "Hire Cost Series Only", "سلسلة تكلفة التوظيف"),
                        outPort("monthlyLoadedCost", FinancialPortType.MONEY, "Monthly Loaded Cost", "التكلفة الشهرية الإجمالية")
                ),
                List.of(
                        param("headcount", "INTEGER", "Headcount", "عدد الموظفين", "Number of hires (1-50).", "عدد الموظفين الجدد.", 1, 1.0, 50.0, true, List.of()),
                        param("monthlyGrossSalary", "NUMBER", "Monthly Gross Salary (per hire)", "الراتب الشهري الإجمالي", "Base monthly salary per employee.", "الراتب الأساسي لكل موظف.", 2500.0, 0.0, 10000000.0, true, List.of()),
                        param("employerOverheadPct", "PERCENTAGE", "Employer Overhead %", "نسبة الأعباء %", "CNSS, benefits & taxes %.", "التأمينات والأعباء %.", 15.0, 0.0, 100.0, false, List.of()),
                        param("startMonth", "INTEGER", "Start Month", "شهر التعيين", "Month hire starts (1-24).", "شهر الانطلاق.", 1, 1.0, 24.0, false, List.of()),
                        param("oneTimeOnboardingCost", "NUMBER", "Onboarding / Equipment Cost", "تكلفة الاستقطاب والتجهيز", "One-time hiring expense.", "تكلفة لمرة واحدة.", 500.0, 0.0, 10000000.0, false, List.of()),
                        param("expectedMonthlyRevenueUplift", "NUMBER", "Expected Monthly Revenue Uplift", "العائد الشهري المتوقع", "Additional monthly revenue once ramped.", "الزيادة الشهرية بعد التأهيل.", 0.0, 0.0, 100000000.0, false, List.of()),
                        param("rampUpMonths", "INTEGER", "Productivity Ramp Months", "أشهر التأهيل", "Months before uplift reaches 100%.", "فترة التأهيل بالأشهر.", 2, 0.0, 12.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.customer_event", 1, "ASSUMPTION", "assumption",
                "Customer Churn / Delay", "تأخير تحصيل أو فقدان عميل",
                "Simulates losing a selected customer or manual revenue share % and/or delaying receivable collections.",
                "محاكاة خسارة عميل رئيسي أو تأخر تحصيل مستحقاته بالأيام.",
                true, true,
                List.of(
                        inPortReq("baseRevenue", FinancialPortType.MONEY_SERIES, "Baseline Revenue", "الإيرادات الأساسية"),
                        inPortOpt("customers", FinancialPortType.CUSTOMER_SET, "Customer Set", "مجموعة العملاء")
                ),
                List.of(
                        outPort("adjustedRevenueSeries", FinancialPortType.MONEY_SERIES, "Adjusted Revenue Series", "سلسلة الإيرادات المعدلة"),
                        outPort("lostRevenueSeries", FinancialPortType.MONEY_SERIES, "Lost Revenue Series", "سلسلة الإيراد المفقود"),
                        outPort("delayDays", FinancialPortType.INTEGER, "Collection Delay (Days)", "أيام التأخير")
                ),
                List.of(
                        param("mode", "ENUM", "Event Type", "نوع الحدث", "Customer loss or payment delay.", "خسارة عميل أو تأخر تحصيل.", "COLLECTION_DELAY", null, null, true,
                                List.of(opt("CHURN_LOSS", "Lose Customer / Churn", "فقدان عميل"), opt("COLLECTION_DELAY", "Delay Payment Collection", "تأخر التحصيل"), opt("BOTH", "Both Delay & Churn", "كلاهما"))),
                        param("customerId", "STRING", "Customer UUID (Optional)", "معرف العميل", "Leave blank to match by name or manual override.", "اتركه فارغاً أو حدد معرف عميل.", "", null, null, false, List.of()),
                        param("customerName", "STRING", "Customer Name Filter", "اسم العميل", "Substring match on customer name.", "تصفية بالاسم.", "", null, null, false, List.of()),
                        param("lostMonthlyRevenueOverride", "NUMBER", "Monthly Revenue Loss Override", "الإيراد الشهري المفقود", "Manual monthly revenue removed when churning.", "مبلغ الإيراد الشهري المفقود.", 0.0, 0.0, 100000000.0, false, List.of()),
                        param("delayDays", "INTEGER", "Collection Delay Days", "أيام تأخير التحصيل", "Shift open invoices forward by N days (0-180).", "عدد أيام تأخير السداد.", 45, 0.0, 180.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.marketing_price", 1, "ASSUMPTION", "assumption",
                "Marketing Campaign / Pricing", "حملة تسويق أو تغيير الأسعار",
                "Models marketing investment + acquisition revenue ramp OR price % change vs volume elasticity %.",
                "نمذجة ميزانية تسويق وعائدها أو تعديل الأسعار ومرونة الطلب.",
                true, true,
                List.of(
                        inPortReq("baseRevenue", FinancialPortType.MONEY_SERIES, "Baseline Revenue", "الإيرادات الأساسية"),
                        inPortOpt("baseExpenses", FinancialPortType.MONEY_SERIES, "Baseline Expenses", "المصروفات الأساسية")
                ),
                List.of(
                        outPort("adjustedRevenueSeries", FinancialPortType.MONEY_SERIES, "Adjusted Revenue Series", "الإيرادات بعد الحملة/السعر"),
                        outPort("adjustedExpenseSeries", FinancialPortType.MONEY_SERIES, "Adjusted Expense Series", "المصروفات + الحملة"),
                        outPort("netPriceVolumePct", FinancialPortType.PERCENTAGE, "Combined Revenue Effect %", "الأثر الصافي على الدخل %")
                ),
                List.of(
                        param("priceChangePct", "PERCENTAGE", "Price Change %", "تغير السعر %", "-50% discount to +100% hike.", "تخفيض أو زيادة السعر %.", 10.0, -50.0, 100.0, false, List.of()),
                        param("volumeChangePct", "PERCENTAGE", "Expected Volume Change %", "تغير حجم المبيعات %", "Customer volume response %.", "تغير كمية الطلب %.", -5.0, -80.0, 150.0, false, List.of()),
                        param("monthlyCampaignSpend", "NUMBER", "Monthly Marketing Spend", "ميزانية التسويق الشهرية", "Extra monthly marketing spend.", "الإنفاق التسويقي الشهري.", 0.0, 0.0, 100000000.0, false, List.of()),
                        param("campaignMonthlyLift", "NUMBER", "Campaign Monthly Revenue Lift", "العائد الشهري للحملة", "Expected revenue uplift after ramp.", "الزيادة الشهرية المتوقعة.", 0.0, 0.0, 100000000.0, false, List.of()),
                        param("rampUpMonths", "INTEGER", "Ramp Months", "أشهر التدرج", "Ramp months before lift peaks.", "أشهر التدرج.", 2, 0.0, 12.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.fx_shock", 1, "ASSUMPTION", "assumption",
                "Currency Shock Assumption", "افتراض صدمة سعر الصرف",
                "Applies an explicit user shock % (e.g. -10% or +15%) to a pinned FX rate for stress sensitivity (not a market forecast).",
                "تطبيق صدمة افتراضية على سعر الصرف لاختبار الحساسية (وليس توقعاً للسوق).",
                true, true,
                List.of(inPortOpt("baseFxRate", FinancialPortType.FX_RATE, "Pinned Spot FX Rate", "سعر الصرف الأساسي")),
                List.of(
                        outPort("fxRate", FinancialPortType.FX_RATE, "Shocked FX Rate", "سعر الصرف بعد الصدمة"),
                        outPort("shockPct", FinancialPortType.PERCENTAGE, "Applied Shock %", "نسبة الصدمة %"),
                        outPort("currency", FinancialPortType.CURRENCY_CODE, "Foreign Currency", "العملة")
                ),
                List.of(
                        param("targetCurrency", "CURRENCY", "Currency Code", "رمز العملة", "e.g. EUR, USD.", "مثل EUR أو USD.", "EUR", null, null, true, List.of()),
                        param("shockPct", "PERCENTAGE", "FX Shock %", "نسبة صدمة الصرف %", "-60% to +100%.", "من -60% إلى +100%.", -10.0, -60.0, 100.0, true, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.assumption.tax_fee", 1, "ASSUMPTION", "assumption",
                "Tax / Fee Assumption (Informational)", "افتراض ضريبة أو رسوم (إرشادي فقط)",
                "User-supplied effective fee/tax percentage on positive operating margins. Informational simulation only — not tax advice.",
                "نسبة رسوم أو ضريبة افتراضية يحددها المستخدم للنمذجة الاستكشافية فقط وليست استشارة ضريبية.",
                true, true,
                List.of(),
                List.of(
                        outPort("taxRatePct", FinancialPortType.PERCENTAGE, "Effective Fee / Tax %", "نسبة الرسوم / الضريبة %"),
                        outPort("feeAmount", FinancialPortType.MONEY, "Fixed Monthly Fee", "رسوم شهرية ثابتة")
                ),
                List.of(
                        param("effectiveRatePct", "PERCENTAGE", "Assumed Rate %", "النسبة المفترضة %", "0% to 60%.", "0% إلى 60%.", 15.0, 0.0, 60.0, true, List.of()),
                        param("fixedMonthlyFee", "NUMBER", "Fixed Monthly Fee", "رسوم ثابتة شهرياً", "Fixed periodic regulatory/service fee.", "مبلغ شهري ثابت.", 0.0, 0.0, 10000000.0, false, List.of())
                )
        ));

        // ── Category C: Formulas & Transformations ────────────────────────────
        reg(new NodeTypeDescriptor(
                "afab.formula.arithmetic", 1, "FORMULA", "formula",
                "Series / Money Arithmetic", "العمليات الحسابية على السلاسل",
                "Performs ADD, SUBTRACT, SCALE, or RATIO preserving strict currency identity.",
                "تنفيذ عمليات الجمع والطرح والضرب والنسبة مع الحفاظ الصارم على تطابق العملة.",
                true, false,
                List.of(
                        inPortMulti("a", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.MONEY, FinancialPortType.NUMBER), "Input A", "المدخل أ", true),
                        inPortMulti("b", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.MONEY, FinancialPortType.NUMBER, FinancialPortType.PERCENTAGE), "Input B (Optional)", "المدخل ب (اختياري)", false)
                ),
                List.of(
                        outPort("seriesResult", FinancialPortType.MONEY_SERIES, "Series Result", "نتيجة السلسلة"),
                        outPort("scalarResult", FinancialPortType.MONEY, "Sum / Scalar Money", "المبلغ الإجمالي"),
                        outPort("numberResult", FinancialPortType.NUMBER, "Scalar Ratio / Number", "النتيجة الرقمية")
                ),
                List.of(
                        param("operation", "ENUM", "Operation", "العملية", "ADD, SUBTRACT, SCALE (A * factor), or RATIO_PCT.", "العملية الحسابية.", "ADD", null, null, true,
                                List.of(opt("ADD", "Add (A + B)", "جمع"), opt("SUBTRACT", "Subtract (A - B)", "طرح"), opt("SCALE", "Scale (A * factor)", "مضاعفة بمعامل"), opt("RATIO_PCT", "Ratio % (A / B * 100)", "نسبة مئوية"))),
                        param("factor", "NUMBER", "Scale Factor", "معامل القياس", "Used for SCALE or multiplier.", "يستخدم مع المضاعفة.", 1.0, -1000.0, 1000.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.formula.fx_convert", 1, "FORMULA", "formula",
                "Pinned FX Conversion", "تحويل العملة بسعر موثق",
                "Converts MONEY or MONEY_SERIES to studio base currency using a required pinned FX_RATE input.",
                "تحويل المبالغ أو السلاسل المالية باستخدام سعر صرف موثق ومؤرخ فقط.",
                false, false,
                List.of(
                        inPortMulti("amountOrSeries", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.MONEY), "Foreign Amount / Series", "المبلغ / السلسلة الأجنبية", true),
                        inPortReq("fxRate", FinancialPortType.FX_RATE, "Pinned FX Rate", "سعر الصرف الموثق")
                ),
                List.of(
                        outPort("convertedSeries", FinancialPortType.MONEY_SERIES, "Converted Series", "السلسلة المحولة"),
                        outPort("convertedMoney", FinancialPortType.MONEY, "Converted Total", "الإجمالي المحول"),
                        outPort("appliedRate", FinancialPortType.FX_RATE, "Applied Rate Provenance", "مرجع السعر المطبق")
                ),
                List.of()
        ));

        reg(new NodeTypeDescriptor(
                "afab.formula.aggregate", 1, "FORMULA", "formula",
                "Aggregate & Time Shift", "التجميع والإزاحة الزمنية",
                "Computes SUM, AVG, MIN, MAX, MEDIAN, ROLLING_AVG, or SHIFT_MONTHS over a series.",
                "حساب المجموع والمتوسط والحدود والمتوسط المتحرك أو إزاحة الأشهر.",
                false, false,
                List.of(inPortMulti("series", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.NUMBER_SERIES), "Input Series", "السلسلة المدخلة", true)),
                List.of(
                        outPort("aggregatedMoney", FinancialPortType.MONEY, "Aggregated Money", "القيمة المجمعة"),
                        outPort("aggregatedNumber", FinancialPortType.NUMBER, "Aggregated Number", "النتيجة الرقمية"),
                        outPort("transformedSeries", FinancialPortType.MONEY_SERIES, "Transformed Series", "السلسلة المحولة")
                ),
                List.of(
                        param("function", "ENUM", "Function", "الدالة", "Aggregation or smoothing operation.", "نوع التجميع.", "SUM", null, null, true,
                                List.of(opt("SUM", "Sum", "المجموع"), opt("AVG", "Average", "المتوسط"), opt("MIN", "Minimum", "الأدنى"), opt("MAX", "Maximum", "الأعلى"), opt("MEDIAN", "Median", "الوسيط"), opt("ROLLING_AVG", "3-Month Rolling Avg", "متوسط متحرك 3 أشهر"), opt("SHIFT_MONTHS", "Time Shift (+N Months)", "تأخير بالأشهر"))),
                        param("shiftMonths", "INTEGER", "Shift / Window Months", "أشهر الإزاحة / النافذة", "0 to 12.", "0 إلى 12.", 1, 0.0, 12.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.formula.conditional", 1, "FORMULA", "formula",
                "Conditional Branch / Clamp", "تبديل شرطي أو تحديد نطاق",
                "Evaluates scalar condition against threshold and selects Series A or Series B deterministically.",
                "تقييم شرط رقمي لاختيار أحد مساري السلسلة دون حلقات دائرية.",
                false, false,
                List.of(
                        inPortMulti("value", FinancialPortType.MONEY, List.of(FinancialPortType.MONEY, FinancialPortType.NUMBER, FinancialPortType.PERCENTAGE), "Tested Value", "القيمة المختبرة", true),
                        inPortReq("seriesA", FinancialPortType.MONEY_SERIES, "Series If True", "السلسلة عند تحقق الشرط"),
                        inPortOpt("seriesB", FinancialPortType.MONEY_SERIES, "Series If False (Optional)", "السلسلة البديلة")
                ),
                List.of(
                        outPort("flag", FinancialPortType.BOOLEAN, "Condition Met", "نتيجة الشرط"),
                        outPort("selectedSeries", FinancialPortType.MONEY_SERIES, "Selected Series", "السلسلة المختارة"),
                        outPort("clampedNumber", FinancialPortType.NUMBER, "Clamped Number", "القيمة المحددة")
                ),
                List.of(
                        param("operator", "ENUM", "Comparison", "المقارنة", "GT, LT, GTE, LTE", "معامل المقارنة.", "GTE", null, null, true,
                                List.of(opt("GTE", ">= Threshold", "أكبر أو يساوي"), opt("GT", "> Threshold", "أكبر من"), opt("LTE", "<= Threshold", "أصغر أو يساوي"), opt("LT", "< Threshold", "أصغر من"))),
                        param("threshold", "NUMBER", "Threshold Value", "قيمة العتبة", "Numeric threshold in matching units.", "قيمة المقارنة.", 0.0, -1000000000.0, 1000000000.0, true, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.formula.custom_expression", 1, "FORMULA", "formula",
                "Custom Finance Formula (Safe AST)", "معادلة مالية مخصصة (آمنة)",
                "Evaluates safe BigDecimal AST expressions over connected inputs a, b, c, rate (supports min, max, avg, clamp, pct, if, npv). Zero eval.",
                "تقييم آمن للمعادلات المالية باستخدام شجرة الصياغة على المدخلات a و b و c و rate.",
                false, false,
                List.of(
                        inPortMulti("a", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.MONEY, FinancialPortType.NUMBER, FinancialPortType.PERCENTAGE), "Input a", "المدخل a", true),
                        inPortMulti("b", FinancialPortType.MONEY_SERIES, List.of(FinancialPortType.MONEY_SERIES, FinancialPortType.MONEY, FinancialPortType.NUMBER, FinancialPortType.PERCENTAGE), "Input b (Optional)", "المدخل b (اختياري)", false),
                        inPortMulti("c", FinancialPortType.NUMBER, List.of(FinancialPortType.NUMBER, FinancialPortType.PERCENTAGE, FinancialPortType.INTEGER), "Scalar c / rate (Optional)", "ثابت c / النسبة (اختياري)", false)
                ),
                List.of(
                        outPort("seriesResult", FinancialPortType.MONEY_SERIES, "Formula Series", "سلسلة نتيجة المعادلة"),
                        outPort("scalarResult", FinancialPortType.MONEY, "Formula Money Total", "مجموع نتيجة المعادلة"),
                        outPort("numberResult", FinancialPortType.NUMBER, "Formula Number", "النتيجة الرقمية")
                ),
                List.of(
                        param("expression", "FORMULA", "Safe AST Expression", "المعادلة الرياضية الآمنة",
                                "Variables: a, b, c, month. Functions: min, max, avg, sum, abs, round, clamp, pow, sqrt, pct, if, npv.",
                                "المتغيرات المتاحة: a و b و c و month. الدوال: min, max, avg, clamp, pct, if, npv.",
                                "a - b + c", null, null, true, List.of()),
                        param("outputAsPercentage", "BOOLEAN", "Treat output as dimensionless number", "اعتبار الناتج رقماً مجرداً",
                                "Outputs plain NUMBER instead of preserving MONEY currency.", "يُخرج رقماً بدلاً من عملة.", false, null, null, false, List.of())
                )
        ));

        // ── Category D: Finance Calculation Nodes ─────────────────────────────
        reg(new NodeTypeDescriptor(
                "afab.calc.cashflow_projection", 1, "CALCULATION", "calculation",
                "Cash Flow Projection", "توقع التدفقات النقدية",
                "Deterministic monthly baseline-vs-scenario projection incorporating starting reserve, inflows, outflows, AR schedule, and payment delays.",
                "إسقاط التدفقات النقدية الشهرية مقارنةً بخط الأساس مع دمج الفواتير والتأخيرات.",
                false, false,
                List.of(
                        inPortReq("startingCash", FinancialPortType.MONEY, "Starting Cash Reserve", "الاحتياطي النقدي الافتتاحي"),
                        inPortReq("inflowSeries", FinancialPortType.MONEY_SERIES, "Scenario Inflow Series", "سلسلة التدفقات الداخلة"),
                        inPortReq("outflowSeries", FinancialPortType.MONEY_SERIES, "Scenario Outflow Series", "سلسلة التدفقات الخارجة"),
                        inPortOpt("invoices", FinancialPortType.INVOICE_SET, "Open AR Invoices", "الفواتير المفتوحة"),
                        inPortOpt("delayDays", FinancialPortType.INTEGER, "Collection Delay Days", "أيام تأخير التحصيل")
                ),
                List.of(
                        outPort("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Scenario Projection", "نتيجة التوقع الكاملة"),
                        outPort("endingCash", FinancialPortType.MONEY, "Ending Scenario Cash", "الرصيد النقدي النهائي"),
                        outPort("lowestCash", FinancialPortType.MONEY, "Lowest Cash Point", "أدنى نقطة سيولة"),
                        outPort("netCashSeries", FinancialPortType.MONEY_SERIES, "Monthly Net Cash Series", "صافي التدفق الشهري"),
                        outPort("projectionTable", FinancialPortType.DATA_TABLE, "Monthly Table", "الجدول الشهري")
                ),
                List.of(
                        param("includeOpenInvoices", "BOOLEAN", "Include Open Invoices Schedule", "تضمين جدول الفواتير المفتوحة",
                                "Adds due/delayed open invoice receipts into monthly inflows.", "إضافة تواريخ تحصيل الفواتير المفتوحة.", true, null, null, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.calc.profitability", 1, "CALCULATION", "calculation",
                "Profitability & Operating Margin", "الربحية وهامش التشغيل",
                "Computes cumulative operating profit, net operating margin %, and optional informational tax-adjusted net result.",
                "حساب صافي الربح التشغيلي وهامش الربح مع خيار خصم الضريبة الافتراضية.",
                false, false,
                List.of(
                        inPortReq("inflowSeries", FinancialPortType.MONEY_SERIES, "Revenue Series", "سلسلة الإيرادات"),
                        inPortReq("outflowSeries", FinancialPortType.MONEY_SERIES, "Expense Series", "سلسلة المصروفات"),
                        inPortOpt("taxPct", FinancialPortType.PERCENTAGE, "Assumed Tax / Fee %", "نسبة الضريبة المفترضة %")
                ),
                List.of(
                        outPort("operatingProfit", FinancialPortType.MONEY, "Net Operating Profit", "صافي الربح التشغيلي"),
                        outPort("operatingMarginPct", FinancialPortType.PERCENTAGE, "Operating Margin %", "هامش التشغيل %"),
                        outPort("profitSeries", FinancialPortType.MONEY_SERIES, "Monthly Profit Series", "سلسلة الأرباح الشهرية")
                ),
                List.of()
        ));

        reg(new NodeTypeDescriptor(
                "afab.calc.runway_breakeven", 1, "CALCULATION", "calculation",
                "Cash Runway & Break-Even", "عمر السيولة ونقطة التعادل",
                "Derives cash runway months, payback break-even month vs baseline, average burn, and required revenue uplift.",
                "حساب أشهر عمر السيولة، شهر التعادل، معدل الحرق، والزيادة المطلوبة في الإيرادات.",
                false, false,
                List.of(inPortReq("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Scenario Result", "نتيجة التوقع")),
                List.of(
                        outPort("runwayMonths", FinancialPortType.NUMBER, "Cash Runway (Months)", "عمر السيولة (أشهر)"),
                        outPort("breakevenMonth", FinancialPortType.INTEGER, "Break-Even Month", "شهر التعادل"),
                        outPort("requiredUplift", FinancialPortType.MONEY, "Required Monthly Uplift", "الزيادة الشهرية المطلوبة"),
                        outPort("monthlyBurn", FinancialPortType.MONEY, "Avg Monthly Net Flow", "متوسط صافي التدفق")
                ),
                List.of()
        ));

        reg(new NodeTypeDescriptor(
                "afab.calc.fx_impact", 1, "CALCULATION", "calculation",
                "FX Exposure Impact", "أثر تقلبات العملات الأجنبية",
                "Quantifies open FX invoice & recurring revaluation delta under an applied FX shock rate.",
                "قياس الأثر المالي لتغير سعر الصرف على الفواتير المفتوحة والالتزامات المتكررة.",
                false, false,
                List.of(
                        inPortReq("fxRate", FinancialPortType.FX_RATE, "Shocked / Applied FX Rate", "سعر الصرف المطبق"),
                        inPortOpt("invoices", FinancialPortType.INVOICE_SET, "Open Invoices", "الفواتير المفتوحة"),
                        inPortOpt("shockPct", FinancialPortType.PERCENTAGE, "Shock %", "نسبة الصدمة %")
                ),
                List.of(
                        outPort("fxNetImpact", FinancialPortType.MONEY, "Total FX Impact (Base)", "صافي الأثر بالعملة الأساسية"),
                        outPort("fxImpactSeries", FinancialPortType.MONEY_SERIES, "Monthly FX Delta Series", "سلسلة أثر الصرف الشهرية"),
                        outPort("fxImpactTable", FinancialPortType.DATA_TABLE, "FX Impact Details", "تفاصيل أثر العملات")
                ),
                List.of()
        ));

        reg(new NodeTypeDescriptor(
                "afab.calc.hiring_affordability", 1, "CALCULATION", "calculation",
                "Hiring Affordability & Budget Burn", "قدرة التحمل للتوظيف والميزانية",
                "Checks whether loaded hire payroll keeps scenario ending cash positive and compares against budget headroom.",
                "تقييم مدى قدرة الشركة على تحمّل التوظيف الجديد دون عجز نقدي ومقارنته بالميزانية.",
                false, false,
                List.of(
                        inPortReq("baselineCash", FinancialPortType.MONEY, "Starting Cash Reserve", "الرصيد الافتتاحي"),
                        inPortReq("inflowSeries", FinancialPortType.MONEY_SERIES, "Inflow Series", "التدفقات الداخلة"),
                        inPortReq("outflowSeries", FinancialPortType.MONEY_SERIES, "Outflow Series (incl. Hire)", "التدفقات الخارجة"),
                        inPortOpt("hireCost", FinancialPortType.MONEY_SERIES, "Loaded Hire Cost Series", "تكلفة التوظيف")
                ),
                List.of(
                        outPort("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Hiring Scenario Result", "نتيجة التوظيف"),
                        outPort("affordableFlag", FinancialPortType.BOOLEAN, "Affordable Flag", "مؤشر الملاءة"),
                        outPort("utilizationPct", FinancialPortType.PERCENTAGE, "Hire Cost % of Revenue", "نسبة التكلفة إلى الإيراد %")
                ),
                List.of()
        ));

        // ── Category E: Simulation / Risk / Analysis Nodes ────────────────────
        reg(new NodeTypeDescriptor(
                "afab.sim.monte_carlo", 1, "SIMULATION", "simulation",
                "Monte Carlo Risk Simulation", "محاكاة مونت كارلو للمخاطر",
                "Runs deterministic seeded Monte Carlo paths (default 1,000; reproducible seed) computing P10/P50/P90 and deficit probability %.",
                "تشغيل محاكاة احتمالية ببذرة ثابتة لحساب شرائح P10 و P50 و P90 واحتمال العجز.",
                true, false,
                List.of(
                        inPortReq("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Base Scenario Result", "نتيجة التوقع الأساسية"),
                        inPortOpt("revSigma", FinancialPortType.NUMBER, "Revenue Volatility Sigma Override", "انحراف الإيرادات"),
                        inPortOpt("expSigma", FinancialPortType.NUMBER, "Expense Volatility Sigma Override", "انحراف المصروفات")
                ),
                List.of(
                        outPort("enrichedResult", FinancialPortType.SCENARIO_RESULT, "Monte Carlo Enriched Result", "النتيجة مع احتمالات المخاطر"),
                        outPort("p10Ending", FinancialPortType.MONEY, "P10 Downside Ending Cash", "السيناريو المتشائم P10"),
                        outPort("p50Ending", FinancialPortType.MONEY, "P50 Median Ending Cash", "الوسيط P50"),
                        outPort("p90Ending", FinancialPortType.MONEY, "P90 Upside Ending Cash", "السيناريو المتفائل P90"),
                        outPort("deficitProbabilityPct", FinancialPortType.PERCENTAGE, "Deficit Probability %", "احتمال العجز النقدي %")
                ),
                List.of(
                        param("paths", "INTEGER", "Simulation Paths", "عدد المسارات الاحتمالية", "Bounded 100 to 5,000 paths.", "بين 100 و 5000 مسار.", 1000, 100.0, 5000.0, false, List.of()),
                        param("seed", "INTEGER", "Reproducibility Seed", "بذرة التوليد العشوائي", "Pinned seed for deterministic repeatability.", "بذرة ثابتة لإعادة إنتاج النتائج.", 42, 1.0, 999999999.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.sim.sensitivity", 1, "SIMULATION", "simulation",
                "Sensitivity Drivers & Stress Check", "تحليل الحساسية واختبار الإجهاد",
                "Ranks impact drivers (Revenue ±10%, Expense ±10%, FX ±5%, 25% AR Slippage) and checks ending cash threshold.",
                "ترتيب محركات التأثير الكبرى واختبار صمود السيولة أمام العتبة المحددة.",
                true, false,
                List.of(
                        inPortReq("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Scenario Result", "نتيجة التوقع"),
                        inPortOpt("fxExposure", FinancialPortType.MONEY, "FX Exposure", "التعرض الأجنبي"),
                        inPortOpt("openAr", FinancialPortType.MONEY, "Open Receivables", "المستحقات المفتوحة")
                ),
                List.of(
                        outPort("enrichedResult", FinancialPortType.SCENARIO_RESULT, "Driver-Enriched Result", "النتيجة مع المحركات"),
                        outPort("sensitivityTable", FinancialPortType.DATA_TABLE, "Sensitivity Tornado Table", "جدول الحساسية"),
                        outPort("topDriver", FinancialPortType.TEXT, "Primary Risk Driver", "المحرك الأكثر تأثيراً"),
                        outPort("stressPassed", FinancialPortType.BOOLEAN, "Stress Threshold Passed", "اجتياز اختبار الإجهاد")
                ),
                List.of(
                        param("minCashThreshold", "NUMBER", "Minimum Safe Cash Threshold", "الحد الأدنى للسيولة الآمنة", "Stress check passes if lowest cash >= threshold.", "ينجح الاختبار إذا بقي أدنى رصيد أعلى من هذا الحد.", 0.0, -1000000000.0, 1000000000.0, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.sim.compare_branches", 1, "SIMULATION", "simulation",
                "Compare Scenario Branches", "مقارنة فروع السيناريو",
                "Compares 2 to 3 parallel ScenarioResult branches inside a single flow (Conservative vs Base vs Optimistic).",
                "مقارنة فرعين أو ثلاثة مسارات داخل نفس النموذج وتحديد الفارق.",
                false, false,
                List.of(
                        inPortReq("branchA", FinancialPortType.SCENARIO_RESULT, "Branch A", "الفرع أ"),
                        inPortReq("branchB", FinancialPortType.SCENARIO_RESULT, "Branch B", "الفرع ب"),
                        inPortOpt("branchC", FinancialPortType.SCENARIO_RESULT, "Branch C (Optional)", "الفرع ج (اختياري)")
                ),
                List.of(
                        outPort("comparisonTable", FinancialPortType.DATA_TABLE, "Branch Comparison Table", "جدول المقارنة"),
                        outPort("deltaEnding", FinancialPortType.MONEY, "Ending Delta (A - B)", "الفارق في النقد النهائي"),
                        outPort("bestBranch", FinancialPortType.TEXT, "Strongest Ending Cash Branch", "الفرع الأفضل سيولة")
                ),
                List.of()
        ));

        // ── Category F: AI Assistance Nodes (Explain & Propose Only) ──────────
        reg(new NodeTypeDescriptor(
                "afab.ai.explain_brief", 1, "AI", "ai",
                "AI Executive Brief", "ملخص تنفيذي بالذكاء الاصطناعي",
                "Synthesizes a decision brief from verified server KPIs using Gemma 4 (read-only; deterministic fallback if offline).",
                "توليد ملخص استراتيجي من أرقام المحاكاة المعتمدة عبر نموذج Gemma 4 دون تعديل الحسابات.",
                true, false,
                List.of(
                        inPortReq("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Scenario Result", "نتيجة السيناريو"),
                        inPortOpt("documentContext", FinancialPortType.DOCUMENT_CONTEXT, "Supporting Document", "مستند داعم")
                ),
                List.of(
                        outPort("briefText", FinancialPortType.TEXT, "Executive Narrative", "النص التحليلي"),
                        outPort("confidenceLabel", FinancialPortType.TEXT, "Evidence Quality Label", "مستوى جودة الأدلة")
                ),
                List.of(
                        param("focusQuestion", "STRING", "Focus Question (Optional)", "سؤال محوري (اختياري)", "Ask Gemma to spotlight a specific tradeoff.", "نقطة تركيز للتحليل.", "", null, null, false, List.of())
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.ai.recommend_levers", 1, "AI", "ai",
                "AI Mitigation Advisor", "مقترحات تحسين المخاطر",
                "Highlights top sensitivity risk mitigation levers grounded in server metrics (proposals require user approval).",
                "اقتراح خطوات تقليل المخاطر استناداً إلى نتائج الخادم (تتطلب موافقة المستخدم).",
                true, false,
                List.of(
                        inPortReq("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Scenario Result", "نتيجة السيناريو"),
                        inPortOpt("sensitivityTable", FinancialPortType.DATA_TABLE, "Sensitivity Table", "جدول الحساسية")
                ),
                List.of(
                        outPort("proposalSummary", FinancialPortType.TEXT, "Recommended Levers Summary", "ملخص التوصيات")
                ),
                List.of()
        ));

        // ── Category G: Output Nodes ──────────────────────────────────────────
        reg(new NodeTypeDescriptor(
                "afab.output.kpi_card", 1, "OUTPUT", "output",
                "KPI Summary Card", "بطاقة مؤشر رئيسي",
                "Renders a traceable KPI card in the run results deck bound to a Scenario Result, Money, Percentage, or Number.",
                "عرض مؤشر قياس رئيسي مرتبط مباشرةً بنتائج المحاكاة.",
                false, false,
                List.of(inPortMulti("source", FinancialPortType.SCENARIO_RESULT,
                        List.of(FinancialPortType.SCENARIO_RESULT, FinancialPortType.MONEY, FinancialPortType.PERCENTAGE, FinancialPortType.NUMBER, FinancialPortType.INTEGER),
                        "KPI Source", "مصدر المؤشر", true)),
                List.of(outPort("scenarioResult", FinancialPortType.SCENARIO_RESULT, "Pass-through Scenario", "تمرير النتيجة")),
                List.of(
                        param("metric", "ENUM", "Displayed Metric", "المؤشر المعروض", "Which KPI to headline when bound to Scenario Result.", "المؤشر المطلوب إبرازه.", "ENDING_SCENARIO", null, null, false,
                                List.of(
                                        opt("ENDING_SCENARIO", "Ending Scenario Cash", "الرصيد النهائي للسيناريو"),
                                        opt("NET_IMPACT", "Net Impact vs Baseline", "الأثر الصافي"),
                                        opt("LOWEST_CASH", "Lowest Cash Point", "أدنى نقطة سيولة"),
                                        opt("DEFICIT_PROB", "Deficit Probability %", "احتمال العجز %"),
                                        opt("VALUE_AT_RISK_P10", "Monte Carlo P10", "سيناريو المخاطر P10"),
                                        opt("RUNWAY_MONTHS", "Cash Runway (Months)", "عمر السيولة"),
                                        opt("CUSTOM", "Direct Scalar Input", "مدخل مباشر")
                                ))
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.output.chart_view", 1, "OUTPUT", "output",
                "Financial Projection Chart", "رسم بياني للتوقعات",
                "Visualizes scenario trajectory, Conservative/Optimistic/P10-P90 fan bands, waterfall, or sensitivity tornado.",
                "عرض المنحنيات المالية أو نطاقات مونت كارلو أو مخطط الحساسية.",
                false, false,
                List.of(inPortMulti("scenarioResult", FinancialPortType.SCENARIO_RESULT,
                        List.of(FinancialPortType.SCENARIO_RESULT, FinancialPortType.MONEY_SERIES, FinancialPortType.DATA_TABLE),
                        "Chart Data Source", "مصدر بيانات الرسم", true)),
                List.of(),
                List.of(
                        param("chartType", "ENUM", "Chart Visualization", "نوع الرسم البياني", "Fan Area, Line, Bar, Waterfall, or Tornado.", "نمط الرسم.", "FAN_AREA", null, null, true,
                                List.of(
                                        opt("FAN_AREA", "Monte Carlo P10-P90 Fan Chart", "رسم نطاقات الاحتمالات P10-P90"),
                                        opt("LINE", "Baseline vs Scenario Line", "خط الأساس مقابل السيناريو"),
                                        opt("BAR", "Monthly Net Comparison Bar", "أعمدة التدفقات الشهرية"),
                                        opt("WATERFALL", "Impact Waterfall", "شلال الأثر المالي"),
                                        opt("TORNADO", "Sensitivity Tornado", "مخطط الحساسية")
                                ))
                )
        ));

        reg(new NodeTypeDescriptor(
                "afab.output.report_table", 1, "OUTPUT", "output",
                "Projection Table & Export Sink", "جدول الإسقاط والتصدير",
                "Exposes monthly financial tables, coverage disclaimers, CSV/XLSX/OpenPDF exports, and read-only snapshots.",
                "عرض الجدول الشهري وإخلاء المسؤولية وتمكين التصدير والمشاركة للقراءة فقط.",
                false, false,
                List.of(
                        inPortMulti("scenarioResult", FinancialPortType.SCENARIO_RESULT,
                                List.of(FinancialPortType.SCENARIO_RESULT, FinancialPortType.DATA_TABLE),
                                "Scenario / Table Data", "بيانات التقرير", true),
                        inPortOpt("aiBrief", FinancialPortType.TEXT, "AI Executive Brief", "الملخص الذكي")
                ),
                List.of(),
                List.of(
                        param("includeForecastVsActual", "BOOLEAN", "Include Forecast vs Actual Audit", "تضمين مطابقة التوقع مع الفعلي",
                                "Shows completed elapsed-month variances alongside future horizon.", "عرض انحرافات الأشهر المنصرمة.", true, null, null, false, List.of())
                )
        ));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 8 Tested Runnable Financial Templates
    // ═══════════════════════════════════════════════════════════════════════

    private void registerTemplates() {
        templates.add(new StudioTemplateDescriptor(
                "hire-employee", "TEAM",
                "Hire Employee & Team Expansion", "توظيف موظف وتوسيع الفريق",
                "Tests salary + employer overhead + onboarding capex + productivity ramp vs baseline cashflow and Monte Carlo risk.",
                "اختبار أثر الراتب والأعباء وتكلفة التعيين وعائد الإنتاجية مع محاكاة مونت كارلو.",
                "Uses live trailing ledger averages & open AR; salary, overhead %, start month & uplift are hypothetical assumptions.",
                "يعتمد على متوسطات السجل الحي؛ الراتب والأعباء والعائد المتوقع هي افتراضات من المستخدم.",
                12,
                convertLegacyScenario(null, new DecisionLabSimulationRequest(
                        "Hire Senior Specialist (12m)", "HIRE_EMPLOYEE", 12,
                        BigDecimal.valueOf(20000), BigDecimal.valueOf(3200), BigDecimal.valueOf(18),
                        2, BigDecimal.valueOf(1200), 2, BigDecimal.valueOf(4500), 3,
                        null, null, null, null, null, null, null, null, false
                ))
        ));

        templates.add(new StudioTemplateDescriptor(
                "revenue-drop", "STRESS_TEST",
                "Revenue Downturn Stress Test", "اختبار إجهاد تراجع الإيرادات",
                "Simulates a -25% demand downturn paired with -10% discretionary cost defense and sensitivity driver ranking.",
                "محاكاة انخفاض المبيعات بنسبة 25% مع خطة خفض مصاريف 10% وترتيب محركات المخاطر.",
                "Baseline revenue/expenses are read from completed ledger records; downturn % and defense cuts are hypothetical.",
                "خط الأساس من السجلات المكتملة؛ نسب الانخفاض والتوفير افتراضية.",
                12,
                convertLegacyScenario(null, new DecisionLabSimulationRequest(
                        "25% Revenue Downturn & Cost Defense", "REVENUE_DROP", 12,
                        BigDecimal.valueOf(15000), null, null, 1, null, null, null, null,
                        BigDecimal.valueOf(-25), BigDecimal.valueOf(-10), null, null, null, null, null, null, false
                ))
        ));

        templates.add(new StudioTemplateDescriptor(
                "payment-delay", "LIQUIDITY",
                "Delayed Customer Collections", "تأخر تحصيل مستحقات العملاء",
                "Shifts open accounts receivable invoices out by 45 days and quantifies cash trough, runway, and Monte Carlo P10 risk.",
                "ترحيل مواعيد تحصيل الفواتير المفتوحة 45 يوماً وقياس أثرها على السيولة وعمر النقد.",
                "Uses live unpaid invoices as baseline; collection delay days are hypothetical stress assumptions.",
                "يستخدم الفواتير المفتوحة الفعلية؛ أيام التأخير افتراض لاختبار الصمود.",
                6,
                convertLegacyScenario(null, new DecisionLabSimulationRequest(
                        "45-Day AR Collection Slippage", "PAYMENT_DELAY", 6,
                        BigDecimal.valueOf(10000), null, null, 1, null, null, null, null,
                        null, null, null, null, 45, null, null, null, false
                ))
        ));

        templates.add(new StudioTemplateDescriptor(
                "lose-customer", "CONCENTRATION",
                "Major Customer Loss Impact", "أثر فقدان عميل رئيسي",
                "Connects live Customer Concentration & Open AR to simulate losing a key account and required monthly revenue recovery.",
                "ربط تركّز العملاء والفواتير المفتوحة لاختبار فقدان عميل رئيسي وحجم التعويض المطلوب.",
                "Reads customer portfolio and open AR; lost monthly revenue override applies hypothetical replacement gap.",
                "يقرأ محفظة العملاء الحية؛ الفجوة الإيرادية تمثل افتراضاً محايداً للتقييم.",
                12,
                buildLoseCustomerTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "fx-shock", "FX_RISK",
                "Foreign Currency Shock Stress Test", "اختبار صدمة أسعار الصرف",
                "Reads pinned spot EUR FX rates & open exposure, applies a -12% shock, converts safely via Pinned FX Conversion, and tests impact.",
                "قراءة أسعار الصرف الفورية والتعرض الأجنبي وتطبيق صدمة -12% لقياس أثرها الموثّق.",
                "Spot rates carry live source/timestamp provenance; FX shock % is a sensitivity test, not an FX forecast.",
                "السعر الفوري موثّق بالمصدر؛ الصدمة المئوية هي اختبار حساسية وليست توقعاً للسوق.",
                6,
                buildFxShockTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "marketing-ramp", "GROWTH",
                "Marketing Campaign & Price Strategy", "حملة تسويق واستراتيجية التسعير",
                "Evaluates monthly marketing campaign budget + price hike vs volume elasticity through Cashflow & Monte Carlo.",
                "تحليل أثر ميزانية التسويق وزيادة الأسعار مقابل مرونة الطلب على السيولة الصافية.",
                "Pricing elasticity and campaign lift are hypothetical assumptions layered over trailing business baseline.",
                "عوائد الحملة ومرونة الطلب افتراضات يضبطها المستخدم فوق خط الأساس الفعلي.",
                12,
                buildMarketingRampTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "inflation-supplier", "MARGINS",
                "Supplier Inflation & Margin Formula", "تضخم التكاليف ومعادلة الهامش",
                "Applies +18% supplier inflation, tax assumption, Profitability calculator, and Custom AST Formula checking break-even margin.",
                "تطبيق تضخم 18% على المصروفات مع معادلة مخصصة لتحليل الربحية والهامش الصافي.",
                "Tax/fee % and supplier inflation % are informational user-supplied model parameters, not tax advice.",
                "نسب الضرائب والتضخم معطيات افتراضية للتحليل وليست استشارة محاسبية أو ضريبية.",
                12,
                buildInflationTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "launch-runway", "EXPANSION",
                "New Product / Branch Launch Runway", "إطلاق منتج أو فرع جديد وعمر السيولة",
                "Combines Starting Reserve Buffer, One-Time Setup CapEx, Gradual Revenue Ramp, Cash Runway, Monte Carlo, and AI Brief.",
                "دمج احتياطي السيولة مع استثمار التأسيس والتدرج الإيرادي لحساب عمر النقد ونقطة التعادل.",
                "Launch budget and revenue ramp-up are user-supplied projections grounded on existing business operating baseline.",
                "ميزانية الإطلاق ونمو المبيعات افتراضات مقاسة على مصروفات العمل الأساسية.",
                12,
                buildLaunchRunwayTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "simulation-test-lab", "SHOWCASE",
                "Simulation Test Lab (Full 14-Node Showcase)", "معمل اختبار المحاكاة المتكامل (14 عقدة)",
                "End-to-end interactive test bench uniting Live Baseline, Open AR, EUR FX Stress (-8%), Team Expansion, Formula Combiner, Cashflow Engine, 1,000-Path Monte Carlo, Sensitivity Drivers, Gemma AI Brief & Outputs.",
                "نموذج اختباري متكامل يربط السجل الحي والمستحقات وصدمة الصرف (-8%) والتوظيف ومحرك التدفق ومونت كارلو 1000 مسار وتحليل الحساسية وملخص الذكاء الاصطناعي.",
                "Live ledger sources supply historical baseline & open receivables; hire compensation and FX shock % are interactive test bench parameters.",
                "تعتمد البيانات الأولية على سجلات الشركة الحية بينما تمثل معاملات التوظيف وصدمة الصرف معطيات اختبار تفاعلية.",
                12,
                buildSimulationTestLabTemplate()
        ));

        templates.add(new StudioTemplateDescriptor(
                "bad-deficit-stress-lab", "STRESS_TEST",
                "Bad Cash Crunch Lab (For AI Diagnosis)", "نموذج أزمة السيولة السلبية (لاختبار إصلاح الذكاء الاصطناعي)",
                "Deliberately over-stressed 12-node crisis scenario (3 early hires, -24% demand drop, +25% inflation, 75-day AR lockup, $0 cash buffer) designed to trigger DEFICIT_RISK so Gemma AI can diagnose and propose fix patches.",
                "نموذج أزمة مالية مصمم لاختبار تشخيص الذكاء الاصطناعي (توظيف مبكر مفرط، تراجع مبيعات، تضخم تكاليف وتأخر تحصيل) واقتراح حلول قابلة للاعتماد.",
                "Uses trailing baseline with zero reserve buffer plus deliberate stress assumptions to test AI remediation proposals.",
                "يعتمد على سجل الأعمال مع افتراضات ضغط قاسية لاختبار توصيات التصحيح بالذكاء الاصطناعي.",
                12,
                buildBadDeficitStressLabTemplate()
        ));
    }

    private StudioGraphDocument buildLoseCustomerTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 100, Map.of("lookbackMonths", 3, "startingCashOverride", 12000), "finance-source"),
                node("n-cust", "afab.data.customers", "Customer Portfolio", 60, 300, Map.of("limitCount", 15), "finance-source"),
                node("n-inv", "afab.data.invoices", "Open Receivables", 60, 480, Map.of("scope", "OPEN"), "finance-source"),
                node("n-ev", "afab.assumption.customer_event", "Lose Key Customer Event", 380, 190,
                        Map.of("mode", "CHURN_LOSS", "lostMonthlyRevenueOverride", 2200, "delayDays", 0), "assumption"),
                node("n-proj", "afab.calc.cashflow_projection", "Cash Flow Projection", 700, 180, Map.of("includeOpenInvoices", true), "calculation"),
                node("n-mc", "afab.sim.monte_carlo", "Monte Carlo (1,000 Paths)", 1020, 140, Map.of("paths", 1000, "seed", 101), "simulation"),
                node("n-ai", "afab.ai.explain_brief", "AI Risk Summary", 1020, 340, Map.of("focusQuestion", "Mitigation plan for customer churn"), "ai"),
                node("n-kpi", "afab.output.kpi_card", "Net Impact KPI", 1340, 100, Map.of("metric", "NET_IMPACT"), "output"),
                node("n-chart", "afab.output.chart_view", "Cash Trajectory Chart", 1340, 260, Map.of("chartType", "FAN_AREA"), "output"),
                node("n-table", "afab.output.report_table", "Projection Report", 1340, 420, Map.of("includeForecastVsActual", true), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-base", "monthlyRevenueSeries", "n-ev", "baseRevenue"),
                edge("e2", "n-cust", "customers", "n-ev", "customers"),
                edge("e3", "n-base", "cashReserve", "n-proj", "startingCash"),
                edge("e4", "n-ev", "adjustedRevenueSeries", "n-proj", "inflowSeries"),
                edge("e5", "n-base", "monthlyExpenseSeries", "n-proj", "outflowSeries"),
                edge("e6", "n-inv", "invoices", "n-proj", "invoices"),
                edge("e7", "n-proj", "scenarioResult", "n-mc", "scenarioResult"),
                edge("e8", "n-mc", "enrichedResult", "n-ai", "scenarioResult"),
                edge("e9", "n-mc", "enrichedResult", "n-kpi", "source"),
                edge("e10", "n-mc", "enrichedResult", "n-chart", "scenarioResult"),
                edge("e11", "n-mc", "enrichedResult", "n-table", "scenarioResult"),
                edge("e12", "n-ai", "briefText", "n-table", "aiBrief")
        );
        return new StudioGraphDocument(1, null, "Major Customer Loss Shock", "USD", new TimeHorizonSpec("MONTH", 12),
                nodes, edges, List.of(), List.of(), List.of(new StudioVariant("var-base", "Base", "BASE", "", Map.of())),
                new GraphMetadata("template", "lose-customer", "Customer loss stress model", null));
    }

    private StudioGraphDocument buildFxShockTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 80, Map.of("lookbackMonths", 3, "startingCashOverride", 15000), "finance-source"),
                node("n-fx", "afab.data.fx_exposure", "EUR Spot & Exposure", 60, 270, Map.of("targetCurrency", "EUR"), "finance-source"),
                node("n-inv", "afab.data.invoices", "Open FX Receivables", 60, 460, Map.of("scope", "OPEN"), "finance-source"),
                node("n-shock", "afab.assumption.fx_shock", "FX Rate Shock (-12%)", 380, 270, Map.of("targetCurrency", "EUR", "shockPct", -12), "assumption"),
                node("n-fxcalc", "afab.calc.fx_impact", "FX Exposure Revaluation", 690, 270, Map.of(), "calculation"),
                node("n-add", "afab.formula.arithmetic", "Revenue + FX Delta", 690, 80, Map.of("operation", "ADD", "factor", 1.0), "formula"),
                node("n-proj", "afab.calc.cashflow_projection", "FX-Adjusted Cashflow", 1000, 170, Map.of("includeOpenInvoices", true), "calculation"),
                node("n-sens", "afab.sim.sensitivity", "FX Sensitivity Ranking", 1290, 170, Map.of("minCashThreshold", 0), "simulation"),
                node("n-chart", "afab.output.chart_view", "FX Impact Chart", 1580, 170, Map.of("chartType", "TORNADO"), "output"),
                node("n-table", "afab.output.report_table", "FX Impact Summary", 1580, 350, Map.of("includeForecastVsActual", true), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-fx", "fxRate", "n-shock", "baseFxRate"),
                edge("e2", "n-shock", "fxRate", "n-fxcalc", "fxRate"),
                edge("e3", "n-inv", "invoices", "n-fxcalc", "invoices"),
                edge("e4", "n-shock", "shockPct", "n-fxcalc", "shockPct"),
                edge("e5", "n-base", "monthlyRevenueSeries", "n-add", "a"),
                edge("e6", "n-fxcalc", "fxImpactSeries", "n-add", "b"),
                edge("e7", "n-base", "cashReserve", "n-proj", "startingCash"),
                edge("e8", "n-add", "seriesResult", "n-proj", "inflowSeries"),
                edge("e9", "n-base", "monthlyExpenseSeries", "n-proj", "outflowSeries"),
                edge("e10", "n-proj", "scenarioResult", "n-sens", "scenarioResult"),
                edge("e11", "n-fx", "openFxExposure", "n-sens", "fxExposure"),
                edge("e12", "n-sens", "enrichedResult", "n-chart", "scenarioResult"),
                edge("e13", "n-sens", "enrichedResult", "n-table", "scenarioResult")
        );
        return new StudioGraphDocument(1, null, "FX Shock Sensitivity Model", "USD", new TimeHorizonSpec("MONTH", 6),
                nodes, edges, List.of(), List.of(), List.of(new StudioVariant("var-base", "Base", "BASE", "", Map.of())),
                new GraphMetadata("template", "fx-shock", "Foreign currency shock test", null));
    }

    private StudioGraphDocument buildMarketingRampTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 150, Map.of("lookbackMonths", 3, "startingCashOverride", 10000), "finance-source"),
                node("n-mkt", "afab.assumption.marketing_price", "Campaign & Pricing Lever", 380, 150,
                        Map.of("priceChangePct", 8, "volumeChangePct", -3, "monthlyCampaignSpend", 1200, "campaignMonthlyLift", 2800, "rampUpMonths", 2), "assumption"),
                node("n-proj", "afab.calc.cashflow_projection", "Projected Cashflow", 710, 150, Map.of("includeOpenInvoices", true), "calculation"),
                node("n-mc", "afab.sim.monte_carlo", "Monte Carlo Distribution", 1020, 150, Map.of("paths", 1000, "seed", 77), "simulation"),
                node("n-kpi", "afab.output.kpi_card", "Ending Cash KPI", 1340, 80, Map.of("metric", "ENDING_SCENARIO"), "output"),
                node("n-chart", "afab.output.chart_view", "Growth Fan Chart", 1340, 240, Map.of("chartType", "FAN_AREA"), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-base", "monthlyRevenueSeries", "n-mkt", "baseRevenue"),
                edge("e2", "n-base", "monthlyExpenseSeries", "n-mkt", "baseExpenses"),
                edge("e3", "n-base", "cashReserve", "n-proj", "startingCash"),
                edge("e4", "n-mkt", "adjustedRevenueSeries", "n-proj", "inflowSeries"),
                edge("e5", "n-mkt", "adjustedExpenseSeries", "n-proj", "outflowSeries"),
                edge("e6", "n-proj", "scenarioResult", "n-mc", "scenarioResult"),
                edge("e7", "n-mc", "enrichedResult", "n-kpi", "source"),
                edge("e8", "n-mc", "enrichedResult", "n-chart", "scenarioResult")
        );
        return new StudioGraphDocument(1, null, "Marketing Spend & Price Test", "USD", new TimeHorizonSpec("MONTH", 12),
                nodes, edges, List.of(), List.of(), List.of(new StudioVariant("var-base", "Base", "BASE", "", Map.of())),
                new GraphMetadata("template", "marketing-ramp", "Growth and pricing elasticity test", null));
    }

    private StudioGraphDocument buildInflationTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 140, Map.of("lookbackMonths", 3, "startingCashOverride", 12000), "finance-source"),
                node("n-exp", "afab.assumption.expense_change", "Supplier Cost Shock (+18%)", 370, 220,
                        Map.of("changePct", 18, "fixedMonthlyDelta", 0, "oneTimeCost", 0, "oneTimeMonth", 1, "startMonth", 1), "assumption"),
                node("n-tax", "afab.assumption.tax_fee", "Assumed Margin Reserve %", 370, 410, Map.of("effectiveRatePct", 15, "fixedMonthlyFee", 0), "assumption"),
                node("n-profit", "afab.calc.profitability", "Operating Profitability", 700, 320, Map.of(), "calculation"),
                node("n-proj", "afab.calc.cashflow_projection", "Cashflow Projection", 700, 120, Map.of("includeOpenInvoices", true), "calculation"),
                node("n-kpi", "afab.output.kpi_card", "Lowest Cash Point", 1030, 120, Map.of("metric", "LOWEST_CASH"), "output"),
                node("n-table", "afab.output.report_table", "Profit & Cash Table", 1030, 300, Map.of("includeForecastVsActual", true), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-base", "monthlyExpenseSeries", "n-exp", "baseExpenses"),
                edge("e2", "n-base", "monthlyRevenueSeries", "n-profit", "inflowSeries"),
                edge("e3", "n-exp", "adjustedSeries", "n-profit", "outflowSeries"),
                edge("e4", "n-tax", "taxRatePct", "n-profit", "taxPct"),
                edge("e5", "n-base", "cashReserve", "n-proj", "startingCash"),
                edge("e6", "n-base", "monthlyRevenueSeries", "n-proj", "inflowSeries"),
                edge("e7", "n-exp", "adjustedSeries", "n-proj", "outflowSeries"),
                edge("e8", "n-proj", "scenarioResult", "n-kpi", "source"),
                edge("e9", "n-proj", "scenarioResult", "n-table", "scenarioResult")
        );
        return new StudioGraphDocument(1, null, "Supplier Inflation & Operating Margin", "USD", new TimeHorizonSpec("MONTH", 12),
                nodes, edges, List.of(), List.of(), List.of(new StudioVariant("var-base", "Base", "BASE", "", Map.of())),
                new GraphMetadata("template", "inflation-supplier", "Inflation & margin sensitivity", null));
    }

    private StudioGraphDocument buildLaunchRunwayTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 120, Map.of("lookbackMonths", 3, "startingCashOverride", 0), "finance-source"),
                node("n-res", "afab.assumption.cash_reserve", "Allocated Launch Reserve", 60, 340, Map.of("amount", 35000), "assumption"),
                node("n-capex", "afab.assumption.expense_change", "Launch Setup & OpEx", 380, 260,
                        Map.of("changePct", 0, "fixedMonthlyDelta", 1800, "oneTimeCost", 12000, "oneTimeMonth", 1, "startMonth", 1), "assumption"),
                node("n-rev", "afab.assumption.revenue_change", "Product Revenue Ramp", 380, 60,
                        Map.of("changePct", 0, "extraMonthlyAmount", 5500, "startMonth", 1, "rampUpMonths", 3, "durationMonths", 0), "assumption"),
                node("n-proj", "afab.calc.cashflow_projection", "Launch Cash Projection", 710, 160, Map.of("includeOpenInvoices", true), "calculation"),
                node("n-run", "afab.calc.runway_breakeven", "Runway & Payback Month", 1020, 80, Map.of(), "calculation"),
                node("n-mc", "afab.sim.monte_carlo", "Monte Carlo (1,000 Paths)", 1020, 260, Map.of("paths", 1000, "seed", 303), "simulation"),
                node("n-kpi", "afab.output.kpi_card", "Runway Months", 1340, 80, Map.of("metric", "RUNWAY_MONTHS"), "output"),
                node("n-chart", "afab.output.chart_view", "Launch Fan Chart", 1340, 260, Map.of("chartType", "FAN_AREA"), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-base", "monthlyRevenueSeries", "n-rev", "baseRevenue"),
                edge("e2", "n-base", "monthlyExpenseSeries", "n-capex", "baseExpenses"),
                edge("e3", "n-res", "cashReserve", "n-proj", "startingCash"),
                edge("e4", "n-rev", "adjustedSeries", "n-proj", "inflowSeries"),
                edge("e5", "n-capex", "adjustedSeries", "n-proj", "outflowSeries"),
                edge("e6", "n-proj", "scenarioResult", "n-run", "scenarioResult"),
                edge("e7", "n-proj", "scenarioResult", "n-mc", "scenarioResult"),
                edge("e8", "n-run", "runwayMonths", "n-kpi", "source"),
                edge("e9", "n-mc", "enrichedResult", "n-chart", "scenarioResult")
        );
        return new StudioGraphDocument(1, null, "New Product Launch & Runway", "USD", new TimeHorizonSpec("MONTH", 12),
                nodes, edges, List.of(), List.of(), List.of(new StudioVariant("var-base", "Base", "BASE", "", Map.of())),
                new GraphMetadata("template", "launch-runway", "Product launch runway analysis", null));
    }

    private StudioGraphDocument buildSimulationTestLabTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 60,
                        Map.of("lookbackMonths", 3, "startingCashOverride", 25000), "finance-source"),
                node("n-inv", "afab.data.invoices", "Open AR Invoices", 60, 340,
                        Map.of("scope", "OPEN"), "finance-source"),
                node("n-fx", "afab.data.fx_exposure", "EUR FX Exposure", 60, 560,
                        Map.of("targetCurrency", "EUR"), "finance-source"),
                node("n-hire", "afab.assumption.hire_employee", "Hire Senior Engineer", 430, 60,
                        Map.of("headcount", 1, "monthlyGrossSalary", 2800, "employerOverheadPct", 16,
                                "startMonth", 2, "oneTimeOnboardingCost", 1000,
                                "expectedMonthlyRevenueUplift", 4200, "rampUpMonths", 2), "assumption"),
                node("n-fxshock", "afab.assumption.fx_shock", "FX Stress (-8% EUR)", 430, 420,
                        Map.of("targetCurrency", "EUR", "shockPct", -8), "assumption"),
                node("n-fxcalc", "afab.calc.fx_impact", "FX Exposure Impact", 800, 420,
                        Map.of(), "calculation"),
                node("n-revsum", "afab.formula.arithmetic", "Inflows + FX Impact", 800, 140,
                        Map.of("operation", "ADD", "factor", 1.0), "formula"),
                node("n-proj", "afab.calc.cashflow_projection", "12M Cash Flow Engine", 1170, 180,
                        Map.of("includeOpenInvoices", true), "calculation"),
                node("n-mc", "afab.sim.monte_carlo", "Monte Carlo (1,000 Paths)", 1540, 60,
                        Map.of("paths", 1000, "seed", 777), "simulation"),
                node("n-sens", "afab.sim.sensitivity", "Sensitivity & Drivers", 1540, 340,
                        Map.of("minCashThreshold", 5000), "simulation"),
                node("n-ai", "afab.ai.explain_brief", "Gemma AI Brief", 1910, 60,
                        Map.of("focusQuestion", "Assess hiring payback vs -8% FX sensitivity"), "ai"),
                node("n-kpi", "afab.output.kpi_card", "Ending Cash KPI", 1910, 270,
                        Map.of("metric", "ENDING_SCENARIO"), "output"),
                node("n-chart", "afab.output.chart_view", "P10-P90 Fan Chart", 1910, 470,
                        Map.of("chartType", "FAN_AREA"), "output"),
                node("n-table", "afab.output.report_table", "Exportable Report", 2270, 270,
                        Map.of("includeForecastVsActual", true), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-base", "monthlyExpenseSeries", "n-hire", "baselineExpenses"),
                edge("e2", "n-base", "monthlyRevenueSeries", "n-hire", "baselineRevenue"),
                edge("e3", "n-fx", "fxRate", "n-fxshock", "baseFxRate"),
                edge("e4", "n-fxshock", "fxRate", "n-fxcalc", "fxRate"),
                edge("e5", "n-inv", "invoices", "n-fxcalc", "invoices"),
                edge("e6", "n-fxshock", "shockPct", "n-fxcalc", "shockPct"),
                edge("e7", "n-hire", "adjustedRevenueSeries", "n-revsum", "a"),
                edge("e8", "n-fxcalc", "fxImpactSeries", "n-revsum", "b"),
                edge("e9", "n-base", "cashReserve", "n-proj", "startingCash"),
                edge("e10", "n-revsum", "seriesResult", "n-proj", "inflowSeries"),
                edge("e11", "n-hire", "adjustedExpenseSeries", "n-proj", "outflowSeries"),
                edge("e12", "n-inv", "invoices", "n-proj", "invoices"),
                edge("e13", "n-proj", "scenarioResult", "n-mc", "scenarioResult"),
                edge("e14", "n-mc", "enrichedResult", "n-sens", "scenarioResult"),
                edge("e15", "n-fx", "openFxExposure", "n-sens", "fxExposure"),
                edge("e16", "n-inv", "totalOpenAr", "n-sens", "openAr"),
                edge("e17", "n-sens", "enrichedResult", "n-ai", "scenarioResult"),
                edge("e18", "n-sens", "enrichedResult", "n-kpi", "source"),
                edge("e19", "n-sens", "enrichedResult", "n-chart", "scenarioResult"),
                edge("e20", "n-sens", "enrichedResult", "n-table", "scenarioResult"),
                edge("e21", "n-ai", "briefText", "n-table", "aiBrief")
        );
        return new StudioGraphDocument(1, null, "Simulation Test Lab (Full Pipeline)", "USD",
                new TimeHorizonSpec("MONTH", 12), nodes, edges, List.of(), List.of(),
                List.of(new StudioVariant("var-base", "Base Case", "BASE", "Baseline hiring & -8% FX test", Map.of())),
                new GraphMetadata("template", "simulation-test-lab", "Interactive multi-node showcase simulation", null));
    }

    private StudioGraphDocument buildBadDeficitStressLabTemplate() {
        List<StudioNode> nodes = List.of(
                node("n-base", "afab.data.baseline", "Business Baseline", 60, 60,
                        Map.of("lookbackMonths", 3, "startingCashOverride", 0), "finance-source"),
                node("n-inv", "afab.data.invoices", "Open AR Invoices", 60, 340,
                        Map.of("scope", "OPEN"), "finance-source"),
                node("n-res", "afab.assumption.cash_reserve", "Zero Cash Cushion ($0)", 60, 560,
                        Map.of("amount", 0), "assumption"),
                node("n-revdrop", "afab.assumption.revenue_change", "Demand Slump (-24%)", 430, 60,
                        Map.of("changePct", -24, "extraMonthlyAmount", 0, "startMonth", 1, "rampUpMonths", 0, "durationMonths", 0), "assumption"),
                node("n-cust", "afab.assumption.customer_event", "75-Day AR Freeze", 430, 300,
                        Map.of("mode", "COLLECTION_DELAY", "delayDays", 75, "lostMonthlyRevenueOverride", 0), "assumption"),
                node("n-hire", "afab.assumption.hire_employee", "Aggressive 3-Hire Burn", 800, 140,
                        Map.of("headcount", 3, "monthlyGrossSalary", 4500, "employerOverheadPct", 20,
                                "startMonth", 1, "oneTimeOnboardingCost", 4500,
                                "expectedMonthlyRevenueUplift", 0, "rampUpMonths", 3), "assumption"),
                node("n-exp", "afab.assumption.expense_change", "Cost Surge (+25% & CapEx)", 800, 420,
                        Map.of("changePct", 25, "fixedMonthlyDelta", 2500, "oneTimeCost", 12000, "oneTimeMonth", 2, "startMonth", 1), "assumption"),
                node("n-proj", "afab.calc.cashflow_projection", "Crisis Cash Projection", 1180, 220,
                        Map.of("includeOpenInvoices", true), "calculation"),
                node("n-mc", "afab.sim.monte_carlo", "Monte Carlo Crash Band", 1550, 100,
                        Map.of("paths", 1000, "seed", 911), "simulation"),
                node("n-sens", "afab.sim.sensitivity", "Stress Threshold ($5k min)", 1550, 360,
                        Map.of("minCashThreshold", 5000), "simulation"),
                node("n-kpi", "afab.output.kpi_card", "Deficit Risk KPI", 1920, 120,
                        Map.of("metric", "DEFICIT_PROB"), "output"),
                node("n-chart", "afab.output.chart_view", "Crash Fan Chart", 1920, 340,
                        Map.of("chartType", "FAN_AREA"), "output")
        );
        List<StudioEdge> edges = List.of(
                edge("e1", "n-res", "cashReserve", "n-proj", "startingCash"),
                edge("e2", "n-base", "monthlyRevenueSeries", "n-revdrop", "baseRevenue"),
                edge("e3", "n-revdrop", "adjustedSeries", "n-cust", "baseRevenue"),
                edge("e4", "n-cust", "adjustedRevenueSeries", "n-proj", "inflowSeries"),
                edge("e5", "n-base", "monthlyExpenseSeries", "n-hire", "baselineExpenses"),
                edge("e6", "n-hire", "adjustedExpenseSeries", "n-exp", "baseExpenses"),
                edge("e7", "n-exp", "adjustedSeries", "n-proj", "outflowSeries"),
                edge("e8", "n-inv", "invoices", "n-proj", "invoices"),
                edge("e9", "n-cust", "delayDays", "n-proj", "delayDays"),
                edge("e10", "n-proj", "scenarioResult", "n-mc", "scenarioResult"),
                edge("e11", "n-mc", "enrichedResult", "n-sens", "scenarioResult"),
                edge("e12", "n-inv", "totalOpenAr", "n-sens", "openAr"),
                edge("e13", "n-sens", "enrichedResult", "n-kpi", "source"),
                edge("e14", "n-sens", "enrichedResult", "n-chart", "scenarioResult")
        );
        return new StudioGraphDocument(1, null, "Bad Cash Crunch Test (AI Fix Lab)", "USD",
                new TimeHorizonSpec("MONTH", 12), nodes, edges, List.of(), List.of(),
                List.of(new StudioVariant("var-base", "Crisis Base Case", "BASE", "Unmitigated cash crunch stress case", Map.of())),
                new GraphMetadata("template", "bad-deficit-stress-lab", "Deliberate deficit trap for AI remediation testing", null));
    }

    // ── Builder helpers ───────────────────────────────────────────────────────

    private void reg(NodeTypeDescriptor d) {
        registry.put(d.type(), d);
    }

    private NodePortSpec outPort(String id, FinancialPortType type, String en, String ar) {
        return new NodePortSpec(id, "OUTPUT", type, List.of(type), en, ar, false, true, en, ar);
    }

    private NodePortSpec inPortReq(String id, FinancialPortType type, String en, String ar) {
        return new NodePortSpec(id, "INPUT", type, List.of(type), en, ar, true, false, en, ar);
    }

    private NodePortSpec inPortOpt(String id, FinancialPortType type, String en, String ar) {
        return new NodePortSpec(id, "INPUT", type, List.of(type), en, ar, false, false, "Optional: uses node default", "اختياري: يستخدم القيمة الافتراضية");
    }

    private NodePortSpec inPortMulti(String id, FinancialPortType primary, List<FinancialPortType> accepted, String en, String ar, boolean req) {
        return new NodePortSpec(id, "INPUT", primary, accepted, en, ar, req, false, en, ar);
    }

    private NodeParameterSpec param(String key, String dataType, String en, String ar, String helpEn, String helpAr,
                                    Object def, Double min, Double max, boolean required, List<ParameterOption> options) {
        return new NodeParameterSpec(key, dataType, en, ar, helpEn, helpAr, def, min, max, required, options);
    }

    private ParameterOption opt(String v, String en, String ar) {
        return new ParameterOption(v, en, ar);
    }

    private StudioNode node(String id, String type, String label, double x, double y, Map<String, Object> params, String color) {
        return new StudioNode(id, type, 1, label, new NodePosition(x, y), new LinkedHashMap<>(params), false, null, new NodeUiMeta(false, color, ""));
    }

    private StudioEdge edge(String id, String srcNode, String srcPort, String dstNode, String dstPort) {
        return new StudioEdge(id, srcNode, srcPort, dstNode, dstPort, null);
    }

    private double num(BigDecimal v, double def) {
        return v != null ? v.doubleValue() : def;
    }

    private int numInt(Integer v, int def) {
        return v != null ? v : def;
    }
}
