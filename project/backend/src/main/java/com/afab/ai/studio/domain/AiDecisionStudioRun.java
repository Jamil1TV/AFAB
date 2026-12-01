package com.afab.ai.studio.domain;

import com.afab.business.Business;
import com.afab.user.User;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ai_decision_studio_runs")
public class AiDecisionStudioRun {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "studio_id", nullable = false)
    private AiDecisionStudio studio;

    @Column(name = "version_id")
    private UUID versionId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "business_id", nullable = false)
    private Business business;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "triggered_by_user_id", nullable = false)
    private User triggeredBy;

    @Column(name = "variant_id", length = 64)
    private String variantId;

    @Column(name = "variant_name", length = 120)
    private String variantName;

    @Column(nullable = false, length = 24)
    private String status = "QUEUED";

    @Column(name = "idempotency_key", length = 128)
    private String idempotencyKey;

    @Column(name = "base_currency", nullable = false, length = 3)
    private String baseCurrency = "USD";

    @Column(name = "horizon_months", nullable = false)
    private int horizonMonths = 6;

    @Column(name = "monte_carlo_seed", nullable = false)
    private long monteCarloSeed = 0L;

    @Column(name = "monte_carlo_paths", nullable = false)
    private int monteCarloPaths = 1000;

    @Column(name = "snapshot_metadata_json", nullable = false, columnDefinition = "TEXT")
    private String snapshotMetadataJson = "{}";

    @Column(name = "result_summary_json", nullable = false, columnDefinition = "TEXT")
    private String resultSummaryJson = "{}";

    @Column(length = 32)
    private String verdict;

    @Column(name = "ending_scenario", precision = 19, scale = 4)
    private BigDecimal endingScenario;

    @Column(name = "net_impact", precision = 19, scale = 4)
    private BigDecimal netImpact;

    @Column(name = "deficit_probability_pct", precision = 6, scale = 2)
    private BigDecimal deficitProbabilityPct;

    @Column(name = "validation_errors_json", nullable = false, columnDefinition = "TEXT")
    private String validationErrorsJson = "[]";

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "duration_ms")
    private Long durationMs;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public AiDecisionStudioRun() {}

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public AiDecisionStudio getStudio() { return studio; }
    public void setStudio(AiDecisionStudio studio) { this.studio = studio; }

    public UUID getVersionId() { return versionId; }
    public void setVersionId(UUID versionId) { this.versionId = versionId; }

    public Business getBusiness() { return business; }
    public void setBusiness(Business business) { this.business = business; }

    public User getTriggeredBy() { return triggeredBy; }
    public void setTriggeredBy(User triggeredBy) { this.triggeredBy = triggeredBy; }

    public String getVariantId() { return variantId; }
    public void setVariantId(String variantId) { this.variantId = variantId; }

    public String getVariantName() { return variantName; }
    public void setVariantName(String variantName) { this.variantName = variantName; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getBaseCurrency() { return baseCurrency; }
    public void setBaseCurrency(String baseCurrency) { this.baseCurrency = baseCurrency; }

    public int getHorizonMonths() { return horizonMonths; }
    public void setHorizonMonths(int horizonMonths) { this.horizonMonths = horizonMonths; }

    public long getMonteCarloSeed() { return monteCarloSeed; }
    public void setMonteCarloSeed(long monteCarloSeed) { this.monteCarloSeed = monteCarloSeed; }

    public int getMonteCarloPaths() { return monteCarloPaths; }
    public void setMonteCarloPaths(int monteCarloPaths) { this.monteCarloPaths = monteCarloPaths; }

    public String getSnapshotMetadataJson() { return snapshotMetadataJson; }
    public void setSnapshotMetadataJson(String snapshotMetadataJson) { this.snapshotMetadataJson = snapshotMetadataJson; }

    public String getResultSummaryJson() { return resultSummaryJson; }
    public void setResultSummaryJson(String resultSummaryJson) { this.resultSummaryJson = resultSummaryJson; }

    public String getVerdict() { return verdict; }
    public void setVerdict(String verdict) { this.verdict = verdict; }

    public BigDecimal getEndingScenario() { return endingScenario; }
    public void setEndingScenario(BigDecimal endingScenario) { this.endingScenario = endingScenario; }

    public BigDecimal getNetImpact() { return netImpact; }
    public void setNetImpact(BigDecimal netImpact) { this.netImpact = netImpact; }

    public BigDecimal getDeficitProbabilityPct() { return deficitProbabilityPct; }
    public void setDeficitProbabilityPct(BigDecimal deficitProbabilityPct) { this.deficitProbabilityPct = deficitProbabilityPct; }

    public String getValidationErrorsJson() { return validationErrorsJson; }
    public void setValidationErrorsJson(String validationErrorsJson) { this.validationErrorsJson = validationErrorsJson; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public Long getDurationMs() { return durationMs; }
    public void setDurationMs(Long durationMs) { this.durationMs = durationMs; }

    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }

    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }

    public Instant getCreatedAt() { return createdAt; }
}
