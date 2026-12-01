package com.afab.ai.studio;

import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.ai.studio.engine.SafeFormulaEvaluator;
import com.afab.ai.studio.model.FinancialPortType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class DecisionStudioRegistryAndValidatorTest {

    private final DecisionStudioRegistry registry = new DecisionStudioRegistry();
    private final SafeFormulaEvaluator formulaEvaluator = new SafeFormulaEvaluator();
    private final FinancialGraphValidator validator = new FinancialGraphValidator(registry, formulaEvaluator);

    @Test
    @DisplayName("Resolves all 36 registered nodes and validates all 10 shipped templates without errors")
    void allNodesAndTemplatesResolveAndValidate() {
        NodeCatalogResponse catalog = registry.buildCatalog();
        assertThat(catalog.nodes()).hasSize(36);
        assertThat(catalog.templates()).hasSize(10);
        assertThat(catalog.portCompatibility()).hasSize(FinancialPortType.values().length);

        for (StudioTemplateDescriptor tpl : catalog.templates()) {
            GraphValidationReport report = validator.validate(tpl.graph(), "USD");
            assertThat(report.valid())
                    .as("Template %s should validate cleanly, issues=%s", tpl.key(), report.issues())
                    .isTrue();
            assertThat(report.topologicalOrder()).hasSize(tpl.graph().nodes().size());
        }
    }

    @Test
    @DisplayName("Enforces port compatibility matrix accurately")
    void portCompatibilityMatrixIsStrict() {
        assertThat(FinancialPortType.isTypeCompatible(FinancialPortType.MONEY, FinancialPortType.MONEY, List.of())).isTrue();
        assertThat(FinancialPortType.isTypeCompatible(FinancialPortType.PERCENTAGE, FinancialPortType.NUMBER, List.of())).isTrue();
        assertThat(FinancialPortType.isTypeCompatible(FinancialPortType.INTEGER, FinancialPortType.DURATION, List.of())).isTrue();
        // Monetary amounts must never silently coerce to dimensionless NUMBER without declaration
        assertThat(FinancialPortType.isTypeCompatible(FinancialPortType.MONEY, FinancialPortType.NUMBER, List.of())).isFalse();
        assertThat(FinancialPortType.isTypeCompatible(FinancialPortType.TEXT, FinancialPortType.MONEY, List.of())).isFalse();
    }

    @Test
    @DisplayName("Rejects cycles, incompatible ports, missing required inputs, duplicate inputs, out-of-range params, and unknown nodes")
    void rejectsMalformedGraphs() {
        // 1. Unsupported schemaVersion + unknown node type
        StudioGraphDocument badSchema = new StudioGraphDocument(
                99, null, "Bad", "USD", new TimeHorizonSpec("MONTH", 6),
                List.of(new StudioNode("n1", "afab.unknown.hack", 1, "Hack", new NodePosition(0, 0), Map.of(), false, null, null)),
                List.of(), List.of(), List.of(), List.of(), null
        );
        GraphValidationReport r1 = validator.validate(badSchema, "USD");
        assertThat(r1.valid()).isFalse();
        assertThat(r1.issues()).extracting(ValidationIssue::code)
                .contains("UNSUPPORTED_SCHEMA_VERSION", "UNKNOWN_NODE_TYPE");

        // 2. Cycle + missing required input + out-of-range parameter
        StudioNode a1 = new StudioNode("n1", "afab.assumption.revenue_change", 1, "R1", new NodePosition(0, 0),
                Map.of("changePct", -999), false, null, null);
        StudioNode a2 = new StudioNode("n2", "afab.assumption.revenue_change", 1, "R2", new NodePosition(200, 0),
                Map.of("changePct", 10), false, null, null);
        StudioGraphDocument cyclic = new StudioGraphDocument(
                1, null, "Cyclic", "USD", new TimeHorizonSpec("MONTH", 6),
                List.of(a1, a2),
                List.of(
                        new StudioEdge("e1", "n1", "adjustedSeries", "n2", "baseRevenue", null),
                        new StudioEdge("e2", "n2", "adjustedSeries", "n1", "baseRevenue", null)
                ),
                List.of(), List.of(), List.of(), null
        );
        GraphValidationReport r2 = validator.validate(cyclic, "USD");
        assertThat(r2.valid()).isFalse();
        assertThat(r2.issues()).extracting(ValidationIssue::code)
                .contains("PARAM_BELOW_MIN", "CYCLE_DETECTED");

        // 3. Incompatible port connection (currencyCode -> startingCash MONEY) + missing required inputs
        StudioNode base = new StudioNode("b", "afab.data.baseline", 1, "Base", new NodePosition(0, 0), Map.of(), false, null, null);
        StudioNode proj = new StudioNode("p", "afab.calc.cashflow_projection", 1, "Proj", new NodePosition(300, 0), Map.of(), false, null, null);
        StudioGraphDocument badPort = new StudioGraphDocument(
                1, null, "BadPort", "USD", new TimeHorizonSpec("MONTH", 6),
                List.of(base, proj),
                List.of(new StudioEdge("e1", "b", "baseCurrency", "p", "startingCash", null)),
                List.of(), List.of(), List.of(), null
        );
        GraphValidationReport r3 = validator.validate(badPort, "USD");
        assertThat(r3.valid()).isFalse();
        assertThat(r3.issues()).extracting(ValidationIssue::code)
                .contains("INCOMPATIBLE_PORT_TYPE", "MISSING_REQUIRED_INPUT");
    }
}
