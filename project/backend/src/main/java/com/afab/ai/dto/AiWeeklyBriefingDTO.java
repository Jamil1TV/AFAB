package com.afab.ai.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record AiWeeklyBriefingDTO(
        String currency,
        LocalDate periodFrom,
        LocalDate periodTo,
        LocalDate previousPeriodFrom,
        LocalDate previousPeriodTo,
        BigDecimal weekRevenue,
        BigDecimal prevWeekRevenue,
        BigDecimal revenueDeltaPct,
        BigDecimal weekExpenses,
        BigDecimal prevWeekExpenses,
        BigDecimal expenseDeltaPct,
        BigDecimal weekNet,
        BigDecimal prevWeekNet,
        long transactionCount,
        int overdueCount,
        BigDecimal overdueTotal,
        int activeHighAlerts,
        int activeMediumAlerts,
        String topExpenseCategory,
        BigDecimal topExpenseAmount,
        String dataCoverageNote,
        Instant generatedAt,
        List<BriefingHighlight> highlights,
        String aiNarrative,
        String aiNarrativeModel,
        String aiNarrativeStatus
) {
    public AiWeeklyBriefingDTO(
            String currency,
            LocalDate periodFrom,
            LocalDate periodTo,
            LocalDate previousPeriodFrom,
            LocalDate previousPeriodTo,
            BigDecimal weekRevenue,
            BigDecimal prevWeekRevenue,
            BigDecimal revenueDeltaPct,
            BigDecimal weekExpenses,
            BigDecimal prevWeekExpenses,
            BigDecimal expenseDeltaPct,
            BigDecimal weekNet,
            BigDecimal prevWeekNet,
            long transactionCount,
            int overdueCount,
            BigDecimal overdueTotal,
            int activeHighAlerts,
            int activeMediumAlerts,
            String topExpenseCategory,
            BigDecimal topExpenseAmount,
            String dataCoverageNote,
            Instant generatedAt,
            List<BriefingHighlight> highlights
    ) {
        this(
                currency, periodFrom, periodTo, previousPeriodFrom, previousPeriodTo,
                weekRevenue, prevWeekRevenue, revenueDeltaPct, weekExpenses, prevWeekExpenses,
                expenseDeltaPct, weekNet, prevWeekNet, transactionCount, overdueCount, overdueTotal,
                activeHighAlerts, activeMediumAlerts, topExpenseCategory, topExpenseAmount,
                dataCoverageNote, generatedAt, highlights,
                null, null, "UNAVAILABLE"
        );
    }

    public record BriefingHighlight(
            String kind,
            String severity,
            String headline,
            String detail,
            String copilotPrompt
    ) {}
}
