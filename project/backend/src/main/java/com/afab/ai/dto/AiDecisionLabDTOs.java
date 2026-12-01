package com.afab.ai.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AiDecisionLabDTOs {

    private AiDecisionLabDTOs() {}

    public record ScenarioCustomerOptionDTO(
            UUID id,
            String name,
            BigDecimal estimatedMonthlyRevenue,
            BigDecimal openReceivables,
            String primaryCurrency
    ) {}

    public record ScenarioCurrencyOptionDTO(
            String currency,
            BigDecimal spotRateToBase,
            BigDecimal openReceivablesBase,
            BigDecimal recurringAnnualNetBase
    ) {}

    public record ScenarioCategoryOptionDTO(
            UUID id,
            String name,
            BigDecimal avgMonthlySpend
    ) {}

    public record DecisionLabContextDTO(
            String baseCurrency,
            BigDecimal baselineMonthlyRevenueAvg,
            BigDecimal baselineMonthlyExpenseAvg,
            BigDecimal activeRecurringMonthlyIn,
            BigDecimal activeRecurringMonthlyOut,
            BigDecimal totalOpenReceivables,
            BigDecimal historicalRevenueSigma,
            BigDecimal historicalExpenseSigma,
            String sigmaSource,
            List<ScenarioCustomerOptionDTO> customers,
            List<ScenarioCurrencyOptionDTO> exposedCurrencies,
            List<ScenarioCategoryOptionDTO> topExpenseCategories,
            String dataCoverageNote
    ) {}

    public record DecisionLabSimulationRequest(
            String name,
            String presetType, // HIRE_EMPLOYEE, REVENUE_DROP, OPERATING_COST_INCREASE, LOSE_MAJOR_CUSTOMER, CURRENCY_SHOCK, PAYMENT_DELAY, CUSTOM_COMPOSITE
            Integer horizonMonths,
            BigDecimal startingCashOverride,
            // Hiring / Cost
            BigDecimal extraMonthlyExpense,
            BigDecimal employerOverheadPct,
            Integer startMonth,
            BigDecimal oneTimeExpense,
            Integer oneTimeExpenseMonth,
            // Growth / Revenue shock
            BigDecimal extraMonthlyRevenue,
            Integer revenueRampMonths,
            BigDecimal revenueChangePct,
            BigDecimal expenseChangePct,
            // Customer loss / delay
            UUID affectedCustomerId,
            String affectedCustomerName,
            Integer delayedCustomerPaymentDays,
            BigDecimal lostCustomerMonthlyRevenueOverride,
            // Currency shock
            String fxShockCurrency,
            BigDecimal fxShockPct,
            // Controls
            Boolean refreshAi
    ) {}

    public record MonthlyProjectionRowDTO(
            String month,
            int monthIndex,
            BigDecimal baselineInflow,
            BigDecimal baselineOutflow,
            BigDecimal baselineNet,
            BigDecimal cumulativeBaseline,
            BigDecimal scenarioInflow,
            BigDecimal scenarioOutflow,
            BigDecimal scenarioNet,
            BigDecimal cumulativeScenario,
            BigDecimal conservativeCumulative,
            BigDecimal optimisticCumulative,
            BigDecimal mcP10Cumulative,
            BigDecimal mcP50Cumulative,
            BigDecimal mcP90Cumulative
    ) {}

    public record SensitivityDriverDTO(
            String driverKey,
            String label,
            BigDecimal downsideImpactEndingCash,
            BigDecimal upsideImpactEndingCash,
            BigDecimal maxSwingEndingCash
    ) {}

    public record ForecastVsActualRowDTO(
            String month,
            BigDecimal projectedInflow,
            BigDecimal actualInflow,
            BigDecimal projectedOutflow,
            BigDecimal actualOutflow,
            BigDecimal projectedNet,
            BigDecimal actualNet,
            BigDecimal netVariance,
            boolean completedMonth
    ) {}

    public record DecisionLabSimulationResultDTO(
            UUID scenarioId,
            String name,
            String presetType,
            String baseCurrency,
            int horizonMonths,
            String baselineStartYm,
            String verdict,
            BigDecimal startingCashUsed,
            String startingCashSource,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netScenarioImpact,
            BigDecimal lowestCashPoint,
            String lowestCashMonth,
            BigDecimal deficitProbabilityPct,
            BigDecimal valueAtRiskP10,
            Integer breakevenMonth,
            BigDecimal requiredMonthlyRevenueUplift,
            BigDecimal runwayMonths,
            String sigmaSource,
            String aiBrief,
            String aiModel,
            String aiBriefStatus,
            String copilotPrompt,
            String dataCoverageNote,
            DecisionLabSimulationRequest normalizedAssumptions,
            List<MonthlyProjectionRowDTO> monthlyProjections,
            List<SensitivityDriverDTO> sensitivityDrivers,
            List<ForecastVsActualRowDTO> forecastVsActual,
            boolean pinned,
            boolean archived,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ScenarioSummaryDTO(
            UUID id,
            String name,
            String presetType,
            String baseCurrency,
            int horizonMonths,
            String baselineStartYm,
            String verdict,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netImpact,
            BigDecimal lowestCashPoint,
            BigDecimal deficitProbabilityPct,
            Integer breakevenMonth,
            BigDecimal runwayMonths,
            boolean pinned,
            boolean archived,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record UpdateScenarioRequest(
            String name,
            Boolean pinned,
            Boolean archived
    ) {}

    public record CompareScenariosRequest(
            List<UUID> scenarioIds,
            Boolean refreshAi
    ) {}

    public record CompareScenarioSeriesPointDTO(
            String month,
            BigDecimal baselineCumulative,
            List<ScenarioComparisonValueDTO> scenarios
    ) {}

    public record ScenarioComparisonValueDTO(
            UUID scenarioId,
            String name,
            BigDecimal cumulativeCash
    ) {}

    public record CompareScenariosResponseDTO(
            String baseCurrency,
            int maxHorizonMonths,
            List<ScenarioSummaryDTO> scenarios,
            List<CompareScenarioSeriesPointDTO> comparisonChart,
            String aiComparisonBrief,
            String aiModel,
            String aiComparisonStatus
    ) {}
}
