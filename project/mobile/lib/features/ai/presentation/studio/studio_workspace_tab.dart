import 'dart:math' as math;

import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_loader.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'studio_canvas_widget.dart';
import 'studio_outline_view.dart';
import 'studio_sheets.dart';

class StudioWorkspaceTab extends ConsumerStatefulWidget {
  const StudioWorkspaceTab({
    super.key,
    required this.isArabic,
    required this.langCode,
    this.initialStudioId,
    this.onCanvasInteractionLock,
  });

  final bool isArabic;
  final String langCode;
  final String? initialStudioId;
  final ValueChanged<bool>? onCanvasInteractionLock;

  @override
  ConsumerState<StudioWorkspaceTab> createState() => _StudioWorkspaceTabState();
}

class _StudioWorkspaceTabState extends ConsumerState<StudioWorkspaceTab> {
  NodeCatalogResponseDto? _catalog;
  List<StudioSummaryDto> _studios = const [];
  StudioDetailDto? _detail;
  StudioGraphDocumentDto _graph = const StudioGraphDocumentDto(
    name: 'AFAB Flow',
  );
  GraphValidationReportDto? _validation;
  StudioRunDto? _activeRun;
  List<StudioNodeTraceDto> _traces = const [];
  StudioAiProposalDto? _aiProposal;
  StudioCompareResponseDto? _compareRes;

  final List<StudioGraphDocumentDto> _undoStack = [];
  final List<StudioGraphDocumentDto> _redoStack = [];

  bool _loading = true;
  bool _running = false;
  bool _saving = false;
  bool _aiLoading = false;
  bool _dirty = false;
  bool _outlineMode =
      false; // Toggle between Canvas and accessible Outline mode
  String? _selectedNodeId;
  String _activeVariantId = 'base';
  VoidCallback? _fullscreenRefresh;

  void _refreshViews([VoidCallback? mutate]) {
    if (!mounted) return;
    setState(mutate ?? () {});
    _fullscreenRefresh?.call();
  }

  @override
  void initState() {
    super.initState();
    Future.microtask(_bootstrap);
  }

  @override
  void didUpdateWidget(covariant StudioWorkspaceTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialStudioId != null &&
        widget.initialStudioId != oldWidget.initialStudioId &&
        widget.initialStudioId != _detail?.id) {
      Future.microtask(() => _loadStudioById(widget.initialStudioId!));
    }
  }

  Map<String, NodeTypeDescriptorDto> get _descriptorMap => {
    for (final d in _catalog?.nodes ?? const <NodeTypeDescriptorDto>[])
      d.type: d,
  };

  Map<String, StudioNodeTraceDto> get _traceByNodeId => {
    for (final t in _traces) t.nodeId: t,
  };

  Future<void> _bootstrap() async {
    setState(() => _loading = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final res = await Future.wait([
        repo.getStudioCatalog(),
        repo.listStudios(),
      ]);
      if (!mounted) return;
      final cat = res[0] as NodeCatalogResponseDto;
      final list = res[1] as List<StudioSummaryDto>;
      setState(() {
        _catalog = cat;
        _studios = list;
      });
      if (widget.initialStudioId != null) {
        await _loadStudioById(widget.initialStudioId!);
      } else if (list.isNotEmpty) {
        await _loadStudioById(list.first.id);
      }
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadStudioById(String studioId) async {
    final repo = ref.read(aiRepositoryProvider);
    final detail = await repo.getStudio(studioId);
    List<StudioNodeTraceDto> traces = const [];
    if (detail.latestRun != null) {
      try {
        traces = await repo.getStudioRunTrace(studioId, detail.latestRun!.id);
      } catch (_) {}
    }
    if (!mounted) return;
    _refreshViews(() {
      _detail = detail;
      _graph = detail.graph;
      _validation = detail.validation;
      _activeRun = detail.latestRun;
      _traces = traces;
      _selectedNodeId = null;
      _activeVariantId = 'base';
      _undoStack.clear();
      _redoStack.clear();
      _dirty = false;
    });
  }

  Future<void> _createStudio({
    required String sourceType,
    String? templateKey,
    String? name,
  }) async {
    setState(() => _loading = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final created = await repo.createStudio(
        name: name,
        sourceType: sourceType,
        templateKey: templateKey,
      );
      final list = await repo.listStudios();
      if (!mounted) return;
      setState(() => _studios = list);
      await _loadStudioById(created.id);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _commitGraph(StudioGraphDocumentDto next, {bool pushUndo = true}) {
    if (pushUndo) {
      _undoStack.add(_graph);
      if (_undoStack.length > 30) _undoStack.removeAt(0);
      _redoStack.clear();
    }
    _refreshViews(() {
      _graph = next;
      _dirty = true;
    });
  }

  void _undo() {
    if (_undoStack.isEmpty) return;
    _redoStack.insert(0, _graph);
    final prev = _undoStack.removeLast();
    _refreshViews(() {
      _graph = prev;
      _dirty = true;
    });
  }

  void _redo() {
    if (_redoStack.isEmpty) return;
    _undoStack.add(_graph);
    final next = _redoStack.removeAt(0);
    _refreshViews(() {
      _graph = next;
      _dirty = true;
    });
  }

  Future<void> _saveDraft({bool snapshot = false}) async {
    final det = _detail;
    if (det == null) return;
    setState(() => _saving = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final updated = await repo.saveStudioDraft(
        det.id,
        name: _graph.name,
        expectedDraftVersion: det.draftVersion,
        createVersionSnapshot: snapshot,
        changeSummary: snapshot ? 'Mobile studio snapshot' : null,
        graph: _graph,
      );
      if (!mounted) return;
      setState(() {
        _detail = updated;
        _validation = updated.validation;
        _dirty = false;
      });
      if (snapshot) {
        AfabToast.showSuccess(
          context,
          widget.isArabic ? 'تم حفظ اللقطة' : 'Snapshot saved',
        );
      }
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _runSimulation({bool openResults = true}) async {
    final det = _detail;
    if (det == null) return;
    _refreshViews(() => _running = true);
    try {
      if (_dirty) await _saveDraft();
      final repo = ref.read(aiRepositoryProvider);
      final effective = _graph.applyVariant(_activeVariantId);
      final run = await repo.runStudio(
        det.id,
        graphOverride: effective,
        variantId: _activeVariantId,
        lang: widget.langCode,
      );
      final traces = await repo.getStudioRunTrace(det.id, run.id);
      final list = await repo.listStudios();
      if (!mounted) return;
      _refreshViews(() {
        _activeRun = run;
        _traces = traces;
        _studios = list;
      });
      if (openResults && mounted && run.result != null) {
        _openResultsSheet(run, traces);
      } else if (run.errorMessage != null) {
        AfabToast.showError(context, run.errorMessage!);
      }
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) _refreshViews(() => _running = false);
    }
  }

  Future<void> _launchShowcaseBuild(
    String templateKey, {
    bool autoDiagnose = false,
  }) async {
    setState(() => _loading = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final isAr = widget.isArabic;
      final created = await repo.createStudio(
        name: templateKey == 'bad-deficit-stress-lab'
            ? (isAr ? 'نموذج أزمة السيولة' : 'Liquidity Crunch Stress Lab')
            : (isAr ? 'مختبر المحاكاة (14 عقدة)' : 'Simulation Test Lab (14n)'),
        sourceType: 'TEMPLATE',
        templateKey: templateKey,
      );
      final list = await repo.listStudios();
      if (!mounted) return;
      setState(() => _studios = list);
      await _loadStudioById(created.id);
      if (!mounted) return;
      setState(() => _loading = false);

      await _runSimulation(openResults: !autoDiagnose);
      if (!mounted || !autoDiagnose || _detail == null) return;

      setState(() => _aiLoading = true);
      final proposal = await repo.aiSuggestStudio(
        _detail!.id,
        goal: 'Liquidity Recovery',
        runId: _activeRun?.id,
        currentGraph: _graph,
        lang: widget.langCode,
      );
      if (!mounted) return;
      setState(() {
        _aiProposal = proposal;
        _aiLoading = false;
      });
      _openAiSheet();
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _aiLoading = false;
        });
      }
    }
  }

  Future<void> _diagnoseAndOpenAiSheet({String? goal}) async {
    final det = _detail;
    if (det == null) return;
    setState(() => _aiLoading = true);
    try {
      final p = await ref
          .read(aiRepositoryProvider)
          .aiSuggestStudio(
            det.id,
            goal: goal,
            runId: _activeRun?.id,
            currentGraph: _graph,
            lang: widget.langCode,
          );
      if (!mounted) return;
      setState(() {
        _aiProposal = p;
        _aiLoading = false;
      });
      _openAiSheet();
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _aiLoading = false);
    }
  }

  void _openGoalSeekSheet() {
    final det = _detail;
    if (det == null) return;
    final repo = ref.read(aiRepositoryProvider);
    showStudioGoalSeekSheet(
      context: context,
      baseCurrency: _graph.baseCurrency,
      isArabic: widget.isArabic,
      onSolve: (objective, targetValue) async {
        try {
          if (_dirty) await _saveDraft();
          return await repo.goalSeekStudio(
            det.id,
            graphOverride: _graph.applyVariant(_activeVariantId),
            variantId: _activeVariantId,
            objective: objective,
            targetValue: targetValue,
            lang: widget.langCode,
          );
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
          return null;
        }
      },
      onApplySolution: (patches, summary) async {
        try {
          final updated = await repo.aiApplyStudioProposal(
            det.id,
            proposalId: 'goalseek-${DateTime.now().millisecondsSinceEpoch}',
            baseGraph: _graph,
            approvedPatches: patches,
            saveVersionSnapshot: true,
            changeSummary: summary,
          );
          if (!mounted) return;
          await _loadStudioById(updated.id);
          if (!mounted) return;
          AfabToast.showSuccess(
            context,
            widget.isArabic
                ? 'تم تطبيق حل الهدف وإعادة المحاكاة'
                : 'Goal-Seek applied — re-running simulation',
          );
          await _runSimulation();
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
        }
      },
    );
  }

  void _openQuickGuideSheet() {
    showStudioQuickGuideSheet(
      context: context,
      isArabic: widget.isArabic,
      onLaunchTestLab: () => _launchShowcaseBuild('simulation-test-lab'),
      onLaunchBadLab: () =>
          _launchShowcaseBuild('bad-deficit-stress-lab', autoDiagnose: true),
    );
  }

  String _formatVerdict(String verdict, bool isAr) {
    if (!isAr) return verdict;
    switch (verdict.toUpperCase()) {
      case 'DEFICIT_RISK':
        return 'خطر عجز';
      case 'TIGHT':
        return 'سيولة ضيقة';
      case 'AFFORDABLE':
        return 'مستقر وميسور';
      default:
        return verdict;
    }
  }

  void _addNode(NodeTypeDescriptorDto desc) {
    final offset = (_graph.nodes.length % 5) * 44.0;
    final params = <String, dynamic>{};
    for (final p in desc.parameters) {
      if (p.defaultValue != null) params[p.key] = p.defaultValue;
    }
    final node = StudioNodeDto(
      id: 'm_${desc.type.toLowerCase()}_${DateTime.now().millisecondsSinceEpoch % 10000}',
      type: desc.type,
      typeVersion: desc.typeVersion,
      label: widget.isArabic ? desc.titleAr : desc.titleEn,
      position: StudioPositionDto(x: 90 + offset, y: 90 + offset * 0.7),
      parameters: params,
    );
    _commitGraph(_graph.copyWith(nodes: [..._graph.nodes, node]));
    setState(() => _selectedNodeId = node.id);
  }

  void _connectPorts(
    String srcNodeId,
    String srcPortId,
    String dstNodeId,
    String dstPortId,
  ) {
    final edge = StudioEdgeDto(
      id: 'me_${srcNodeId}_${dstNodeId}_${DateTime.now().millisecondsSinceEpoch % 10000}',
      sourceNodeId: srcNodeId,
      sourcePortId: srcPortId,
      targetNodeId: dstNodeId,
      targetPortId: dstPortId,
    );
    _commitGraph(_graph.copyWith(edges: [..._graph.edges, edge]));
  }

  void _deleteEdge(String edgeId) {
    _commitGraph(
      _graph.copyWith(
        edges: _graph.edges.where((e) => e.id != edgeId).toList(),
      ),
    );
  }

  void _toggleBypass(String nodeId) {
    _commitGraph(
      _graph.copyWith(
        nodes: _graph.nodes
            .map((n) => n.id == nodeId ? n.copyWith(disabled: !n.disabled) : n)
            .toList(),
      ),
    );
  }

  void _duplicateNode(String nodeId) {
    final orig = _graph.nodes.where((n) => n.id == nodeId).firstOrNull;
    if (orig == null) return;
    final copy = orig.copyWith(
      id: '${orig.id}_cp_${DateTime.now().millisecondsSinceEpoch % 1000}',
      label: '${orig.label} (Copy)',
      position: StudioPositionDto(
        x: orig.position.x + 36,
        y: orig.position.y + 36,
      ),
      parameters: Map<String, dynamic>.from(orig.parameters),
    );
    _commitGraph(_graph.copyWith(nodes: [..._graph.nodes, copy]));
  }

  void _deleteNode(String nodeId) {
    _commitGraph(
      _graph.copyWith(
        nodes: _graph.nodes.where((n) => n.id != nodeId).toList(),
        edges: _graph.edges
            .where((e) => e.sourceNodeId != nodeId && e.targetNodeId != nodeId)
            .toList(),
      ),
    );
    if (_selectedNodeId == nodeId) {
      setState(() => _selectedNodeId = null);
    }
  }

  void _openInspector(String nodeId) {
    final effective = _graph.applyVariant(_activeVariantId);
    final node = effective.nodes.where((n) => n.id == nodeId).firstOrNull;
    if (node == null) return;
    final desc = _descriptorMap[node.type];
    final trace = _traceByNodeId[node.id];
    final issues = (_validation?.issues ?? const <ValidationIssueDto>[])
        .where((i) => i.nodeId == node.id)
        .toList();

    showStudioNodeInspectorSheet(
      context: context,
      node: node,
      descriptor: desc,
      trace: trace,
      nodeIssues: issues,
      isArabic: widget.isArabic,
      onLabelChanged: (lbl) {
        _commitGraph(
          _graph.copyWith(
            nodes: _graph.nodes
                .map((n) => n.id == node.id ? n.copyWith(label: lbl) : n)
                .toList(),
          ),
          pushUndo: false,
        );
      },
      onParamChanged: (key, val) {
        if (_activeVariantId != 'base' && _activeVariantId != 'var-base') {
          _commitGraph(
            _graph.copyWith(
              variants: _graph.variants.map((v) {
                if (v.id != _activeVariantId) return v;
                final nextOv = Map<String, Map<String, dynamic>>.from(
                  v.nodeParameterOverrides,
                );
                nextOv[node.id] = {...(nextOv[node.id] ?? const {}), key: val};
                return StudioVariantDto(
                  id: v.id,
                  name: v.name,
                  kind: v.kind,
                  description: v.description,
                  nodeParameterOverrides: nextOv,
                );
              }).toList(),
            ),
            pushUndo: false,
          );
          return;
        }
        _commitGraph(
          _graph.copyWith(
            nodes: _graph.nodes
                .map(
                  (n) => n.id == node.id
                      ? n.copyWith(parameters: {...n.parameters, key: val})
                      : n,
                )
                .toList(),
          ),
          pushUndo: false,
        );
      },
      onToggleBypass: () => _toggleBypass(node.id),
      onDuplicate: () => _duplicateNode(node.id),
      onDelete: () => _deleteNode(node.id),
      onAskAiExplain: () => _triggerAiExplain(node.id),
    );
  }

  void _openPortPicker(
    StudioNodeDto node, {
    NodePortSpecDto? focusPort,
    bool focusIsInput = false,
  }) {
    showStudioPortConnectorSheet(
      context: context,
      graph: _graph.applyVariant(_activeVariantId),
      descriptors: _descriptorMap,
      anchorNode: node,
      focusPort: focusPort,
      focusIsInput: focusIsInput,
      isArabic: widget.isArabic,
      onConnectPorts: _connectPorts,
      onDeleteEdge: _deleteEdge,
    );
  }

  void _autoArrangeLayout() {
    if (_graph.nodes.isEmpty) return;
    int catLayer(String type) {
      switch (_descriptorMap[type]?.category) {
        case 'DATA_SOURCE':
          return 0;
        case 'ASSUMPTION':
          return 1;
        case 'FORMULA':
          return 2;
        case 'CALCULATION':
          return 3;
        case 'SIMULATION':
        case 'AI':
          return 4;
        case 'OUTPUT':
          return 5;
        default:
          return 2;
      }
    }

    final layers = <String, int>{
      for (final n in _graph.nodes) n.id: catLayer(n.type),
    };
    for (int pass = 0; pass < _graph.nodes.length; pass++) {
      bool changed = false;
      for (final e in _graph.edges) {
        final sLayer = layers[e.sourceNodeId] ?? 0;
        final tLayer = layers[e.targetNodeId] ?? 0;
        if (tLayer <= sLayer) {
          layers[e.targetNodeId] = math.min(7, sLayer + 1);
          changed = true;
        }
      }
      if (!changed) break;
    }

    final byLayer = <int, List<StudioNodeDto>>{};
    for (final n in _graph.nodes) {
      byLayer.putIfAbsent(layers[n.id] ?? 0, () => []).add(n);
    }

    final arrangedPos = <String, StudioPositionDto>{};
    for (final entry in byLayer.entries) {
      final colX = 48.0 + entry.key * 288.0;
      entry.value.sort((a, b) => a.position.y.compareTo(b.position.y));
      for (int row = 0; row < entry.value.length; row++) {
        arrangedPos[entry.value[row].id] = StudioPositionDto(
          x: colX.clamp(24.0, 2120.0),
          y: (48.0 + row * 176.0).clamp(24.0, 1400.0),
        );
      }
    }

    _commitGraph(
      _graph.copyWith(
        nodes: _graph.nodes
            .map((n) => n.copyWith(position: arrangedPos[n.id] ?? n.position))
            .toList(),
      ),
    );
    AfabToast.showSuccess(
      context,
      widget.isArabic
          ? 'تم ترتيب العقد تلقائياً'
          : 'Nodes neatly auto-arranged',
    );
  }

  Future<void> _addCustomVariantBranch() async {
    final isAr = widget.isArabic;
    final ctrl = TextEditingController(
      text: isAr
          ? 'سيناريو بديل ${_graph.variants.length + 1}'
          : 'What-If Branch ${_graph.variants.length + 1}',
    );
    final createdName = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(isAr ? 'فرع سيناريو جديد' : 'New What-If Variant'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: InputDecoration(
            labelText: isAr ? 'اسم الفرع' : 'Branch Name',
            border: const OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(isAr ? 'إلغاء' : 'Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: Text(isAr ? 'إنشاء' : 'Create'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (createdName == null || createdName.isEmpty || !mounted) return;
    final newId = 'var-${DateTime.now().millisecondsSinceEpoch % 100000}';
    final nextVariant = StudioVariantDto(
      id: newId,
      name: createdName,
      kind: 'CUSTOM',
      description: 'Mobile branch',
      nodeParameterOverrides: const {},
    );
    _commitGraph(_graph.copyWith(variants: [..._graph.variants, nextVariant]));
    _refreshViews(() => _activeVariantId = newId);
  }

  void _openFullscreenCanvas() {
    Navigator.of(context)
        .push(
          MaterialPageRoute<void>(
            fullscreenDialog: true,
            builder: (routeCtx) => StatefulBuilder(
              builder: (ctx, overlaySetState) {
                _fullscreenRefresh = () {
                  if (ctx.mounted) overlaySetState(() {});
                };
                final isAr = widget.isArabic;
                final colors = ctx.afabColors;
                final effective = _graph.applyVariant(_activeVariantId);
                return Scaffold(
                  appBar: AppBar(
                    title: Text(
                      _graph.name,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    leading: IconButton(
                      tooltip: isAr ? 'إغلاق ملء الشاشة' : 'Exit Fullscreen',
                      icon: const Icon(LucideIcons.circleX),
                      onPressed: () {
                        _fullscreenRefresh = null;
                        Navigator.pop(routeCtx);
                      },
                    ),
                    actions: [
                      if (_catalog != null)
                        IconButton(
                          tooltip: isAr ? 'إضافة عقدة' : 'Add Block',
                          icon: const Icon(LucideIcons.plus),
                          onPressed: () => showStudioPaletteAndTemplatesSheet(
                            context: ctx,
                            catalog: _catalog!,
                            isArabic: isAr,
                            onAddNode: _addNode,
                            onLoadTemplate: (key) => _createStudio(
                              sourceType: 'TEMPLATE',
                              templateKey: key,
                            ),
                            onCreateBlank: () =>
                                _createStudio(sourceType: 'BLANK'),
                          ),
                        ),
                      IconButton(
                        tooltip: isAr ? 'الأهداف' : 'Goal Seek',
                        icon: Icon(
                          Icons.track_changes_rounded,
                          color: colors.primary,
                        ),
                        onPressed: _openGoalSeekSheet,
                      ),
                      IconButton(
                        tooltip: isAr ? 'تشغيل المحاكاة' : 'Run Simulation',
                        icon: _running
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : Icon(LucideIcons.play, color: colors.primary),
                        onPressed: _running ? null : _runSimulation,
                      ),
                    ],
                  ),
                  body: SafeArea(
                    child: Column(
                      children: [
                        if (_validation != null && !_validation!.valid)
                          Container(
                            width: double.infinity,
                            color: colors.dangerBg,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  LucideIcons.circleX,
                                  size: 16,
                                  color: colors.danger,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    isAr
                                        ? '${_validation!.errorCount} خطأ ربط'
                                        : '${_validation!.errorCount} validation error(s)',
                                    style: TextStyle(
                                      color: colors.danger,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 12,
                                    ),
                                  ),
                                ),
                                TextButton.icon(
                                  onPressed: () => _diagnoseAndOpenAiSheet(
                                    goal: isAr
                                        ? 'إصلاح أخطاء التحقق والربط تلقائياً'
                                        : 'Auto-wire missing inputs and fix structural validation errors',
                                  ),
                                  icon: const Icon(
                                    LucideIcons.sparkles,
                                    size: 14,
                                  ),
                                  label: Text(
                                    isAr ? 'إصلاح AI' : 'Fix with AI',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        Expanded(
                          child: StudioCanvasWidget(
                            graph: effective,
                            descriptors: _descriptorMap,
                            selectedNodeId: _selectedNodeId,
                            tracesByNodeId: _traceByNodeId,
                            validation: _validation,
                            isArabic: isAr,
                            isFullscreen: true,
                            onSelectNode: (id) =>
                                _refreshViews(() => _selectedNodeId = id),
                            onMoveNode: _handleCanvasMoveNode,
                            onMoveEnd: () => _refreshViews(() => _dirty = true),
                            onInspectNode: _openInspector,
                            onConnectPorts: _connectPorts,
                            onDeleteEdge: _deleteEdge,
                            onOpenPortPicker: _openPortPicker,
                            onDuplicateNode: _duplicateNode,
                            onToggleBypass: _toggleBypass,
                            onDeleteNode: _deleteNode,
                            onAskAiExplainNode: _triggerAiExplain,
                            onAutoArrange: _autoArrangeLayout,
                            onToggleFullscreen: () {
                              _fullscreenRefresh = null;
                              Navigator.pop(routeCtx);
                            },
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        )
        .whenComplete(() => _fullscreenRefresh = null);
  }

  void _handleCanvasMoveNode(String id, double nx, double ny) {
    _commitGraph(
      _graph.copyWith(
        nodes: _graph.nodes
            .map(
              (n) => n.id == id
                  ? n.copyWith(
                      position: StudioPositionDto(
                        x: nx.clamp(12, 2140),
                        y: ny.clamp(12, 1450),
                      ),
                    )
                  : n,
            )
            .toList(),
      ),
      pushUndo: false,
    );
  }

  void _openResultsSheet(StudioRunDto run, List<StudioNodeTraceDto> traces) {
    showStudioResultsSheet(
      context: context,
      run: run,
      traces: traces,
      isArabic: widget.isArabic,
      onSelectNode: (nid) {
        setState(() => _selectedNodeId = nid);
        _openInspector(nid);
      },
      onOpenCompare: _openCompareSheet,
    );
  }

  Future<void> _openCompareSheet() async {
    final det = _detail;
    if (det == null) return;
    try {
      final runs = await ref.read(aiRepositoryProvider).listStudioRuns(det.id);
      if (!mounted) return;
      showStudioCompareRunsSheet(
        context: context,
        runs: runs.where((r) => r.status == 'SUCCEEDED').toList(),
        compareRes: _compareRes,
        isArabic: widget.isArabic,
        onRunCompare: (ids) async {
          final res = await ref
              .read(aiRepositoryProvider)
              .compareStudioRuns(det.id, runIds: ids, lang: widget.langCode);
          if (!mounted) return;
          setState(() => _compareRes = res);
          _openCompareSheet();
        },
      );
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    }
  }

  Future<void> _triggerAiExplain([String? nodeId]) async {
    final det = _detail;
    if (det == null) return;
    setState(() => _aiLoading = true);
    try {
      final prop = await ref
          .read(aiRepositoryProvider)
          .aiExplainStudio(
            det.id,
            nodeId: nodeId ?? _selectedNodeId,
            runId: _activeRun?.id,
            currentGraph: _graph,
            lang: widget.langCode,
          );
      if (!mounted) return;
      setState(() {
        _aiProposal = prop;
        _aiLoading = false;
      });
      _openAiSheet();
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _aiLoading = false);
    }
  }

  Future<void> _openAiSheet() async {
    final det = _detail;
    if (det == null) return;
    final repo = ref.read(aiRepositoryProvider);
    showStudioAiAssistantSheet(
      context: context,
      isArabic: widget.isArabic,
      proposal: _aiProposal,
      loading: _aiLoading,
      onCompose: (prompt) async {
        setState(() => _aiLoading = true);
        try {
          final p = await repo.aiComposeStudio(
            det.id,
            prompt: prompt,
            currentGraph: _graph.nodes.isNotEmpty ? _graph : null,
            lang: widget.langCode,
          );
          if (!mounted) return;
          setState(() {
            _aiProposal = p;
            _aiLoading = false;
          });
          _openAiSheet();
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
        } finally {
          if (mounted) setState(() => _aiLoading = false);
        }
      },
      onExplain: () => _triggerAiExplain(_selectedNodeId),
      onDiagnose: () async {
        setState(() => _aiLoading = true);
        try {
          final p = await repo.aiSuggestStudio(
            det.id,
            runId: _activeRun?.id,
            currentGraph: _graph,
            lang: widget.langCode,
          );
          if (!mounted) return;
          setState(() {
            _aiProposal = p;
            _aiLoading = false;
          });
          _openAiSheet();
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
        } finally {
          if (mounted) setState(() => _aiLoading = false);
        }
      },
      onDocument: () async {
        setState(() => _aiLoading = true);
        try {
          final p = await repo.aiDocumentStudio(
            det.id,
            runId: _activeRun?.id,
            currentGraph: _graph,
            lang: widget.langCode,
          );
          if (!mounted) return;
          setState(() {
            _aiProposal = p;
            _aiLoading = false;
          });
          _openAiSheet();
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
        } finally {
          if (mounted) setState(() => _aiLoading = false);
        }
      },
      onApplyProposal: (prop) async {
        try {
          final updated = await repo.aiApplyStudioProposal(
            det.id,
            proposalId: prop.proposalId,
            baseGraph: _graph,
            approvedGraphDraft: prop.graphDraft,
            approvedPatches: prop.patches,
            saveVersionSnapshot: true,
            changeSummary: 'Approved AI proposal (${prop.intent})',
          );
          if (!mounted) return;
          setState(() => _aiProposal = null);
          await _loadStudioById(updated.id);
          if (!mounted) return;
          AfabToast.showSuccess(
            context,
            widget.isArabic
                ? 'تم تطبيق مقترحات الذكاء الاصطناعي'
                : 'Approved AI proposal applied & snapshot saved',
          );
          if (updated.validation.valid && updated.graph.nodes.isNotEmpty) {
            await _runSimulation();
          }
        } catch (e) {
          if (mounted) AfabToast.showError(context, e.toString());
        }
      },
      onDiscardProposal: () => setState(() => _aiProposal = null),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final colors = context.afabColors;

    if (_loading) {
      return const SizedBox(height: 360, child: Center(child: AfabLoader()));
    }

    // Empty onboarding screen if user has no Studio graphs yet
    if (_detail == null) {
      return ListView(
        padding: const EdgeInsets.all(16),
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          AfabCard(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAr
                      ? 'مرحباً في استوديو التدفقات المالية'
                      : 'AFAB Visual Decision Flow Studio',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  isAr
                      ? 'اختر قالباً محاسبياً حتمياً للبدء فوراً أو أنشئ نموذجاً فارغاً.'
                      : 'Pick a validated financial flow template to inspect, tweak parameters, or build custom DAGs.',
                  style: Theme.of(
                    context,
                  ).textTheme.bodySmall?.copyWith(color: colors.textMuted),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    AfabButton(
                      label: isAr
                          ? 'اختبار جاهز (14 عقدة)'
                          : 'Run Test Lab (14n)',
                      compact: true,
                      icon: LucideIcons.play,
                      onPressed: () =>
                          _launchShowcaseBuild('simulation-test-lab'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _launchShowcaseBuild(
                        'bad-deficit-stress-lab',
                        autoDiagnose: true,
                      ),
                      icon: Icon(
                        LucideIcons.sparkles,
                        size: 15,
                        color: colors.danger,
                      ),
                      label: Text(
                        isAr ? 'نموذج أزمة + إصلاح AI' : 'Bad Lab + AI Fix',
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _createStudio(
                        sourceType: 'BLANK',
                        name: isAr ? 'نموذج مالي جديد' : 'My Decision Flow',
                      ),
                      icon: const Icon(LucideIcons.plus, size: 15),
                      label: Text(isAr ? 'نموذج فارغ' : 'Create Blank Flow'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _openQuickGuideSheet,
                      icon: const Icon(LucideIcons.helpCircle, size: 15),
                      label: Text(isAr ? 'دليل تفاعلي' : 'Guide'),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          for (final tpl
              in _catalog?.templates ?? const <StudioTemplateDescriptorDto>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AfabCard(
                onTap: () =>
                    _createStudio(sourceType: 'TEMPLATE', templateKey: tpl.key),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            isAr ? tpl.titleAr : tpl.titleEn,
                            style: Theme.of(context).textTheme.titleSmall
                                ?.copyWith(fontWeight: FontWeight.w700),
                          ),
                        ),
                        Chip(
                          visualDensity: VisualDensity.compact,
                          label: Text('${tpl.recommendedHorizonMonths}M'),
                        ),
                      ],
                    ),
                    Text(
                      isAr ? tpl.descriptionAr : tpl.descriptionEn,
                      style: Theme.of(
                        context,
                      ).textTheme.bodySmall?.copyWith(color: colors.textMuted),
                    ),
                  ],
                ),
              ),
            ),
        ],
      );
    }

    final descriptors = _descriptorMap;
    final effectiveGraph = _graph.applyVariant(_activeVariantId);

    return LayoutBuilder(
      builder: (context, constraints) {
        final isTablet = constraints.maxWidth >= 820;
        final canvasHeight = isTablet ? 640.0 : 420.0;

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Compact Studio Command Header
            AfabCard(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            isDense: true,
                            isExpanded: true,
                            value: _studios.any((s) => s.id == _detail!.id)
                                ? _detail!.id
                                : null,
                            items: [
                              for (final s in _studios)
                                DropdownMenuItem(
                                  value: s.id,
                                  child: Text(
                                    '${s.name} (${s.nodeCount}n)',
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                            ],
                            onChanged: (id) {
                              if (id != null) _loadStudioById(id);
                            },
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      ChoiceChip(
                        selected: !_outlineMode,
                        label: Text(isAr ? 'اللوحة' : 'Canvas'),
                        onSelected: (_) => setState(() => _outlineMode = false),
                      ),
                      const SizedBox(width: 4),
                      ChoiceChip(
                        selected: _outlineMode,
                        label: Text(isAr ? 'القائمة' : 'Outline'),
                        onSelected: (_) => setState(() => _outlineMode = true),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      AfabButton(
                        label: _running
                            ? (isAr ? 'جاري الحساب...' : 'Running...')
                            : (isAr ? 'تشغيل' : 'Run'),
                        compact: true,
                        isLoading: _running,
                        icon: LucideIcons.play,
                        onPressed: _runSimulation,
                      ),
                      OutlinedButton.icon(
                        onPressed: _catalog == null
                            ? null
                            : () => showStudioPaletteAndTemplatesSheet(
                                context: context,
                                catalog: _catalog!,
                                isArabic: isAr,
                                onAddNode: _addNode,
                                onLoadTemplate: (key) => _createStudio(
                                  sourceType: 'TEMPLATE',
                                  templateKey: key,
                                ),
                                onCreateBlank: () => _createStudio(
                                  sourceType: 'BLANK',
                                  name: isAr
                                      ? 'نموذج مالي جديد'
                                      : 'New Decision Flow',
                                ),
                              ),
                        icon: const Icon(LucideIcons.plus, size: 15),
                        label: Text(isAr ? 'عقد/قوالب' : 'Add / Tpl'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _openAiSheet,
                        icon: Icon(
                          LucideIcons.sparkles,
                          size: 15,
                          color: colors.primary,
                        ),
                        label: const Text('Gemma AI'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _openGoalSeekSheet,
                        icon: Icon(
                          Icons.track_changes_rounded,
                          size: 15,
                          color: colors.primary,
                        ),
                        label: Text(isAr ? 'الأهداف' : 'Goal Seek'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _openQuickGuideSheet,
                        icon: const Icon(LucideIcons.helpCircle, size: 15),
                        label: Text(isAr ? 'دليل' : 'Guide'),
                      ),
                      PopupMenuButton<String>(
                        tooltip: isAr
                            ? 'مختبرات الاختبار السريعة'
                            : 'Quick Test Labs',
                        icon: const Icon(LucideIcons.wandSparkles, size: 17),
                        onSelected: (key) {
                          if (key == 'test') {
                            _launchShowcaseBuild('simulation-test-lab');
                          } else if (key == 'bad') {
                            _launchShowcaseBuild(
                              'bad-deficit-stress-lab',
                              autoDiagnose: true,
                            );
                          }
                        },
                        itemBuilder: (_) => [
                          PopupMenuItem(
                            value: 'test',
                            child: Text(
                              isAr
                                  ? 'تشغيل مختبر الاختبار (14 عقدة)'
                                  : 'Run Showcase Test Lab (14n)',
                            ),
                          ),
                          PopupMenuItem(
                            value: 'bad',
                            child: Text(
                              isAr
                                  ? 'تشغيل نموذج أزمة + إصلاح AI'
                                  : 'Run Bad Test Lab + AI Fix',
                            ),
                          ),
                        ],
                      ),
                      OutlinedButton.icon(
                        onPressed: _autoArrangeLayout,
                        icon: const Icon(LucideIcons.wandSparkles, size: 15),
                        label: Text(isAr ? 'ترتيب' : 'Tidy'),
                      ),
                      if (!_outlineMode)
                        OutlinedButton.icon(
                          onPressed: _openFullscreenCanvas,
                          icon: const Icon(LucideIcons.maximize2, size: 15),
                          label: Text(isAr ? 'ملء الشاشة' : 'Full Screen'),
                        ),
                      PopupMenuButton<int>(
                        tooltip: isAr ? 'أفق المحاكاة' : 'Time Horizon',
                        onSelected: (months) => _commitGraph(
                          _graph.copyWith(
                            timeHorizon: StudioTimeHorizonDto(
                              unit: 'MONTH',
                              count: months,
                            ),
                          ),
                        ),
                        itemBuilder: (_) => const [
                          PopupMenuItem(value: 6, child: Text('6M')),
                          PopupMenuItem(value: 12, child: Text('12M')),
                          PopupMenuItem(value: 18, child: Text('18M')),
                          PopupMenuItem(value: 24, child: Text('24M')),
                        ],
                        child: Chip(
                          visualDensity: VisualDensity.compact,
                          label: Text('${_graph.timeHorizon.count}M'),
                        ),
                      ),
                      PopupMenuButton<String>(
                        tooltip: isAr ? 'فروع What-If' : 'What-If Variants',
                        onSelected: (val) {
                          if (val == '__NEW__') {
                            _addCustomVariantBranch();
                          } else {
                            _refreshViews(() => _activeVariantId = val);
                          }
                        },
                        itemBuilder: (_) => [
                          PopupMenuItem(
                            value: 'base',
                            child: Text(isAr ? 'الحالة الأساسية' : 'Base Case'),
                          ),
                          for (final v in _graph.variants)
                            if (v.id != 'base' && v.id != 'var-base')
                              PopupMenuItem(value: v.id, child: Text(v.name)),
                          PopupMenuItem(
                            value: '__NEW__',
                            child: Text(
                              isAr
                                  ? '+ إضافة فرع سيناريو'
                                  : '+ Add What-If Branch',
                              style: TextStyle(
                                color: colors.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                        child: Chip(
                          visualDensity: VisualDensity.compact,
                          avatar: const Icon(LucideIcons.gitBranch, size: 14),
                          label: Text(
                            _activeVariantId == 'base' ||
                                    _activeVariantId == 'var-base'
                                ? (isAr ? 'الأساس' : 'Base Case')
                                : (_graph.variants
                                          .where(
                                            (v) => v.id == _activeVariantId,
                                          )
                                          .firstOrNull
                                          ?.name ??
                                      _activeVariantId),
                          ),
                        ),
                      ),
                      if (_activeRun != null)
                        OutlinedButton.icon(
                          onPressed: () =>
                              _openResultsSheet(_activeRun!, _traces),
                          icon: const Icon(LucideIcons.chartArea, size: 15),
                          label: Text(isAr ? 'النتائج' : 'Results'),
                        ),
                      IconButton(
                        onPressed: _undoStack.isNotEmpty ? _undo : null,
                        icon: const Icon(LucideIcons.undo2, size: 16),
                        tooltip: isAr ? 'تراجع' : 'Undo',
                      ),
                      IconButton(
                        onPressed: _redoStack.isNotEmpty ? _redo : null,
                        icon: const Icon(LucideIcons.redo2, size: 16),
                        tooltip: isAr ? 'إعادة' : 'Redo',
                      ),
                      IconButton(
                        onPressed: _saving
                            ? null
                            : () => _saveDraft(snapshot: true),
                        icon: Icon(
                          LucideIcons.save,
                          size: 16,
                          color: _dirty ? colors.warning : colors.success,
                        ),
                        tooltip: isAr ? 'حفظ' : 'Save Snapshot',
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            if (_validation != null && !_validation!.valid)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AfabCard(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  child: Row(
                    children: [
                      Icon(LucideIcons.circleX, size: 18, color: colors.danger),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          isAr
                              ? '${_validation!.errorCount} خطأ ربط — يتطلب إصلاح المدخلات'
                              : '${_validation!.errorCount} validation error(s) — missing inputs',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: colors.danger,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      AfabButton(
                        label: isAr ? 'إصلاح بالذكاء' : 'Fix with AI',
                        compact: true,
                        isLoading: _aiLoading,
                        icon: LucideIcons.sparkles,
                        onPressed: () => _diagnoseAndOpenAiSheet(
                          goal: isAr
                              ? 'إصلاح أخطاء التحقق والربط تلقائياً'
                              : 'Auto-wire missing inputs and fix structural validation errors',
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            if (_activeRun?.result != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AfabCard(
                  onTap: () => _openResultsSheet(_activeRun!, _traces),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 10,
                  ),
                  child: Row(
                    children: [
                      AfabStatusBadge(
                        label: _formatVerdict(
                          _activeRun!.result!.verdict,
                          isAr,
                        ),
                        variant: _activeRun!.result!.verdict == 'DEFICIT_RISK'
                            ? AfabBadgeVariant.danger
                            : _activeRun!.result!.verdict == 'TIGHT'
                            ? AfabBadgeVariant.warning
                            : AfabBadgeVariant.success,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          isAr
                              ? 'النهاية: ${_activeRun!.result!.endingScenario.toStringAsFixed(0)} ${_activeRun!.baseCurrency} · خطر العجز ${_activeRun!.result!.deficitProbabilityPct.toStringAsFixed(1)}%'
                              : 'End: ${_activeRun!.result!.endingScenario.toStringAsFixed(0)} ${_activeRun!.baseCurrency} · Risk ${_activeRun!.result!.deficitProbabilityPct.toStringAsFixed(1)}%',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Icon(
                        LucideIcons.chevronRight,
                        size: 16,
                        color: colors.textMuted,
                      ),
                    ],
                  ),
                ),
              ),
            SizedBox(
              height: canvasHeight,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  decoration: BoxDecoration(
                    border: Border.all(color: colors.border),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: _outlineMode
                      ? StudioOutlineView(
                          graph: effectiveGraph,
                          descriptors: descriptors,
                          tracesByNodeId: _traceByNodeId,
                          validation: _validation,
                          isArabic: isAr,
                          onInspectNode: _openInspector,
                          onConnectPorts: _connectPorts,
                          onDeleteEdge: _deleteEdge,
                          onToggleBypass: _toggleBypass,
                          onDuplicateNode: _duplicateNode,
                          onDeleteNode: _deleteNode,
                          onAskAiExplainNode: _triggerAiExplain,
                        )
                      : StudioCanvasWidget(
                          graph: effectiveGraph,
                          descriptors: descriptors,
                          selectedNodeId: _selectedNodeId,
                          tracesByNodeId: _traceByNodeId,
                          validation: _validation,
                          isArabic: isAr,
                          onSelectNode: (id) =>
                              _refreshViews(() => _selectedNodeId = id),
                          onMoveNode: _handleCanvasMoveNode,
                          onMoveEnd: () {
                            // Snapshot post-drag state into dirty draft
                            _refreshViews(() => _dirty = true);
                          },
                          onInspectNode: _openInspector,
                          onConnectPorts: _connectPorts,
                          onDeleteEdge: _deleteEdge,
                          onOpenPortPicker: _openPortPicker,
                          onDuplicateNode: _duplicateNode,
                          onToggleBypass: _toggleBypass,
                          onDeleteNode: _deleteNode,
                          onAskAiExplainNode: _triggerAiExplain,
                          onAutoArrange: _autoArrangeLayout,
                          onToggleFullscreen: _openFullscreenCanvas,
                          onInteractionLockChanged:
                              widget.onCanvasInteractionLock,
                        ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
