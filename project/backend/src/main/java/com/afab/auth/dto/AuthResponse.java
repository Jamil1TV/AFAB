package com.afab.auth.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class AuthResponse {
    private String accessToken;

    /**
     * Never serialized to JSON — transported exclusively via HttpOnly cookie.
     */
    @JsonIgnore
    private String refreshToken;

    @JsonIgnore
    private boolean rememberMe = false;

    private String csrfToken;
    private UserDto user;
    private boolean requiresTwoFactor = false;
    private String twoFactorToken;
    private String devOtp;
    private boolean isNewUser = false;

    /** False when the account was created but the verification email could not be delivered. */
    private boolean verificationEmailSent = true;

    public AuthResponse() {}

    public AuthResponse(String accessToken, String refreshToken, UserDto user) {
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.user = user;
    }

    public static AuthResponse twoFactorRequired(String twoFactorToken) {
        AuthResponse response = new AuthResponse(null, null, null);
        response.requiresTwoFactor = true;
        response.twoFactorToken = twoFactorToken;
        return response;
    }

    public String getAccessToken() { return accessToken; }

    @JsonIgnore
    public String getRefreshToken() { return refreshToken; }

    @JsonIgnore
    public boolean isRememberMe() { return rememberMe; }
    public void setRememberMe(boolean rememberMe) { this.rememberMe = rememberMe; }

    public String getCsrfToken() { return csrfToken; }
    public void setCsrfToken(String csrfToken) { this.csrfToken = csrfToken; }

    public UserDto getUser() { return user; }
    public boolean isRequiresTwoFactor() { return requiresTwoFactor; }
    public String getTwoFactorToken() { return twoFactorToken; }
    public String getDevOtp() { return devOtp; }
    public void setDevOtp(String devOtp) { this.devOtp = devOtp; }
    public boolean isVerificationEmailSent() { return verificationEmailSent; }
    public void setVerificationEmailSent(boolean verificationEmailSent) { this.verificationEmailSent = verificationEmailSent; }
    public boolean isNewUser() { return isNewUser; }
    public void setIsNewUser(boolean isNewUser) { this.isNewUser = isNewUser; }

    public static class UserDto {
        private UUID id;
        private String firstName;
        private String lastName;
        private String email;
        private UUID businessId;
        private String avatarUrl;
        private boolean emailVerified;
        private boolean onboardingComplete;
        private boolean twoFactorEnabled;

        public UserDto() {}

        public UserDto(UUID id, String firstName, String lastName, String email, UUID businessId, String avatarUrl, boolean emailVerified, boolean onboardingComplete) {
            this(id, firstName, lastName, email, businessId, avatarUrl, emailVerified, onboardingComplete, false);
        }

        public UserDto(UUID id, String firstName, String lastName, String email, UUID businessId, String avatarUrl, boolean emailVerified, boolean onboardingComplete, boolean twoFactorEnabled) {
            this.id = id;
            this.firstName = firstName;
            this.lastName = lastName;
            this.email = email;
            this.businessId = businessId;
            this.avatarUrl = avatarUrl;
            this.emailVerified = emailVerified;
            this.onboardingComplete = onboardingComplete;
            this.twoFactorEnabled = twoFactorEnabled;
        }

        public UUID getId() { return id; }
        public String getFirstName() { return firstName; }
        public String getLastName() { return lastName; }
        public String getEmail() { return email; }
        public UUID getBusinessId() { return businessId; }
        public String getAvatarUrl() { return avatarUrl; }
        public boolean isEmailVerified() { return emailVerified; }
        public boolean isOnboardingComplete() { return onboardingComplete; }
        public boolean isTwoFactorEnabled() { return twoFactorEnabled; }
    }
}
