package com.afab.ai.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record AiTransactionParseResponseDTO(
        String type,
        BigDecimal amount,
        String currency,
        String description,
        String transactionDate,
        String paymentMethod,
        UUID categoryId,
        String categoryName,
        String categoryReason,
        boolean taxDeductible,
        String confidence,
        String parserSource,
        String detectedLanguage,
        List<String> missingFields,
        String duplicateWarning,
        String outlierWarning
) {}
