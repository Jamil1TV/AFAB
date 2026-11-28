package com.afab.ai.dto;

import jakarta.validation.constraints.Size;

public class AiConversationUpdateRequest {

    @Size(max = 200, message = "Title must not exceed 200 characters")
    private String title;

    private Boolean pinned;

    @Size(max = 24, message = "activeLanguage must not exceed 24 characters")
    private String activeLanguage;

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public Boolean getPinned() { return pinned; }
    public void setPinned(Boolean pinned) { this.pinned = pinned; }

    public String getActiveLanguage() { return activeLanguage; }
    public void setActiveLanguage(String activeLanguage) { this.activeLanguage = activeLanguage; }
}
