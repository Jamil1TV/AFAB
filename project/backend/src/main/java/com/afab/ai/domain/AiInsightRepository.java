package com.afab.ai.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AiInsightRepository extends JpaRepository<AiInsight, UUID> {

    Optional<AiInsight> findByIdAndBusinessId(UUID id, UUID businessId);

    Optional<AiInsight> findByBusinessIdAndFingerprint(UUID businessId, String fingerprint);

    List<AiInsight> findByBusinessIdOrderByUpdatedAtDesc(UUID businessId);

    List<AiInsight> findByBusinessIdAndStatusOrderByUpdatedAtDesc(UUID businessId, String status);
}
