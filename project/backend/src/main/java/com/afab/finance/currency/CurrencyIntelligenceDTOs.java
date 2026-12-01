package com.afab.finance.currency;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class CurrencyIntelligenceDTOs {

    private CurrencyIntelligenceDTOs() {}

    public record DetailedHistoryResponseDTO(
            String fromCurrency,
            String toCurrency,
            String timeframe,
            String source,
            boolean isSynthetic,
            BigDecimal currentRate,
            BigDecimal startRate,
            BigDecimal periodHigh,
            BigDecimal periodLow,
            BigDecimal periodAvg,
            double changePercent,
            double annualizedVolatilityPct,
            double maxDrawdownPct,
            List<Double> sma7,
            List<Double> sma30,
            List<ExchangeRateService.HistoricalRatePointDTO> points
    ) {}

    public record FxShockPointDTO(
            String shockLabel,
            double shockPercent,
            BigDecimal shockedRate,
            BigDecimal openReceivablesImpactBase,
            BigDecimal annualRecurringNetImpactBase,
            BigDecimal totalForwardImpactBase,
            BigDecimal settledReferenceDeltaBase
    ) {}

    public record CurrencyExposureItemDTO(
            String currency,
            BigDecimal spotRateToBase,
            double change24hPct,
            double change7dPct,
            double change30dPct,
            double annualizedVolatilityPct,
            double worst30dMovePct,
            String rateSource,
            boolean isSyntheticHistory,
            long settledTxCount,
            BigDecimal settledInflowOriginal,
            BigDecimal settledOutflowOriginal,
            BigDecimal settledNetOriginal,
            BigDecimal settledInflowBase,
            BigDecimal settledOutflowBase,
            BigDecimal settledNetBase,
            BigDecimal weightedBookedRate,
            BigDecimal spotRevaluationDeltaBase,
            long openInvoiceCount,
            long overdueInvoiceCount,
            BigDecimal openInvoicesOriginal,
            BigDecimal openInvoicesBase,
            double openExposureSharePct,
            BigDecimal recurringMonthlyInOriginal,
            BigDecimal recurringMonthlyOutOriginal,
            BigDecimal recurringAnnualNetBase,
            List<FxShockPointDTO> shockMatrix
    ) {}

    public record RecentFxTransactionDTO(
            UUID id,
            String type,
            String description,
            LocalDate transactionDate,
            BigDecimal originalAmount,
            String originalCurrency,
            BigDecimal convertedAmount,
            String baseCurrency,
            BigDecimal bookedExchangeRate,
            String fxRateSource,
            Instant fxRateTimestamp,
            BigDecimal currentSpotRate,
            BigDecimal currentEquivalentBase,
            BigDecimal revaluationDeltaBase,
            double pctDiffVsSpot
    ) {}

    public record CurrencyIntelligenceResponseDTO(
            String baseCurrency,
            Instant generatedAt,
            String overallRiskLevel,
            BigDecimal settledTotalBaseVolume,
            BigDecimal settledForeignBaseVolume,
            double settledForeignSharePct,
            long totalSettledTxCount,
            long settledForeignTxCount,
            long liveFeedTxCount,
            long manualRateTxCount,
            long legacyUnknownTxCount,
            BigDecimal totalOpenForeignReceivablesBase,
            long openForeignInvoicesCount,
            BigDecimal recurringAnnualForeignInBase,
            BigDecimal recurringAnnualForeignOutBase,
            BigDecimal totalSettledRevaluationDeltaBase,
            double portfolioWeightedVolatilityPct,
            List<CurrencyExposureItemDTO> exposures,
            List<RecentFxTransactionDTO> recentForeignTransactions,
            String aiBrief,
            String aiModel,
            String aiBriefStatus,
            List<String> memoryNotes,
            String disclaimer
    ) {}

    public record FxStressTestRequest(
            Map<String, BigDecimal> currencyShocksPct,
            Integer horizonMonths
    ) {}

    public record FxStressTestLineDTO(
            String currency,
            double appliedShockPct,
            BigDecimal currentSpotRate,
            BigDecimal shockedSpotRate,
            BigDecimal openReceivablesBaseBefore,
            BigDecimal openReceivablesImpactBase,
            BigDecimal recurringHorizonNetImpactBase,
            BigDecimal totalForwardImpactBase
    ) {}

    public record FxStressTestResponseDTO(
            String baseCurrency,
            int horizonMonths,
            BigDecimal totalForwardImpactBase,
            BigDecimal openReceivablesImpactBase,
            BigDecimal recurringHorizonImpactBase,
            BigDecimal marginImpactVs30dProfitPct,
            String severity,
            String summary,
            List<FxStressTestLineDTO> breakdown
    ) {}

    public record TransactionFxExplanationDTO(
            UUID transactionId,
            String description,
            String type,
            LocalDate transactionDate,
            BigDecimal originalAmount,
            String originalCurrency,
            String baseCurrency,
            BigDecimal bookedExchangeRate,
            BigDecimal bookedConvertedAmount,
            String fxRateSource,
            Instant fxRateTimestamp,
            BigDecimal currentSpotRate,
            BigDecimal currentSpotEquivalent,
            BigDecimal revaluationDeltaBase,
            double pctDiffVsSpot,
            String explanation,
            String aiModel
    ) {}

    public record CreateFxAlertRequest(
            String baseCurrency,
            String targetCurrency,
            String alertType, // TARGET_ABOVE, TARGET_BELOW, VOLATILITY_SPIKE_PCT, EXPOSURE_THRESHOLD
            BigDecimal thresholdValue,
            Boolean notifyEmail,
            Integer cooldownHours,
            String notes
    ) {}

    public record FxAlertDTO(
            UUID id,
            String pairSymbol,
            String baseCurrency,
            String targetCurrency,
            String alertType,
            BigDecimal thresholdValue,
            BigDecimal currentObservedValue,
            boolean notifyEmail,
            boolean active,
            int cooldownHours,
            Instant lastTriggeredAt,
            BigDecimal lastTriggerValue,
            String notes,
            Instant createdAt
    ) {}

    public record FxAlertEvaluationSummaryDTO(
            int evaluatedCount,
            int triggeredCount,
            List<UUID> triggeredAlertIds,
            List<FxAlertDTO> alerts
    ) {}
}
