package com.afab.finance.currency;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FxRateHistoryRepository extends JpaRepository<FxRateHistory, UUID> {

    @Query("SELECT h FROM FxRateHistory h WHERE h.baseCurrency = :base AND h.targetCurrency = :target " +
           "AND h.rateDate BETWEEN :startDate AND :endDate ORDER BY h.rateDate ASC")
    List<FxRateHistory> findSeries(
            @Param("base") String baseCurrency,
            @Param("target") String targetCurrency,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );

    Optional<FxRateHistory> findByRateDateAndBaseCurrencyAndTargetCurrency(
            LocalDate rateDate, String baseCurrency, String targetCurrency
    );
}
