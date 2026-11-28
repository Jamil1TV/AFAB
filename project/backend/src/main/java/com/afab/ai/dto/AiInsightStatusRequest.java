package com.afab.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AiInsightStatusRequest {

    @NotBlank(message = "status is required")
    @Size(max = 24)
    private String status; // ACTIVE | ACKNOWLEDGED | DISMISSED | SNOOZED

    private Integer snoozeDays;

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Integer getSnoozeDays() { return snoozeDays; }
    public void setSnoozeDays(Integer snoozeDays) { this.snoozeDays = snoozeDays; }
}
