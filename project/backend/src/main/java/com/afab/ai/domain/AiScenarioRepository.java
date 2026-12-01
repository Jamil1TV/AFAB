package com.afab.ai.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiScenarioRepository extends JpaRepository<AiScenario, UUID> {

    List<AiScenario> findAllByBusinessIdAndArchivedFalseOrderByPinnedDescUpdatedAtDesc(UUID businessId);

    List<AiScenario> findAllByBusinessIdAndArchivedTrueOrderByUpdatedAtDesc(UUID businessId);

    Optional<AiScenario> findByIdAndBusinessId(UUID id, UUID businessId);

    List<AiScenario> findAllByIdInAndBusinessId(List<UUID> ids, UUID businessId);
}
