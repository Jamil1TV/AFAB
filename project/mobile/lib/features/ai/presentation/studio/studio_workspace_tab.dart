import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_loader.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:flutter/material.dart';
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
  });

  final bool isArabic;
  final String langCode;
  final String? initialStudioId;

  @override
  ConsumerState<StudioWorkspaceTab> createState() => _StudioWorkspaceTabState();
}

class _StudioWorkspaceTabState extends ConsumerState<StudioWorkspaceTab> {
  NodeCatalogResponseDto? _catalog;
  List<StudioSummaryDto> _studios = const [];
  StudioDetailDto? _detail;
  StudioGraphDocumentDto _graph =
      const StudioGraphDocumentDto(name: 'AFAB Flow');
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
  bool _outlineMode = false; // Toggle between Canvas and accessible Outline mode
  String? _selectedNodeId;
  String _activeVariantId = 'base';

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

  Map<String, StudioNodeTraceDto> get _traceByNodeId =>
      {for (final t in _traces) t.nodeId: t};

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
    setState(() {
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

  void _commitGraph(
    StudioGraphDocumentDto next, {
    bool pushUndo = true,
  }) {
    if (pushUndo) {
      _undoStack.add(_graph);
      if (_undoStack.length > 30) _undoStack.removeAt(0);
      _redoStack.clear();
    }
    setState(() {
      _graph = next;
      _dirty = true;
    });
  }

  void _undo() {
    if (_undoStack.isEmpty) return;
    _redoStack.insert(0, _graph);
    final prev = _undoStack.removeLast();
    setState(() {
      _graph = prev;
      _dirty = true;
    });
  }

  void _redo() {
    if (_redoStack.isEmpty) return;
    _undoStack.add(_graph);
    final next = _redoStack.removeAt(0);
    setState(() {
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

  Future<void> _runSimulation() async {
    final det = _detail;
    if (det == null) return;
    setState(() => _running = true);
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
      setState(() {
        _activeRun = run;
        _traces = traces;
        _studios = list;
      });
      if (mounted && run.result != null) {
        _openResultsSheet(run, traces);
      } else if (run.errorMessage != null) {
        AfabToast.showError(context, run.errorMessage!);
      }
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _running = false);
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
          final res = await ref.read(aiRepositoryProvider).compareStudioRuns(
                det.id,
                runIds: ids,
                lang: widget.langCode,
              );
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
      final prop = await ref.read(aiRepositoryProvider).aiExplainStudio(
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
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 6),
                Text(
                  isAr
                      ? 'اختر قالباً محاسبياً حتمياً للبدء فوراً أو أنشئ نموذجاً فارغاً.'
                      : 'Pick a validated financial flow template to inspect, tweak parameters, or build custom DAGs.',
                  style: Theme.of(context)
                      .textTheme
                      .bodySmall
                      ?.copyWith(color: colors.textMuted),
                ),
                const SizedBox(height: 12),
                AfabButton(
                  label: isAr ? 'إنشاء نموذج فارغ' : 'Create Blank Flow',
                  onPressed: () => _createStudio(
                    sourceType: 'BLANK',
                    name: isAr ? 'نموذج مالي جديد' : 'My Decision Flow',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          for (final tpl in _catalog?.templates ?? const <StudioTemplateDescriptorDto>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AfabCard(
                onTap: () => _createStudio(
                  sourceType: 'TEMPLATE',
                  templateKey: tpl.key,
                ),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            isAr ? tpl.titleAr : tpl.titleEn,
                            style: Theme.of(context)
                                .textTheme
                                .titleSmall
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
                      style: Theme.of(context)
                          .textTheme
                          .bodySmall
                          ?.copyWith(color: colors.textMuted),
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
        final canvasHeight = isTablet ? 640.0 : 500.0;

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
                        onPressed:
                            _saving ? null : () => _saveDraft(snapshot: true),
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
            if (_activeRun?.result != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AfabCard(
                  onTap: () => _openResultsSheet(_activeRun!, _traces),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Row(
                    children: [
                      AfabStatusBadge(
                        label: _activeRun!.result!.verdict,
                        variant: _activeRun!.result!.verdict == 'DEFICIT_RISK'
                            ? AfabBadgeVariant.danger
                            : AfabBadgeVariant.success,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'End: ${_activeRun!.result!.endingScenario.toStringAsFixed(0)} ${_activeRun!.baseCurrency} · Risk ${_activeRun!.result!.deficitProbabilityPct.toStringAsFixed(1)}%',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Icon(LucideIcons.chevronRight,
                          size: 16, color: colors.textMuted),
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
                              setState(() => _selectedNodeId = id),
                          onMoveNode: (id, nx, ny) {
                            _commitGraph(
                              _graph.copyWith(
                                nodes: _graph.nodes
                                    .map(
                                      (n) => n.id == id
                                          ? n.copyWith(
                                              position: StudioPositionDto(
                                                x: nx.clamp(12, 2160),
                                                y: ny.clamp(12, 1450),
                                              ),
                                            )
                                          : n,
                                    )
                                    .toList(),
                              ),
                              pushUndo: false,
                            );
                          },
                          onMoveEnd: () {
                            // Snapshot post-drag state into dirty draft
                            setState(() => _dirty = true);
                          },
                          onInspectNode: _openInspector,
                          onConnectPorts: _connectPorts,
                          onDeleteEdge: _deleteEdge,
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
