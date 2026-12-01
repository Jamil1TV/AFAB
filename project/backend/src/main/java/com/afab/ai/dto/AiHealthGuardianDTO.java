package com.afab.ai.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record AiHealthGuardianDTO(
        String currency,
        Instant generatedAt,
        String analysisVersion,
        String overallStatus, // STABLE | WATCH | NEEDS_ATTENTION | INSUFFICIENT_DATA
        int coveredDimensionsCount,
        int totalDimensionsCount,
        int stableCount,
        int watchCount,
        int needsAttentionCount,
        int noDataCount,
        String disclaimer,
        List<HealthDimensionDTO> dimensions,
        String aiDiagnosis,
        String aiDiagnosisModel,
        String aiDiagnosisStatus
) {
    public AiHealthGuardianDTO(
            String currency,
            Instant generatedAt,
            String analysisVersion,
            String overallStatus,
            int coveredDimensionsCount,
            int totalDimensionsCount,
            int stableCount,
            int watchCount,
            int needsAttentionCount,
            int noDataCount,
            String disclaimer,
            List<HealthDimensionDTO> dimensions
    ) {
        this(
                currency, generatedAt, analysisVersion, overallStatus,
                coveredDimensionsCount, totalDimensionsCount,
                stableCount, watchCount, needsAttentionCount, noDataCount,
                disclaimer, dimensions, null, null, "UNAVAILABLE"
        );
    }

    public record HealthDimensionDTO(
            String key,               // REVENUE_STABILITY | EXPENSE_CONTROL | TRANSACTION_QUALITY | PROFITABILITY | LIQUIDITY_COVERAGE | CURRENCY_EXPOSURE
            String status,            // STABLE | WATCH | NEEDS_ATTENTION | NO_DATA
            String headlineValue,
            String summary,
            String formulaDescription,
            LocalDate periodFrom,
            LocalDate periodTo,
            String dataCoverage,      // FULL | PARTIAL | NO_DATA
            String caveat,
            Map<String, Object> metrics,
            List<AiEvidenceItem> evidence,
            String copilotPrompt
    ) {}
}
