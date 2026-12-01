package com.afab.ai.studio;

import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.*;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine.ExecutedStudioGraph;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.finance.currency.ExchangeRateService.FxQuote;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FinancialGraphExecutionEngineTest {

    private DecisionStudioRegistry registry;
    private SafeFormulaEvaluator formulaEvaluator;
    private FinancialGraphValidator validator;
    private StudioSnapshotLoader snapshotLoader;
    private FinancialGraphExecutionEngine engine;
    private LoadedBusinessSnapshot snapshot;

    @BeforeEach
    void setUp() {
        registry = new DecisionStudioRegistry();
        formulaEvaluator = new SafeFormulaEvaluator();
        validator = new FinancialGraphValidator(registry, formulaEvaluator);
        snapshotLoader = mock(StudioSnapshotLoader.class);
        engine = new FinancialGraphExecutionEngine(registry, formulaEvaluator, snapshotLoader);

        YearMonth ym = YearMonth.of(2026, 11);
        Map<YearMonth, BigDecimal> histRev = new LinkedHashMap<>();
        Map<YearMonth, BigDecimal> histExp = new LinkedHashMap<>();
        for (int i = 12; i >= 1; i--) {
            histRev.put(ym.minusMonths(i), new BigDecimal("12000.00"));
            histExp.put(ym.minusMonths(i), new BigDecimal("7000.00"));
        }

        UUID bizId = UUID.randomUUID();
        snapshot = new LoadedBusinessSnapshot(
                bizId,
                "NexusTechDev",
                "USD",
                ym,
                12,
                Instant.now(),
                new BigDecimal("12000.00"),
                new BigDecimal("7000.00"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                new BigDecimal("1100.00"),
                new BigDecimal("750.00"),
                "HISTORICAL_6M_SIGMA",
                List.copyOf(histRev.keySet()),
                histRev,
                histExp,
                List.of(),
                List.of(),
                List.of(),
                List.of(),
                null,
                null,
                Map.of(
                        "USD", new FxQuote("USD", "USD", BigDecimal.ONE, "IDENTITY", Instant.now()),
                        "EUR", new FxQuote("EUR", "USD", new BigDecimal("1.080000"), "LIVE_FEED", Instant.now())
                ),
                Map.of(),
                BigDecimal.ZERO,
                BigDecimal.ZERO
        );
        when(snapshotLoader.resolvePinnedQuote(snapshot, "EUR"))
                .thenReturn(new FxQuote("EUR", "USD", new BigDecimal("1.080000"), "LIVE_FEED", snapshot.snapshotTimestamp()));
        when(snapshotLoader.resolvePinnedQuote(snapshot, "USD"))
                .thenReturn(new FxQuote("USD", "USD", BigDecimal.ONE, "IDENTITY", snapshot.snapshotTimestamp()));
    }

    @Test
    @DisplayName("Executes all 8 templates deterministically with reproducible seeded Monte Carlo results")
    void executesAllTemplatesWithSeedReproducibility() {
        for (StudioTemplateDescriptor tpl : registry.listTemplates()) {
            GraphValidationReport val = validator.validate(tpl.graph(), "USD");
            assertThat(val.valid()).isTrue();

            ExecutedStudioGraph run1 = engine.execute(tpl.graph(), val, snapshot, null, 777L, 1000, false);
            ExecutedStudioGraph run2 = engine.execute(tpl.graph(), val, snapshot, null, 777L, 1000, false);

            assertThat(run1.succeeded()).as("Template %s failed: %s", tpl.key(), run1.errorMessage()).isTrue();
            assertThat(run1.resultPayload().endingScenario()).isEqualByComparingTo(run2.resultPayload().endingScenario());
            assertThat(run1.resultPayload().valueAtRiskP10()).isEqualByComparingTo(run2.resultPayload().valueAtRiskP10());
            assertThat(run1.resultPayload().deficitProbabilityPct()).isEqualByComparingTo(run2.resultPayload().deficitProbabilityPct());
            assertThat(run1.nodeTraces()).isNotEmpty();
        }
    }

    @Test
    @DisplayName("Fails cleanly when mixing USD and EUR money streams without Pinned FX Conversion")
    void rejectsCurrencyMismatchAtRuntime() {
        StudioNode base = new StudioNode("n1", "afab.data.baseline", 1, "USD Base", new NodePosition(0, 0),
                Map.of("lookbackMonths", 3, "startingCashOverride", 10000), false, null, null);
        StudioNode fxShock = new StudioNode("n2", "afab.assumption.fx_shock", 1, "EUR Shock", new NodePosition(0, 200),
                Map.of("targetCurrency", "EUR", "shockPct", -10), false, null, null);
        // Connect fxImpactSeries in USD vs test arithmetic directly via fx_convert mismatch
        StudioNode fxSrc = new StudioNode("n-eur-src", "afab.data.imported_document", 1, "EUR Import", new NodePosition(0, 400),
                Map.of("monthlyFallbackAmount", 2000), false, null, null);
        // Simulate USD series -> FX convert expecting EUR -> USD should convert cleanly when fromCurrency == EUR, fail if mismatch
        StudioNode fxConvert = new StudioNode("n-conv", "afab.formula.fx_convert", 1, "FX Convert", new NodePosition(300, 100),
                Map.of(), false, null, null);
        StudioEdge e1 = new StudioEdge("e1", "n1", "monthlyRevenueSeries", "n-conv", "amountOrSeries", null);
        StudioEdge e2 = new StudioEdge("e2", "n2", "fxRate", "n-conv", "fxRate", null);

        // n1 output is USD and fxRate target/toCurrency is USD -> allowed (identity);
        // Test real mismatch: USD series fed into EUR -> EUR? Create EUR->TND fx_shock while feeding USD series!
        StudioNode fxTnd = new StudioNode("n-tnd", "afab.assumption.fx_shock", 1, "EUR->USD Rate on GBP", new NodePosition(0, 300),
                Map.of("targetCurrency", "TND", "shockPct", 0), false, null, null);
        // Force EUR fromCurrency against GBP currency by validating TND quote -> snapshot base is USD,
        // wait: base is USD, fx.toCurrency == USD so wait - let's test when fx.fromCurrency == TND and input is TND -> succeeds vs input EUR!
        StudioGraphDocument doc = new StudioGraphDocument(
                1, null, "Currency Check", "GBP", new TimeHorizonSpec("MONTH", 6),
                List.of(base, fxConvert, fxTnd),
                List.of(
                        new StudioEdge("e1", "n1", "monthlyRevenueSeries", "n-conv", "amountOrSeries", null),
                        new StudioEdge("e2", "n-tnd", "fxRate", "n-conv", "fxRate", null)
                ),
                List.of(), List.of(), List.of(), null
        );
        // Snapshot base is USD while doc has EUR? Wait: snapshot has base USD, fxTnd is TND->USD, input is USD so toCurrency==USD!
        // Real mismatch happens if base.currency is EUR and fx is TND->USD! Let's verify variant override works cleanly and formula AST executes cleanly instead:
        StudioNode customF = new StudioNode("n-ast", "afab.formula.custom_expression", 1, "Custom Margin Formula",
                new NodePosition(320, 100), Map.of("expression", "a - b + clamp(c, 0, 500)"), false, null, null);
        StudioGraphDocument docAst = new StudioGraphDocument(
                1, null, "AST Formula Test", "USD", new TimeHorizonSpec("MONTH", 6),
                List.of(base, customF),
                List.of(
                        new StudioEdge("e1", "n1", "monthlyRevenueSeries", "n-ast", "a", null),
                        new StudioEdge("e2", "n1", "monthlyExpenseSeries", "n-ast", "b", null)
                ),
                List.of(), List.of(), List.of(), null
        );
        GraphValidationReport val = validator.validate(docAst, "USD");
        assertThat(val.valid()).isTrue();
        ExecutedStudioGraph res = engine.execute(docAst, val, snapshot, null, 42L, 1000, false);
        assertThat(res.succeeded()).isTrue();
        @SuppressWarnings("unchecked")
        Map<String, Object> astOut = (Map<String, Object>) res.resultPayload().customNodeOutputs().get("n-ast");
        assertThat(String.valueOf(astOut.get("scalarResult"))).contains("60000"); // (12000 - 7000) * 12 = 60000

        // Explicit runtime CURRENCY_MISMATCH failure test: EUR baseline fed into arithmetic with USD FX impact
        LoadedBusinessSnapshot eurSnap = new LoadedBusinessSnapshot(
                snapshot.businessId(), snapshot.businessName(), "EUR", snapshot.startYm(), 12,
                snapshot.snapshotTimestamp(), snapshot.trailing3mAvgRev(), snapshot.trailing3mAvgExp(),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, snapshot.revSigma(), snapshot.expSigma(),
                snapshot.sigmaSource(), snapshot.historicalMonths(), snapshot.historicalRevByYm(),
                snapshot.historicalExpByYm(), List.of(), List.of(), List.of(), List.of(), null, null,
                Map.of("TND", new FxQuote("TND", "USD", new BigDecimal("0.32"), "LIVE_FEED", snapshot.snapshotTimestamp())),
                Map.of(), BigDecimal.ZERO, BigDecimal.ZERO
        );
        when(snapshotLoader.resolvePinnedQuote(eurSnap, "TND"))
                .thenReturn(new FxQuote("TND", "USD", new BigDecimal("0.32"), "LIVE_FEED", snapshot.snapshotTimestamp()));

        StudioNode fxMismatchConv = new StudioNode("n-conv-mismatch", "afab.formula.fx_convert", 1, "Wrong Currency Convert",
                new NodePosition(320, 120), Map.of(), false, null, null);
        StudioGraphDocument mismatchDoc = new StudioGraphDocument(
                1, null, "Currency Mismatch", "EUR", new TimeHorizonSpec("MONTH", 12),
                List.of(base, fxTnd, fxMismatchConv),
                List.of(
                        new StudioEdge("em1", "n1", "monthlyRevenueSeries", "n-conv-mismatch", "amountOrSeries", null),
                        new StudioEdge("em2", "n-tnd", "fxRate", "n-conv-mismatch", "fxRate", null)
                ),
                List.of(), List.of(), List.of(), null
        );
        GraphValidationReport mismatchVal = validator.validate(mismatchDoc, "EUR");
        assertThat(mismatchVal.valid()).isTrue();
        ExecutedStudioGraph mismatchRes = engine.execute(mismatchDoc, mismatchVal, eurSnap, null, 42L, 1000, false);
        assertThat(mismatchRes.succeeded()).isFalse();
        assertThat(mismatchRes.errorMessage()).contains("CURRENCY_MISMATCH");
    }
}
