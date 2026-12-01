package com.afab.finance.currency;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FxRateAlertRepository extends JpaRepository<FxRateAlert, UUID> {

    List<FxRateAlert> findAllByBusinessIdOrderByCreatedAtDesc(UUID businessId);

    List<FxRateAlert> findAllByBusinessIdAndActiveTrueOrderByCreatedAtDesc(UUID businessId);

    Optional<FxRateAlert> findByIdAndBusinessId(UUID id, UUID businessId);
}
