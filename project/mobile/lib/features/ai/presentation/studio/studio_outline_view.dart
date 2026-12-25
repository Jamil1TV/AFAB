import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:material_ui/material_ui.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'studio_canvas_widget.dart';

class StudioOutlineView extends StatelessWidget {
  const StudioOutlineView({
    super.key,
    required this.graph,
    required this.descriptors,
    required this.tracesByNodeId,
    required this.validation,
    required this.isArabic,
    required this.onInspectNode,
    required this.onConnectPorts,
    required this.onDeleteEdge,
    required this.onToggleBypass,
    required this.onDuplicateNode,
    required this.onDeleteNode,
    required this.onAskAiExplainNode,
  });

  final StudioGraphDocumentDto graph;
  final Map<String, NodeTypeDescriptorDto> descriptors;
  final Map<String, StudioNodeTraceDto> tracesByNodeId;
  final GraphValidationReportDto? validation;
  final bool isArabic;
  final ValueChanged<String> onInspectNode;
  final void Function(
    String srcNodeId,
    String srcPortId,
    String dstNodeId,
    String dstPortId,
  )
  onConnectPorts;
  final ValueChanged<String> onDeleteEdge;
  final ValueChanged<String> onToggleBypass;
  final ValueChanged<String> onDuplicateNode;
  final ValueChanged<String> onDeleteNode;
  final ValueChanged<String> onAskAiExplainNode;

  List<StudioNodeDto> _orderedNodes() {
    final topo = validation?.topologicalOrder ?? const <String>[];
    if (topo.isEmpty) return graph.nodes;
    final map = {for (final n in graph.nodes) n.id: n};
    final result = <StudioNodeDto>[];
    for (final id in topo) {
      final n = map.remove(id);
      if (n != null) result.add(n);
    }
    result.addAll(map.values);
    return result;
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    final ordered = _orderedNodes();
    final nodeMap = {for (final n in graph.nodes) n.id: n};

    if (ordered.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            isArabic
                ? 'لا توجد عقد بعد — اضغط «إضافة عقدة» أو اختر قالباً جاهزاً.'
                : 'No nodes yet — tap Add Node or Pick Template to build your flow.',
            textAlign: TextAlign.center,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: colors.textMuted),
          ),
        ),
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 90),
      itemCount: ordered.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, idx) {
        final node = ordered[idx];
        final desc = descriptors[node.type];
        final accent = studioCategoryColor(desc?.category ?? 'CALCULATION');
        final trace = tracesByNodeId[node.id];
        final issues = (validation?.issues ?? const <ValidationIssueDto>[])
            .where((i) => i.nodeId == node.id)
            .toList();
        final outgoingEdges = graph.edges
            .where((e) => e.sourceNodeId == node.id)
            .toList();
        final incomingEdges = graph.edges
            .where((e) => e.targetNodeId == node.id)
            .toList();

        return AfabCard(
          topAccentColor: accent,
          borderColor: issues.any((i) => i.severity == 'ERROR')
              ? colors.danger
              : null,
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 13,
                    backgroundColor: accent.withValues(alpha: 0.16),
                    child: Text(
                      '${idx + 1}',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: accent,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          node.label,
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          isArabic
                              ? (desc?.titleAr ?? node.type)
                              : (desc?.titleEn ?? node.type),
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: colors.textMuted),
                        ),
                      ],
                    ),
                  ),
                  if (trace != null)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: trace.status == 'FAILED'
                            ? colors.dangerBg
                            : colors.successBg,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        trace.status,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: trace.status == 'FAILED'
                              ? colors.danger
                              : colors.success,
                        ),
                      ),
                    ),
                ],
              ),
              if (issues.isNotEmpty) ...[
                const SizedBox(height: 8),
                for (final issue in issues)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 3),
                    child: Text(
                      '• ${isArabic ? issue.messageAr : issue.messageEn}',
                      style: TextStyle(
                        fontSize: 11,
                        color: issue.severity == 'ERROR'
                            ? colors.danger
                            : colors.warning,
                      ),
                    ),
                  ),
              ],
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  Chip(
                    visualDensity: VisualDensity.compact,
                    label: Text(
                      '${isArabic ? 'مدخلات' : 'In'}: ${incomingEdges.length}/${desc?.inputs.length ?? 0}',
                      style: const TextStyle(fontSize: 11),
                    ),
                  ),
                  for (final outE in outgoingEdges)
                    InputChip(
                      visualDensity: VisualDensity.compact,
                      label: Text(
                        '-> ${nodeMap[outE.targetNodeId]?.label ?? outE.targetNodeId}',
                        style: const TextStyle(fontSize: 11),
                      ),
                      onDeleted: () => onDeleteEdge(outE.id),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  OutlinedButton.icon(
                    onPressed: () => onInspectNode(node.id),
                    icon: const Icon(LucideIcons.slidersHorizontal, size: 14),
                    label: Text(isArabic ? 'المعاملات' : 'Edit'),
                  ),
                  if ((desc?.outputs ?? const <NodePortSpecDto>[]).isNotEmpty)
                    OutlinedButton.icon(
                      onPressed: () => _showConnectPicker(context, node, desc!),
                      icon: const Icon(LucideIcons.link2, size: 14),
                      label: Text(isArabic ? 'توصيل' : 'Connect'),
                    ),
                  OutlinedButton.icon(
                    onPressed: () => onAskAiExplainNode(node.id),
                    icon: const Icon(LucideIcons.sparkles, size: 14),
                    label: Text(isArabic ? 'شرح' : 'Explain'),
                  ),
                  IconButton(
                    tooltip: node.disabled
                        ? (isArabic ? 'تفعيل' : 'Enable')
                        : (isArabic ? 'تجاوز' : 'Bypass'),
                    onPressed: () => onToggleBypass(node.id),
                    icon: Icon(
                      node.disabled ? LucideIcons.eye : LucideIcons.eyeOff,
                      size: 17,
                    ),
                  ),
                  IconButton(
                    tooltip: isArabic ? 'نسخ' : 'Duplicate',
                    onPressed: () => onDuplicateNode(node.id),
                    icon: const Icon(LucideIcons.copy, size: 17),
                  ),
                  IconButton(
                    tooltip: isArabic ? 'حذف' : 'Delete',
                    onPressed: () => onDeleteNode(node.id),
                    icon: Icon(
                      LucideIcons.trash2,
                      size: 17,
                      color: colors.danger,
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  void _showConnectPicker(
    BuildContext context,
    StudioNodeDto sourceNode,
    NodeTypeDescriptorDto sourceDesc,
  ) {
    final candidates =
        <
          ({
            NodePortSpecDto srcPort,
            StudioNodeDto dstNode,
            NodePortSpecDto dstPort,
          })
        >[];

    for (final sp in sourceDesc.outputs) {
      for (final candidate in graph.nodes) {
        if (candidate.id == sourceNode.id) continue;
        if (wouldStudioEdgeCreateCycle(
          graph.edges,
          sourceNode.id,
          candidate.id,
        )) {
          continue;
        }
        final cDesc = descriptors[candidate.type];
        if (cDesc == null) continue;
        for (final dp in cDesc.inputs) {
          if (!areStudioPortsCompatible(
            sp.portType,
            dp.portType,
            dp.acceptedTypes,
          )) {
            continue;
          }
          final alreadyConnected = graph.edges.any(
            (e) => e.targetNodeId == candidate.id && e.targetPortId == dp.id,
          );
          if (!dp.allowMultiple && alreadyConnected) continue;
          candidates.add((srcPort: sp, dstNode: candidate, dstPort: dp));
        }
      }
    }

    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                isArabic
                    ? 'توصيل «${sourceNode.label}» إلى:'
                    : 'Connect "${sourceNode.label}" to:',
                style: Theme.of(
                  ctx,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 10),
              if (candidates.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 20),
                  child: Text(
                    isArabic
                        ? 'لا توجد منافذ متوافقة متاحة في الرسم الحالي.'
                        : 'No compatible unconnected downstream ports available.',
                    textAlign: TextAlign.center,
                  ),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 320),
                  child: ListView.builder(
                    shrinkWrap: true,
                    itemCount: candidates.length,
                    itemBuilder: (_, i) {
                      final c = candidates[i];
                      return ListTile(
                        leading: const Icon(LucideIcons.gitCommitHorizontal),
                        title: Text(c.dstNode.label),
                        subtitle: Text(
                          '${isArabic ? c.srcPort.labelAr : c.srcPort.labelEn} -> ${isArabic ? c.dstPort.labelAr : c.dstPort.labelEn} (${c.dstPort.portType})',
                        ),
                        onTap: () {
                          Navigator.pop(ctx);
                          onConnectPorts(
                            sourceNode.id,
                            c.srcPort.id,
                            c.dstNode.id,
                            c.dstPort.id,
                          );
                        },
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
