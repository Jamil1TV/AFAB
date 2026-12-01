package com.afab.ai.studio.domain;

import jakarta.persistence.*;

import java.util.UUID;

@Entity
@Table(name = "ai_decision_studio_node_runs")
public class AiDecisionStudioNodeRun {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "run_id", nullable = false)
    private AiDecisionStudioRun run;

    @Column(name = "node_id", nullable = false, length = 64)
    private String nodeId;

    @Column(name = "node_type", nullable = false, length = 80)
    private String nodeType;

    @Column(name = "node_label", length = 180)
    private String nodeLabel;

    @Column(name = "execution_order", nullable = false)
    private int executionOrder;

    @Column(nullable = false, length = 24)
    private String status = "SUCCEEDED";

    @Column(name = "inputs_summary_json", nullable = false, columnDefinition = "TEXT")
    private String inputsSummaryJson = "{}";

    @Column(name = "outputs_summary_json", nullable = false, columnDefinition = "TEXT")
    private String outputsSummaryJson = "{}";

    @Column(name = "formula_description", columnDefinition = "TEXT")
    private String formulaDescription;

    @Column(name = "evidence_json", nullable = false, columnDefinition = "TEXT")
    private String evidenceJson = "[]";

    @Column(name = "warnings_json", nullable = false, columnDefinition = "TEXT")
    private String warningsJson = "[]";

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "duration_ms", nullable = false)
    private long durationMs = 0L;

    public AiDecisionStudioNodeRun() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public AiDecisionStudioRun getRun() { return run; }
    public void setRun(AiDecisionStudioRun run) { this.run = run; }

    public String getNodeId() { return nodeId; }
    public void setNodeId(String nodeId) { this.nodeId = nodeId; }

    public String getNodeType() { return nodeType; }
    public void setNodeType(String nodeType) { this.nodeType = nodeType; }

    public String getNodeLabel() { return nodeLabel; }
    public void setNodeLabel(String nodeLabel) { this.nodeLabel = nodeLabel; }

    public int getExecutionOrder() { return executionOrder; }
    public void setExecutionOrder(int executionOrder) { this.executionOrder = executionOrder; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getInputsSummaryJson() { return inputsSummaryJson; }
    public void setInputsSummaryJson(String inputsSummaryJson) { this.inputsSummaryJson = inputsSummaryJson; }

    public String getOutputsSummaryJson() { return outputsSummaryJson; }
    public void setOutputsSummaryJson(String outputsSummaryJson) { this.outputsSummaryJson = outputsSummaryJson; }

    public String getFormulaDescription() { return formulaDescription; }
    public void setFormulaDescription(String formulaDescription) { this.formulaDescription = formulaDescription; }

    public String getEvidenceJson() { return evidenceJson; }
    public void setEvidenceJson(String evidenceJson) { this.evidenceJson = evidenceJson; }

    public String getWarningsJson() { return warningsJson; }
    public void setWarningsJson(String warningsJson) { this.warningsJson = warningsJson; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public long getDurationMs() { return durationMs; }
    public void setDurationMs(long durationMs) { this.durationMs = durationMs; }
}
