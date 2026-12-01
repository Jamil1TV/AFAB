package com.afab.ai.domain;

import com.afab.business.Business;
import com.afab.common.entity.BaseEntity;
import com.afab.user.User;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "ai_scenarios")
public class AiScenario extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "business_id", nullable = false)
    private Business business;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private User createdBy;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(name = "preset_type", nullable = false, length = 48)
    private String presetType;

    @Column(name = "base_currency", nullable = false, length = 3)
    private String baseCurrency;

    @Column(name = "horizon_months", nullable = false)
    private int horizonMonths = 6;

    @Column(name = "assumptions_json", nullable = false, columnDefinition = "TEXT")
    private String assumptionsJson = "{}";

    @Column(name = "results_json", nullable = false, columnDefinition = "TEXT")
    private String resultsJson = "{}";

    @Column(nullable = false, length = 32)
    private String verdict = "AFFORDABLE";

    @Column(name = "ending_baseline", nullable = false, precision = 19, scale = 4)
    private BigDecimal endingBaseline = BigDecimal.ZERO;

    @Column(name = "ending_scenario", nullable = false, precision = 19, scale = 4)
    private BigDecimal endingScenario = BigDecimal.ZERO;

    @Column(name = "net_impact", nullable = false, precision = 19, scale = 4)
    private BigDecimal netImpact = BigDecimal.ZERO;

    @Column(name = "lowest_cash_point", nullable = false, precision = 19, scale = 4)
    private BigDecimal lowestCashPoint = BigDecimal.ZERO;

    @Column(name = "deficit_probability_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal deficitProbabilityPct = BigDecimal.ZERO;

    @Column(name = "breakeven_month")
    private Integer breakevenMonth;

    @Column(name = "runway_months", precision = 8, scale = 2)
    private BigDecimal runwayMonths;

    @Column(name = "baseline_start_ym", nullable = false, length = 7)
    private String baselineStartYm;

    @Column(name = "ai_brief_en", columnDefinition = "TEXT")
    private String aiBriefEn;

    @Column(name = "ai_brief_ar", columnDefinition = "TEXT")
    private String aiBriefAr;

    @Column(name = "ai_model", length = 80)
    private String aiModel;

    @Column(nullable = false)
    private boolean pinned = false;

    @Column(nullable = false)
    private boolean archived = false;

    public AiScenario() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Business getBusiness() { return business; }
    public void setBusiness(Business business) { this.business = business; }

    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getPresetType() { return presetType; }
    public void setPresetType(String presetType) { this.presetType = presetType; }

    public String getBaseCurrency() { return baseCurrency; }
    public void setBaseCurrency(String baseCurrency) { this.baseCurrency = baseCurrency; }

    public int getHorizonMonths() { return horizonMonths; }
    public void setHorizonMonths(int horizonMonths) { this.horizonMonths = horizonMonths; }

    public String getAssumptionsJson() { return assumptionsJson; }
    public void setAssumptionsJson(String assumptionsJson) { this.assumptionsJson = assumptionsJson; }

    public String getResultsJson() { return resultsJson; }
    public void setResultsJson(String resultsJson) { this.resultsJson = resultsJson; }

    public String getVerdict() { return verdict; }
    public void setVerdict(String verdict) { this.verdict = verdict; }

    public BigDecimal getEndingBaseline() { return endingBaseline; }
    public void setEndingBaseline(BigDecimal endingBaseline) { this.endingBaseline = endingBaseline; }

    public BigDecimal getEndingScenario() { return endingScenario; }
    public void setEndingScenario(BigDecimal endingScenario) { this.endingScenario = endingScenario; }

    public BigDecimal getNetImpact() { return netImpact; }
    public void setNetImpact(BigDecimal netImpact) { this.netImpact = netImpact; }

    public BigDecimal getLowestCashPoint() { return lowestCashPoint; }
    public void setLowestCashPoint(BigDecimal lowestCashPoint) { this.lowestCashPoint = lowestCashPoint; }

    public BigDecimal getDeficitProbabilityPct() { return deficitProbabilityPct; }
    public void setDeficitProbabilityPct(BigDecimal deficitProbabilityPct) { this.deficitProbabilityPct = deficitProbabilityPct; }

    public Integer getBreakevenMonth() { return breakevenMonth; }
    public void setBreakevenMonth(Integer breakevenMonth) { this.breakevenMonth = breakevenMonth; }

    public BigDecimal getRunwayMonths() { return runwayMonths; }
    public void setRunwayMonths(BigDecimal runwayMonths) { this.runwayMonths = runwayMonths; }

    public String getBaselineStartYm() { return baselineStartYm; }
    public void setBaselineStartYm(String baselineStartYm) { this.baselineStartYm = baselineStartYm; }

    public String getAiBriefEn() { return aiBriefEn; }
    public void setAiBriefEn(String aiBriefEn) { this.aiBriefEn = aiBriefEn; }

    public String getAiBriefAr() { return aiBriefAr; }
    public void setAiBriefAr(String aiBriefAr) { this.aiBriefAr = aiBriefAr; }

    public String getAiModel() { return aiModel; }
    public void setAiModel(String aiModel) { this.aiModel = aiModel; }

    public boolean isPinned() { return pinned; }
    public void setPinned(boolean pinned) { this.pinned = pinned; }

    public boolean isArchived() { return archived; }
    public void setArchived(boolean archived) { this.archived = archived; }
}
