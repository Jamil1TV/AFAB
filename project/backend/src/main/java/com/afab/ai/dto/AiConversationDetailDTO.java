package com.afab.ai.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AiConversationDetailDTO(
        UUID id,
        String title,
        String locale,
        String activeLanguage,
        boolean pinned,
        Instant createdAt,
        Instant updatedAt,
        List<AiMessageDTO> messages
) {
    public AiConversationDetailDTO(
            UUID id,
            String title,
            String locale,
            String activeLanguage,
            Instant createdAt,
            Instant updatedAt,
            List<AiMessageDTO> messages
    ) {
        this(id, title, locale, activeLanguage, false, createdAt, updatedAt, messages);
    }
}
