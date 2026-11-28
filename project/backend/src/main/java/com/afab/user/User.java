package com.afab.user;

import com.afab.common.entity.BaseEntity;
import jakarta.persistence.*;
import java.util.UUID;

import java.time.Instant;

/**
 * User entity — represents a registered AFAB user.
 * Mapped precisely to the enterprise PRD schema.
 */
@Entity
@Table(name = "users")
public class User extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "first_name", nullable = false)
    private String firstName;

    @Column(name = "last_name", nullable = false)
    private String lastName;

    @Column(nullable = false, unique = true, columnDefinition = "citext")
    private String email;

    @Column(name = "phone_number", unique = true)
    private String phoneNumber;

    @Column(name = "avatar_url", columnDefinition = "TEXT")
    private String avatarUrl;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(nullable = false)
    private String status = "ACTIVE";

    @Column(name = "two_factor_enabled", nullable = false)
    private Boolean twoFactorEnabled = false;

    @Column(name = "two_factor_secret")
    private String twoFactorSecret;

    @Column(name = "two_factor_backup_codes")
    private String twoFactorBackupCodes;

    @Column(name = "failed_login_attempts", nullable = false)
    private int failedLoginAttempts = 0;

    @Column(name = "lockout_until")
    private Instant lockoutUntil;

    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    @Column(name = "phone_verified_at")
    private Instant phoneVerifiedAt;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "last_login_ip")
    private String lastLoginIp;

    @Column(name = "password_changed_at")
    private Instant passwordChangedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "enable_ai_insights")
    private Boolean enableAiInsights = true;

    @Column(name = "compact_mode")
    private Boolean compactMode = false;

    @Column(name = "auto_categorize_transactions")
    private Boolean autoCategorizeTransactions = true;

    @Column(name = "show_tips")
    private Boolean showTips = true;

    @Column(name = "active_business_id")
    private UUID activeBusinessId;

    @Column(name = "plan_tier", nullable = false)
    private String planTier = "FREE";

    @Column(name = "auth_provider", length = 50)
    private String authProvider = "LOCAL";

    // ── Constructors ────────────────────────────

    public User() {}

    public User(String firstName, String lastName, String email, String passwordHash) {
        this.firstName = firstName;
        this.lastName = lastName;
        this.email = email;
        this.passwordHash = passwordHash;
    }

    // ── Getters & Setters ───────────────────────

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }

    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getAvatarUrl() { return avatarUrl; }
    public void setAvatarUrl(String avatarUrl) { this.avatarUrl = avatarUrl; }

    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Boolean getTwoFactorEnabled() { return twoFactorEnabled; }
    public void setTwoFactorEnabled(Boolean twoFactorEnabled) { this.twoFactorEnabled = twoFactorEnabled; }
    public boolean isTwoFactorEnabled() { return Boolean.TRUE.equals(twoFactorEnabled); }

    public String getTwoFactorSecret() { return twoFactorSecret; }
    public void setTwoFactorSecret(String twoFactorSecret) { this.twoFactorSecret = twoFactorSecret; }

    public Instant getEmailVerifiedAt() { return emailVerifiedAt; }
    public void setEmailVerifiedAt(Instant emailVerifiedAt) { this.emailVerifiedAt = emailVerifiedAt; }

    public Instant getPhoneVerifiedAt() { return phoneVerifiedAt; }
    public void setPhoneVerifiedAt(Instant phoneVerifiedAt) { this.phoneVerifiedAt = phoneVerifiedAt; }

    public Instant getLastLoginAt() { return lastLoginAt; }
    public void setLastLoginAt(Instant lastLoginAt) { this.lastLoginAt = lastLoginAt; }

    public String getLastLoginIp() { return lastLoginIp; }
    public void setLastLoginIp(String lastLoginIp) { this.lastLoginIp = lastLoginIp; }

    public Instant getPasswordChangedAt() { return passwordChangedAt; }
    public void setPasswordChangedAt(Instant passwordChangedAt) { this.passwordChangedAt = passwordChangedAt; }

    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant deletedAt) { this.deletedAt = deletedAt; }

    public Boolean getEnableAiInsights() { return enableAiInsights; }
    public void setEnableAiInsights(Boolean enableAiInsights) { this.enableAiInsights = enableAiInsights; }

    public Boolean getCompactMode() { return compactMode; }
    public void setCompactMode(Boolean compactMode) { this.compactMode = compactMode; }

    public Boolean getAutoCategorizeTransactions() { return autoCategorizeTransactions; }
    public void setAutoCategorizeTransactions(Boolean autoCategorizeTransactions) { this.autoCategorizeTransactions = autoCategorizeTransactions; }

    public Boolean getShowTips() { return showTips; }
    public void setShowTips(Boolean showTips) { this.showTips = showTips; }

    public int getFailedLoginAttempts() { return failedLoginAttempts; }
    public void setFailedLoginAttempts(int failedLoginAttempts) { this.failedLoginAttempts = failedLoginAttempts; }

    public Instant getLockoutUntil() { return lockoutUntil; }
    public void setLockoutUntil(Instant lockoutUntil) { this.lockoutUntil = lockoutUntil; }

    public String getTwoFactorBackupCodes() { return twoFactorBackupCodes; }
    public void setTwoFactorBackupCodes(String twoFactorBackupCodes) { this.twoFactorBackupCodes = twoFactorBackupCodes; }

    public UUID getActiveBusinessId() { return activeBusinessId; }
    public void setActiveBusinessId(UUID activeBusinessId) { this.activeBusinessId = activeBusinessId; }

    public String getPlanTier() { return planTier != null ? planTier : "FREE"; }
    public void setPlanTier(String planTier) { this.planTier = planTier; }

    public String getAuthProvider() { return authProvider != null ? authProvider : "LOCAL"; }
    public void setAuthProvider(String authProvider) { this.authProvider = authProvider; }
}
