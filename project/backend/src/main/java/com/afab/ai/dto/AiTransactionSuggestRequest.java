package com.afab.ai.dto;

import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public class AiTransactionSuggestRequest {

    @Size(max = 20)
    private String type;

    @Size(max = 255)
    private String description;

    private BigDecimal amount;

    @Size(max = 20)
    private String transactionDate;

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getTransactionDate() { return transactionDate; }
    public void setTransactionDate(String transactionDate) { this.transactionDate = transactionDate; }
}
