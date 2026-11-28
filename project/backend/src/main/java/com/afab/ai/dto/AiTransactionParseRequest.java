package com.afab.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AiTransactionParseRequest {

    @NotBlank(message = "Text input is required")
    @Size(max = 600, message = "Text must not exceed 600 characters")
    private String text;

    @Size(max = 16)
    private String locale;

    private Boolean allowModelFallback = Boolean.FALSE;

    public String getText() { return text; }
    public void setText(String text) { this.text = text; }

    public String getLocale() { return locale; }
    public void setLocale(String locale) { this.locale = locale; }

    public Boolean getAllowModelFallback() { return allowModelFallback; }
    public void setAllowModelFallback(Boolean allowModelFallback) { this.allowModelFallback = allowModelFallback; }
}
