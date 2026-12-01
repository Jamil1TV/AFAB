package com.afab.ai.studio.controller;

import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.service.DecisionStudioAiAssistantService;
import com.afab.ai.studio.service.DecisionStudioExportService;
import com.afab.ai.studio.service.DecisionStudioExportService.ExportedFile;
import com.afab.ai.studio.service.DecisionStudioGoalSeekService;
import com.afab.ai.studio.service.DecisionStudioRunService;
import com.afab.ai.studio.service.DecisionStudioService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/ai/studios")
public class DecisionStudioController {

    private final DecisionStudioRegistry registry;
    private final DecisionStudioService studioService;
    private final DecisionStudioRunService runService;
    private final DecisionStudioExportService exportService;
    private final DecisionStudioAiAssistantService aiAssistantService;
    private final DecisionStudioGoalSeekService goalSeekService;

    public DecisionStudioController(
            DecisionStudioRegistry registry,
            DecisionStudioService studioService,
            DecisionStudioRunService runService,
            DecisionStudioExportService exportService,
            @Autowired(required = false) DecisionStudioAiAssistantService aiAssistantService,
            @Autowired(required = false) DecisionStudioGoalSeekService goalSeekService
    ) {
        this.registry = registry;
        this.studioService = studioService;
        this.runService = runService;
        this.exportService = exportService;
        this.aiAssistantService = aiAssistantService;
        this.goalSeekService = goalSeekService;
    }

    @GetMapping("/catalog")
    public ResponseEntity<NodeCatalogResponse> getCatalog() {
        return ResponseEntity.ok(registry.buildCatalog());
    }

    @GetMapping
    public ResponseEntity<List<StudioSummaryDTO>> listStudios(
            Authentication authentication,
            @RequestParam(defaultValue = "false") boolean archived
    ) {
        return ResponseEntity.ok(studioService.listStudios(authentication.getName(), archived));
    }

    @PostMapping
    public ResponseEntity<StudioDetailDTO> createStudio(
            Authentication authentication,
            @RequestBody(required = false) CreateStudioRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(studioService.createStudio(authentication.getName(), request));
    }

    @GetMapping("/{studioId}")
    public ResponseEntity<StudioDetailDTO> getStudio(
            Authentication authentication,
            @PathVariable UUID studioId
    ) {
        return ResponseEntity.ok(studioService.getStudio(authentication.getName(), studioId));
    }

    @PatchMapping("/{studioId}")
    public ResponseEntity<StudioSummaryDTO> updateStudioMeta(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody UpdateStudioMetaRequest request
    ) {
        return ResponseEntity.ok(studioService.updateStudioMeta(authentication.getName(), studioId, request));
    }

    @DeleteMapping("/{studioId}")
    public ResponseEntity<Void> deleteStudio(
            Authentication authentication,
            @PathVariable UUID studioId
    ) {
        studioService.deleteStudio(authentication.getName(), studioId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{studioId}/draft")
    public ResponseEntity<StudioDetailDTO> saveDraft(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody SaveDraftRequest request
    ) {
        return ResponseEntity.ok(studioService.saveDraft(authentication.getName(), studioId, request));
    }

    @PostMapping("/{studioId}/validate")
    public ResponseEntity<GraphValidationReport> validateGraph(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) StudioGraphDocument graphOverride
    ) {
        return ResponseEntity.ok(runService.validateGraph(authentication.getName(), studioId, graphOverride));
    }

    @GetMapping("/{studioId}/runs")
    public ResponseEntity<List<StudioRunDTO>> listRuns(
            Authentication authentication,
            @PathVariable UUID studioId
    ) {
        return ResponseEntity.ok(runService.listRuns(authentication.getName(), studioId));
    }

    @PostMapping("/{studioId}/runs")
    public ResponseEntity<StudioRunDTO> runStudio(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) RunStudioRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(runService.startRun(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @GetMapping("/{studioId}/runs/{runId}")
    public ResponseEntity<StudioRunDTO> getRun(
            Authentication authentication,
            @PathVariable UUID studioId,
            @PathVariable UUID runId
    ) {
        return ResponseEntity.ok(runService.getRun(authentication.getName(), studioId, runId));
    }

    @GetMapping("/{studioId}/runs/{runId}/trace")
    public ResponseEntity<List<StudioNodeTraceDTO>> getRunTrace(
            Authentication authentication,
            @PathVariable UUID studioId,
            @PathVariable UUID runId
    ) {
        return ResponseEntity.ok(runService.getRunTrace(authentication.getName(), studioId, runId));
    }

    @PostMapping("/{studioId}/runs/{runId}/cancel")
    public ResponseEntity<StudioRunDTO> cancelRun(
            Authentication authentication,
            @PathVariable UUID studioId,
            @PathVariable UUID runId
    ) {
        return ResponseEntity.ok(runService.cancelRun(authentication.getName(), studioId, runId));
    }

    @GetMapping("/{studioId}/versions")
    public ResponseEntity<List<StudioVersionDTO>> listVersions(
            Authentication authentication,
            @PathVariable UUID studioId
    ) {
        return ResponseEntity.ok(studioService.listVersions(authentication.getName(), studioId));
    }

    @PostMapping("/{studioId}/restore/{versionId}")
    public ResponseEntity<StudioDetailDTO> restoreVersion(
            Authentication authentication,
            @PathVariable UUID studioId,
            @PathVariable UUID versionId
    ) {
        return ResponseEntity.ok(studioService.restoreVersion(authentication.getName(), studioId, versionId));
    }

    @PostMapping("/{studioId}/duplicate")
    public ResponseEntity<StudioDetailDTO> duplicateStudio(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestParam(required = false) String name
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(studioService.duplicateStudio(authentication.getName(), studioId, name));
    }

    @PostMapping("/{studioId}/compare")
    public ResponseEntity<StudioCompareResponseDTO> compareRuns(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody CompareStudioRunsRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(runService.compareRuns(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @PostMapping("/{studioId}/export")
    public ResponseEntity<byte[]> exportStudio(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) ExportStudioRequest request
    ) {
        ExportedFile file = exportService.exportRun(authentication.getName(), studioId, request);
        MediaType mt = MediaType.parseMediaType(file.contentType());
        return ResponseEntity.ok()
                .contentType(mt)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file.filename() + "\"")
                .body(file.bytes());
    }

    @PostMapping("/{studioId}/shares")
    public ResponseEntity<StudioShareDTO> createShare(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody CreateShareRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(runService.createShare(authentication.getName(), studioId, request));
    }

    @DeleteMapping("/{studioId}/shares/{shareId}")
    public ResponseEntity<Void> revokeShare(
            Authentication authentication,
            @PathVariable UUID studioId,
            @PathVariable UUID shareId
    ) {
        runService.revokeShare(authentication.getName(), studioId, shareId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/shares/{token}")
    public ResponseEntity<StudioShareSnapshotViewDTO> getShareSnapshot(
            Authentication authentication,
            @PathVariable String token
    ) {
        return ResponseEntity.ok(runService.getShareSnapshot(authentication.getName(), token));
    }

    // ── Studio AI Assistant Endpoints ─────────────────────────────────────────

    @PostMapping("/{studioId}/ai/compose")
    public ResponseEntity<StudioAiProposalDTO> aiCompose(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody StudioAiComposeRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(requireAiAssistant().composeGraph(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @PostMapping("/{studioId}/ai/explain")
    public ResponseEntity<StudioAiProposalDTO> aiExplain(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody StudioAiExplainRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(requireAiAssistant().explainNodeOrRun(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @PostMapping("/{studioId}/ai/suggest")
    public ResponseEntity<StudioAiProposalDTO> aiSuggest(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) StudioAiSuggestRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(requireAiAssistant().diagnoseAndSuggest(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @PostMapping("/{studioId}/ai/apply-proposal")
    public ResponseEntity<StudioDetailDTO> applyProposal(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody ApplyAiProposalRequest request
    ) {
        return ResponseEntity.ok(requireAiAssistant().applyApprovedProposal(
                authentication.getName(), studioId, request
        ));
    }

    @PostMapping("/{studioId}/ai/document")
    public ResponseEntity<StudioAiProposalDTO> aiDocument(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) StudioAiDocumentRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(requireAiAssistant().documentRun(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    @PostMapping("/{studioId}/ai/map-import")
    public ResponseEntity<ImportPreviewMappingDTO> mapImport(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody MapImportRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        return ResponseEntity.ok(requireAiAssistant().previewAndMapImport(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    private DecisionStudioAiAssistantService requireAiAssistant() {
        if (aiAssistantService == null) {
            throw new IllegalStateException("AI Assistant service is not configured.");
        }
        return aiAssistantService;
    }

    @PostMapping("/{studioId}/goal-seek")
    public ResponseEntity<GoalSeekResponseDTO> goalSeek(
            Authentication authentication,
            @PathVariable UUID studioId,
            @RequestBody(required = false) GoalSeekRequest request,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage
    ) {
        if (goalSeekService == null) {
            throw new IllegalStateException("Goal-Seek solver service is not configured.");
        }
        return ResponseEntity.ok(goalSeekService.solve(
                authentication.getName(), studioId, request, resolveLang(lang, acceptLanguage)
        ));
    }

    private String resolveLang(String lang, String acceptLanguage) {
        if (lang != null && !lang.isBlank()) return lang;
        return acceptLanguage;
    }
}
