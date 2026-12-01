package com.afab.ai.studio.engine;

import com.afab.ai.studio.dto.StudioGraphDTOs.*;
import static com.afab.ai.studio.dto.StudioGraphDTOs.*;
import com.afab.ai.studio.model.FinancialPortType;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Authoritative graph validator for Decision Flow Studio.
 * Validates schema version, size limits, node registry, port compatibility,
 * parameter bounds, AST custom formulas, required inputs, and DAG acyclicity (Kahn).
 */
@Component
public class FinancialGraphValidator {

    private static final Pattern ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{1,64}$");
    private static final Pattern CURRENCY_PATTERN = Pattern.compile("^[A-Z]{3}$");
    private static final Set<String> FORMULA_ALLOWED_VARS = Set.of("a", "b", "c", "rate", "month");

    private final DecisionStudioRegistry registry;
    private final SafeFormulaEvaluator formulaEvaluator;

    public FinancialGraphValidator(DecisionStudioRegistry registry, SafeFormulaEvaluator formulaEvaluator) {
        this.registry = registry;
        this.formulaEvaluator = formulaEvaluator;
    }

    public GraphValidationReport validate(StudioGraphDocument doc, String fallbackCurrency) {
        List<ValidationIssue> issues = new ArrayList<>();
        if (doc == null) {
            issues.add(err("NULL_GRAPH", null, null, null,
                    "Graph document cannot be null.", "مستند الرسم البياني فارغ."));
            return new GraphValidationReport(false, 1, 0, List.of(), issues);
        }

        if (doc.schemaVersion() == null || doc.schemaVersion() != CURRENT_SCHEMA_VERSION) {
            issues.add(err("UNSUPPORTED_SCHEMA_VERSION", null, null, null,
                    "Unsupported schemaVersion. Expected " + CURRENT_SCHEMA_VERSION + ".",
                    "إصدار المخطط غير مدعوم. المتوقع: " + CURRENT_SCHEMA_VERSION + "."));
        }

        if (doc.baseCurrency() != null && !doc.baseCurrency().isBlank()
                && !CURRENCY_PATTERN.matcher(doc.baseCurrency().trim().toUpperCase(Locale.ROOT)).matches()) {
            issues.add(err("INVALID_BASE_CURRENCY", null, null, null,
                    "Base currency must be a 3-letter ISO code.", "يجب أن يكون رمز العملة الأساسية من 3 أحرف."));
        }

        if (doc.timeHorizon() != null && doc.timeHorizon().count() != null
                && (doc.timeHorizon().count() < 1 || doc.timeHorizon().count() > 24)) {
            issues.add(err("INVALID_HORIZON", null, null, null,
                    "Time horizon must be between 1 and 24 months.", "يجب أن يتراوح أفق المحاكاة بين 1 و 24 شهراً."));
        }

        List<StudioNode> nodes = doc.nodes() != null ? doc.nodes() : List.of();
        List<StudioEdge> edges = doc.edges() != null ? doc.edges() : List.of();

        if (nodes.isEmpty()) {
            issues.add(err("EMPTY_GRAPH", null, null, null,
                    "Add at least one financial node before validating or running.",
                    "أضف عقدة مالية واحدة على الأقل قبل التحقق أو التشغيل."));
            return buildReport(List.of(), issues);
        }
        if (nodes.size() > MAX_NODES) {
            issues.add(err("MAX_NODES_EXCEEDED", null, null, null,
                    "Graph exceeds max limit of " + MAX_NODES + " nodes.",
                    "تجاوز النموذج الحد الأقصى للعقد (" + MAX_NODES + ")."));
        }
        if (edges.size() > MAX_EDGES) {
            issues.add(err("MAX_EDGES_EXCEEDED", null, null, null,
                    "Graph exceeds max limit of " + MAX_EDGES + " edges.",
                    "تجاوز النموذج الحد الأقصى للروابط (" + MAX_EDGES + ")."));
        }

        Map<String, StudioNode> nodeMap = new LinkedHashMap<>();
        Map<String, NodeTypeDescriptor> descMap = new LinkedHashMap<>();

        for (StudioNode n : nodes) {
            if (n.id() == null || !ID_PATTERN.matcher(n.id()).matches()) {
                issues.add(err("INVALID_NODE_ID", n.id(), null, null,
                        "Node ID must match [a-zA-Z0-9_-]{1,64}.", "معرف العقدة غير صالح."));
                continue;
            }
            if (nodeMap.containsKey(n.id())) {
                issues.add(err("DUPLICATE_NODE_ID", n.id(), null, null,
                        "Duplicate node ID '" + n.id() + "'.", "معرف عقدة مكرر: " + n.id()));
                continue;
            }
            nodeMap.put(n.id(), n);

            Optional<NodeTypeDescriptor> descOpt = registry.findNode(n.type());
            if (descOpt.isEmpty()) {
                issues.add(err("UNKNOWN_NODE_TYPE", n.id(), null, null,
                        "Unregistered node type '" + n.type() + "'.", "نوع عقدة غير مسجل: " + n.type()));
                continue;
            }
            NodeTypeDescriptor desc = descOpt.get();
            if (n.typeVersion() != null && n.typeVersion() != desc.typeVersion()) {
                issues.add(err("UNSUPPORTED_NODE_VERSION", n.id(), null, null,
                        "Node version " + n.typeVersion() + " is not supported for " + desc.type() + ".",
                        "إصدار العقدة غير مدعوم."));
            }
            descMap.put(n.id(), desc);

            if (Boolean.TRUE.equals(n.disabled()) && !desc.supportsBypass()) {
                issues.add(err("BYPASS_NOT_SUPPORTED", n.id(), null, null,
                        "Node '" + desc.titleEn() + "' cannot be disabled/bypassed.",
                        "لا يمكن تعطيل العقدة '" + desc.titleAr() + "' وفق عقدها."));
            }

            validateParameters(n, desc, issues);
        }

        // Edge validation + incoming port tracking
        Set<String> edgeIds = new HashSet<>();
        Map<String, Integer> incomingByNodeAndPort = new HashMap<>();
        List<StudioEdge> validStructuralEdges = new ArrayList<>();

        for (StudioEdge e : edges) {
            if (e.id() == null || !ID_PATTERN.matcher(e.id()).matches()) {
                issues.add(err("INVALID_EDGE_ID", null, e.id(), null,
                        "Edge ID must match [a-zA-Z0-9_-]{1,64}.", "معرف الرابط غير صالح."));
                continue;
            }
            if (!edgeIds.add(e.id())) {
                issues.add(err("DUPLICATE_EDGE_ID", null, e.id(), null,
                        "Duplicate edge ID '" + e.id() + "'.", "معرف رابط مكرر."));
                continue;
            }

            StudioNode srcNode = nodeMap.get(e.sourceNodeId());
            StudioNode dstNode = nodeMap.get(e.targetNodeId());
            if (srcNode == null || dstNode == null) {
                issues.add(err("ORPHAN_EDGE", null, e.id(), null,
                        "Edge references a missing source or target node.", "الرابط يشير إلى عقدة غير موجودة."));
                continue;
            }
            if (srcNode.id().equals(dstNode.id())) {
                issues.add(err("SELF_LOOP_NOT_ALLOWED", srcNode.id(), e.id(), e.targetPortId(),
                        "A node cannot connect to itself.", "لا يمكن ربط العقدة بنفسها."));
                continue;
            }

            NodeTypeDescriptor srcDesc = descMap.get(srcNode.id());
            NodeTypeDescriptor dstDesc = descMap.get(dstNode.id());
            if (srcDesc == null || dstDesc == null) {
                continue;
            }

            NodePortSpec srcPort = srcDesc.outputs().stream()
                    .filter(p -> p.id().equals(e.sourcePortId()))
                    .findFirst().orElse(null);
            if (srcPort == null) {
                issues.add(err("UNKNOWN_SOURCE_PORT", srcNode.id(), e.id(), e.sourcePortId(),
                        "Output port '" + e.sourcePortId() + "' does not exist on " + srcDesc.titleEn() + ".",
                        "منفذ الإخراج غير موجود."));
                continue;
            }

            NodePortSpec dstPort = dstDesc.inputs().stream()
                    .filter(p -> p.id().equals(e.targetPortId()))
                    .findFirst().orElse(null);
            if (dstPort == null) {
                issues.add(err("UNKNOWN_TARGET_PORT", dstNode.id(), e.id(), e.targetPortId(),
                        "Input port '" + e.targetPortId() + "' does not exist on " + dstDesc.titleEn() + ".",
                        "منفذ الإدخال غير موجود."));
                continue;
            }

            if (!FinancialPortType.isTypeCompatible(srcPort.portType(), dstPort.portType(), dstPort.acceptedTypes())) {
                issues.add(err("INCOMPATIBLE_PORT_TYPE", dstNode.id(), e.id(), dstPort.id(),
                        "Incompatible connection: " + srcPort.portType() + " cannot connect to " + dstPort.portType() + ".",
                        "نوع المنفذ غير متوافق: لا يمكن ربط " + srcPort.portType().getLabelAr() + " مع " + dstPort.portType().getLabelAr() + "."));
                continue;
            }

            String targetKey = dstNode.id() + "::" + dstPort.id();
            int count = incomingByNodeAndPort.merge(targetKey, 1, Integer::sum);
            if (count > 1 && !dstPort.allowMultiple()) {
                issues.add(err("DUPLICATE_INPUT_CONNECTION", dstNode.id(), e.id(), dstPort.id(),
                        "Input port '" + dstPort.labelEn() + "' only accepts one connection.",
                        "منفذ الإدخال '" + dstPort.labelAr() + "' يقبل رابطاً واحداً فقط."));
                continue;
            }

            validStructuralEdges.add(e);
        }

        // Check required input ports on non-disabled nodes
        for (StudioNode n : nodeMap.values()) {
            NodeTypeDescriptor desc = descMap.get(n.id());
            if (desc == null || Boolean.TRUE.equals(n.disabled())) continue;
            for (NodePortSpec inPort : desc.inputs()) {
                if (inPort.required() && incomingByNodeAndPort.getOrDefault(n.id() + "::" + inPort.id(), 0) == 0) {
                    issues.add(err("MISSING_REQUIRED_INPUT", n.id(), null, inPort.id(),
                            "Missing required input '" + inPort.labelEn() + "' on " + desc.titleEn() + ".",
                            "ينقص مدخل مطلوب '" + inPort.labelAr() + "' في عقدة " + desc.titleAr() + "."));
                }
            }
        }

        // Kahn topological sort & cycle detection
        Map<String, Integer> inDegree = new LinkedHashMap<>();
        Map<String, List<String>> adj = new LinkedHashMap<>();
        for (String id : nodeMap.keySet()) {
            inDegree.put(id, 0);
            adj.put(id, new ArrayList<>());
        }
        for (StudioEdge e : validStructuralEdges) {
            adj.get(e.sourceNodeId()).add(e.targetNodeId());
            inDegree.put(e.targetNodeId(), inDegree.get(e.targetNodeId()) + 1);
        }

        PriorityQueue<String> queue = new PriorityQueue<>();
        for (Map.Entry<String, Integer> entry : inDegree.entrySet()) {
            if (entry.getValue() == 0) {
                queue.add(entry.getKey());
            }
        }

        List<String> topoOrder = new ArrayList<>();
        while (!queue.isEmpty()) {
            String cur = queue.poll();
            topoOrder.add(cur);
            for (String next : adj.getOrDefault(cur, List.of())) {
                int nd = inDegree.get(next) - 1;
                inDegree.put(next, nd);
                if (nd == 0) {
                    queue.add(next);
                }
            }
        }

        if (topoOrder.size() < nodeMap.size()) {
            List<String> cyclicNodes = inDegree.entrySet().stream()
                    .filter(en -> en.getValue() > 0)
                    .map(Map.Entry::getKey)
                    .toList();
            for (String cid : cyclicNodes) {
                issues.add(err("CYCLE_DETECTED", cid, null, null,
                        "Cyclic dependency detected involving node '" + cid + "'. Decision Studio v1 requires a DAG.",
                        "تم اكتشاف حلقة دائرية في العقدة '" + cid + "'. يجب أن يكون التدفق موجهاً دون دورات."));
            }
        }

        // Warnings for disconnected nodes or disabled nodes
        Set<String> connectedNodes = new HashSet<>();
        for (StudioEdge e : validStructuralEdges) {
            connectedNodes.add(e.sourceNodeId());
            connectedNodes.add(e.targetNodeId());
        }
        if (nodeMap.size() > 1) {
            for (StudioNode n : nodeMap.values()) {
                if (!connectedNodes.contains(n.id())) {
                    issues.add(warn("DISCONNECTED_NODE", n.id(), null, null,
                            "Node '" + (n.label() != null ? n.label() : n.id()) + "' is isolated and not connected to the model flow.",
                            "العقدة غير متصلة بمسار النموذج."));
                }
            }
        }

        // Check if there is at least one calculation or output node
        boolean hasOutput = nodeMap.values().stream()
                .map(n -> descMap.get(n.id()))
                .filter(Objects::nonNull)
                .anyMatch(d -> "OUTPUT".equals(d.category()) || "CALCULATION".equals(d.category()));
        if (!hasOutput && nodeMap.size() >= 1) {
            issues.add(warn("NO_OUTPUT_OR_CALC_NODE", null, null, null,
                    "Model has no calculation or output node yet; summary results may be partial.",
                    "لا يحتوي النموذج على عقدة حساب أو إخراج بعد."));
        }

        return buildReport(topoOrder, issues);
    }

    private void validateParameters(StudioNode node, NodeTypeDescriptor desc, List<ValidationIssue> issues) {
        Map<String, Object> params = node.parameters() != null ? node.parameters() : Map.of();
        for (NodeParameterSpec spec : desc.parameters()) {
            Object raw = params.get(spec.key());
            if (raw == null || (raw instanceof String s && s.isBlank())) {
                if (spec.required() && spec.defaultValue() == null) {
                    issues.add(err("MISSING_PARAMETER", node.id(), null, null,
                            "Parameter '" + spec.labelEn() + "' is required.",
                            "المعامل '" + spec.labelAr() + "' مطلوب."));
                }
                continue;
            }

            switch (spec.dataType()) {
                case "NUMBER", "PERCENTAGE", "INTEGER" -> {
                    double val;
                    try {
                        val = Double.parseDouble(String.valueOf(raw));
                    } catch (NumberFormatException ex) {
                        issues.add(err("INVALID_PARAM_TYPE", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' must be numeric.",
                                "يجب أن يكون المعامل '" + spec.labelAr() + "' رقمياً."));
                        continue;
                    }
                    if (!Double.isFinite(val)) {
                        issues.add(err("INVALID_PARAM_NUMBER", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' must be finite.",
                                "القيمة الرقمية غير صالحة."));
                        continue;
                    }
                    if (spec.minValue() != null && val < spec.minValue()) {
                        issues.add(err("PARAM_BELOW_MIN", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' (" + val + ") cannot be below " + spec.minValue() + ".",
                                "القيمة أقل من الحد المسموح به (" + spec.minValue() + ")."));
                    }
                    if (spec.maxValue() != null && val > spec.maxValue()) {
                        issues.add(err("PARAM_ABOVE_MAX", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' (" + val + ") cannot exceed " + spec.maxValue() + ".",
                                "القيمة تتجاوز الحد الأقصى (" + spec.maxValue() + ")."));
                    }
                }
                case "CURRENCY" -> {
                    String c = String.valueOf(raw).trim().toUpperCase(Locale.ROOT);
                    if (!CURRENCY_PATTERN.matcher(c).matches()) {
                        issues.add(err("INVALID_CURRENCY_PARAM", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' must be a 3-letter ISO currency code.",
                                "رمز العملة يجب أن يتكون من 3 أحرف."));
                    }
                }
                case "ENUM" -> {
                    if (spec.options() != null && !spec.options().isEmpty()) {
                        String val = String.valueOf(raw).trim();
                        boolean match = spec.options().stream().anyMatch(o -> o.value().equalsIgnoreCase(val));
                        if (!match) {
                            issues.add(err("INVALID_ENUM_PARAM", node.id(), null, null,
                                    "Unsupported option '" + val + "' for parameter '" + spec.labelEn() + "'.",
                                    "خيار غير مدعوم للمعامل '" + spec.labelAr() + "'."));
                        }
                    }
                }
                case "FORMULA" -> {
                    try {
                        formulaEvaluator.validateSyntax(String.valueOf(raw), FORMULA_ALLOWED_VARS);
                    } catch (SafeFormulaEvaluator.FormulaException ex) {
                        issues.add(err("INVALID_FORMULA_SYNTAX", node.id(), null, null,
                                "Custom formula error: " + ex.getMessage(),
                                "خطأ في صيغة المعادلة المخصصة: " + ex.getMessage()));
                    }
                }
                default -> {
                    // STRING, BOOLEAN, UUID validated safely on length
                    if (String.valueOf(raw).length() > 500) {
                        issues.add(err("PARAM_TOO_LONG", node.id(), null, null,
                                "Parameter '" + spec.labelEn() + "' exceeds 500 characters.",
                                "تجاوز النص الحد الأقصى (500 حرف)."));
                    }
                }
            }
        }
    }

    private GraphValidationReport buildReport(List<String> topoOrder, List<ValidationIssue> issues) {
        int errors = 0, warnings = 0;
        for (ValidationIssue i : issues) {
            if ("ERROR".equals(i.severity())) errors++;
            else warnings++;
        }
        return new GraphValidationReport(errors == 0, errors, warnings, topoOrder, issues);
    }

    private ValidationIssue err(String code, String nodeId, String edgeId, String portId, String en, String ar) {
        return new ValidationIssue(code, "ERROR", nodeId, edgeId, portId, en, ar);
    }

    private ValidationIssue warn(String code, String nodeId, String edgeId, String portId, String en, String ar) {
        return new ValidationIssue(code, "WARNING", nodeId, edgeId, portId, en, ar);
    }
}
