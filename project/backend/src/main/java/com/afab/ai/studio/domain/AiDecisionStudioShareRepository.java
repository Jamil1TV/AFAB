package com.afab.ai.studio.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiDecisionStudioShareRepository extends JpaRepository<AiDecisionStudioShare, UUID> {

    Optional<AiDecisionStudioShare> findByShareTokenHash(String shareTokenHash);

    List<AiDecisionStudioShare> findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(UUID studioId, UUID businessId);

    Optional<AiDecisionStudioShare> findByIdAndStudioIdAndBusinessId(UUID id, UUID studioId, UUID businessId);
}
