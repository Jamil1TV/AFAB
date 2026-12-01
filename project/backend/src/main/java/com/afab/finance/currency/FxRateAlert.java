package com.afab.finance.currency;

import com.afab.business.Business;
import com.afab.common.entity.BaseEntity;
import com.afab.user.User;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "fx_rate_alerts")
public class FxRateAlert extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "business_id", nullable = false)
    private Business business;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "base_currency", nullable = false, length = 3)
    private String baseCurrency;

    @Column(name = "target_currency", nullable = false, length = 3)
    private String targetCurrency;

    @Column(name = "alert_type", nullable = false, length = 32)
    private String alertType; // TARGET_ABOVE, TARGET_BELOW, VOLATILITY_SPIKE_PCT, EXPOSURE_THRESHOLD

    @Column(name = "threshold_value", nullable = false, precision = 19, scale = 6)
    private BigDecimal thresholdValue;

    @Column(name = "notify_email", nullable = false)
    private boolean notifyEmail = true;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "cooldown_hours", nullable = false)
    private int cooldownHours = 12;

    @Column(name = "last_triggered_at")
    private Instant lastTriggeredAt;

    @Column(name = "last_trigger_value", precision = 19, scale = 6)
    private BigDecimal lastTriggerValue;

    @Column(length = 255)
    private String notes;

    public FxRateAlert() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Business getBusiness() { return business; }
    public void setBusiness(Business business) { this.business = business; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public String getBaseCurrency() { return baseCurrency; }
    public void setBaseCurrency(String baseCurrency) { this.baseCurrency = baseCurrency; }

    public String getTargetCurrency() { return targetCurrency; }
    public void setTargetCurrency(String targetCurrency) { this.targetCurrency = targetCurrency; }

    public String getAlertType() { return alertType; }
    public void setAlertType(String alertType) { this.alertType = alertType; }

    public BigDecimal getThresholdValue() { return thresholdValue; }
    public void setThresholdValue(BigDecimal thresholdValue) { this.thresholdValue = thresholdValue; }

    public boolean isNotifyEmail() { return notifyEmail; }
    public void setNotifyEmail(boolean notifyEmail) { this.notifyEmail = notifyEmail; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public int getCooldownHours() { return cooldownHours; }
    public void setCooldownHours(int cooldownHours) { this.cooldownHours = cooldownHours; }

    public Instant getLastTriggeredAt() { return lastTriggeredAt; }
    public void setLastTriggeredAt(Instant lastTriggeredAt) { this.lastTriggeredAt = lastTriggeredAt; }

    public BigDecimal getLastTriggerValue() { return lastTriggerValue; }
    public void setLastTriggerValue(BigDecimal lastTriggerValue) { this.lastTriggerValue = lastTriggerValue; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
