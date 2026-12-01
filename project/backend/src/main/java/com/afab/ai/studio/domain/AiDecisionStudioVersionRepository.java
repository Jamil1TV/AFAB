package com.afab.ai.studio.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiDecisionStudioVersionRepository extends JpaRepository<AiDecisionStudioVersion, UUID> {

    List<AiDecisionStudioVersion> findAllByStudioIdAndBusinessIdOrderByVersionNumberDesc(UUID studioId, UUID businessId);

    Optional<AiDecisionStudioVersion> findByIdAndStudioIdAndBusinessId(UUID id, UUID studioId, UUID businessId);

    Optional<AiDecisionStudioVersion> findTopByStudioIdAndBusinessIdOrderByVersionNumberDesc(UUID studioId, UUID businessId);
}
