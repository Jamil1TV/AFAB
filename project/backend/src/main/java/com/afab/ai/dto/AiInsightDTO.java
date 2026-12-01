package com.afab.ai.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AiInsightDTO(
        UUID id,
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
        String href,
        String analysisVersion,
        String status,
        Instant snoozedUntil,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt,
        String lastFeedbackType,
        long feedbackCount,
        UUID matchedMemoryId,
        String matchedMemoryType,
        String matchedMemoryTitle,
        String memoryAnnotation
) {
    public AiInsightDTO(
            UUID id,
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
            String href,
            String analysisVersion,
            String status,
            Instant snoozedUntil,
            Instant expiresAt,
            Instant createdAt,
            Instant updatedAt,
            String lastFeedbackType,
            long feedbackCount
    ) {
        this(
                id, fingerprint, kind, severity, title, summary, periodFrom, periodTo,
                periodIncomplete, metricValue, currency, calculationMethod, calculation,
                evidence, evidenceStrength, dataCoverage, recommendedNextStep, actionLabel,
                copilotPrompt, href, analysisVersion, status, snoozedUntil, expiresAt,
                createdAt, updatedAt, lastFeedbackType, feedbackCount,
                null, null, null, null
        );
    }
}
