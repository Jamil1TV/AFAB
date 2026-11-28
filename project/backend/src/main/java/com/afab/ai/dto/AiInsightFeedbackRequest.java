package com.afab.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AiInsightFeedbackRequest {

    @NotBlank(message = "feedbackType is required")
    @Size(max = 32)
    private String feedbackType; // USEFUL | NOT_RELEVANT | WRONG_CATEGORY | ALREADY_KNOWN

    @Size(max = 1000)
    private String note;

    private Boolean dismiss;

    private Integer snoozeDays;

    private Boolean saveToMemory;

    public String getFeedbackType() { return feedbackType; }
    public void setFeedbackType(String feedbackType) { this.feedbackType = feedbackType; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }

    public Boolean getDismiss() { return dismiss; }
    public void setDismiss(Boolean dismiss) { this.dismiss = dismiss; }

    public Integer getSnoozeDays() { return snoozeDays; }
    public void setSnoozeDays(Integer snoozeDays) { this.snoozeDays = snoozeDays; }

    public Boolean getSaveToMemory() { return saveToMemory; }
    public void setSaveToMemory(Boolean saveToMemory) { this.saveToMemory = saveToMemory; }
}
