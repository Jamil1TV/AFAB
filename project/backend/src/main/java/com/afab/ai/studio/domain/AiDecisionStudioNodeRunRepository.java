package com.afab.ai.studio.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiDecisionStudioNodeRunRepository extends JpaRepository<AiDecisionStudioNodeRun, UUID> {

    List<AiDecisionStudioNodeRun> findAllByRunIdOrderByExecutionOrderAsc(UUID runId);
}
