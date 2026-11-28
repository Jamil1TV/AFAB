package com.afab.auth.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Request payload for Google Sign-In / Sign-Up.
 * Accepts Google ID Token (credential) or decoded payload for client integration.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public class GoogleAuthRequest {

    /**
     * Signed JWT ID token returned by Google Identity Services (GSI).
     */
    private String credential;

    /**
     * Direct / fallback parameters.
     */
    private String email;
    private String firstName;
    private String lastName;
    private String avatarUrl;
    private Boolean rememberMe = false;

    public GoogleAuthRequest() {}

    public GoogleAuthRequest(String credential, Boolean rememberMe) {
        this.credential = credential;
        this.rememberMe = rememberMe;
    }

    public String getCredential() {
        return credential;
    }

    public void setCredential(String credential) {
        this.credential = credential;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public void setAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
    }

    public Boolean getRememberMe() {
        return rememberMe;
    }

    public void setRememberMe(Boolean rememberMe) {
        this.rememberMe = rememberMe;
    }
}
