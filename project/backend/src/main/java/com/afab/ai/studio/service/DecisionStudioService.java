package com.afab.ai.studio.service;

import com.afab.ai.domain.AiScenario;
import com.afab.ai.domain.AiScenarioRepository;
import com.afab.ai.dto.AiDecisionLabDTOs.DecisionLabSimulationRequest;
import com.afab.ai.studio.domain.*;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import static com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.business.Business;
import com.afab.business.BusinessAccessGuard;
import com.afab.business.CurrentBusinessService;
import com.afab.common.exception.ConflictException;
import com.afab.common.exception.ResourceNotFoundException;
import com.afab.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
public class DecisionStudioService {

    private final CurrentBusinessService currentBusinessService;
    private final AiDecisionStudioRepository studioRepository;
    private final AiDecisionStudioVersionRepository versionRepository;
    private final AiDecisionStudioRunRepository runRepository;
    private final AiScenarioRepository legacyScenarioRepository;
    private final DecisionStudioRegistry registry;
    private final FinancialGraphValidator validator;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    public DecisionStudioService(
            CurrentBusinessService currentBusinessService,
            AiDecisionStudioRepository studioRepository,
            AiDecisionStudioVersionRepository versionRepository,
            AiDecisionStudioRunRepository runRepository,
            AiScenarioRepository legacyScenarioRepository,
            DecisionStudioRegistry registry,
            FinancialGraphValidator validator
    ) {
        this.currentBusinessService = currentBusinessService;
        this.studioRepository = studioRepository;
        this.versionRepository = versionRepository;
        this.runRepository = runRepository;
        this.legacyScenarioRepository = legacyScenarioRepository;
        this.registry = registry;
        this.validator = validator;
    }

    @Transactional(readOnly = true)
    public List<StudioSummaryDTO> listStudios(String userEmail, boolean archived) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        List<AiDecisionStudio> studios = archived
                ? studioRepository.findAllByBusinessIdAndArchivedTrueOrderByUpdatedAtDesc(business.getId())
                : studioRepository.findAllByBusinessIdAndArchivedFalseOrderByPinnedDescUpdatedAtDesc(business.getId());

        return studios.stream().map(s -> toSummary(s, latestRun(s))).toList();
    }

    @Transactional
    public StudioDetailDTO createStudio(String userEmail, CreateStudioRequest req) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);

        String bizCurrency = normalizeCurrency(business.getCurrency(), "USD");
        String src = req != null && req.sourceType() != null ? req.sourceType().trim().toUpperCase(Locale.ROOT) : "BLANK";

        StudioGraphDocument doc;
        String requestedTemplateKey = req != null ? req.templateKey() : null;
        String templateKey = requestedTemplateKey;

        if ("TEMPLATE".equals(src)) {
            StudioTemplateDescriptor tpl = registry.findTemplate(requestedTemplateKey)
                    .orElseThrow(() -> new IllegalArgumentException("Unknown template key: " + requestedTemplateKey));
            doc = withCurrencyAndName(tpl.graph(), bizCurrency, req.name() != null && !req.name().isBlank() ? req.name().trim() : tpl.titleEn());
            templateKey = tpl.key();
        } else if ("LEGACY_SCENARIO".equals(src) && req != null && req.legacyScenarioId() != null) {
            AiScenario sc = legacyScenarioRepository.findByIdAndBusinessId(req.legacyScenarioId(), business.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Scenario not found"));
            DecisionLabSimulationRequest parsed = parseLegacyAssumptions(sc);
            doc = registry.convertLegacyScenario(sc, parsed);
            if (req.name() != null && !req.name().isBlank()) {
                doc = withCurrencyAndName(doc, bizCurrency, req.name().trim());
            }
        } else if (req != null && req.graph() != null) {
            String targetName = req.name() != null && !req.name().isBlank() ? req.name().trim()
                    : (req.graph().name() != null ? req.graph().name() : "Financial Decision Model");
            doc = withCurrencyAndName(req.graph(), bizCurrency, targetName);
        } else {
            String targetName = req != null && req.name() != null && !req.name().isBlank()
                    ? req.name().trim()
                    : "Untitled Decision Studio";
            doc = createStarterBlankDoc(targetName, bizCurrency);
        }

        String json = serializeAndCheckSize(doc);
        AiDecisionStudio studio = new AiDecisionStudio();
        studio.setBusiness(business);
        studio.setCreatedBy(user);
        studio.setName(doc.name());
        studio.setDescription(req != null ? req.description() : null);
        studio.setBaseCurrency(bizCurrency);
        studio.setSourceType(src);
        studio.setTemplateKey(templateKey);
        studio.setDraftVersion(1);
        studio.setDraftGraphJson(json);

        AiDecisionStudio saved = studioRepository.save(studio);
        doc = withStudioId(doc, saved.getId());
        saved.setDraftGraphJson(serializeAndCheckSize(doc));
        saved = studioRepository.save(saved);

        AiDecisionStudioVersion v1 = createVersionEntity(saved, business, user, 1, doc, "Initial studio version");
        saved.setActiveVersionId(v1.getId());
        saved = studioRepository.save(saved);

        return toDetail(saved, doc, null);
    }

    @Transactional(readOnly = true)
    public StudioDetailDTO getStudio(String userEmail, UUID studioId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = loadOwnedStudio(studioId, business.getId());
        StudioGraphDocument doc = deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());
        AiDecisionStudioRun latest = latestRun(studio);
        return toDetail(studio, doc, latest);
    }

    @Transactional
    public StudioSummaryDTO updateStudioMeta(String userEmail, UUID studioId, UpdateStudioMetaRequest req) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = loadOwnedStudio(studioId, business.getId());
        if (req.name() != null && !req.name().isBlank()) studio.setName(req.name().trim());
        if (req.description() != null) studio.setDescription(req.description().trim());
        if (req.pinned() != null) studio.setPinned(req.pinned());
        if (req.archived() != null) studio.setArchived(req.archived());
        AiDecisionStudio saved = studioRepository.save(studio);
        return toSummary(saved, latestRun(saved));
    }

    @Transactional
    public StudioDetailDTO saveDraft(String userEmail, UUID studioId, SaveDraftRequest req) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = loadOwnedStudio(studioId, business.getId());

        if (req.expectedDraftVersion() != null && !req.expectedDraftVersion().equals(studio.getDraftVersion())) {
            throw new ConflictException(
                    "Studio draft was updated by another request (expected version "
                            + req.expectedDraftVersion() + ", current is " + studio.getDraftVersion() + "). Reload before saving."
            );
        }

        StudioGraphDocument doc = req.graph() != null
                ? req.graph()
                : deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());
        String newName = req.name() != null && !req.name().isBlank() ? req.name().trim() : doc.name();
        String normCurr = normalizeCurrency(doc.baseCurrency(), studio.getBaseCurrency());
        doc = withStudioId(withCurrencyAndName(doc, normCurr, newName != null ? newName : studio.getName()), studio.getId());

        String json = serializeAndCheckSize(doc);
        studio.setName(doc.name());
        if (req.description() != null) studio.setDescription(req.description());
        studio.setBaseCurrency(normCurr);
        studio.setDraftGraphJson(json);
        studio.setDraftVersion(studio.getDraftVersion() + 1);

        if (req.createVersionSnapshot()) {
            int nextVer = versionRepository.findTopByStudioIdAndBusinessIdOrderByVersionNumberDesc(studioId, business.getId())
                    .map(v -> v.getVersionNumber() + 1)
                    .orElse(1);
            String msg = req.changeSummary() != null && !req.changeSummary().isBlank()
                    ? req.changeSummary().trim()
                    : "Saved draft v" + nextVer;
            AiDecisionStudioVersion ver = createVersionEntity(studio, business, user, nextVer, doc, msg);
            studio.setActiveVersionId(ver.getId());
        }

        AiDecisionStudio saved = studioRepository.save(studio);
        return toDetail(saved, doc, latestRun(saved));
    }

    @Transactional(readOnly = true)
    public List<StudioVersionDTO> listVersions(String userEmail, UUID studioId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        loadOwnedStudio(studioId, business.getId());
        return versionRepository.findAllByStudioIdAndBusinessIdOrderByVersionNumberDesc(studioId, business.getId())
                .stream()
                .map(v -> new StudioVersionDTO(
                        v.getId(),
                        studioId,
                        v.getVersionNumber(),
                        v.getSchemaVersion(),
                        v.getChangeSummary(),
                        v.getCreatedBy().getEmail(),
                        deserializeGraph(v.getGraphJson(), "", "USD"),
                        v.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public StudioDetailDTO restoreVersion(String userEmail, UUID studioId, UUID versionId) {
        User user = currentBusinessService.getCurrentUser(userEmail);
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = loadOwnedStudio(studioId, business.getId());
        AiDecisionStudioVersion target = versionRepository.findByIdAndStudioIdAndBusinessId(versionId, studioId, business.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Studio version not found"));

        StudioGraphDocument doc = deserializeGraph(target.getGraphJson(), studio.getName(), studio.getBaseCurrency());
        doc = withStudioId(doc, studio.getId());
        String json = serializeAndCheckSize(doc);

        int nextVer = versionRepository.findTopByStudioIdAndBusinessIdOrderByVersionNumberDesc(studioId, business.getId())
                .map(v -> v.getVersionNumber() + 1)
                .orElse(1);
        AiDecisionStudioVersion restoredVer = createVersionEntity(
                studio, business, user, nextVer, doc, "Restored from v" + target.getVersionNumber()
        );

        studio.setDraftGraphJson(json);
        studio.setDraftVersion(studio.getDraftVersion() + 1);
        studio.setActiveVersionId(restoredVer.getId());
        AiDecisionStudio saved = studioRepository.save(studio);
        return toDetail(saved, doc, latestRun(saved));
    }

    @Transactional
    public StudioDetailDTO duplicateStudio(String userEmail, UUID studioId, String customName) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio source = loadOwnedStudio(studioId, business.getId());
        StudioGraphDocument sourceDoc = deserializeGraph(source.getDraftGraphJson(), source.getName(), source.getBaseCurrency());
        String copyName = customName != null && !customName.isBlank() ? customName.trim() : source.getName() + " (Copy)";
        return createStudio(userEmail, new CreateStudioRequest(
                copyName, source.getDescription(), "CLONE", source.getTemplateKey(), null, sourceDoc
        ));
    }

    @Transactional
    public void deleteStudio(String userEmail, UUID studioId) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        BusinessAccessGuard.assertEditable(business);
        AiDecisionStudio studio = loadOwnedStudio(studioId, business.getId());
        studioRepository.delete(studio);
    }

    public AiDecisionStudio loadOwnedStudio(UUID studioId, UUID businessId) {
        return studioRepository.findByIdAndBusinessId(studioId, businessId)
                .orElseThrow(() -> new ResourceNotFoundException("Decision studio not found"));
    }

    public StudioGraphDocument deserializeGraph(String json, String fallbackName, String fallbackCurrency) {
        try {
            return objectMapper.readValue(json, StudioGraphDocument.class);
        } catch (Exception e) {
            return createStarterBlankDoc(fallbackName, fallbackCurrency);
        }
    }

    public String serializeAndCheckSize(StudioGraphDocument doc) {
        try {
            String json = objectMapper.writeValueAsString(doc);
            if (json.getBytes(StandardCharsets.UTF_8).length > MAX_GRAPH_JSON_BYTES) {
                throw new IllegalArgumentException("Graph payload exceeds maximum size of 512 KB.");
            }
            return json;
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize studio graph document", e);
        }
    }

    private AiDecisionStudioVersion createVersionEntity(
            AiDecisionStudio studio, Business business, User user, int verNum, StudioGraphDocument doc, String summary
    ) {
        AiDecisionStudioVersion v = new AiDecisionStudioVersion();
        v.setStudio(studio);
        v.setBusiness(business);
        v.setVersionNumber(verNum);
        v.setSchemaVersion(doc.schemaVersion() != null ? doc.schemaVersion() : CURRENT_SCHEMA_VERSION);
        v.setGraphJson(serializeAndCheckSize(doc));
        v.setChangeSummary(summary);
        v.setCreatedBy(user);
        return versionRepository.save(v);
    }

    private StudioDetailDTO toDetail(AiDecisionStudio studio, StudioGraphDocument doc, AiDecisionStudioRun latest) {
        GraphValidationReport validation = validator.validate(doc, studio.getBaseCurrency());
        StudioRunDTO runDto = latest != null ? toRunSummaryDto(latest) : null;
        return new StudioDetailDTO(
                studio.getId(),
                studio.getName(),
                studio.getDescription(),
                studio.getBaseCurrency(),
                studio.getSourceType(),
                studio.getTemplateKey(),
                studio.getDraftVersion(),
                studio.getActiveVersionId(),
                studio.isPinned(),
                studio.isArchived(),
                doc,
                validation,
                runDto,
                studio.getCreatedAt(),
                studio.getUpdatedAt()
        );
    }

    private StudioSummaryDTO toSummary(AiDecisionStudio s, AiDecisionStudioRun latest) {
        StudioGraphDocument doc = deserializeGraph(s.getDraftGraphJson(), s.getName(), s.getBaseCurrency());
        return new StudioSummaryDTO(
                s.getId(),
                s.getName(),
                s.getDescription(),
                s.getBaseCurrency(),
                s.getSourceType(),
                s.getTemplateKey(),
                doc.nodes() != null ? doc.nodes().size() : 0,
                doc.edges() != null ? doc.edges().size() : 0,
                s.getDraftVersion(),
                s.getActiveVersionId(),
                latest != null ? latest.getVerdict() : null,
                latest != null ? latest.getEndingScenario() : null,
                latest != null ? latest.getCreatedAt() : null,
                s.isPinned(),
                s.isArchived(),
                s.getCreatedAt(),
                s.getUpdatedAt()
        );
    }

    private StudioRunDTO toRunSummaryDto(AiDecisionStudioRun r) {
        StudioRunResultPayloadDTO payload = null;
        SnapshotMetadataDTO snap = null;
        try {
            if (r.getResultSummaryJson() != null && !r.getResultSummaryJson().isBlank() && !"{}".equals(r.getResultSummaryJson())) {
                payload = objectMapper.readValue(r.getResultSummaryJson(), StudioRunResultPayloadDTO.class);
            }
            if (r.getSnapshotMetadataJson() != null && !r.getSnapshotMetadataJson().isBlank() && !"{}".equals(r.getSnapshotMetadataJson())) {
                snap = objectMapper.readValue(r.getSnapshotMetadataJson(), SnapshotMetadataDTO.class);
            }
        } catch (Exception ignored) {}
        return new StudioRunDTO(
                r.getId(), r.getStudio().getId(), r.getVersionId(), r.getVariantId(), r.getVariantName(),
                r.getStatus(), r.getBaseCurrency(), r.getHorizonMonths(), r.getMonteCarloSeed(),
                r.getMonteCarloPaths(), snap, payload, List.of(), r.getErrorMessage(),
                r.getDurationMs(), r.getStartedAt(), r.getCompletedAt(), r.getCreatedAt()
        );
    }

    private AiDecisionStudioRun latestRun(AiDecisionStudio studio) {
        List<AiDecisionStudioRun> runs = runRepository.findAllByStudioIdAndBusinessIdOrderByCreatedAtDesc(
                studio.getId(), studio.getBusiness().getId()
        );
        return runs.isEmpty() ? null : runs.get(0);
    }

    private StudioGraphDocument createStarterBlankDoc(String name, String currency) {
        StudioNode base = new StudioNode(
                "node-baseline", "afab.data.baseline", 1, "Business Baseline",
                new NodePosition(80, 140),
                new LinkedHashMap<>(Map.of("lookbackMonths", 3, "startingCashOverride", 0)),
                false, null, new NodeUiMeta(false, "finance-source", "")
        );
        return new StudioGraphDocument(
                CURRENT_SCHEMA_VERSION, null, name != null && !name.isBlank() ? name : "Blank Financial Canvas",
                currency, new TimeHorizonSpec("MONTH", 12),
                List.of(base), List.of(), List.of(), List.of(),
                List.of(new StudioVariant("var-base", "Base Case", "BASE", "Default model assumptions", Map.of())),
                new GraphMetadata("blank", null, "", null)
        );
    }

    private StudioGraphDocument withCurrencyAndName(StudioGraphDocument doc, String curr, String name) {
        return new StudioGraphDocument(
                doc.schemaVersion() != null ? doc.schemaVersion() : CURRENT_SCHEMA_VERSION,
                doc.studioId(), name, curr,
                doc.timeHorizon() != null ? doc.timeHorizon() : new TimeHorizonSpec("MONTH", 12),
                doc.nodes() != null ? doc.nodes() : List.of(),
                doc.edges() != null ? doc.edges() : List.of(),
                doc.groups() != null ? doc.groups() : List.of(),
                doc.annotations() != null ? doc.annotations() : List.of(),
                doc.variants() != null && !doc.variants().isEmpty() ? doc.variants()
                        : List.of(new StudioVariant("var-base", "Base Case", "BASE", "", Map.of())),
                doc.metadata() != null ? doc.metadata() : new GraphMetadata("blank", null, "", null)
        );
    }

    private StudioGraphDocument withStudioId(StudioGraphDocument doc, UUID id) {
        return new StudioGraphDocument(
                doc.schemaVersion(), id.toString(), doc.name(), doc.baseCurrency(), doc.timeHorizon(),
                doc.nodes(), doc.edges(), doc.groups(), doc.annotations(), doc.variants(), doc.metadata()
        );
    }

    private DecisionLabSimulationRequest parseLegacyAssumptions(AiScenario sc) {
        try {
            return objectMapper.readValue(sc.getAssumptionsJson(), DecisionLabSimulationRequest.class);
        } catch (Exception e) {
            return new DecisionLabSimulationRequest(
                    sc.getName(), sc.getPresetType(), sc.getHorizonMonths(),
                    null, BigDecimal.ZERO, BigDecimal.ZERO, 1, BigDecimal.ZERO, 1,
                    BigDecimal.ZERO, 0, BigDecimal.ZERO, BigDecimal.ZERO,
                    null, null, 0, null, null, BigDecimal.ZERO, false
            );
        }
    }

    private String normalizeCurrency(String raw, String fallback) {
        return raw != null && !raw.isBlank() ? raw.trim().toUpperCase(Locale.ROOT) : fallback;
    }
}
