package com.afab.ai.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiInsightFeedbackRepository extends JpaRepository<AiInsightFeedback, UUID> {

    List<AiInsightFeedback> findByBusinessIdAndInsightIdOrderByCreatedAtDesc(UUID businessId, UUID insightId);

    long countByBusinessIdAndInsightId(UUID businessId, UUID insightId);
}
