package com.afab.ai.studio;

import com.afab.ai.studio.engine.SafeFormulaEvaluator;
import com.afab.ai.studio.engine.SafeFormulaEvaluator.FormulaException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SafeFormulaEvaluatorTest {

    private final SafeFormulaEvaluator evaluator = new SafeFormulaEvaluator();

    @Test
    @DisplayName("Evaluates arithmetic, operator precedence, comparisons, and finance functions with BigDecimal")
    void evaluatesValidFormulasDeterministically() {
        Map<String, BigDecimal> vars = Map.of(
                "a", new BigDecimal("10000"),
                "b", new BigDecimal("4000"),
                "c", new BigDecimal("10")
        );

        assertThat(evaluator.evaluate("a - b * (1 + c / 100)", vars)).isEqualByComparingTo("5600");
        assertThat(evaluator.evaluate("pct(a - b, a)", vars)).isEqualByComparingTo("60");
        assertThat(evaluator.evaluate("clamp(a, 0, 7500)", vars)).isEqualByComparingTo("7500");
        assertThat(evaluator.evaluate("if(a > 5000, max(b, 5000), min(b, 1000))", vars)).isEqualByComparingTo("5000");
        assertThat(evaluator.evaluate("npv(10, 1100, 1210)", Map.of())).isEqualByComparingTo("2000");
        assertThat(evaluator.evaluate("round(sqrt(2), 3)", Map.of())).isEqualByComparingTo("1.414");
    }

    @Test
    @DisplayName("Rejects division by zero, negative sqrt, disallowed characters, unknown variables, and unsafe injection")
    void rejectsUnsafeOrInvalidFormulas() {
        assertThatThrownBy(() -> evaluator.evaluate("a / b", Map.of("a", BigDecimal.TEN, "b", BigDecimal.ZERO)))
                .isInstanceOf(FormulaException.class)
                .hasMessageContaining("Division by zero");

        assertThatThrownBy(() -> evaluator.evaluate("sqrt(-9)", Map.of()))
                .isInstanceOf(FormulaException.class);

        assertThatThrownBy(() -> evaluator.validateSyntax("Runtime.getRuntime().exec('ls')", Set.of("a", "b")))
                .isInstanceOf(FormulaException.class);

        assertThatThrownBy(() -> evaluator.validateSyntax("SELECT * FROM transactions; a + 1", Set.of("a")))
                .isInstanceOf(FormulaException.class);

        assertThatThrownBy(() -> evaluator.validateSyntax("eval('1+1')", Set.of("a")))
                .isInstanceOf(FormulaException.class);

        assertThatThrownBy(() -> evaluator.validateSyntax("unknownVar + 1", Set.of("a", "b")))
                .isInstanceOf(FormulaException.class);

        assertThatThrownBy(() -> evaluator.evaluate("2 ^ 50", Map.of()))
                .isInstanceOf(FormulaException.class);
    }
}
