package com.afab.ai.studio.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiDecisionStudioRunRepository extends JpaRepository<AiDecisionStudioRun, UUID> {

    List<AiDecisionStudioRun> findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(UUID studioId, UUID businessId);

    Optional<AiDecisionStudioRun> findByIdAndStudioIdAndBusinessId(UUID id, UUID studioId, UUID businessId);

    Optional<AiDecisionStudioRun> findByStudioIdAndBusinessIdAndIdempotencyKey(UUID studioId, UUID businessId, String idempotencyKey);

    List<AiDecisionStudioRun> findAllByIdInAndBusinessId(List<UUID> ids, UUID businessId);
}
