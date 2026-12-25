import 'dart:math' as math;

import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

Color studioCategoryColor(String category) {
  switch (category) {
    case 'DATA_SOURCE':
      return const Color(0xFF10B981);
    case 'ASSUMPTION':
      return const Color(0xFFF59E0B);
    case 'FORMULA':
      return const Color(0xFF0EA5E9);
    case 'CALCULATION':
      return const Color(0xFF6366F1);
    case 'SIMULATION':
      return const Color(0xFF8B5CF6);
    case 'AI':
      return const Color(0xFFD946EF);
    default:
      return const Color(0xFF14B8A6);
  }
}

Color studioPortColor(String portType) {
  switch (portType) {
    case 'MONEY':
    case 'MONEY_SERIES':
      return const Color(0xFF10B981);
    case 'NUMBER':
    case 'NUMBER_SERIES':
    case 'INTEGER':
      return const Color(0xFF0EA5E9);
    case 'PERCENTAGE':
      return const Color(0xFFF59E0B);
    case 'FX_RATE':
      return const Color(0xFFEAB308);
    case 'SCENARIO_RESULT':
      return const Color(0xFF8B5CF6);
    case 'DOCUMENT_CONTEXT':
      return const Color(0xFFE11D48);
    default:
      return const Color(0xFF64748B);
  }
}

class _PendingPortSource {
  const _PendingPortSource({
    required this.nodeId,
    required this.portId,
    required this.portType,
    required this.label,
    required this.portSpec,
  });

  final String nodeId;
  final String portId;
  final String portType;
  final String label;
  final NodePortSpecDto portSpec;
}

class _ActiveDragWire {
  const _ActiveDragWire({
    required this.srcNodeId,
    required this.srcPortId,
    required this.portType,
    required this.startWorld,
    required this.currentWorld,
    this.snappedDstNodeId,
    this.snappedDstPortId,
  });

  final String srcNodeId;
  final String srcPortId;
  final String portType;
  final Offset startWorld;
  final Offset currentWorld;
  final String? snappedDstNodeId;
  final String? snappedDstPortId;

  _ActiveDragWire copyWith({
    Offset? currentWorld,
    String? snappedDstNodeId,
    String? snappedDstPortId,
    bool clearSnap = false,
  }) {
    return _ActiveDragWire(
      srcNodeId: srcNodeId,
      srcPortId: srcPortId,
      portType: portType,
      startWorld: startWorld,
      currentWorld: currentWorld ?? this.currentWorld,
      snappedDstNodeId: clearSnap
          ? null
          : (snappedDstNodeId ?? this.snappedDstNodeId),
      snappedDstPortId: clearSnap
          ? null
          : (snappedDstPortId ?? this.snappedDstPortId),
    );
  }
}

class StudioCanvasWidget extends StatefulWidget {
  const StudioCanvasWidget({
    super.key,
    required this.graph,
    required this.descriptors,
    required this.selectedNodeId,
    required this.tracesByNodeId,
    required this.validation,
    required this.isArabic,
    required this.onSelectNode,
    required this.onMoveNode,
    required this.onMoveEnd,
    required this.onInspectNode,
    required this.onConnectPorts,
    required this.onDeleteEdge,
    this.onOpenPortPicker,
    this.onDuplicateNode,
    this.onToggleBypass,
    this.onDeleteNode,
    this.onAskAiExplainNode,
    this.onAutoArrange,
    this.onToggleFullscreen,
    this.isFullscreen = false,
    this.onInteractionLockChanged,
  });

  final StudioGraphDocumentDto graph;
  final Map<String, NodeTypeDescriptorDto> descriptors;
  final String? selectedNodeId;
  final Map<String, StudioNodeTraceDto> tracesByNodeId;
  final GraphValidationReportDto? validation;
  final bool isArabic;
  final ValueChanged<String?> onSelectNode;
  final void Function(String nodeId, double x, double y) onMoveNode;
  final VoidCallback onMoveEnd;
  final ValueChanged<String> onInspectNode;
  final void Function(
    String srcNodeId,
    String srcPortId,
    String dstNodeId,
    String dstPortId,
  )
  onConnectPorts;
  final ValueChanged<String> onDeleteEdge;
  final void Function(
    StudioNodeDto node, {
    NodePortSpecDto? focusPort,
    bool focusIsInput,
  })?
  onOpenPortPicker;
  final ValueChanged<String>? onDuplicateNode;
  final ValueChanged<String>? onToggleBypass;
  final ValueChanged<String>? onDeleteNode;
  final ValueChanged<String>? onAskAiExplainNode;
  final VoidCallback? onAutoArrange;
  final VoidCallback? onToggleFullscreen;
  final bool isFullscreen;
  final ValueChanged<bool>? onInteractionLockChanged;

  @override
  State<StudioCanvasWidget> createState() => _StudioCanvasWidgetState();
}

class _StudioCanvasWidgetState extends State<StudioCanvasWidget> {
  static const double _worldW = 2400;
  static const double _worldH = 1600;
  static const double _nodeW = 236;
  static const double _headerH = 54;
  static const double _portsTopPad = 6;
  static const double _portRowH = 30;
  static const double _portRowGap = 4;
  static const double _portStride = _portRowH + _portRowGap; // 34px

  final TransformationController _transformCtrl = TransformationController();
  _PendingPortSource? _pendingWire;
  _ActiveDragWire? _dragWire;
  bool _initialFitDone = false;
  bool _showRadar = false;

  // Raw pointer node drag tracking (avoids InteractiveViewer / ListView conflicts)
  int _canvasPointerCount = 0;
  int? _nodePointerId;
  String? _nodePointerNodeId;
  Offset? _nodePointerStartGlobal;
  Offset? _nodeStartWorldPos;
  Offset? _nodeLocalDragPos;
  bool _nodeDragExceededSlop = false;

  // Raw pointer output-port drag wiring tracking
  int? _wirePointerId;
  StudioNodeDto? _wireSrcNode;
  NodePortSpecDto? _wireSrcPort;
  Offset? _wireStartGlobal;
  Offset? _wireStartWorld;
  bool _wireExceededSlop = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _fitToContent());
  }

  @override
  void didUpdateWidget(covariant StudioCanvasWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.graph.studioId != widget.graph.studioId) {
      _initialFitDone = false;
    }
    if (!_initialFitDone && widget.graph.nodes.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _fitToContent());
    }
  }

  @override
  void dispose() {
    widget.onInteractionLockChanged?.call(false);
    _transformCtrl.dispose();
    super.dispose();
  }

  void _updateCanvasLock() {
    widget.onInteractionLockChanged?.call(_canvasPointerCount > 0);
  }

  void _fitToContent() {
    if (!mounted || widget.graph.nodes.isEmpty) return;
    double minX = double.infinity;
    double minY = double.infinity;
    double maxX = double.negativeInfinity;
    double maxY = double.negativeInfinity;
    for (final n in widget.graph.nodes) {
      final desc = widget.descriptors[n.type];
      minX = math.min(minX, n.position.x);
      minY = math.min(minY, n.position.y);
      maxX = math.max(maxX, n.position.x + _nodeW);
      maxY = math.max(maxY, n.position.y + _nodeHeightEstimate(desc));
    }
    if (!minX.isFinite || !minY.isFinite) return;
    _initialFitDone = true;

    final box = context.findRenderObject() as RenderBox?;
    final viewW = box?.size.width ?? 360.0;
    final viewH = box?.size.height ?? 500.0;
    final contentW = math.max(260.0, maxX - minX + 60);
    final contentH = math.max(200.0, maxY - minY + 60);
    final fitScale = math
        .min(viewW / contentW, viewH / contentH)
        .clamp(0.36, 0.92);

    final tx = (viewW - contentW * fitScale) * 0.5 - (minX - 30) * fitScale;
    final ty = (viewH - contentH * fitScale) * 0.5 - (minY - 30) * fitScale;
    _transformCtrl.value = Matrix4.identity()
      ..translateByDouble(
        tx.clamp(-_worldW * fitScale, viewW),
        ty.clamp(-_worldH * fitScale, viewH),
        0,
        1,
      )
      ..scaleByDouble(fitScale, fitScale, 1, 1);
  }

  void _focusWorldPoint(Offset worldPoint) {
    final box = context.findRenderObject() as RenderBox?;
    final viewW = box?.size.width ?? 360.0;
    final viewH = box?.size.height ?? 500.0;
    final scale = _transformCtrl.value.getMaxScaleOnAxis().clamp(0.55, 1.25);
    final tx = viewW * 0.5 - worldPoint.dx * scale;
    final ty = viewH * 0.5 - worldPoint.dy * scale;
    _transformCtrl.value = Matrix4.identity()
      ..translateByDouble(tx, ty, 0, 1)
      ..scaleByDouble(scale, scale, 1, 1);
  }

  void _zoomBy(double factor) {
    final cur = _transformCtrl.value.clone();
    final curScale = cur.getMaxScaleOnAxis();
    final nextScale = (curScale * factor).clamp(0.32, 2.0);
    final ratio = nextScale / curScale;
    cur.scaleByDouble(ratio, ratio, 1, 1);
    _transformCtrl.value = cur;
  }

  static double _nodeHeightEstimate(NodeTypeDescriptorDto? desc) {
    final portRows = math.max(
      desc?.inputs.length ?? 1,
      desc?.outputs.length ?? 1,
    );
    return _headerH +
        _portsTopPad * 2 +
        math.max(1, portRows) * _portStride +
        22;
  }

  Offset _portWorldPosition(
    StudioNodeDto node,
    int portIndex, {
    required bool isOutput,
  }) {
    final pos = (_nodePointerNodeId == node.id && _nodeLocalDragPos != null)
        ? _nodeLocalDragPos!
        : Offset(node.position.x, node.position.y);
    final clampedX = pos.dx.clamp(12.0, _worldW - _nodeW - 12.0);
    final clampedY = pos.dy.clamp(
      12.0,
      _worldH - _nodeHeightEstimate(widget.descriptors[node.type]) - 12.0,
    );
    final px = isOutput ? clampedX + _nodeW : clampedX;
    final py =
        clampedY +
        _headerH +
        _portsTopPad +
        math.max(0, portIndex) * _portStride +
        (_portRowH * 0.5);
    return Offset(px, py);
  }

  void _onNodePointerDown(StudioNodeDto node, PointerDownEvent event) {
    if (_wirePointerId != null || _pendingWire != null) return;
    setState(() {
      _nodePointerId = event.pointer;
      _nodePointerNodeId = node.id;
      _nodePointerStartGlobal = event.position;
      _nodeStartWorldPos = Offset(node.position.x, node.position.y);
      _nodeLocalDragPos = Offset(node.position.x, node.position.y);
      _nodeDragExceededSlop = false;
    });
  }

  void _handleGlobalPointerMove(PointerMoveEvent event) {
    if (event.pointer == _nodePointerId &&
        _nodePointerStartGlobal != null &&
        _nodeStartWorldPos != null &&
        _nodePointerNodeId != null) {
      final deltaGlobal = event.position - _nodePointerStartGlobal!;
      if (!_nodeDragExceededSlop && deltaGlobal.distance > 6.0) {
        _nodeDragExceededSlop = true;
        HapticFeedback.selectionClick();
        widget.onSelectNode(_nodePointerNodeId);
      }
      if (_nodeDragExceededSlop) {
        final scale = _transformCtrl.value.getMaxScaleOnAxis();
        final desc =
            widget.descriptors[widget.graph.nodes
                    .where((n) => n.id == _nodePointerNodeId)
                    .firstOrNull
                    ?.type ??
                ''];
        final maxY = _worldH - _nodeHeightEstimate(desc) - 12;
        setState(() {
          _nodeLocalDragPos = Offset(
            (_nodeStartWorldPos!.dx + deltaGlobal.dx / scale).clamp(
              12.0,
              _worldW - _nodeW - 12.0,
            ),
            (_nodeStartWorldPos!.dy + deltaGlobal.dy / scale).clamp(12.0, maxY),
          );
        });
      }
      return;
    }

    if (event.pointer == _wirePointerId &&
        _wireStartGlobal != null &&
        _wireStartWorld != null &&
        _wireSrcNode != null &&
        _wireSrcPort != null) {
      final deltaGlobal = event.position - _wireStartGlobal!;
      if (!_wireExceededSlop && deltaGlobal.distance > 8.0) {
        _wireExceededSlop = true;
        HapticFeedback.selectionClick();
        _dragWire = _ActiveDragWire(
          srcNodeId: _wireSrcNode!.id,
          srcPortId: _wireSrcPort!.id,
          portType: _wireSrcPort!.portType,
          startWorld: _wireStartWorld!,
          currentWorld: _wireStartWorld!,
        );
      }
      if (_wireExceededSlop && _dragWire != null) {
        final scale = _transformCtrl.value.getMaxScaleOnAxis();
        final rawWorld = _wireStartWorld! + deltaGlobal / scale;
        final snapped = _findBestSnapTarget(
          _wireSrcNode!,
          _wireSrcPort!,
          rawWorld,
        );
        if (snapped != null &&
            (snapped.nodeId != _dragWire!.snappedDstNodeId ||
                snapped.portId != _dragWire!.snappedDstPortId)) {
          HapticFeedback.selectionClick();
        }
        setState(() {
          _dragWire = _dragWire!.copyWith(
            currentWorld: snapped?.anchorWorld ?? rawWorld,
            snappedDstNodeId: snapped?.nodeId,
            snappedDstPortId: snapped?.portId,
            clearSnap: snapped == null,
          );
        });
      }
    }
  }

  void _handleGlobalPointerEnd(PointerEvent event) {
    if (event.pointer == _nodePointerId) {
      final nid = _nodePointerNodeId;
      final moved = _nodeDragExceededSlop;
      final pos = _nodeLocalDragPos;
      setState(() {
        _nodePointerId = null;
        _nodePointerNodeId = null;
        _nodePointerStartGlobal = null;
        _nodeStartWorldPos = null;
        _nodeLocalDragPos = null;
        _nodeDragExceededSlop = false;
      });
      if (nid != null) {
        if (moved && pos != null) {
          widget.onMoveNode(nid, pos.dx, pos.dy);
          widget.onMoveEnd();
        } else {
          widget.onSelectNode(nid);
        }
      }
    }

    if (event.pointer == _wirePointerId) {
      final wasDrag = _wireExceededSlop;
      final wire = _dragWire;
      final srcNode = _wireSrcNode;
      final srcPort = _wireSrcPort;

      setState(() {
        _wirePointerId = null;
        _wireSrcNode = null;
        _wireSrcPort = null;
        _wireStartGlobal = null;
        _wireStartWorld = null;
        _wireExceededSlop = false;
        _dragWire = null;
      });

      if (wasDrag && wire != null) {
        if (wire.snappedDstNodeId != null && wire.snappedDstPortId != null) {
          HapticFeedback.mediumImpact();
          widget.onConnectPorts(
            wire.srcNodeId,
            wire.srcPortId,
            wire.snappedDstNodeId!,
            wire.snappedDstPortId!,
          );
        }
      } else if (srcNode != null && srcPort != null) {
        // Quick tap on output port enters two-tap / list wiring mode
        setState(() {
          if (_pendingWire?.nodeId == srcNode.id &&
              _pendingWire?.portId == srcPort.id) {
            _pendingWire = null;
          } else {
            _pendingWire = _PendingPortSource(
              nodeId: srcNode.id,
              portId: srcPort.id,
              portType: srcPort.portType,
              portSpec: srcPort,
              label:
                  '${srcNode.label} · ${widget.isArabic ? srcPort.labelAr : srcPort.labelEn}',
            );
          }
        });
      }
    }
  }

  ({String nodeId, String portId, Offset anchorWorld})? _findBestSnapTarget(
    StudioNodeDto srcNode,
    NodePortSpecDto srcPort,
    Offset pointerWorld,
  ) {
    double bestDist = 52.0; // generous mobile magnetic snap radius
    ({String nodeId, String portId, Offset anchorWorld})? best;

    for (final cand in widget.graph.nodes) {
      if (cand.id == srcNode.id) continue;
      if (wouldStudioEdgeCreateCycle(widget.graph.edges, srcNode.id, cand.id)) {
        continue;
      }
      final cDesc = widget.descriptors[cand.type];
      if (cDesc == null) continue;
      for (int idx = 0; idx < cDesc.inputs.length; idx++) {
        final inp = cDesc.inputs[idx];
        if (!areStudioPortsCompatible(
          srcPort.portType,
          inp.portType,
          inp.acceptedTypes,
        )) {
          continue;
        }
        final alreadyConnected = widget.graph.edges.any(
          (e) => e.targetNodeId == cand.id && e.targetPortId == inp.id,
        );
        if (!inp.allowMultiple && alreadyConnected) continue;

        final anchor = _portWorldPosition(cand, idx, isOutput: false);
        final dist = (anchor - pointerWorld).distance;
        if (dist <= bestDist) {
          bestDist = dist;
          best = (nodeId: cand.id, portId: inp.id, anchorWorld: anchor);
        }
      }
    }
    return best;
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    final issuesByNode = <String, List<ValidationIssueDto>>{};
    for (final issue
        in widget.validation?.issues ?? const <ValidationIssueDto>[]) {
      if (issue.nodeId != null) {
        issuesByNode.putIfAbsent(issue.nodeId!, () => []).add(issue);
      }
    }

    final selectedNode = widget.selectedNodeId != null
        ? widget.graph.nodes
              .where((n) => n.id == widget.selectedNodeId)
              .firstOrNull
        : null;
    final isInteractiveLocked =
        _nodePointerId != null || _wirePointerId != null || _dragWire != null;

    // Render effective positions (merging local 60fps drag coordinate without heavy parent rebuilds)
    final renderPositions = <String, Offset>{};
    for (final n in widget.graph.nodes) {
      renderPositions[n.id] =
          (_nodePointerNodeId == n.id && _nodeLocalDragPos != null)
          ? _nodeLocalDragPos!
          : Offset(n.position.x, n.position.y);
    }

    return Column(
      children: [
        if (_pendingWire != null)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: colors.primary.withValues(alpha: 0.14),
              border: Border(bottom: BorderSide(color: colors.primary)),
            ),
            child: Row(
              children: [
                Icon(LucideIcons.gitBranch, size: 15, color: colors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    widget.isArabic
                        ? 'اسحب أو اضغط منفذاً أخضر للربط مع «${_pendingWire!.label}»'
                        : 'Tap a green input or pick from list for "${_pendingWire!.label}"',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                if (widget.onOpenPortPicker != null)
                  TextButton(
                    onPressed: () {
                      final pw = _pendingWire!;
                      final src = widget.graph.nodes
                          .where((n) => n.id == pw.nodeId)
                          .firstOrNull;
                      setState(() => _pendingWire = null);
                      if (src != null) {
                        widget.onOpenPortPicker!(
                          src,
                          focusPort: pw.portSpec,
                          focusIsInput: false,
                        );
                      }
                    },
                    child: Text(widget.isArabic ? 'قائمة' : 'Pick Target'),
                  ),
                TextButton(
                  onPressed: () => setState(() => _pendingWire = null),
                  child: Text(widget.isArabic ? 'إلغاء' : 'Cancel'),
                ),
              ],
            ),
          ),
        Expanded(
          child: Listener(
            behavior: HitTestBehavior.translucent,
            onPointerDown: (_) {
              _canvasPointerCount++;
              _updateCanvasLock();
            },
            onPointerMove: _handleGlobalPointerMove,
            onPointerUp: (e) {
              _canvasPointerCount = math.max(0, _canvasPointerCount - 1);
              _updateCanvasLock();
              _handleGlobalPointerEnd(e);
            },
            onPointerCancel: (e) {
              _canvasPointerCount = math.max(0, _canvasPointerCount - 1);
              _updateCanvasLock();
              _handleGlobalPointerEnd(e);
            },
            child: Stack(
              children: [
                // Keep DAG geometry LTR across EN/AR while card labels localize cleanly.
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Container(
                    color: colors.isDark
                        ? const Color(0xFF060A14)
                        : const Color(0xFFF3F6FA),
                    child: InteractiveViewer(
                      transformationController: _transformCtrl,
                      constrained: false,
                      boundaryMargin: const EdgeInsets.all(260),
                      minScale: 0.32,
                      maxScale: 2.0,
                      panEnabled: !isInteractiveLocked,
                      scaleEnabled: !isInteractiveLocked,
                      child: SizedBox(
                        width: _worldW,
                        height: _worldH,
                        child: Stack(
                          children: [
                            Positioned.fill(
                              child: GestureDetector(
                                behavior: HitTestBehavior.opaque,
                                onTap: () {
                                  widget.onSelectNode(null);
                                  if (_pendingWire != null) {
                                    setState(() => _pendingWire = null);
                                  }
                                },
                                child: CustomPaint(
                                  painter: _StudioGridAndEdgesPainter(
                                    nodes: widget.graph.nodes,
                                    edges: widget.graph.edges,
                                    descriptors: widget.descriptors,
                                    nodeWidth: _nodeW,
                                    headerH: _headerH,
                                    portsTopPad: _portsTopPad,
                                    portRowH: _portRowH,
                                    portStride: _portStride,
                                    isDark: colors.isDark,
                                    selectedNodeId: widget.selectedNodeId,
                                    renderPositions: renderPositions,
                                    dragWire: _dragWire,
                                  ),
                                ),
                              ),
                            ),
                            for (final node in widget.graph.nodes)
                              _buildPositionedNode(
                                context,
                                colors,
                                node,
                                renderPositions[node.id] ??
                                    Offset(node.position.x, node.position.y),
                                issuesByNode[node.id] ?? const [],
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),

                // Top-left subtle touch usage hint when idle with empty or minimal selection
                if (widget.graph.nodes.isNotEmpty &&
                    selectedNode == null &&
                    _dragWire == null)
                  Positioned(
                    top: 8,
                    left: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: colors.surface.withValues(alpha: 0.88),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: colors.border),
                      ),
                      child: Text(
                        widget.isArabic
                            ? 'اسحب رأس العقدة للتحريك · اسحب دائرة المخرج للربط'
                            : 'Drag node header to move · Drag output dot to wire',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w600,
                          color: colors.textMuted,
                        ),
                      ),
                    ),
                  ),

                // Top-right Fullscreen & Auto-Arrange quick pills
                Positioned(
                  top: 8,
                  right: 8,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (widget.onAutoArrange != null)
                        _CanvasCornerBtn(
                          colors: colors,
                          icon: LucideIcons.wandSparkles,
                          tooltip: widget.isArabic ? 'ترتيب' : 'Tidy Layout',
                          onPressed: widget.onAutoArrange!,
                        ),
                      if (widget.onToggleFullscreen != null) ...[
                        const SizedBox(width: 6),
                        _CanvasCornerBtn(
                          colors: colors,
                          icon: widget.isFullscreen
                              ? LucideIcons.circleX
                              : LucideIcons.maximize2,
                          tooltip: widget.isFullscreen
                              ? (widget.isArabic ? 'خروج' : 'Exit Full')
                              : (widget.isArabic
                                    ? 'ملء الشاشة'
                                    : 'Full Screen'),
                          onPressed: widget.onToggleFullscreen!,
                        ),
                      ],
                    ],
                  ),
                ),

                // Toggleable Mini Flow Radar
                if (_showRadar && widget.graph.nodes.isNotEmpty)
                  Positioned(
                    right: 12,
                    bottom: 62,
                    child: _buildRadarMinimap(
                      colors,
                      renderPositions,
                      issuesByNode,
                    ),
                  ),

                // Bottom-Right Zoom & Radar Bar
                Positioned(
                  right: 12,
                  bottom: 12,
                  child: Material(
                    color: colors.surface.withValues(alpha: 0.95),
                    elevation: 4,
                    borderRadius: BorderRadius.circular(12),
                    child: Container(
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: colors.border),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: widget.isArabic ? 'خريطة' : 'Radar Map',
                            icon: Icon(
                              Icons.radar_rounded,
                              size: 17,
                              color: _showRadar ? colors.primary : null,
                            ),
                            onPressed: () =>
                                setState(() => _showRadar = !_showRadar),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: widget.isArabic ? 'تصغير' : 'Zoom Out',
                            icon: const Icon(LucideIcons.zoomOut, size: 17),
                            onPressed: () => _zoomBy(0.84),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: widget.isArabic ? 'ملاءمة' : 'Fit View',
                            icon: const Icon(LucideIcons.maximize2, size: 17),
                            onPressed: _fitToContent,
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: widget.isArabic ? 'تكبير' : 'Zoom In',
                            icon: const Icon(LucideIcons.zoomIn, size: 17),
                            onPressed: () => _zoomBy(1.18),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                // Floating Selected Node Action Dock (Edit / Connect / Explain / Duplicate / Bypass / Delete)
                if (selectedNode != null && _dragWire == null)
                  Positioned(
                    left: 10,
                    bottom: 12,
                    right: 175,
                    child: _buildSelectedNodeDock(colors, selectedNode),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildSelectedNodeDock(AfabColors colors, StudioNodeDto node) {
    return Material(
      color: colors.surface.withValues(alpha: 0.96),
      elevation: 6,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: colors.primary.withValues(alpha: 0.45)),
        ),
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.onOpenPortPicker != null)
                _DockPillBtn(
                  icon: LucideIcons.link2,
                  label: widget.isArabic ? 'ربط' : 'Connect',
                  color: colors.primary,
                  onTap: () => widget.onOpenPortPicker!(node),
                ),
              _DockPillBtn(
                icon: LucideIcons.slidersHorizontal,
                label: widget.isArabic ? 'تعديل' : 'Edit',
                color: colors.textPrimary,
                onTap: () => widget.onInspectNode(node.id),
              ),
              if (widget.onAskAiExplainNode != null)
                _DockPillBtn(
                  icon: LucideIcons.sparkles,
                  label: widget.isArabic ? 'شرح' : 'Explain',
                  color: colors.primary,
                  onTap: () => widget.onAskAiExplainNode!(node.id),
                ),
              if (widget.onDuplicateNode != null)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  tooltip: widget.isArabic ? 'نسخ' : 'Duplicate',
                  icon: const Icon(LucideIcons.copy, size: 15),
                  onPressed: () => widget.onDuplicateNode!(node.id),
                ),
              if (widget.onToggleBypass != null)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  tooltip: node.disabled
                      ? (widget.isArabic ? 'تفعيل' : 'Enable')
                      : (widget.isArabic ? 'تجاوز' : 'Bypass'),
                  icon: Icon(
                    node.disabled ? LucideIcons.eye : LucideIcons.eyeOff,
                    size: 15,
                  ),
                  onPressed: () => widget.onToggleBypass!(node.id),
                ),
              if (widget.onDeleteNode != null)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  tooltip: widget.isArabic ? 'حذف' : 'Delete',
                  icon: Icon(
                    LucideIcons.trash2,
                    size: 15,
                    color: colors.danger,
                  ),
                  onPressed: () => widget.onDeleteNode!(node.id),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRadarMinimap(
    AfabColors colors,
    Map<String, Offset> renderPositions,
    Map<String, List<ValidationIssueDto>> issuesByNode,
  ) {
    const mapW = 152.0;
    const mapH = 102.0;
    final sx = mapW / _worldW;
    final sy = mapH / _worldH;

    return Material(
      elevation: 6,
      borderRadius: BorderRadius.circular(12),
      color: colors.surface.withValues(alpha: 0.94),
      child: GestureDetector(
        onTapDown: (d) {
          final targetWorld = Offset(
            (d.localPosition.dx / sx).clamp(100.0, _worldW - 100.0),
            (d.localPosition.dy / sy).clamp(100.0, _worldH - 100.0),
          );
          _focusWorldPoint(targetWorld);
        },
        child: Container(
          width: mapW,
          height: mapH,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: colors.primary.withValues(alpha: 0.4)),
          ),
          child: Stack(
            children: [
              for (final n in widget.graph.nodes)
                Builder(
                  builder: (_) {
                    final pos =
                        renderPositions[n.id] ??
                        Offset(n.position.x, n.position.y);
                    final hasErr = (issuesByNode[n.id] ?? const []).any(
                      (i) => i.severity == 'ERROR',
                    );
                    final accent = hasErr
                        ? colors.danger
                        : studioCategoryColor(
                            widget.descriptors[n.type]?.category ??
                                'CALCULATION',
                          );
                    final selected = n.id == widget.selectedNodeId;
                    return Positioned(
                      left: (pos.dx * sx).clamp(4.0, mapW - 14),
                      top: (pos.dy * sy).clamp(4.0, mapH - 10),
                      child: Container(
                        width: math.max(8.0, _nodeW * sx),
                        height: 6,
                        decoration: BoxDecoration(
                          color: accent,
                          borderRadius: BorderRadius.circular(2),
                          border: selected
                              ? Border.all(color: Colors.white, width: 1.2)
                              : null,
                        ),
                      ),
                    );
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPositionedNode(
    BuildContext context,
    AfabColors colors,
    StudioNodeDto node,
    Offset renderPos,
    List<ValidationIssueDto> nodeIssues,
  ) {
    final desc = widget.descriptors[node.type];
    final accent = studioCategoryColor(desc?.category ?? 'CALCULATION');
    final isSelected = widget.selectedNodeId == node.id;
    final isDragging = _nodePointerNodeId == node.id && _nodeDragExceededSlop;
    final trace = widget.tracesByNodeId[node.id];
    final hasError =
        nodeIssues.any((i) => i.severity == 'ERROR') ||
        trace?.status == 'FAILED';
    final hasWarn =
        nodeIssues.any((i) => i.severity == 'WARNING') ||
        trace?.status == 'WARNING';

    final borderColor = isDragging || isSelected
        ? colors.primary
        : hasError
        ? colors.danger
        : hasWarn
        ? colors.warning
        : colors.border;

    final maxY = _worldH - _nodeHeightEstimate(desc) - 12;

    return Positioned(
      left: renderPos.dx.clamp(12, _worldW - _nodeW - 12),
      top: renderPos.dy.clamp(12, maxY),
      width: _nodeW,
      child: Opacity(
        opacity: node.disabled ? 0.58 : 1.0,
        child: Container(
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: borderColor,
              width: isSelected || hasError || isDragging ? 2.2 : 1.2,
            ),
            boxShadow: [
              BoxShadow(
                color: isDragging
                    ? colors.primary.withValues(alpha: 0.32)
                    : isSelected
                    ? colors.primary.withValues(alpha: 0.22)
                    : Colors.black.withValues(
                        alpha: colors.isDark ? 0.35 : 0.08,
                      ),
                blurRadius: isDragging ? 18 : (isSelected ? 14 : 8),
                offset: Offset(0, isDragging ? 6 : 3),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Synchronous raw-pointer drag header + double tap inspect
              SizedBox(
                height: _headerH,
                child: Listener(
                  behavior: HitTestBehavior.opaque,
                  onPointerDown: (e) => _onNodePointerDown(node, e),
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => widget.onSelectNode(node.id),
                    onDoubleTap: () => widget.onInspectNode(node.id),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: accent.withValues(alpha: 0.15),
                        border: Border(
                          top: BorderSide(color: accent, width: 3),
                          bottom: BorderSide(color: colors.border, width: 0.8),
                        ),
                      ),
                      child: Directionality(
                        textDirection: widget.isArabic
                            ? TextDirection.rtl
                            : TextDirection.ltr,
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    node.label,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(fontWeight: FontWeight.w800),
                                  ),
                                  Text(
                                    widget.isArabic
                                        ? (desc?.titleAr ?? node.type)
                                        : (desc?.titleEn ?? node.type),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          color: colors.textMuted,
                                          fontSize: 10,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                            if (node.disabled)
                              Icon(
                                LucideIcons.eyeOff,
                                size: 13,
                                color: colors.textMuted,
                              )
                            else if (hasError)
                              Icon(
                                LucideIcons.circleX,
                                size: 14,
                                color: colors.danger,
                              )
                            else if (trace?.status == 'SUCCEEDED')
                              Icon(
                                LucideIcons.circleCheck,
                                size: 14,
                                color: colors.success,
                              ),
                            const SizedBox(width: 4),
                            GestureDetector(
                              onTap: () => widget.onInspectNode(node.id),
                              child: Padding(
                                padding: const EdgeInsets.all(4),
                                child: Icon(
                                  LucideIcons.slidersHorizontal,
                                  size: 15,
                                  color: colors.primary,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              // Ports row: Fixed-height rows so curved wires land on exact port circles
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 6,
                  vertical: _portsTopPad,
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Input ports (left)
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (final inp
                              in desc?.inputs ?? const <NodePortSpecDto>[])
                            _buildInputPortChip(context, colors, node, inp),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    // Output ports (right)
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          for (
                            int outIdx = 0;
                            outIdx < (desc?.outputs.length ?? 0);
                            outIdx++
                          )
                            _buildOutputPortChip(
                              context,
                              colors,
                              node,
                              outIdx,
                              desc!.outputs[outIdx],
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              if (trace != null)
                Listener(
                  behavior: HitTestBehavior.opaque,
                  onPointerDown: (e) => _onNodePointerDown(node, e),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    color: colors.surfaceInset,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          trace.status,
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                            color: trace.status == 'FAILED'
                                ? colors.danger
                                : colors.success,
                          ),
                        ),
                        Text(
                          '${trace.durationMs}ms',
                          style: TextStyle(
                            fontSize: 9.5,
                            color: colors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildInputPortChip(
    BuildContext context,
    AfabColors colors,
    StudioNodeDto node,
    NodePortSpecDto port,
  ) {
    final activeDrag = _dragWire;
    final activeTap = _pendingWire;
    final srcNodeId = activeDrag?.srcNodeId ?? activeTap?.nodeId;
    final srcPortType = activeDrag?.portType ?? activeTap?.portType;
    final hasWireSource = srcNodeId != null && srcPortType != null;

    bool isCompatibleTarget = false;
    bool cycleBlocked = false;
    if (hasWireSource && srcNodeId != node.id) {
      isCompatibleTarget = areStudioPortsCompatible(
        srcPortType,
        port.portType,
        port.acceptedTypes,
      );
      cycleBlocked = wouldStudioEdgeCreateCycle(
        widget.graph.edges,
        srcNodeId,
        node.id,
      );
    }

    final connected = widget.graph.edges.any(
      (e) => e.targetNodeId == node.id && e.targetPortId == port.id,
    );
    final isSnappedNow =
        activeDrag?.snappedDstNodeId == node.id &&
        activeDrag?.snappedDstPortId == port.id;
    final pColor = studioPortColor(port.portType);
    final highlightGreen = hasWireSource && isCompatibleTarget && !cycleBlocked;
    final missingRequired = port.required && !connected;

    return Padding(
      padding: const EdgeInsets.only(bottom: _portRowGap),
      child: SizedBox(
        height: _portRowH,
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: activeTap == null
              ? () {
                  // Open guided connector sheet for this input (safely unlink/replace/wire)
                  if (widget.onOpenPortPicker != null) {
                    widget.onOpenPortPicker!(
                      node,
                      focusPort: port,
                      focusIsInput: true,
                    );
                  } else {
                    widget.onInspectNode(node.id);
                  }
                }
              : () {
                  if (activeTap.nodeId == node.id || cycleBlocked) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          widget.isArabic
                              ? 'لا يمكن ربط هذا المنفذ (ينشئ دورة)'
                              : 'Invalid target: would create cycle',
                        ),
                      ),
                    );
                    return;
                  }
                  if (!isCompatibleTarget) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          widget.isArabic
                              ? 'نوع المنفذ غير متوافق (${activeTap.portType} ← ${port.portType})'
                              : 'Incompatible port (${activeTap.portType} -> ${port.portType})',
                        ),
                      ),
                    );
                    return;
                  }
                  if (!port.allowMultiple && connected) {
                    // Replace existing incoming wire cleanly on tap-connect
                    final prevEdge = widget.graph.edges
                        .where(
                          (e) =>
                              e.targetNodeId == node.id &&
                              e.targetPortId == port.id,
                        )
                        .firstOrNull;
                    if (prevEdge != null) widget.onDeleteEdge(prevEdge.id);
                  }
                  widget.onConnectPorts(
                    activeTap.nodeId,
                    activeTap.portId,
                    node.id,
                    port.id,
                  );
                  setState(() => _pendingWire = null);
                },
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            decoration: BoxDecoration(
              color: isSnappedNow || highlightGreen
                  ? colors.successBg
                  : missingRequired
                  ? colors.dangerBg
                  : connected
                  ? pColor.withValues(alpha: 0.14)
                  : colors.surfaceInset,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                color: isSnappedNow || highlightGreen
                    ? colors.success
                    : missingRequired
                    ? colors.danger
                    : connected
                    ? pColor
                    : colors.border,
                width: (isSnappedNow || highlightGreen || missingRequired)
                    ? 1.6
                    : 0.9,
              ),
            ),
            child: Row(
              children: [
                Container(
                  width: isSnappedNow ? 12 : (highlightGreen ? 10 : 8),
                  height: isSnappedNow ? 12 : (highlightGreen ? 10 : 8),
                  decoration: BoxDecoration(
                    color: highlightGreen ? colors.success : pColor,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 1),
                  ),
                ),
                const SizedBox(width: 5),
                Expanded(
                  child: Text(
                    widget.isArabic ? port.labelAr : port.labelEn,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: highlightGreen
                          ? FontWeight.w700
                          : FontWeight.w500,
                      color: highlightGreen
                          ? colors.success
                          : colors.textPrimary,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildOutputPortChip(
    BuildContext context,
    AfabColors colors,
    StudioNodeDto node,
    int outIdx,
    NodePortSpecDto port,
  ) {
    final isActivePending =
        (_pendingWire?.nodeId == node.id && _pendingWire?.portId == port.id) ||
        (_dragWire?.srcNodeId == node.id && _dragWire?.srcPortId == port.id);
    final pColor = studioPortColor(port.portType);

    return Padding(
      padding: const EdgeInsets.only(bottom: _portRowGap),
      child: SizedBox(
        height: _portRowH,
        child: Listener(
          behavior: HitTestBehavior.opaque,
          onPointerDown: (e) {
            setState(() {
              _wirePointerId = e.pointer;
              _wireSrcNode = node;
              _wireSrcPort = port;
              _wireStartGlobal = e.position;
              _wireStartWorld = _portWorldPosition(
                node,
                outIdx,
                isOutput: true,
              );
              _wireExceededSlop = false;
            });
          },
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            decoration: BoxDecoration(
              color: isActivePending
                  ? colors.primary.withValues(alpha: 0.24)
                  : pColor.withValues(alpha: 0.13),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                color: isActivePending
                    ? colors.primary
                    : pColor.withValues(alpha: 0.72),
                width: isActivePending ? 1.8 : 0.9,
              ),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Expanded(
                  child: Text(
                    widget.isArabic ? port.labelAr : port.labelEn,
                    textAlign: TextAlign.end,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: colors.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(width: 5),
                Container(
                  width: 9,
                  height: 9,
                  decoration: BoxDecoration(
                    color: isActivePending ? colors.primary : pColor,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 1),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CanvasCornerBtn extends StatelessWidget {
  const _CanvasCornerBtn({
    required this.colors,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });

  final AfabColors colors;
  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: colors.surface.withValues(alpha: 0.94),
      elevation: 3,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: colors.border),
        ),
        child: IconButton(
          visualDensity: VisualDensity.compact,
          tooltip: tooltip,
          icon: Icon(icon, size: 16),
          onPressed: onPressed,
        ),
      ),
    );
  }
}

class _DockPillBtn extends StatelessWidget {
  const _DockPillBtn({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: color),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StudioGridAndEdgesPainter extends CustomPainter {
  const _StudioGridAndEdgesPainter({
    required this.nodes,
    required this.edges,
    required this.descriptors,
    required this.nodeWidth,
    required this.headerH,
    required this.portsTopPad,
    required this.portRowH,
    required this.portStride,
    required this.isDark,
    required this.selectedNodeId,
    required this.renderPositions,
    this.dragWire,
  });

  final List<StudioNodeDto> nodes;
  final List<StudioEdgeDto> edges;
  final Map<String, NodeTypeDescriptorDto> descriptors;
  final double nodeWidth;
  final double headerH;
  final double portsTopPad;
  final double portRowH;
  final double portStride;
  final bool isDark;
  final String? selectedNodeId;
  final Map<String, Offset> renderPositions;
  final _ActiveDragWire? dragWire;

  @override
  void paint(Canvas canvas, Size size) {
    final dotPaint = Paint()
      ..color = (isDark ? const Color(0xFF334155) : const Color(0xFFCBD5E1))
          .withValues(alpha: 0.6);
    for (double x = 24; x < size.width; x += 28) {
      for (double y = 24; y < size.height; y += 28) {
        canvas.drawCircle(Offset(x, y), 1.2, dotPaint);
      }
    }

    final nodeMap = {for (final n in nodes) n.id: n};
    for (final edge in edges) {
      final src = nodeMap[edge.sourceNodeId];
      final dst = nodeMap[edge.targetNodeId];
      if (src == null || dst == null) continue;

      final srcDesc = descriptors[src.type];
      final dstDesc = descriptors[dst.type];
      final outIdx =
          srcDesc?.outputs.indexWhere((p) => p.id == edge.sourcePortId) ?? 0;
      final inIdx =
          dstDesc?.inputs.indexWhere((p) => p.id == edge.targetPortId) ?? 0;
      final portType =
          (outIdx >= 0 && srcDesc != null && outIdx < srcDesc.outputs.length)
          ? srcDesc.outputs[outIdx].portType
          : 'MONEY';

      final srcPos =
          renderPositions[src.id] ?? Offset(src.position.x, src.position.y);
      final dstPos =
          renderPositions[dst.id] ?? Offset(dst.position.x, dst.position.y);

      final start = Offset(
        srcPos.dx + nodeWidth,
        srcPos.dy +
            headerH +
            portsTopPad +
            math.max(0, outIdx) * portStride +
            portRowH * 0.5,
      );
      final end = Offset(
        dstPos.dx,
        dstPos.dy +
            headerH +
            portsTopPad +
            math.max(0, inIdx) * portStride +
            portRowH * 0.5,
      );
      final ctrlOffset = math.max(42.0, (end.dx - start.dx).abs() * 0.45);
      final path = Path()
        ..moveTo(start.dx, start.dy)
        ..cubicTo(
          start.dx + ctrlOffset,
          start.dy,
          end.dx - ctrlOffset,
          end.dy,
          end.dx,
          end.dy,
        );

      final isHighlighted =
          selectedNodeId != null &&
          (edge.sourceNodeId == selectedNodeId ||
              edge.targetNodeId == selectedNodeId);
      final paint = Paint()
        ..color = studioPortColor(
          portType,
        ).withValues(alpha: isHighlighted ? 0.96 : 0.72)
        ..style = PaintingStyle.stroke
        ..strokeWidth = isHighlighted ? 3.0 : 2.1;

      canvas.drawPath(path, paint);

      final arrowPaint = Paint()
        ..color = paint.color
        ..style = PaintingStyle.fill;
      final arrow = Path()
        ..moveTo(end.dx, end.dy)
        ..lineTo(end.dx - 8, end.dy - 4.5)
        ..lineTo(end.dx - 8, end.dy + 4.5)
        ..close();
      canvas.drawPath(arrow, arrowPaint);
    }

    // Active finger-drag wire preview with glowing endpoint
    final dw = dragWire;
    if (dw != null) {
      final start = dw.startWorld;
      final end = dw.currentWorld;
      final ctrlOffset = math.max(40.0, (end.dx - start.dx).abs() * 0.45);
      final path = Path()
        ..moveTo(start.dx, start.dy)
        ..cubicTo(
          start.dx + ctrlOffset,
          start.dy,
          end.dx - ctrlOffset,
          end.dy,
          end.dx,
          end.dy,
        );

      final snapped = dw.snappedDstNodeId != null;
      final wireColor = snapped
          ? const Color(0xFF10B981)
          : const Color(0xFFE5A93D);
      final glowPaint = Paint()
        ..color = wireColor.withValues(alpha: 0.32)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7.0;
      final strokePaint = Paint()
        ..color = wireColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.0;
      canvas.drawPath(path, glowPaint);
      canvas.drawPath(path, strokePaint);
      canvas.drawCircle(end, snapped ? 7.5 : 5.5, Paint()..color = wireColor);
    }
  }

  @override
  bool shouldRepaint(covariant _StudioGridAndEdgesPainter oldDelegate) =>
      oldDelegate.nodes != nodes ||
      oldDelegate.edges != edges ||
      oldDelegate.selectedNodeId != selectedNodeId ||
      oldDelegate.isDark != isDark ||
      oldDelegate.dragWire != dragWire ||
      oldDelegate.renderPositions != renderPositions;
}
