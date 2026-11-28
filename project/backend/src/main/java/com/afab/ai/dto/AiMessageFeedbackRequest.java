package com.afab.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AiMessageFeedbackRequest {

    @NotBlank(message = "rating is required")
    @Size(max = 16)
    private String rating; // HELPFUL | NOT_HELPFUL | CLEAR

    @Size(max = 40)
    private String reason; // INACCURATE | WRONG_LANGUAGE | TOO_VERBOSE | MISSING_DATA

    @Size(max = 500)
    private String note;

    public String getRating() { return rating; }
    public void setRating(String rating) { this.rating = rating; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
