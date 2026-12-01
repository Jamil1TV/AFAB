import 'ai_dtos.dart';

const int kStudioSchemaVersion = 1;

const Map<String, List<String>> kPortWideningMap = {
  'INTEGER': ['NUMBER', 'DURATION'],
  'PERCENTAGE': ['NUMBER'],
};

bool areStudioPortsCompatible(
  String sourceType,
  String targetPrimaryType, [
  List<String> acceptedTypes = const [],
]) {
  final candidates = <String>[targetPrimaryType, ...acceptedTypes];
  for (final dst in candidates) {
    if (sourceType == dst) return true;
    final widened = kPortWideningMap[sourceType];
    if (widened != null && widened.contains(dst)) return true;
  }
  return false;
}

bool wouldStudioEdgeCreateCycle(
  List<StudioEdgeDto> edges,
  String sourceNodeId,
  String targetNodeId,
) {
  if (sourceNodeId == targetNodeId) return true;
  final visited = <String>{};
  final stack = <String>[targetNodeId];
  while (stack.isNotEmpty) {
    final cur = stack.removeLast();
    if (cur == sourceNodeId) return true;
    if (!visited.add(cur)) continue;
    for (final e in edges) {
      if (e.sourceNodeId == cur) {
        stack.add(e.targetNodeId);
      }
    }
  }
  return false;
}

class StudioPositionDto {
  const StudioPositionDto({required this.x, required this.y});

  final double x;
  final double y;

  factory StudioPositionDto.fromJson(Map<String, dynamic> json) {
    return StudioPositionDto(
      x: (json['x'] as num?)?.toDouble() ?? 100.0,
      y: (json['y'] as num?)?.toDouble() ?? 100.0,
    );
  }

  Map<String, dynamic> toJson() => {'x': x, 'y': y};

  StudioPositionDto copyWith({double? x, double? y}) =>
      StudioPositionDto(x: x ?? this.x, y: y ?? this.y);
}

class StudioSizeDto {
  const StudioSizeDto({required this.width, required this.height});

  final double width;
  final double height;

  factory StudioSizeDto.fromJson(Map<String, dynamic> json) {
    return StudioSizeDto(
      width: (json['width'] as num?)?.toDouble() ?? 320.0,
      height: (json['height'] as num?)?.toDouble() ?? 200.0,
    );
  }

  Map<String, dynamic> toJson() => {'width': width, 'height': height};
}

class StudioTimeHorizonDto {
  const StudioTimeHorizonDto({this.unit = 'MONTH', required this.count});

  final String unit;
  final int count;

  factory StudioTimeHorizonDto.fromJson(Map<String, dynamic> json) {
    return StudioTimeHorizonDto(
      unit: (json['unit'] ?? 'MONTH').toString(),
      count: (json['count'] as num?)?.toInt() ?? 6,
    );
  }

  Map<String, dynamic> toJson() => {'unit': unit, 'count': count};

  StudioTimeHorizonDto copyWith({String? unit, int? count}) =>
      StudioTimeHorizonDto(unit: unit ?? this.unit, count: count ?? this.count);
}

class StudioNodeDto {
  const StudioNodeDto({
    required this.id,
    required this.type,
    this.typeVersion = 1,
    required this.label,
    required this.position,
    this.parameters = const {},
    this.disabled = false,
    this.groupId,
    this.ui,
  });

  final String id;
  final String type;
  final int typeVersion;
  final String label;
  final StudioPositionDto position;
  final Map<String, dynamic> parameters;
  final bool disabled;
  final String? groupId;
  final Map<String, dynamic>? ui;

  factory StudioNodeDto.fromJson(Map<String, dynamic> json) {
    final posRaw = json['position'];
    final paramsRaw = json['parameters'];
    final uiRaw = json['ui'];
    return StudioNodeDto(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? '').toString(),
      typeVersion: (json['typeVersion'] as num?)?.toInt() ?? 1,
      label: (json['label'] ?? json['type'] ?? '').toString(),
      position: posRaw is Map
          ? StudioPositionDto.fromJson(Map<String, dynamic>.from(posRaw))
          : const StudioPositionDto(x: 100, y: 100),
      parameters: paramsRaw is Map
          ? Map<String, dynamic>.from(paramsRaw)
          : const {},
      disabled: json['disabled'] == true,
      groupId: json['groupId']?.toString(),
      ui: uiRaw is Map ? Map<String, dynamic>.from(uiRaw) : null,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'type': type,
    'typeVersion': typeVersion,
    'label': label,
    'position': position.toJson(),
    'parameters': parameters,
    'disabled': disabled,
    if (groupId != null) 'groupId': groupId,
    if (ui != null) 'ui': ui,
  };

  StudioNodeDto copyWith({
    String? id,
    String? type,
    int? typeVersion,
    String? label,
    StudioPositionDto? position,
    Map<String, dynamic>? parameters,
    bool? disabled,
    String? groupId,
    Map<String, dynamic>? ui,
  }) {
    return StudioNodeDto(
      id: id ?? this.id,
      type: type ?? this.type,
      typeVersion: typeVersion ?? this.typeVersion,
      label: label ?? this.label,
      position: position ?? this.position,
      parameters: parameters ?? this.parameters,
      disabled: disabled ?? this.disabled,
      groupId: groupId ?? this.groupId,
      ui: ui ?? this.ui,
    );
  }
}

class StudioEdgeDto {
  const StudioEdgeDto({
    required this.id,
    required this.sourceNodeId,
    required this.sourcePortId,
    required this.targetNodeId,
    required this.targetPortId,
    this.label,
  });

  final String id;
  final String sourceNodeId;
  final String sourcePortId;
  final String targetNodeId;
  final String targetPortId;
  final String? label;

  factory StudioEdgeDto.fromJson(Map<String, dynamic> json) {
    return StudioEdgeDto(
      id: (json['id'] ?? '').toString(),
      sourceNodeId: (json['sourceNodeId'] ?? '').toString(),
      sourcePortId: (json['sourcePortId'] ?? '').toString(),
      targetNodeId: (json['targetNodeId'] ?? '').toString(),
      targetPortId: (json['targetPortId'] ?? '').toString(),
      label: json['label']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'sourceNodeId': sourceNodeId,
    'sourcePortId': sourcePortId,
    'targetNodeId': targetNodeId,
    'targetPortId': targetPortId,
    if (label != null) 'label': label,
  };
}

class StudioVariantDto {
  const StudioVariantDto({
    required this.id,
    required this.name,
    this.kind = 'CUSTOM',
    this.description,
    this.nodeParameterOverrides = const {},
  });

  final String id;
  final String name;
  final String kind;
  final String? description;
  final Map<String, Map<String, dynamic>> nodeParameterOverrides;

  factory StudioVariantDto.fromJson(Map<String, dynamic> json) {
    final overrides = <String, Map<String, dynamic>>{};
    final rawOv = json['nodeParameterOverrides'];
    if (rawOv is Map) {
      rawOv.forEach((k, v) {
        if (v is Map) {
          overrides[k.toString()] = Map<String, dynamic>.from(v);
        }
      });
    }
    return StudioVariantDto(
      id: (json['id'] ?? 'base').toString(),
      name: (json['name'] ?? 'Base Case').toString(),
      kind: (json['kind'] ?? 'CUSTOM').toString(),
      description: json['description']?.toString(),
      nodeParameterOverrides: overrides,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'kind': kind,
    if (description != null) 'description': description,
    'nodeParameterOverrides': nodeParameterOverrides,
  };
}

class StudioGraphDocumentDto {
  const StudioGraphDocumentDto({
    this.schemaVersion = kStudioSchemaVersion,
    this.studioId,
    required this.name,
    this.baseCurrency = 'USD',
    this.timeHorizon = const StudioTimeHorizonDto(count: 6),
    this.nodes = const [],
    this.edges = const [],
    this.groups = const [],
    this.annotations = const [],
    this.variants = const [],
    this.metadata = const {},
  });

  final int schemaVersion;
  final String? studioId;
  final String name;
  final String baseCurrency;
  final StudioTimeHorizonDto timeHorizon;
  final List<StudioNodeDto> nodes;
  final List<StudioEdgeDto> edges;
  final List<Map<String, dynamic>> groups;
  final List<Map<String, dynamic>> annotations;
  final List<StudioVariantDto> variants;
  final Map<String, dynamic> metadata;

  factory StudioGraphDocumentDto.fromJson(Map<String, dynamic> json) {
    final hz = json['timeHorizon'];
    return StudioGraphDocumentDto(
      schemaVersion: (json['schemaVersion'] as num?)?.toInt() ?? 1,
      studioId: json['studioId']?.toString(),
      name: (json['name'] ?? 'Untitled Decision Flow').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      timeHorizon: hz is Map
          ? StudioTimeHorizonDto.fromJson(Map<String, dynamic>.from(hz))
          : const StudioTimeHorizonDto(count: 6),
      nodes: (json['nodes'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => StudioNodeDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      edges: (json['edges'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => StudioEdgeDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      groups: (json['groups'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList(),
      annotations: (json['annotations'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList(),
      variants: (json['variants'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => StudioVariantDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      metadata: json['metadata'] is Map
          ? Map<String, dynamic>.from(json['metadata'] as Map)
          : const {},
    );
  }

  Map<String, dynamic> toJson() => {
    'schemaVersion': schemaVersion,
    if (studioId != null) 'studioId': studioId,
    'name': name,
    'baseCurrency': baseCurrency,
    'timeHorizon': timeHorizon.toJson(),
    'nodes': nodes.map((e) => e.toJson()).toList(),
    'edges': edges.map((e) => e.toJson()).toList(),
    'groups': groups,
    'annotations': annotations,
    'variants': variants.map((e) => e.toJson()).toList(),
    'metadata': metadata,
  };

  StudioGraphDocumentDto copyWith({
    int? schemaVersion,
    String? studioId,
    String? name,
    String? baseCurrency,
    StudioTimeHorizonDto? timeHorizon,
    List<StudioNodeDto>? nodes,
    List<StudioEdgeDto>? edges,
    List<Map<String, dynamic>>? groups,
    List<Map<String, dynamic>>? annotations,
    List<StudioVariantDto>? variants,
    Map<String, dynamic>? metadata,
  }) {
    return StudioGraphDocumentDto(
      schemaVersion: schemaVersion ?? this.schemaVersion,
      studioId: studioId ?? this.studioId,
      name: name ?? this.name,
      baseCurrency: baseCurrency ?? this.baseCurrency,
      timeHorizon: timeHorizon ?? this.timeHorizon,
      nodes: nodes ?? this.nodes,
      edges: edges ?? this.edges,
      groups: groups ?? this.groups,
      annotations: annotations ?? this.annotations,
      variants: variants ?? this.variants,
      metadata: metadata ?? this.metadata,
    );
  }

  StudioGraphDocumentDto applyVariant(String variantId) {
    if (variantId == 'base') return this;
    final found = variants.where((v) => v.id == variantId).firstOrNull;
    if (found == null || found.nodeParameterOverrides.isEmpty) return this;
    return copyWith(
      nodes: nodes.map((n) {
        final ov = found.nodeParameterOverrides[n.id];
        if (ov == null) return n;
        return n.copyWith(parameters: {...n.parameters, ...ov});
      }).toList(),
    );
  }
}

class NodePortSpecDto {
  const NodePortSpecDto({
    required this.id,
    required this.direction,
    required this.portType,
    this.acceptedTypes = const [],
    required this.labelEn,
    required this.labelAr,
    this.required = false,
    this.allowMultiple = false,
  });

  final String id;
  final String direction;
  final String portType;
  final List<String> acceptedTypes;
  final String labelEn;
  final String labelAr;
  final bool required;
  final bool allowMultiple;

  factory NodePortSpecDto.fromJson(Map<String, dynamic> json) {
    return NodePortSpecDto(
      id: (json['id'] ?? '').toString(),
      direction: (json['direction'] ?? 'INPUT').toString(),
      portType: (json['portType'] ?? 'MONEY').toString(),
      acceptedTypes: (json['acceptedTypes'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      labelEn: (json['labelEn'] ?? '').toString(),
      labelAr: (json['labelAr'] ?? '').toString(),
      required: json['required'] == true,
      allowMultiple: json['allowMultiple'] == true,
    );
  }
}

class ParameterOptionDto {
  const ParameterOptionDto({
    required this.value,
    required this.labelEn,
    required this.labelAr,
  });

  final String value;
  final String labelEn;
  final String labelAr;

  factory ParameterOptionDto.fromJson(Map<String, dynamic> json) {
    return ParameterOptionDto(
      value: (json['value'] ?? '').toString(),
      labelEn: (json['labelEn'] ?? '').toString(),
      labelAr: (json['labelAr'] ?? '').toString(),
    );
  }
}

class NodeParameterSpecDto {
  const NodeParameterSpecDto({
    required this.key,
    required this.dataType,
    required this.labelEn,
    required this.labelAr,
    this.helpEn = '',
    this.helpAr = '',
    this.defaultValue,
    this.minValue,
    this.maxValue,
    this.required = false,
    this.options = const [],
  });

  final String key;
  final String dataType;
  final String labelEn;
  final String labelAr;
  final String helpEn;
  final String helpAr;
  final dynamic defaultValue;
  final double? minValue;
  final double? maxValue;
  final bool required;
  final List<ParameterOptionDto> options;

  factory NodeParameterSpecDto.fromJson(Map<String, dynamic> json) {
    return NodeParameterSpecDto(
      key: (json['key'] ?? '').toString(),
      dataType: (json['dataType'] ?? 'STRING').toString(),
      labelEn: (json['labelEn'] ?? '').toString(),
      labelAr: (json['labelAr'] ?? '').toString(),
      helpEn: (json['helpEn'] ?? '').toString(),
      helpAr: (json['helpAr'] ?? '').toString(),
      defaultValue: json['defaultValue'],
      minValue: (json['minValue'] as num?)?.toDouble(),
      maxValue: (json['maxValue'] as num?)?.toDouble(),
      required: json['required'] == true,
      options: (json['options'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => ParameterOptionDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

class NodeTypeDescriptorDto {
  const NodeTypeDescriptorDto({
    required this.type,
    this.typeVersion = 1,
    required this.category,
    required this.semanticColor,
    required this.titleEn,
    required this.titleAr,
    required this.descriptionEn,
    required this.descriptionAr,
    this.supportsBypass = true,
    this.requiresUserAssumptionLabel = false,
    this.inputs = const [],
    this.outputs = const [],
    this.parameters = const [],
  });

  final String type;
  final int typeVersion;
  final String category;
  final String semanticColor;
  final String titleEn;
  final String titleAr;
  final String descriptionEn;
  final String descriptionAr;
  final bool supportsBypass;
  final bool requiresUserAssumptionLabel;
  final List<NodePortSpecDto> inputs;
  final List<NodePortSpecDto> outputs;
  final List<NodeParameterSpecDto> parameters;

  factory NodeTypeDescriptorDto.fromJson(Map<String, dynamic> json) {
    return NodeTypeDescriptorDto(
      type: (json['type'] ?? '').toString(),
      typeVersion: (json['typeVersion'] as num?)?.toInt() ?? 1,
      category: (json['category'] ?? 'CALCULATION').toString(),
      semanticColor: (json['semanticColor'] ?? '#6366f1').toString(),
      titleEn: (json['titleEn'] ?? '').toString(),
      titleAr: (json['titleAr'] ?? '').toString(),
      descriptionEn: (json['descriptionEn'] ?? '').toString(),
      descriptionAr: (json['descriptionAr'] ?? '').toString(),
      supportsBypass: json['supportsBypass'] != false,
      requiresUserAssumptionLabel: json['requiresUserAssumptionLabel'] == true,
      inputs: (json['inputs'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => NodePortSpecDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      outputs: (json['outputs'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => NodePortSpecDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      parameters: (json['parameters'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => NodeParameterSpecDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
    );
  }
}

class StudioTemplateDescriptorDto {
  const StudioTemplateDescriptorDto({
    required this.key,
    required this.category,
    required this.titleEn,
    required this.titleAr,
    required this.descriptionEn,
    required this.descriptionAr,
    required this.assumptionsNoticeEn,
    required this.assumptionsNoticeAr,
    this.recommendedHorizonMonths = 6,
    required this.graph,
  });

  final String key;
  final String category;
  final String titleEn;
  final String titleAr;
  final String descriptionEn;
  final String descriptionAr;
  final String assumptionsNoticeEn;
  final String assumptionsNoticeAr;
  final int recommendedHorizonMonths;
  final StudioGraphDocumentDto graph;

  factory StudioTemplateDescriptorDto.fromJson(Map<String, dynamic> json) {
    return StudioTemplateDescriptorDto(
      key: (json['key'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      titleEn: (json['titleEn'] ?? '').toString(),
      titleAr: (json['titleAr'] ?? '').toString(),
      descriptionEn: (json['descriptionEn'] ?? '').toString(),
      descriptionAr: (json['descriptionAr'] ?? '').toString(),
      assumptionsNoticeEn: (json['assumptionsNoticeEn'] ?? '').toString(),
      assumptionsNoticeAr: (json['assumptionsNoticeAr'] ?? '').toString(),
      recommendedHorizonMonths:
          (json['recommendedHorizonMonths'] as num?)?.toInt() ?? 6,
      graph: json['graph'] is Map
          ? StudioGraphDocumentDto.fromJson(
              Map<String, dynamic>.from(json['graph'] as Map),
            )
          : const StudioGraphDocumentDto(name: 'Template'),
    );
  }
}

class NodeCatalogResponseDto {
  const NodeCatalogResponseDto({
    this.currentSchemaVersion = 1,
    this.maxNodes = 40,
    this.maxEdges = 80,
    this.nodes = const [],
    this.templates = const [],
  });

  final int currentSchemaVersion;
  final int maxNodes;
  final int maxEdges;
  final List<NodeTypeDescriptorDto> nodes;
  final List<StudioTemplateDescriptorDto> templates;

  factory NodeCatalogResponseDto.fromJson(Map<String, dynamic> json) {
    return NodeCatalogResponseDto(
      currentSchemaVersion:
          (json['currentSchemaVersion'] as num?)?.toInt() ?? 1,
      maxNodes: (json['maxNodes'] as num?)?.toInt() ?? 40,
      maxEdges: (json['maxEdges'] as num?)?.toInt() ?? 80,
      nodes: (json['nodes'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) =>
                NodeTypeDescriptorDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      templates: (json['templates'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioTemplateDescriptorDto.fromJson(
              Map<String, dynamic>.from(e),
            ),
          )
          .toList(),
    );
  }
}

class ValidationIssueDto {
  const ValidationIssueDto({
    required this.code,
    required this.severity,
    this.nodeId,
    this.edgeId,
    this.portId,
    required this.messageEn,
    required this.messageAr,
  });

  final String code;
  final String severity;
  final String? nodeId;
  final String? edgeId;
  final String? portId;
  final String messageEn;
  final String messageAr;

  factory ValidationIssueDto.fromJson(Map<String, dynamic> json) {
    return ValidationIssueDto(
      code: (json['code'] ?? '').toString(),
      severity: (json['severity'] ?? 'WARNING').toString(),
      nodeId: json['nodeId']?.toString(),
      edgeId: json['edgeId']?.toString(),
      portId: json['portId']?.toString(),
      messageEn: (json['messageEn'] ?? '').toString(),
      messageAr: (json['messageAr'] ?? '').toString(),
    );
  }
}

class GraphValidationReportDto {
  const GraphValidationReportDto({
    this.valid = true,
    this.errorCount = 0,
    this.warningCount = 0,
    this.topologicalOrder = const [],
    this.issues = const [],
  });

  final bool valid;
  final int errorCount;
  final int warningCount;
  final List<String> topologicalOrder;
  final List<ValidationIssueDto> issues;

  factory GraphValidationReportDto.fromJson(Map<String, dynamic> json) {
    return GraphValidationReportDto(
      valid: json['valid'] != false,
      errorCount: (json['errorCount'] as num?)?.toInt() ?? 0,
      warningCount: (json['warningCount'] as num?)?.toInt() ?? 0,
      topologicalOrder: (json['topologicalOrder'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      issues: (json['issues'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => ValidationIssueDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

class SnapshotMetadataDto {
  const SnapshotMetadataDto({
    this.businessName = '',
    this.baseCurrency = 'USD',
    this.baselineStartYm = '',
    this.horizonMonths = 6,
    this.snapshotTimestamp = '',
    this.fxRateSource = '',
    this.sigmaSource = '',
    this.dataCoverageNote = '',
    this.disclaimer = '',
  });

  final String businessName;
  final String baseCurrency;
  final String baselineStartYm;
  final int horizonMonths;
  final String snapshotTimestamp;
  final String fxRateSource;
  final String sigmaSource;
  final String dataCoverageNote;
  final String disclaimer;

  factory SnapshotMetadataDto.fromJson(Map<String, dynamic> json) {
    return SnapshotMetadataDto(
      businessName: (json['businessName'] ?? '').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      baselineStartYm: (json['baselineStartYm'] ?? '').toString(),
      horizonMonths: (json['horizonMonths'] as num?)?.toInt() ?? 6,
      snapshotTimestamp: (json['snapshotTimestamp'] ?? '').toString(),
      fxRateSource: (json['fxRateSource'] ?? '').toString(),
      sigmaSource: (json['sigmaSource'] ?? '').toString(),
      dataCoverageNote: (json['dataCoverageNote'] ?? '').toString(),
      disclaimer: (json['disclaimer'] ?? '').toString(),
    );
  }
}

class StudioKpiItemDto {
  const StudioKpiItemDto({
    required this.key,
    required this.labelEn,
    required this.labelAr,
    required this.value,
    required this.formattedValue,
    this.currency,
    this.unit = 'MONEY',
    this.tone = 'NEUTRAL',
    this.userSuppliedAssumption = false,
  });

  final String key;
  final String labelEn;
  final String labelAr;
  final double value;
  final String formattedValue;
  final String? currency;
  final String unit;
  final String tone;
  final bool userSuppliedAssumption;

  factory StudioKpiItemDto.fromJson(Map<String, dynamic> json) {
    return StudioKpiItemDto(
      key: (json['key'] ?? '').toString(),
      labelEn: (json['labelEn'] ?? '').toString(),
      labelAr: (json['labelAr'] ?? '').toString(),
      value: (json['value'] as num?)?.toDouble() ?? 0.0,
      formattedValue: (json['formattedValue'] ?? '').toString(),
      currency: json['currency']?.toString(),
      unit: (json['unit'] ?? 'MONEY').toString(),
      tone: (json['tone'] ?? 'NEUTRAL').toString(),
      userSuppliedAssumption: json['userSuppliedAssumption'] == true,
    );
  }
}

class StudioRunResultPayloadDto {
  const StudioRunResultPayloadDto({
    required this.verdict,
    this.endingBaseline = 0,
    this.endingScenario = 0,
    this.netScenarioImpact = 0,
    this.lowestCashPoint = 0,
    this.lowestCashMonth = '',
    this.deficitProbabilityPct = 0,
    this.valueAtRiskP10 = 0,
    this.endingP50 = 0,
    this.endingP90 = 0,
    this.breakevenMonth,
    this.runwayMonths,
    this.kpiCards = const [],
    this.monthlyProjections = const [],
    this.sensitivityDrivers = const [],
    this.aiExecutiveBrief,
    this.aiModel,
    this.aiStatus,
  });

  final String verdict;
  final double endingBaseline;
  final double endingScenario;
  final double netScenarioImpact;
  final double lowestCashPoint;
  final String lowestCashMonth;
  final double deficitProbabilityPct;
  final double valueAtRiskP10;
  final double endingP50;
  final double endingP90;
  final int? breakevenMonth;
  final double? runwayMonths;
  final List<StudioKpiItemDto> kpiCards;
  final List<MonthlyProjectionRowDto> monthlyProjections;
  final List<SensitivityDriverDto> sensitivityDrivers;
  final String? aiExecutiveBrief;
  final String? aiModel;
  final String? aiStatus;

  factory StudioRunResultPayloadDto.fromJson(Map<String, dynamic> json) {
    return StudioRunResultPayloadDto(
      verdict: (json['verdict'] ?? 'AFFORDABLE').toString(),
      endingBaseline: (json['endingBaseline'] as num?)?.toDouble() ?? 0.0,
      endingScenario: (json['endingScenario'] as num?)?.toDouble() ?? 0.0,
      netScenarioImpact: (json['netScenarioImpact'] as num?)?.toDouble() ?? 0.0,
      lowestCashPoint: (json['lowestCashPoint'] as num?)?.toDouble() ?? 0.0,
      lowestCashMonth: (json['lowestCashMonth'] ?? '').toString(),
      deficitProbabilityPct:
          (json['deficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      valueAtRiskP10: (json['valueAtRiskP10'] as num?)?.toDouble() ?? 0.0,
      endingP50: (json['endingP50'] as num?)?.toDouble() ?? 0.0,
      endingP90: (json['endingP90'] as num?)?.toDouble() ?? 0.0,
      breakevenMonth: (json['breakevenMonth'] as num?)?.toInt(),
      runwayMonths: (json['runwayMonths'] as num?)?.toDouble(),
      kpiCards: (json['kpiCards'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => StudioKpiItemDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      monthlyProjections:
          (json['monthlyProjections'] as List<dynamic>? ?? const [])
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) => MonthlyProjectionRowDto.fromJson(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList(),
      sensitivityDrivers:
          (json['sensitivityDrivers'] as List<dynamic>? ?? const [])
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) =>
                    SensitivityDriverDto.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList(),
      aiExecutiveBrief: json['aiExecutiveBrief']?.toString(),
      aiModel: json['aiModel']?.toString(),
      aiStatus: json['aiStatus']?.toString(),
    );
  }
}

class StudioNodeTraceDto {
  const StudioNodeTraceDto({
    required this.id,
    required this.nodeId,
    required this.nodeType,
    this.nodeLabel,
    this.executionOrder = 0,
    required this.status,
    this.inputsSummary = const {},
    this.outputsSummary = const {},
    this.formulaDescription,
    this.warnings = const [],
    this.errorMessage,
    this.durationMs = 0,
  });

  final String id;
  final String nodeId;
  final String nodeType;
  final String? nodeLabel;
  final int executionOrder;
  final String status;
  final Map<String, dynamic> inputsSummary;
  final Map<String, dynamic> outputsSummary;
  final String? formulaDescription;
  final List<String> warnings;
  final String? errorMessage;
  final int durationMs;

  factory StudioNodeTraceDto.fromJson(Map<String, dynamic> json) {
    return StudioNodeTraceDto(
      id: (json['id'] ?? '').toString(),
      nodeId: (json['nodeId'] ?? '').toString(),
      nodeType: (json['nodeType'] ?? '').toString(),
      nodeLabel: json['nodeLabel']?.toString(),
      executionOrder: (json['executionOrder'] as num?)?.toInt() ?? 0,
      status: (json['status'] ?? 'SUCCEEDED').toString(),
      inputsSummary: json['inputsSummary'] is Map
          ? Map<String, dynamic>.from(json['inputsSummary'] as Map)
          : const {},
      outputsSummary: json['outputsSummary'] is Map
          ? Map<String, dynamic>.from(json['outputsSummary'] as Map)
          : const {},
      formulaDescription: json['formulaDescription']?.toString(),
      warnings: (json['warnings'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      errorMessage: json['errorMessage']?.toString(),
      durationMs: (json['durationMs'] as num?)?.toInt() ?? 0,
    );
  }
}

class StudioRunDto {
  const StudioRunDto({
    required this.id,
    required this.studioId,
    this.variantId,
    this.variantName,
    required this.status,
    this.baseCurrency = 'USD',
    this.horizonMonths = 6,
    this.monteCarloSeed = 42,
    this.monteCarloPaths = 1000,
    this.snapshotMetadata,
    this.result,
    this.validationIssues = const [],
    this.errorMessage,
    this.durationMs,
    required this.createdAt,
  });

  final String id;
  final String studioId;
  final String? variantId;
  final String? variantName;
  final String status;
  final String baseCurrency;
  final int horizonMonths;
  final int monteCarloSeed;
  final int monteCarloPaths;
  final SnapshotMetadataDto? snapshotMetadata;
  final StudioRunResultPayloadDto? result;
  final List<ValidationIssueDto> validationIssues;
  final String? errorMessage;
  final int? durationMs;
  final String createdAt;

  factory StudioRunDto.fromJson(Map<String, dynamic> json) {
    return StudioRunDto(
      id: (json['id'] ?? '').toString(),
      studioId: (json['studioId'] ?? '').toString(),
      variantId: json['variantId']?.toString(),
      variantName: json['variantName']?.toString(),
      status: (json['status'] ?? 'SUCCEEDED').toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      horizonMonths: (json['horizonMonths'] as num?)?.toInt() ?? 6,
      monteCarloSeed: (json['monteCarloSeed'] as num?)?.toInt() ?? 42,
      monteCarloPaths: (json['monteCarloPaths'] as num?)?.toInt() ?? 1000,
      snapshotMetadata: json['snapshotMetadata'] is Map
          ? SnapshotMetadataDto.fromJson(
              Map<String, dynamic>.from(json['snapshotMetadata'] as Map),
            )
          : null,
      result: json['result'] is Map
          ? StudioRunResultPayloadDto.fromJson(
              Map<String, dynamic>.from(json['result'] as Map),
            )
          : null,
      validationIssues: (json['validationIssues'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map((e) => ValidationIssueDto.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      errorMessage: json['errorMessage']?.toString(),
      durationMs: (json['durationMs'] as num?)?.toInt(),
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }
}

class StudioSummaryDto {
  const StudioSummaryDto({
    required this.id,
    required this.name,
    this.description,
    this.baseCurrency = 'USD',
    this.sourceType = 'BLANK',
    this.templateKey,
    this.nodeCount = 0,
    this.edgeCount = 0,
    this.draftVersion = 1,
    this.lastVerdict,
    this.lastEndingScenario,
    required this.updatedAt,
  });

  final String id;
  final String name;
  final String? description;
  final String baseCurrency;
  final String sourceType;
  final String? templateKey;
  final int nodeCount;
  final int edgeCount;
  final int draftVersion;
  final String? lastVerdict;
  final double? lastEndingScenario;
  final String updatedAt;

  factory StudioSummaryDto.fromJson(Map<String, dynamic> json) {
    return StudioSummaryDto(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: json['description']?.toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      sourceType: (json['sourceType'] ?? 'BLANK').toString(),
      templateKey: json['templateKey']?.toString(),
      nodeCount: (json['nodeCount'] as num?)?.toInt() ?? 0,
      edgeCount: (json['edgeCount'] as num?)?.toInt() ?? 0,
      draftVersion: (json['draftVersion'] as num?)?.toInt() ?? 1,
      lastVerdict: json['lastVerdict']?.toString(),
      lastEndingScenario: (json['lastEndingScenario'] as num?)?.toDouble(),
      updatedAt: (json['updatedAt'] ?? '').toString(),
    );
  }
}

class StudioDetailDto {
  const StudioDetailDto({
    required this.id,
    required this.name,
    this.description,
    this.baseCurrency = 'USD',
    this.sourceType = 'BLANK',
    this.templateKey,
    this.draftVersion = 1,
    required this.graph,
    required this.validation,
    this.latestRun,
  });

  final String id;
  final String name;
  final String? description;
  final String baseCurrency;
  final String sourceType;
  final String? templateKey;
  final int draftVersion;
  final StudioGraphDocumentDto graph;
  final GraphValidationReportDto validation;
  final StudioRunDto? latestRun;

  factory StudioDetailDto.fromJson(Map<String, dynamic> json) {
    return StudioDetailDto(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: json['description']?.toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      sourceType: (json['sourceType'] ?? 'BLANK').toString(),
      templateKey: json['templateKey']?.toString(),
      draftVersion: (json['draftVersion'] as num?)?.toInt() ?? 1,
      graph: json['graph'] is Map
          ? StudioGraphDocumentDto.fromJson(
              Map<String, dynamic>.from(json['graph'] as Map),
            )
          : const StudioGraphDocumentDto(name: 'Studio'),
      validation: json['validation'] is Map
          ? GraphValidationReportDto.fromJson(
              Map<String, dynamic>.from(json['validation'] as Map),
            )
          : const GraphValidationReportDto(),
      latestRun: json['latestRun'] is Map
          ? StudioRunDto.fromJson(
              Map<String, dynamic>.from(json['latestRun'] as Map),
            )
          : null,
    );
  }
}

class StudioVersionDto {
  const StudioVersionDto({
    required this.id,
    required this.versionNumber,
    this.changeSummary,
    this.createdByEmail = '',
    required this.createdAt,
    required this.graph,
  });

  final String id;
  final int versionNumber;
  final String? changeSummary;
  final String createdByEmail;
  final String createdAt;
  final StudioGraphDocumentDto graph;

  factory StudioVersionDto.fromJson(Map<String, dynamic> json) {
    return StudioVersionDto(
      id: (json['id'] ?? '').toString(),
      versionNumber: (json['versionNumber'] as num?)?.toInt() ?? 1,
      changeSummary: json['changeSummary']?.toString(),
      createdByEmail: (json['createdByEmail'] ?? '').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
      graph: json['graph'] is Map
          ? StudioGraphDocumentDto.fromJson(
              Map<String, dynamic>.from(json['graph'] as Map),
            )
          : const StudioGraphDocumentDto(name: 'Version'),
    );
  }
}

class StudioAiPatchOpDto {
  const StudioAiPatchOpDto({
    required this.op,
    required this.targetNodeId,
    required this.targetNodeType,
    this.parameterKey,
    this.beforeValue,
    this.afterValue,
    this.reasonEn,
    this.reasonAr,
    this.nodeToAdd,
    this.edgeToAdd,
  });

  final String op;
  final String targetNodeId;
  final String targetNodeType;
  final String? parameterKey;
  final dynamic beforeValue;
  final dynamic afterValue;
  final String? reasonEn;
  final String? reasonAr;
  final StudioNodeDto? nodeToAdd;
  final StudioEdgeDto? edgeToAdd;

  factory StudioAiPatchOpDto.fromJson(Map<String, dynamic> json) {
    return StudioAiPatchOpDto(
      op: (json['op'] ?? 'UPDATE_PARAM').toString(),
      targetNodeId: (json['targetNodeId'] ?? '').toString(),
      targetNodeType: (json['targetNodeType'] ?? '').toString(),
      parameterKey: json['parameterKey']?.toString(),
      beforeValue: json['beforeValue'],
      afterValue: json['afterValue'],
      reasonEn: json['reasonEn']?.toString(),
      reasonAr: json['reasonAr']?.toString(),
      nodeToAdd: json['nodeToAdd'] is Map
          ? StudioNodeDto.fromJson(
              Map<String, dynamic>.from(json['nodeToAdd'] as Map),
            )
          : null,
      edgeToAdd: json['edgeToAdd'] is Map
          ? StudioEdgeDto.fromJson(
              Map<String, dynamic>.from(json['edgeToAdd'] as Map),
            )
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
    'op': op,
    'targetNodeId': targetNodeId,
    'targetNodeType': targetNodeType,
    if (parameterKey != null) 'parameterKey': parameterKey,
    'beforeValue': beforeValue,
    'afterValue': afterValue,
    if (reasonEn != null) 'reasonEn': reasonEn,
    if (reasonAr != null) 'reasonAr': reasonAr,
    if (nodeToAdd != null) 'nodeToAdd': nodeToAdd!.toJson(),
    if (edgeToAdd != null) 'edgeToAdd': edgeToAdd!.toJson(),
  };
}

class StudioAiProposalDto {
  const StudioAiProposalDto({
    required this.proposalId,
    required this.intent,
    required this.summary,
    this.graphDraft,
    this.draftValid = false,
    this.draftValidationIssues = const [],
    this.patches = const [],
    this.questions = const [],
    this.warnings = const [],
    this.confidence = 'MEDIUM',
    this.aiModel,
    this.aiAvailable = true,
  });

  final String proposalId;
  final String intent;
  final String summary;
  final StudioGraphDocumentDto? graphDraft;
  final bool draftValid;
  final List<ValidationIssueDto> draftValidationIssues;
  final List<StudioAiPatchOpDto> patches;
  final List<String> questions;
  final List<String> warnings;
  final String confidence;
  final String? aiModel;
  final bool aiAvailable;

  factory StudioAiProposalDto.fromJson(Map<String, dynamic> json) {
    return StudioAiProposalDto(
      proposalId: (json['proposalId'] ?? '').toString(),
      intent: (json['intent'] ?? 'EXPLAIN_NODE').toString(),
      summary: (json['summary'] ?? '').toString(),
      graphDraft: json['graphDraft'] is Map
          ? StudioGraphDocumentDto.fromJson(
              Map<String, dynamic>.from(json['graphDraft'] as Map),
            )
          : null,
      draftValid: json['draftValid'] == true,
      draftValidationIssues:
          (json['draftValidationIssues'] as List<dynamic>? ?? const [])
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) =>
                    ValidationIssueDto.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList(),
      patches: (json['patches'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioAiPatchOpDto.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      questions: (json['questions'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      warnings: (json['warnings'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      confidence: (json['confidence'] ?? 'MEDIUM').toString(),
      aiModel: json['aiModel']?.toString(),
      aiAvailable: json['aiAvailable'] != false,
    );
  }
}

class StudioRunCompareColumnDto {
  const StudioRunCompareColumnDto({
    required this.runId,
    required this.label,
    this.variantName,
    this.baseCurrency = 'USD',
    required this.verdict,
    this.endingScenario = 0,
    this.netImpact = 0,
    this.deficitProbabilityPct = 0,
    this.p10Ending = 0,
    this.p90Ending = 0,
  });

  final String runId;
  final String label;
  final String? variantName;
  final String baseCurrency;
  final String verdict;
  final double endingScenario;
  final double netImpact;
  final double deficitProbabilityPct;
  final double p10Ending;
  final double p90Ending;

  factory StudioRunCompareColumnDto.fromJson(Map<String, dynamic> json) {
    return StudioRunCompareColumnDto(
      runId: (json['runId'] ?? '').toString(),
      label: (json['label'] ?? '').toString(),
      variantName: json['variantName']?.toString(),
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      verdict: (json['verdict'] ?? '').toString(),
      endingScenario: (json['endingScenario'] as num?)?.toDouble() ?? 0.0,
      netImpact: (json['netImpact'] as num?)?.toDouble() ?? 0.0,
      deficitProbabilityPct:
          (json['deficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      p10Ending: (json['p10Ending'] as num?)?.toDouble() ?? 0.0,
      p90Ending: (json['p90Ending'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class StudioCompareResponseDto {
  const StudioCompareResponseDto({
    this.baseCurrency = 'USD',
    this.snapshotTimestampsDiffer = false,
    this.snapshotNoticeEn = '',
    this.snapshotNoticeAr = '',
    this.columns = const [],
    this.aiComparisonBrief,
  });

  final String baseCurrency;
  final bool snapshotTimestampsDiffer;
  final String snapshotNoticeEn;
  final String snapshotNoticeAr;
  final List<StudioRunCompareColumnDto> columns;
  final String? aiComparisonBrief;

  factory StudioCompareResponseDto.fromJson(Map<String, dynamic> json) {
    return StudioCompareResponseDto(
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      snapshotTimestampsDiffer: json['snapshotTimestampsDiffer'] == true,
      snapshotNoticeEn: (json['snapshotNoticeEn'] ?? '').toString(),
      snapshotNoticeAr: (json['snapshotNoticeAr'] ?? '').toString(),
      columns: (json['columns'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioRunCompareColumnDto.fromJson(
              Map<String, dynamic>.from(e),
            ),
          )
          .toList(),
      aiComparisonBrief: json['aiComparisonBrief']?.toString(),
    );
  }
}

class StudioGoalSeekSolutionDto {
  const StudioGoalSeekSolutionDto({
    required this.id,
    required this.rank,
    required this.nodeId,
    required this.nodeType,
    required this.nodeLabel,
    required this.parameterKey,
    required this.parameterLabelEn,
    required this.parameterLabelAr,
    this.beforeValue,
    this.afterValue,
    this.leverSummaryEn = '',
    this.leverSummaryAr = '',
    this.targetMet = false,
    this.achievedMetricValue = 0,
    this.endingScenario = 0,
    this.lowestCashPoint = 0,
    this.deficitProbabilityPct = 0,
    this.verdict = 'TIGHT',
    required this.patch,
  });

  final String id;
  final int rank;
  final String nodeId;
  final String nodeType;
  final String nodeLabel;
  final String parameterKey;
  final String parameterLabelEn;
  final String parameterLabelAr;
  final dynamic beforeValue;
  final dynamic afterValue;
  final String leverSummaryEn;
  final String leverSummaryAr;
  final bool targetMet;
  final double achievedMetricValue;
  final double endingScenario;
  final double lowestCashPoint;
  final double deficitProbabilityPct;
  final String verdict;
  final StudioAiPatchOpDto patch;

  factory StudioGoalSeekSolutionDto.fromJson(Map<String, dynamic> json) {
    return StudioGoalSeekSolutionDto(
      id: (json['id'] ?? '').toString(),
      rank: (json['rank'] as num?)?.toInt() ?? 1,
      nodeId: (json['nodeId'] ?? '').toString(),
      nodeType: (json['nodeType'] ?? '').toString(),
      nodeLabel: (json['nodeLabel'] ?? '').toString(),
      parameterKey: (json['parameterKey'] ?? '').toString(),
      parameterLabelEn: (json['parameterLabelEn'] ?? '').toString(),
      parameterLabelAr: (json['parameterLabelAr'] ?? '').toString(),
      beforeValue: json['beforeValue'],
      afterValue: json['afterValue'],
      leverSummaryEn: (json['leverSummaryEn'] ?? '').toString(),
      leverSummaryAr: (json['leverSummaryAr'] ?? '').toString(),
      targetMet: json['targetMet'] == true,
      achievedMetricValue:
          (json['achievedMetricValue'] as num?)?.toDouble() ?? 0.0,
      endingScenario: (json['endingScenario'] as num?)?.toDouble() ?? 0.0,
      lowestCashPoint: (json['lowestCashPoint'] as num?)?.toDouble() ?? 0.0,
      deficitProbabilityPct:
          (json['deficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      verdict: (json['verdict'] ?? 'TIGHT').toString(),
      patch: StudioAiPatchOpDto.fromJson(
        Map<String, dynamic>.from((json['patch'] as Map?) ?? const {}),
      ),
    );
  }
}

class StudioGoalSeekResponseDto {
  const StudioGoalSeekResponseDto({
    required this.studioId,
    required this.objective,
    required this.targetValue,
    this.baseCurrency = 'USD',
    this.currentVerdict = 'TIGHT',
    this.currentMetricValue = 0,
    this.currentEndingScenario = 0,
    this.currentLowestCashPoint = 0,
    this.currentDeficitProbabilityPct = 0,
    this.alreadyMet = false,
    this.solutions = const [],
    this.combinedMinimumPatches = const [],
    this.combinedTargetMet = false,
    this.combinedAchievedMetricValue = 0,
    this.combinedEndingScenario = 0,
    this.combinedLowestCashPoint = 0,
    this.combinedDeficitProbabilityPct = 0,
    this.summaryEn = '',
    this.summaryAr = '',
    this.durationMs = 0,
  });

  final String studioId;
  final String objective;
  final double targetValue;
  final String baseCurrency;
  final String currentVerdict;
  final double currentMetricValue;
  final double currentEndingScenario;
  final double currentLowestCashPoint;
  final double currentDeficitProbabilityPct;
  final bool alreadyMet;
  final List<StudioGoalSeekSolutionDto> solutions;
  final List<StudioAiPatchOpDto> combinedMinimumPatches;
  final bool combinedTargetMet;
  final double combinedAchievedMetricValue;
  final double combinedEndingScenario;
  final double combinedLowestCashPoint;
  final double combinedDeficitProbabilityPct;
  final String summaryEn;
  final String summaryAr;
  final int durationMs;

  factory StudioGoalSeekResponseDto.fromJson(Map<String, dynamic> json) {
    return StudioGoalSeekResponseDto(
      studioId: (json['studioId'] ?? '').toString(),
      objective: (json['objective'] ?? 'LOWEST_CASH_MIN').toString(),
      targetValue: (json['targetValue'] as num?)?.toDouble() ?? 0.0,
      baseCurrency: (json['baseCurrency'] ?? 'USD').toString(),
      currentVerdict: (json['currentVerdict'] ?? 'TIGHT').toString(),
      currentMetricValue:
          (json['currentMetricValue'] as num?)?.toDouble() ?? 0.0,
      currentEndingScenario:
          (json['currentEndingScenario'] as num?)?.toDouble() ?? 0.0,
      currentLowestCashPoint:
          (json['currentLowestCashPoint'] as num?)?.toDouble() ?? 0.0,
      currentDeficitProbabilityPct:
          (json['currentDeficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      alreadyMet: json['alreadyMet'] == true,
      solutions: (json['solutions'] as List<dynamic>? ?? const [])
          .whereType<Map<dynamic, dynamic>>()
          .map(
            (e) => StudioGoalSeekSolutionDto.fromJson(
              Map<String, dynamic>.from(e),
            ),
          )
          .toList(),
      combinedMinimumPatches:
          (json['combinedMinimumPatches'] as List<dynamic>? ?? const [])
              .whereType<Map<dynamic, dynamic>>()
              .map(
                (e) => StudioAiPatchOpDto.fromJson(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList(),
      combinedTargetMet: json['combinedTargetMet'] == true,
      combinedAchievedMetricValue:
          (json['combinedAchievedMetricValue'] as num?)?.toDouble() ?? 0.0,
      combinedEndingScenario:
          (json['combinedEndingScenario'] as num?)?.toDouble() ?? 0.0,
      combinedLowestCashPoint:
          (json['combinedLowestCashPoint'] as num?)?.toDouble() ?? 0.0,
      combinedDeficitProbabilityPct:
          (json['combinedDeficitProbabilityPct'] as num?)?.toDouble() ?? 0.0,
      summaryEn: (json['summaryEn'] ?? '').toString(),
      summaryAr: (json['summaryAr'] ?? '').toString(),
      durationMs: (json['durationMs'] as num?)?.toInt() ?? 0,
    );
  }
}
