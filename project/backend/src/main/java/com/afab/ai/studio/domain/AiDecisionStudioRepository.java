package com.afab.ai.studio.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiDecisionStudioRepository extends JpaRepository<AiDecisionStudio, UUID> {

    List<AiDecisionStudio> findAllByBusinessIdAndArchivedFalseOrderByPinnedDescUpdatedAtDesc(UUID businessId);

    List<AiDecisionStudio> findAllByBusinessIdAndArchivedTrueOrderByUpdatedAtDesc(UUID businessId);

    Optional<AiDecisionStudio> findByIdAndBusinessId(UUID id, UUID businessId);
}
