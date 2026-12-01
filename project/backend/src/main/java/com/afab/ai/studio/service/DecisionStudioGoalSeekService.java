package com.afab.ai.studio.service;

import com.afab.ai.studio.domain.AiDecisionStudio;
import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.engine.DecisionStudioRegistry;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine;
import com.afab.ai.studio.engine.FinancialGraphExecutionEngine.ExecutedStudioGraph;
import com.afab.ai.studio.engine.FinancialGraphValidator;
import com.afab.ai.studio.engine.StudioSnapshotLoader;
import com.afab.ai.studio.engine.StudioSnapshotLoader.LoadedBusinessSnapshot;
import com.afab.business.Business;
import com.afab.business.CurrentBusinessService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Deterministic Reverse Goal-Seek Solver for AFAB Decision Flow Studio.
 * Uses bounded binary search over live graph execution (never LLM math)
 * to compute exact minimum single-lever and combined parameter patches
 * needed to reach a cash trough, ending cash, or deficit-risk target.
 */
@Service
public class DecisionStudioGoalSeekService {

    private static final int SEARCH_MC_PATHS = 250;
    private static final int VERIFY_MC_PATHS = 1000;
    private static final int BINARY_SEARCH_STEPS = 14;

    private final CurrentBusinessService currentBusinessService;
    private final DecisionStudioService studioService;
    private final DecisionStudioRegistry registry;
    private final FinancialGraphValidator validator;
    private final StudioSnapshotLoader snapshotLoader;
    private final FinancialGraphExecutionEngine executionEngine;

    public DecisionStudioGoalSeekService(
            CurrentBusinessService currentBusinessService,
            DecisionStudioService studioService,
            DecisionStudioRegistry registry,
            FinancialGraphValidator validator,
            StudioSnapshotLoader snapshotLoader,
            FinancialGraphExecutionEngine executionEngine
    ) {
        this.currentBusinessService = currentBusinessService;
        this.studioService = studioService;
        this.registry = registry;
        this.validator = validator;
        this.snapshotLoader = snapshotLoader;
        this.executionEngine = executionEngine;
    }

    @Transactional(readOnly = true)
    public GoalSeekResponseDTO solve(String userEmail, UUID studioId, GoalSeekRequest req, String lang) {
        Business business = currentBusinessService.getCurrentBusiness(userEmail);
        AiDecisionStudio studio = studioService.loadOwnedStudio(studioId, business.getId());

        StudioGraphDocument doc = req != null && req.graphOverride() != null
                ? req.graphOverride()
                : studioService.deserializeGraph(studio.getDraftGraphJson(), studio.getName(), studio.getBaseCurrency());

        String baseCurr = doc.baseCurrency() != null && !doc.baseCurrency().isBlank()
                ? doc.baseCurrency().toUpperCase(Locale.ROOT)
                : studio.getBaseCurrency();
        int horizon = doc.timeHorizon() != null && doc.timeHorizon().count() != null
                ? Math.max(1, Math.min(24, doc.timeHorizon().count())) : 12;

        GraphValidationReport validation = validator.validate(doc, baseCurr);
        if (!validation.valid()) {
            boolean isAr = lang != null && lang.toLowerCase(Locale.ROOT).startsWith("ar");
            String firstErr = validation.issues().stream()
                    .filter(i -> "ERROR".equals(i.severity()))
                    .map(i -> isAr ? i.messageAr() : i.messageEn())
                    .findFirst().orElse("Graph validation failed.");
            throw new IllegalArgumentException(isAr
                    ? "يحتوي النموذج على أخطاء ربط يجب إصلاحها قبل البحث العكسي: " + firstErr
                    : "Graph has structural errors before goal-seek can run: " + firstErr);
        }

        StudioVariant variant = resolveVariant(doc, req != null ? req.variantId() : null);
        LoadedBusinessSnapshot snap = snapshotLoader.loadReadOnlySnapshot(
                business, horizon, baseCurr, extractAttachmentIds(doc)
        );
        return solveWithSnapshot(studioId, doc, validation, snap, variant, req, lang);
    }

    public GoalSeekResponseDTO solveWithSnapshot(
            UUID studioId,
            StudioGraphDocument doc,
            GraphValidationReport validation,
            LoadedBusinessSnapshot snap,
            StudioVariant variant,
            GoalSeekRequest req,
            String lang
    ) {
        long startNs = System.nanoTime();
        boolean isAr = lang != null && lang.toLowerCase(Locale.ROOT).startsWith("ar");
        String objective = normalizeObjective(req != null ? req.objective() : null);
        BigDecimal target = normalizeTarget(objective, req != null ? req.targetValue() : null);
        long seed = req != null && req.seed() != null && req.seed() > 0 ? req.seed() : 42L;
        int horizon = doc.timeHorizon() != null && doc.timeHorizon().count() != null
                ? Math.max(1, Math.min(24, doc.timeHorizon().count())) : 12;

        // Baseline run at full 1,000-path precision
        StudioRunResultPayloadDTO baseResult = runGraph(doc, validation, snap, variant, seed, VERIFY_MC_PATHS, isAr);
        BigDecimal currentMetric = extractMetric(objective, baseResult);
        boolean alreadyMet = isTargetMet(objective, currentMetric, target);

        List<GoalSeekSolutionDTO> rankedSolutions = new ArrayList<>();
        List<LeverOutcome> beneficialLevers = new ArrayList<>();

        if (!alreadyMet) {
            double estimatedGap = computeCashGap(objective, baseResult, target);
            List<LeverSpec> levers = extractCandidateLevers(doc, variant, horizon, estimatedGap, req != null ? req.allowedNodeTypes() : null);

            List<GoalSeekSolutionDTO> candidateSolutions = new ArrayList<>();
            for (LeverSpec lever : levers) {
                LeverOutcome outcome = solveSingleLever(doc, snap, variant, validation, objective, target, currentMetric, lever, seed, isAr);
                if (outcome != null && outcome.improvesMetric) {
                    beneficialLevers.add(outcome);
                    candidateSolutions.add(outcome.toDto(candidateSolutions.size() + 1, isAr));
                }
            }

            // Rank: met targets first (by minimal relative disruption), then unmet best outcomes
            candidateSolutions.sort((a, b) -> {
                if (a.targetMet() != b.targetMet()) return a.targetMet() ? -1 : 1;
                if (a.targetMet() && b.targetMet()) {
                    return Double.compare(relativeMove(a), relativeMove(b));
                }
                return compareMetricToGoal(objective, b.achievedMetricValue(), a.achievedMetricValue());
            });

            for (int i = 0; i < Math.min(6, candidateSolutions.size()); i++) {
                GoalSeekSolutionDTO s = candidateSolutions.get(i);
                rankedSolutions.add(new GoalSeekSolutionDTO(
                        s.id(), i + 1, s.nodeId(), s.nodeType(), s.nodeLabel(),
                        s.parameterKey(), s.parameterLabelEn(), s.parameterLabelAr(),
                        s.beforeValue(), s.afterValue(), s.leverSummaryEn(), s.leverSummaryAr(),
                        s.targetMet(), s.achievedMetricValue(), s.endingScenario(),
                        s.lowestCashPoint(), s.deficitProbabilityPct(), s.verdict(), s.patch()
                ));
            }
        }

        // Compute balanced combined minimal plan when target is not yet met
        CombinedPlan combined = alreadyMet
                ? new CombinedPlan(List.of(), true, currentMetric, baseResult.endingScenario(), baseResult.lowestCashPoint(), baseResult.deficitProbabilityPct())
                : solveCombinedMinimumPlan(doc, snap, variant, objective, target, beneficialLevers, seed, isAr);

        long durMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        String summaryEn = buildSummaryEn(objective, target, snap.baseCurrency(), alreadyMet, rankedSolutions, combined);
        String summaryAr = buildSummaryAr(objective, target, snap.baseCurrency(), alreadyMet, rankedSolutions, combined);

        return new GoalSeekResponseDTO(
                studioId,
                objective,
                target,
                snap.baseCurrency(),
                baseResult.verdict(),
                currentMetric,
                baseResult.endingScenario(),
                baseResult.lowestCashPoint(),
                baseResult.deficitProbabilityPct(),
                alreadyMet,
                rankedSolutions,
                combined.patches(),
                combined.targetMet(),
                combined.achievedMetric(),
                combined.endingScenario(),
                combined.lowestCashPoint(),
                combined.deficitProbabilityPct(),
                summaryEn,
                summaryAr,
                durMs
        );
    }

    private LeverOutcome solveSingleLever(
            StudioGraphDocument doc,
            LoadedBusinessSnapshot snap,
            StudioVariant variant,
            GraphValidationReport validation,
            String objective,
            BigDecimal target,
            BigDecimal currentMetric,
            LeverSpec lever,
            long seed,
            boolean isAr
    ) {
        Object bestParam = formatValue(lever, lever.bestBound);
        StudioRunResultPayloadDTO bestEval = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, bestParam)), seed, SEARCH_MC_PATHS, isAr);
        BigDecimal bestMetric = extractMetric(objective, bestEval);
        if (!isStrictlyBetter(objective, bestMetric, currentMetric)) {
            return null;
        }

        Object chosenParam = bestParam;
        StudioRunResultPayloadDTO verifiedEval;
        boolean metAtBound = isTargetMet(objective, bestMetric, target);

        if (metAtBound) {
            if (lever.isInteger) {
                chosenParam = binarySearchInteger(doc, snap, variant, objective, target, lever, seed, isAr);
            } else {
                chosenParam = binarySearchContinuous(doc, snap, variant, objective, target, lever, seed, isAr);
            }
            verifiedEval = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, chosenParam)), seed, VERIFY_MC_PATHS, isAr);
            BigDecimal verifiedMetric = extractMetric(objective, verifiedEval);
            if (!isTargetMet(objective, verifiedMetric, target)) {
                chosenParam = nudgeStepTowardBound(lever, chosenParam);
                verifiedEval = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, chosenParam)), seed, VERIFY_MC_PATHS, isAr);
            }
        } else {
            verifiedEval = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, chosenParam)), seed, VERIFY_MC_PATHS, isAr);
        }

        BigDecimal achieved = extractMetric(objective, verifiedEval);
        boolean met = isTargetMet(objective, achieved, target);
        return new LeverOutcome(lever, chosenParam, met, achieved, verifiedEval, true);
    }

    private Object binarySearchInteger(
            StudioGraphDocument doc, LoadedBusinessSnapshot snap, StudioVariant variant,
            String objective, BigDecimal target, LeverSpec lever, long seed, boolean isAr
    ) {
        int cur = (int) Math.round(lever.currentValue);
        int bnd = (int) Math.round(lever.bestBound);
        int dist = Math.abs(bnd - cur);
        int lo = 1;
        int hi = dist;
        int bestStep = dist;
        int dir = bnd > cur ? 1 : -1;

        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            int cand = cur + dir * mid;
            StudioRunResultPayloadDTO res = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, cand)), seed, SEARCH_MC_PATHS, isAr);
            if (isTargetMet(objective, extractMetric(objective, res), target)) {
                bestStep = mid;
                hi = mid - 1;
            } else {
                lo = mid + 1;
            }
        }
        return cur + dir * bestStep;
    }

    private Object binarySearchContinuous(
            StudioGraphDocument doc, LoadedBusinessSnapshot snap, StudioVariant variant,
            String objective, BigDecimal target, LeverSpec lever, long seed, boolean isAr
    ) {
        double lo = 0.0;
        double hi = 1.0;
        for (int i = 0; i < BINARY_SEARCH_STEPS; i++) {
            double mid = (lo + hi) * 0.5;
            Object cand = formatValue(lever, lever.interpolate(mid));
            StudioRunResultPayloadDTO res = evaluateOverrides(doc, snap, variant, Map.of(lever.nodeId, Map.of(lever.parameterKey, cand)), seed, SEARCH_MC_PATHS, isAr);
            if (isTargetMet(objective, extractMetric(objective, res), target)) {
                hi = mid;
            } else {
                lo = mid;
            }
        }
        return formatValue(lever, lever.interpolate(hi));
    }

    private CombinedPlan solveCombinedMinimumPlan(
            StudioGraphDocument doc, LoadedBusinessSnapshot snap, StudioVariant variant,
            String objective, BigDecimal target, List<LeverOutcome> beneficialLevers, long seed, boolean isAr
    ) {
        if (beneficialLevers.isEmpty()) {
            StudioRunResultPayloadDTO base = runGraph(doc, validator.validate(doc, snap.baseCurrency()), snap, variant, seed, VERIFY_MC_PATHS, isAr);
            return new CombinedPlan(List.of(), false, extractMetric(objective, base), base.endingScenario(), base.lowestCashPoint(), base.deficitProbabilityPct());
        }

        // First try operational levers alone (prefer adjusting business drivers before injecting extra reserve)
        List<LeverSpec> opLevers = beneficialLevers.stream()
                .map(o -> o.lever)
                .filter(l -> !"afab.assumption.cash_reserve".equals(l.nodeType))
                .toList();
        List<LeverSpec> allLevers = beneficialLevers.stream().map(o -> o.lever).toList();

        List<LeverSpec> chosenGroup = opLevers;
        if (!opLevers.isEmpty()) {
            StudioRunResultPayloadDTO opFull = evaluateOverrides(doc, snap, variant, buildOverridesMap(opLevers, 1.0), seed, SEARCH_MC_PATHS, isAr);
            if (!isTargetMet(objective, extractMetric(objective, opFull), target) && allLevers.size() > opLevers.size()) {
                chosenGroup = allLevers;
            }
        } else {
            chosenGroup = allLevers;
        }

        double lo = 0.0;
        double hi = 1.0;
        for (int i = 0; i < BINARY_SEARCH_STEPS; i++) {
            double mid = (lo + hi) * 0.5;
            StudioRunResultPayloadDTO res = evaluateOverrides(doc, snap, variant, buildOverridesMap(chosenGroup, mid), seed, SEARCH_MC_PATHS, isAr);
            if (isTargetMet(objective, extractMetric(objective, res), target)) {
                hi = mid;
            } else {
                lo = mid;
            }
        }

        Map<String, Map<String, Object>> combinedOverrides = buildOverridesMap(chosenGroup, hi);
        StudioRunResultPayloadDTO verified = evaluateOverrides(doc, snap, variant, combinedOverrides, seed, VERIFY_MC_PATHS, isAr);
        BigDecimal achieved = extractMetric(objective, verified);
        if (!isTargetMet(objective, achieved, target) && hi < 1.0) {
            double nudged = Math.min(1.0, hi + 0.05);
            Map<String, Map<String, Object>> retry = buildOverridesMap(chosenGroup, nudged);
            StudioRunResultPayloadDTO retryRes = evaluateOverrides(doc, snap, variant, retry, seed, VERIFY_MC_PATHS, isAr);
            if (isBetterOrEqual(objective, extractMetric(objective, retryRes), achieved)) {
                combinedOverrides = retry;
                verified = retryRes;
                achieved = extractMetric(objective, verified);
            }
        }

        List<StudioAiPatchOp> patches = new ArrayList<>();
        for (LeverSpec l : chosenGroup) {
            Object nextVal = combinedOverrides.getOrDefault(l.nodeId, Map.of()).get(l.parameterKey);
            if (nextVal != null && !valuesEqual(l.beforeRaw, nextVal)) {
                patches.add(buildPatch(l, nextVal));
            }
        }

        return new CombinedPlan(
                patches,
                isTargetMet(objective, achieved, target),
                achieved,
                verified.endingScenario(),
                verified.lowestCashPoint(),
                verified.deficitProbabilityPct()
        );
    }

    private Map<String, Map<String, Object>> buildOverridesMap(List<LeverSpec> levers, double fraction) {
        Map<String, Map<String, Object>> overrides = new LinkedHashMap<>();
        for (LeverSpec l : levers) {
            Object val = formatValue(l, l.interpolate(fraction));
            overrides.computeIfAbsent(l.nodeId, k -> new LinkedHashMap<>()).put(l.parameterKey, val);
        }
        return overrides;
    }

    private StudioRunResultPayloadDTO evaluateOverrides(
            StudioGraphDocument baseDoc,
            LoadedBusinessSnapshot snap,
            StudioVariant variant,
            Map<String, Map<String, Object>> paramOverrides,
            long seed,
            int mcPaths,
            boolean isAr
    ) {
        List<StudioNode> patchedNodes = new ArrayList<>();
        for (StudioNode n : baseDoc.nodes()) {
            Map<String, Object> ov = paramOverrides.get(n.id());
            if (ov == null || ov.isEmpty()) {
                patchedNodes.add(n);
            } else {
                Map<String, Object> nextParams = n.parameters() != null ? new LinkedHashMap<>(n.parameters()) : new LinkedHashMap<>();
                nextParams.putAll(ov);
                patchedNodes.add(new StudioNode(
                        n.id(), n.type(), n.typeVersion(), n.label(), n.position(),
                        nextParams, n.disabled(), n.groupId(), n.ui()
                ));
            }
        }
        StudioGraphDocument candidateDoc = new StudioGraphDocument(
                baseDoc.schemaVersion(), baseDoc.studioId(), baseDoc.name(), baseDoc.baseCurrency(),
                baseDoc.timeHorizon(), patchedNodes, baseDoc.edges(), baseDoc.groups(),
                baseDoc.annotations(), baseDoc.variants(), baseDoc.metadata()
        );
        GraphValidationReport val = validator.validate(candidateDoc, snap.baseCurrency());
        return runGraph(candidateDoc, val, snap, variant, seed, mcPaths, isAr);
    }

    private StudioRunResultPayloadDTO runGraph(
            StudioGraphDocument doc, GraphValidationReport val, LoadedBusinessSnapshot snap,
            StudioVariant variant, long seed, int mcPaths, boolean isAr
    ) {
        ExecutedStudioGraph exec = executionEngine.execute(doc, val, snap, variant, seed, mcPaths, isAr);
        if (!exec.succeeded() || exec.resultPayload() == null) {
            throw new IllegalStateException(exec.errorMessage() != null ? exec.errorMessage() : "Goal-seek evaluation failed.");
        }
        return exec.resultPayload();
    }

    private List<LeverSpec> extractCandidateLevers(
            StudioGraphDocument doc,
            StudioVariant variant,
            int horizon,
            double estimatedGap,
            List<String> allowedNodeTypes
    ) {
        if (doc.nodes() == null) return List.of();
        Set<String> allowed = allowedNodeTypes != null && !allowedNodeTypes.isEmpty()
                ? new HashSet<>(allowedNodeTypes) : Set.of();

        List<LeverSpec> levers = new ArrayList<>();
        for (StudioNode n : doc.nodes()) {
            if (Boolean.TRUE.equals(n.disabled())) continue;
            if (!allowed.isEmpty() && !allowed.contains(n.type())) continue;
            NodeTypeDescriptor desc = registry.findNode(n.type()).orElse(null);
            if (desc == null) continue;

            Map<String, Object> effective = effectiveParams(n, variant);
            String label = n.label() != null && !n.label().isBlank() ? n.label() : desc.titleEn();

            switch (n.type()) {
                case "afab.assumption.hire_employee" -> {
                    int hc = toInt(effective.get("headcount"), 1);
                    if (hc > 1) {
                        levers.add(lever(n, desc, label, "headcount", hc, hc, 1.0, true, 1.0));
                    }
                    int startM = toInt(effective.get("startMonth"), 1);
                    int maxStart = Math.min(24, Math.max(startM, horizon));
                    if (startM < maxStart) {
                        levers.add(lever(n, desc, label, "startMonth", startM, startM, maxStart, true, 1.0));
                    }
                }
                case "afab.assumption.expense_change" -> {
                    double chg = toDouble(effective.get("changePct"), 0.0);
                    if (chg > -45.0) {
                        levers.add(lever(n, desc, label, "changePct", chg, chg, -45.0, false, 0.5));
                    }
                    double fixed = toDouble(effective.get("fixedMonthlyDelta"), 0.0);
                    if (fixed > 0.0) {
                        levers.add(lever(n, desc, label, "fixedMonthlyDelta", fixed, fixed, 0.0, false, 100.0));
                    }
                }
                case "afab.assumption.revenue_change" -> {
                    double chg = toDouble(effective.get("changePct"), 0.0);
                    double maxTarget = Math.min(200.0, Math.max(30.0, chg + 50.0));
                    if (chg < maxTarget) {
                        levers.add(lever(n, desc, label, "changePct", chg, chg, maxTarget, false, 0.5));
                    }
                }
                case "afab.assumption.customer_event" -> {
                    int delay = toInt(effective.get("delayDays"), 0);
                    if (delay > 0) {
                        levers.add(lever(n, desc, label, "delayDays", delay, delay, 0.0, true, 1.0));
                    }
                }
                case "afab.assumption.cash_reserve" -> {
                    double amt = toDouble(effective.get("amount"), 0.0);
                    double ceiling = Math.min(1_000_000_000.0, amt + Math.max(250_000.0, Math.abs(estimatedGap) * 2.5));
                    if (amt < ceiling) {
                        levers.add(lever(n, desc, label, "amount", amt, amt, ceiling, false, 500.0));
                    }
                }
                case "afab.assumption.marketing_price" -> {
                    double spend = toDouble(effective.get("monthlyCampaignSpend"), 0.0);
                    if (spend > 0.0) {
                        levers.add(lever(n, desc, label, "monthlyCampaignSpend", spend, spend, 0.0, false, 100.0));
                    }
                    double pricePct = toDouble(effective.get("priceChangePct"), 0.0);
                    if (pricePct < 30.0) {
                        levers.add(lever(n, desc, label, "priceChangePct", pricePct, pricePct, 30.0, false, 0.5));
                    }
                }
                default -> {}
            }
        }
        return levers;
    }

    private LeverSpec lever(
            StudioNode node, NodeTypeDescriptor desc, String nodeLabel, String key,
            Object beforeRaw, double currentVal, double bestBound, boolean isInteger, double stepUnit
    ) {
        NodeParameterSpec spec = desc.parameters().stream()
                .filter(p -> p.key().equals(key)).findFirst().orElse(null);
        double clampedBest = bestBound;
        if (spec != null) {
            if (spec.minValue() != null) clampedBest = Math.max(spec.minValue(), clampedBest);
            if (spec.maxValue() != null) clampedBest = Math.min(spec.maxValue(), clampedBest);
        }
        return new LeverSpec(
                node.id(), node.type(), nodeLabel, key,
                spec != null ? spec.labelEn() : key,
                spec != null ? spec.labelAr() : key,
                beforeRaw, currentVal, clampedBest, isInteger, stepUnit
        );
    }

    private Map<String, Object> effectiveParams(StudioNode node, StudioVariant variant) {
        Map<String, Object> merged = node.parameters() != null ? new LinkedHashMap<>(node.parameters()) : new LinkedHashMap<>();
        if (variant != null && variant.nodeParameterOverrides() != null) {
            Map<String, Object> vOv = variant.nodeParameterOverrides().get(node.id());
            if (vOv != null) merged.putAll(vOv);
        }
        return merged;
    }

    private StudioAiPatchOp buildPatch(LeverSpec l, Object afterValue) {
        return new StudioAiPatchOp(
                "UPDATE_PARAM",
                l.nodeId,
                l.nodeType,
                l.parameterKey,
                l.beforeRaw,
                afterValue,
                String.format("Goal-Seek: adjust %s · %s from %s to %s.", l.nodeLabel, l.paramLabelEn, l.beforeRaw, afterValue),
                String.format("البحث العكسي: تعديل %s · %s من %s إلى %s.", l.nodeLabel, l.paramLabelAr, l.beforeRaw, afterValue),
                null,
                null
        );
    }

    private Object formatValue(LeverSpec l, double val) {
        if (l.isInteger) {
            return (int) Math.round(val);
        }
        double rounded = Math.round(val / l.stepUnit) * l.stepUnit;
        double min = Math.min(l.currentValue, l.bestBound);
        double max = Math.max(l.currentValue, l.bestBound);
        rounded = Math.max(min, Math.min(max, rounded));
        return BigDecimal.valueOf(rounded).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private Object nudgeStepTowardBound(LeverSpec l, Object currentCand) {
        if (l.isInteger) {
            int cur = ((Number) currentCand).intValue();
            int dir = l.bestBound > l.currentValue ? 1 : -1;
            int next = cur + dir;
            if ((dir > 0 && next > l.bestBound) || (dir < 0 && next < l.bestBound)) return currentCand;
            return next;
        }
        double cur = ((Number) currentCand).doubleValue();
        double dir = l.bestBound > l.currentValue ? 1.0 : -1.0;
        double next = cur + dir * l.stepUnit;
        if ((dir > 0 && next > l.bestBound) || (dir < 0 && next < l.bestBound)) return l.bestBound;
        return formatValue(l, next);
    }

    private String normalizeObjective(String raw) {
        if (raw == null || raw.isBlank()) return "LOWEST_CASH_MIN";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        return switch (up) {
            case "ENDING_CASH_MIN", "MAX_DEFICIT_PROB_PCT", "LOWEST_CASH_MIN" -> up;
            default -> "LOWEST_CASH_MIN";
        };
    }

    private BigDecimal normalizeTarget(String objective, BigDecimal raw) {
        if (raw != null) return raw.setScale(2, RoundingMode.HALF_UP);
        return switch (objective) {
            case "MAX_DEFICIT_PROB_PCT" -> new BigDecimal("15.00");
            case "ENDING_CASH_MIN" -> new BigDecimal("25000.00");
            default -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        };
    }

    private BigDecimal extractMetric(String objective, StudioRunResultPayloadDTO r) {
        return switch (objective) {
            case "ENDING_CASH_MIN" -> nonNull(r.endingScenario());
            case "MAX_DEFICIT_PROB_PCT" -> nonNull(r.deficitProbabilityPct());
            default -> nonNull(r.lowestCashPoint());
        };
    }

    private boolean isTargetMet(String objective, BigDecimal actual, BigDecimal target) {
        if ("MAX_DEFICIT_PROB_PCT".equals(objective)) {
            return actual.compareTo(target) <= 0;
        }
        return actual.compareTo(target) >= 0;
    }

    private boolean isStrictlyBetter(String objective, BigDecimal cand, BigDecimal baseline) {
        if ("MAX_DEFICIT_PROB_PCT".equals(objective)) {
            return cand.compareTo(baseline) < 0;
        }
        return cand.compareTo(baseline) > 0;
    }

    private boolean isBetterOrEqual(String objective, BigDecimal a, BigDecimal b) {
        if ("MAX_DEFICIT_PROB_PCT".equals(objective)) {
            return a.compareTo(b) <= 0;
        }
        return a.compareTo(b) >= 0;
    }

    private int compareMetricToGoal(String objective, BigDecimal a, BigDecimal b) {
        if ("MAX_DEFICIT_PROB_PCT".equals(objective)) {
            return b.compareTo(a); // lower is better
        }
        return a.compareTo(b); // higher is better
    }

    private double relativeMove(GoalSeekSolutionDTO s) {
        double before = toDouble(s.beforeValue(), 0.0);
        double after = toDouble(s.afterValue(), 0.0);
        return Math.abs(after - before) / Math.max(1.0, Math.abs(before) + 5.0);
    }

    private double computeCashGap(String objective, StudioRunResultPayloadDTO base, BigDecimal target) {
        return switch (objective) {
            case "ENDING_CASH_MIN" -> target.subtract(nonNull(base.endingScenario())).max(BigDecimal.ZERO).doubleValue();
            case "MAX_DEFICIT_PROB_PCT" -> Math.abs(nonNull(base.lowestCashPoint()).doubleValue()) + 20_000.0;
            default -> target.subtract(nonNull(base.lowestCashPoint())).max(BigDecimal.ZERO).doubleValue();
        };
    }

    private String buildSummaryEn(
            String objective, BigDecimal target, String curr, boolean alreadyMet,
            List<GoalSeekSolutionDTO> solutions, CombinedPlan combined
    ) {
        if (alreadyMet) {
            return String.format("Target (%s %s %s) is already satisfied by the current model parameters.",
                    objectiveLabelEn(objective), target, objective.endsWith("PCT") ? "%" : curr);
        }
        Optional<GoalSeekSolutionDTO> firstMet = solutions.stream().filter(GoalSeekSolutionDTO::targetMet).findFirst();
        if (firstMet.isPresent()) {
            GoalSeekSolutionDTO s = firstMet.get();
            return String.format("Solved deterministically: adjusting %s (%s: %s → %s) meets the target cleanly (%s achieved).",
                    s.nodeLabel(), s.parameterLabelEn(), s.beforeValue(), s.afterValue(), s.achievedMetricValue());
        }
        if (combined.targetMet() && !combined.patches().isEmpty()) {
            return String.format("No single lever alone reaches the target; a %d-lever balanced adjustment hits %s (%s).",
                    combined.patches().size(), combined.achievedMetric(), curr);
        }
        return "Target exceeds bounded single-lever limits; consider increasing reserve cushion or combining multiple operational cuts.";
    }

    private String buildSummaryAr(
            String objective, BigDecimal target, String curr, boolean alreadyMet,
            List<GoalSeekSolutionDTO> solutions, CombinedPlan combined
    ) {
        if (alreadyMet) {
            return String.format("الهدف (%s %s %s) متحقق بالفعل في الإعدادات الحالية للنموذج.",
                    objectiveLabelAr(objective), target, objective.endsWith("PCT") ? "%" : curr);
        }
        Optional<GoalSeekSolutionDTO> firstMet = solutions.stream().filter(GoalSeekSolutionDTO::targetMet).findFirst();
        if (firstMet.isPresent()) {
            GoalSeekSolutionDTO s = firstMet.get();
            return String.format("تم إيجاد الحل الحسابي الدقيق: تعديل %s (%s من %s إلى %s) يحقق الهدف مباشرة (%s).",
                    s.nodeLabel(), s.parameterLabelAr(), s.beforeValue(), s.afterValue(), s.achievedMetricValue());
        }
        if (combined.targetMet() && !combined.patches().isEmpty()) {
            return String.format("لا يكفي متغير واحد بمفرده؛ تطبيق خطة متوازنة من %d تعديلات يحقق الهدف عند %s %s.",
                    combined.patches().size(), combined.achievedMetric(), curr);
        }
        return "الهدف يتجاوز الحدود الفردية المسموحة؛ يُنصح بزيادة الاحتياطي أو دمج عدة تخفيضات تشغيلية.";
    }

    private String objectiveLabelEn(String obj) {
        return switch (obj) {
            case "ENDING_CASH_MIN" -> "Ending Cash >=";
            case "MAX_DEFICIT_PROB_PCT" -> "Deficit Risk <=";
            default -> "Lowest Cash >=";
        };
    }

    private String objectiveLabelAr(String obj) {
        return switch (obj) {
            case "ENDING_CASH_MIN" -> "النقد النهائي >=";
            case "MAX_DEFICIT_PROB_PCT" -> "احتمال العجز <=";
            default -> "أدنى سيولة >=";
        };
    }

    private StudioVariant resolveVariant(StudioGraphDocument doc, String variantId) {
        if (doc.variants() == null || doc.variants().isEmpty()) return null;
        if (variantId != null && !variantId.isBlank()) {
            return doc.variants().stream()
                    .filter(v -> variantId.equals(v.id()) || variantId.equalsIgnoreCase(v.kind()))
                    .findFirst().orElse(doc.variants().get(0));
        }
        return doc.variants().get(0);
    }

    private Collection<UUID> extractAttachmentIds(StudioGraphDocument doc) {
        Set<UUID> ids = new LinkedHashSet<>();
        if (doc.nodes() == null) return ids;
        for (StudioNode n : doc.nodes()) {
            if ("afab.data.imported_document".equals(n.type()) && n.parameters() != null) {
                Object raw = n.parameters().get("attachmentId");
                if (raw != null && !String.valueOf(raw).isBlank()) {
                    try { ids.add(UUID.fromString(String.valueOf(raw).trim())); } catch (Exception ignored) {}
                }
            }
        }
        return ids;
    }

    private static BigDecimal nonNull(BigDecimal b) {
        return b != null ? b : BigDecimal.ZERO;
    }

    private static int toInt(Object val, int fallback) {
        if (val instanceof Number n) return n.intValue();
        try { return val != null ? Integer.parseInt(String.valueOf(val).trim()) : fallback; } catch (Exception e) { return fallback; }
    }

    private static double toDouble(Object val, double fallback) {
        if (val instanceof Number n) return n.doubleValue();
        try { return val != null ? Double.parseDouble(String.valueOf(val).trim()) : fallback; } catch (Exception e) { return fallback; }
    }

    private static boolean valuesEqual(Object a, Object b) {
        if (Objects.equals(a, b)) return true;
        if (a instanceof Number na && b instanceof Number nb) {
            return Math.abs(na.doubleValue() - nb.doubleValue()) < 1e-6;
        }
        return false;
    }

    private record LeverSpec(
            String nodeId,
            String nodeType,
            String nodeLabel,
            String parameterKey,
            String paramLabelEn,
            String paramLabelAr,
            Object beforeRaw,
            double currentValue,
            double bestBound,
            boolean isInteger,
            double stepUnit
    ) {
        double interpolate(double t) {
            return currentValue + t * (bestBound - currentValue);
        }
    }

    private record LeverOutcome(
            LeverSpec lever,
            Object afterValue,
            boolean targetMet,
            BigDecimal achievedMetric,
            StudioRunResultPayloadDTO eval,
            boolean improvesMetric
    ) {
        GoalSeekSolutionDTO toDto(int rank, boolean isAr) {
            StudioAiPatchOp patch = new StudioAiPatchOp(
                    "UPDATE_PARAM", lever.nodeId, lever.nodeType, lever.parameterKey,
                    lever.beforeRaw, afterValue,
                    String.format("Adjust %s · %s: %s -> %s", lever.nodeLabel, lever.paramLabelEn, lever.beforeRaw, afterValue),
                    String.format("تعديل %s · %s: %s ← %s", lever.nodeLabel, lever.paramLabelAr, lever.beforeRaw, afterValue),
                    null, null
            );
            String summaryEn = String.format("%s: %s -> %s", lever.paramLabelEn, lever.beforeRaw, afterValue);
            String summaryAr = String.format("%s: %s ← %s", lever.paramLabelAr, lever.beforeRaw, afterValue);
            return new GoalSeekSolutionDTO(
                    "gs-" + lever.nodeId + "-" + lever.parameterKey,
                    rank,
                    lever.nodeId,
                    lever.nodeType,
                    lever.nodeLabel,
                    lever.parameterKey,
                    lever.paramLabelEn,
                    lever.paramLabelAr,
                    lever.beforeRaw,
                    afterValue,
                    summaryEn,
                    summaryAr,
                    targetMet,
                    achievedMetric,
                    eval.endingScenario(),
                    eval.lowestCashPoint(),
                    eval.deficitProbabilityPct(),
                    eval.verdict(),
                    patch
            );
        }
    }

    private record CombinedPlan(
            List<StudioAiPatchOp> patches,
            boolean targetMet,
            BigDecimal achievedMetric,
            BigDecimal endingScenario,
            BigDecimal lowestCashPoint,
            BigDecimal deficitProbabilityPct
    ) {}
}
