package com.afab.ai.dto;

import java.util.UUID;

public record AiTransactionSuggestResponseDTO(
        UUID suggestedCategoryId,
        String suggestedCategoryName,
        String categoryReason,
        boolean suggestedTaxDeductible,
        String duplicateWarning,
        String outlierWarning
) {}
