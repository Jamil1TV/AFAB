package com.afab.ai.domain;

import com.afab.business.Business;
import com.afab.common.entity.BaseEntity;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "ai_insights")
public class AiInsight extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "business_id", nullable = false)
    private Business business;

    @Column(nullable = false, length = 160)
    private String fingerprint;

    @Column(name = "evidence_hash", nullable = false, length = 64)
    private String evidenceHash;

    @Column(nullable = false, length = 48)
    private String kind;

    @Column(nullable = false, length = 16)
    private String severity;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String summary;

    @Column(name = "period_from")
    private LocalDate periodFrom;

    @Column(name = "period_to")
    private LocalDate periodTo;

    @Column(name = "period_incomplete", nullable = false)
    private boolean periodIncomplete = false;

    @Column(name = "metric_value", precision = 19, scale = 4)
    private BigDecimal metricValue;

    @Column(length = 10)
    private String currency;

    @Column(name = "calculation_method", nullable = false, length = 64)
    private String calculationMethod;

    @Column(name = "calculation_json", nullable = false, columnDefinition = "TEXT")
    private String calculationJson = "{}";

    @Column(name = "evidence_json", nullable = false, columnDefinition = "TEXT")
    private String evidenceJson = "[]";

    @Column(name = "evidence_strength", nullable = false, length = 16)
    private String evidenceStrength = "MEDIUM";

    @Column(name = "data_coverage", nullable = false, length = 32)
    private String dataCoverage = "FULL_LEDGER";

    @Column(name = "recommended_next_step", length = 255)
    private String recommendedNextStep;

    @Column(name = "action_label", length = 80)
    private String actionLabel;

    @Column(name = "copilot_prompt", columnDefinition = "TEXT")
    private String copilotPrompt;

    @Column(length = 255)
    private String href;

    @Column(name = "analysis_version", nullable = false, length = 24)
    private String analysisVersion = "pulse-v2.0";

    @Column(nullable = false, length = 24)
    private String status = "ACTIVE";

    @Column(name = "snoozed_until")
    private Instant snoozedUntil;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "notified_evidence_hash", length = 64)
    private String notifiedEvidenceHash;

    @Column(name = "notified_at")
    private Instant notifiedAt;

    public AiInsight() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Business getBusiness() { return business; }
    public void setBusiness(Business business) { this.business = business; }

    public String getFingerprint() { return fingerprint; }
    public void setFingerprint(String fingerprint) { this.fingerprint = fingerprint; }

    public String getEvidenceHash() { return evidenceHash; }
    public void setEvidenceHash(String evidenceHash) { this.evidenceHash = evidenceHash; }

    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }

    public String getSeverity() { return severity; }
    public void setSeverity(String severity) { this.severity = severity; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }

    public LocalDate getPeriodFrom() { return periodFrom; }
    public void setPeriodFrom(LocalDate periodFrom) { this.periodFrom = periodFrom; }

    public LocalDate getPeriodTo() { return periodTo; }
    public void setPeriodTo(LocalDate periodTo) { this.periodTo = periodTo; }

    public boolean isPeriodIncomplete() { return periodIncomplete; }
    public void setPeriodIncomplete(boolean periodIncomplete) { this.periodIncomplete = periodIncomplete; }

    public BigDecimal getMetricValue() { return metricValue; }
    public void setMetricValue(BigDecimal metricValue) { this.metricValue = metricValue; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getCalculationMethod() { return calculationMethod; }
    public void setCalculationMethod(String calculationMethod) { this.calculationMethod = calculationMethod; }

    public String getCalculationJson() { return calculationJson; }
    public void setCalculationJson(String calculationJson) { this.calculationJson = calculationJson; }

    public String getEvidenceJson() { return evidenceJson; }
    public void setEvidenceJson(String evidenceJson) { this.evidenceJson = evidenceJson; }

    public String getEvidenceStrength() { return evidenceStrength; }
    public void setEvidenceStrength(String evidenceStrength) { this.evidenceStrength = evidenceStrength; }

    public String getDataCoverage() { return dataCoverage; }
    public void setDataCoverage(String dataCoverage) { this.dataCoverage = dataCoverage; }

    public String getRecommendedNextStep() { return recommendedNextStep; }
    public void setRecommendedNextStep(String recommendedNextStep) { this.recommendedNextStep = recommendedNextStep; }

    public String getActionLabel() { return actionLabel; }
    public void setActionLabel(String actionLabel) { this.actionLabel = actionLabel; }

    public String getCopilotPrompt() { return copilotPrompt; }
    public void setCopilotPrompt(String copilotPrompt) { this.copilotPrompt = copilotPrompt; }

    public String getHref() { return href; }
    public void setHref(String href) { this.href = href; }

    public String getAnalysisVersion() { return analysisVersion; }
    public void setAnalysisVersion(String analysisVersion) { this.analysisVersion = analysisVersion; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Instant getSnoozedUntil() { return snoozedUntil; }
    public void setSnoozedUntil(Instant snoozedUntil) { this.snoozedUntil = snoozedUntil; }

    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public String getNotifiedEvidenceHash() { return notifiedEvidenceHash; }
    public void setNotifiedEvidenceHash(String notifiedEvidenceHash) { this.notifiedEvidenceHash = notifiedEvidenceHash; }

    public Instant getNotifiedAt() { return notifiedAt; }
    public void setNotifiedAt(Instant notifiedAt) { this.notifiedAt = notifiedAt; }
}
