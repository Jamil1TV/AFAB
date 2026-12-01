import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'studio_canvas_widget.dart';

Future<void> showStudioPaletteAndTemplatesSheet({
  required BuildContext context,
  required NodeCatalogResponseDto catalog,
  required bool isArabic,
  required ValueChanged<NodeTypeDescriptorDto> onAddNode,
  required ValueChanged<String> onLoadTemplate,
  required VoidCallback onCreateBlank,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _StudioPaletteSheet(
      catalog: catalog,
      isArabic: isArabic,
      onAddNode: (d) {
        Navigator.pop(ctx);
        onAddNode(d);
      },
      onLoadTemplate: (k) {
        Navigator.pop(ctx);
        onLoadTemplate(k);
      },
      onCreateBlank: () {
        Navigator.pop(ctx);
        onCreateBlank();
      },
    ),
  );
}

class _StudioPaletteSheet extends StatefulWidget {
  const _StudioPaletteSheet({
    required this.catalog,
    required this.isArabic,
    required this.onAddNode,
    required this.onLoadTemplate,
    required this.onCreateBlank,
  });

  final NodeCatalogResponseDto catalog;
  final bool isArabic;
  final ValueChanged<NodeTypeDescriptorDto> onAddNode;
  final ValueChanged<String> onLoadTemplate;
  final VoidCallback onCreateBlank;

  @override
  State<_StudioPaletteSheet> createState() => _StudioPaletteSheetState();
}

class _StudioPaletteSheetState extends State<_StudioPaletteSheet> {
  String _search = '';
  bool _showTemplates = false;

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    final isAr = widget.isArabic;
    final filtered = widget.catalog.nodes.where((n) {
      if (_search.trim().isEmpty) return true;
      final q = _search.trim().toLowerCase();
      return n.titleEn.toLowerCase().contains(q) ||
          n.titleAr.toLowerCase().contains(q) ||
          n.category.toLowerCase().contains(q) ||
          n.type.toLowerCase().contains(q);
    }).toList();

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      maxChildSize: 0.95,
      builder: (context, scrollCtrl) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                ChoiceChip(
                  selected: !_showTemplates,
                  label: Text(isAr
                      ? 'العقد (${widget.catalog.nodes.length})'
                      : 'Nodes (${widget.catalog.nodes.length})'),
                  onSelected: (_) => setState(() => _showTemplates = false),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  selected: _showTemplates,
                  label: Text(isAr
                      ? 'القوالب (${widget.catalog.templates.length})'
                      : 'Templates (${widget.catalog.templates.length})'),
                  onSelected: (_) => setState(() => _showTemplates = true),
                ),
                const Spacer(),
                TextButton.icon(
                  onPressed: widget.onCreateBlank,
                  icon: const Icon(LucideIcons.filePlus, size: 15),
                  label: Text(isAr ? 'فارغ' : 'Blank'),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (!_showTemplates)
              TextField(
                onChanged: (v) => setState(() => _search = v),
                decoration: InputDecoration(
                  prefixIcon: const Icon(LucideIcons.search, size: 17),
                  hintText:
                      isAr ? 'ابحث عن عقدة مالية...' : 'Search financial nodes...',
                  isDense: true,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
              ),
            const SizedBox(height: 10),
            Expanded(
              child: _showTemplates
                  ? ListView.separated(
                      controller: scrollCtrl,
                      itemCount: widget.catalog.templates.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final tpl = widget.catalog.templates[i];
                        return AfabCard(
                          onTap: () => widget.onLoadTemplate(tpl.key),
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
                        );
                      },
                    )
                  : ListView.separated(
                      controller: scrollCtrl,
                      itemCount: filtered.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 6),
                      itemBuilder: (_, i) {
                        final n = filtered[i];
                        final accent = studioCategoryColor(n.category);
                        return ListTile(
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                            side: BorderSide(color: colors.border),
                          ),
                          leading: CircleAvatar(
                            radius: 14,
                            backgroundColor: accent.withValues(alpha: 0.18),
                            child: Icon(LucideIcons.plus, size: 14, color: accent),
                          ),
                          title: Text(isAr ? n.titleAr : n.titleEn),
                          subtitle: Text(
                            '${n.category} · ${isAr ? n.descriptionAr : n.descriptionEn}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                          onTap: () => widget.onAddNode(n),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

Future<void> showStudioNodeInspectorSheet({
  required BuildContext context,
  required StudioNodeDto node,
  required NodeTypeDescriptorDto? descriptor,
  required StudioNodeTraceDto? trace,
  required List<ValidationIssueDto> nodeIssues,
  required bool isArabic,
  required ValueChanged<String> onLabelChanged,
  required void Function(String key, dynamic val) onParamChanged,
  required VoidCallback onToggleBypass,
  required VoidCallback onDuplicate,
  required VoidCallback onDelete,
  required VoidCallback onAskAiExplain,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _NodeInspectorSheet(
      node: node,
      descriptor: descriptor,
      trace: trace,
      nodeIssues: nodeIssues,
      isArabic: isArabic,
      onLabelChanged: onLabelChanged,
      onParamChanged: onParamChanged,
      onToggleBypass: () {
        onToggleBypass();
        Navigator.pop(ctx);
      },
      onDuplicate: () {
        onDuplicate();
        Navigator.pop(ctx);
      },
      onDelete: () {
        onDelete();
        Navigator.pop(ctx);
      },
      onAskAiExplain: () {
        Navigator.pop(ctx);
        onAskAiExplain();
      },
    ),
  );
}

class _NodeInspectorSheet extends StatefulWidget {
  const _NodeInspectorSheet({
    required this.node,
    required this.descriptor,
    required this.trace,
    required this.nodeIssues,
    required this.isArabic,
    required this.onLabelChanged,
    required this.onParamChanged,
    required this.onToggleBypass,
    required this.onDuplicate,
    required this.onDelete,
    required this.onAskAiExplain,
  });

  final StudioNodeDto node;
  final NodeTypeDescriptorDto? descriptor;
  final StudioNodeTraceDto? trace;
  final List<ValidationIssueDto> nodeIssues;
  final bool isArabic;
  final ValueChanged<String> onLabelChanged;
  final void Function(String key, dynamic val) onParamChanged;
  final VoidCallback onToggleBypass;
  final VoidCallback onDuplicate;
  final VoidCallback onDelete;
  final VoidCallback onAskAiExplain;

  @override
  State<_NodeInspectorSheet> createState() => _NodeInspectorSheetState();
}

class _NodeInspectorSheetState extends State<_NodeInspectorSheet> {
  late final TextEditingController _labelCtrl;
  late final Map<String, dynamic> _localParams;

  @override
  void initState() {
    super.initState();
    _labelCtrl = TextEditingController(text: widget.node.label);
    _localParams = Map<String, dynamic>.from(widget.node.parameters);
  }

  @override
  void dispose() {
    _labelCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    final isAr = widget.isArabic;
    final params = widget.descriptor?.parameters ?? const <NodeParameterSpecDto>[];

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.72,
      maxChildSize: 0.94,
      builder: (context, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  isAr
                      ? (widget.descriptor?.titleAr ?? widget.node.type)
                      : (widget.descriptor?.titleEn ?? widget.node.type),
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                onPressed: widget.onAskAiExplain,
                icon: Icon(LucideIcons.sparkles, color: colors.primary),
                tooltip: isAr ? 'اشرح العقدة' : 'Explain with Gemma AI',
              ),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _labelCtrl,
            decoration: InputDecoration(
              labelText: isAr ? 'اسم العقدة' : 'Node Label',
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              isDense: true,
            ),
            onChanged: widget.onLabelChanged,
          ),
          const SizedBox(height: 12),
          if (widget.nodeIssues.isNotEmpty) ...[
            for (final issue in widget.nodeIssues)
              Container(
                margin: const EdgeInsets.only(bottom: 6),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: issue.severity == 'ERROR'
                      ? colors.dangerBg
                      : colors.warningBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  isAr ? issue.messageAr : issue.messageEn,
                  style: TextStyle(
                    fontSize: 12,
                    color: issue.severity == 'ERROR'
                        ? colors.danger
                        : colors.warning,
                  ),
                ),
              ),
            const SizedBox(height: 8),
          ],
          for (final p in params) _buildParamField(context, p, isAr),
          const SizedBox(height: 14),
          if (widget.trace != null)
            AfabCard(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isAr ? 'مخرجات آخر تشغيل' : 'Latest Run Trace',
                    style: Theme.of(context)
                        .textTheme
                        .titleSmall
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 4),
                  if (widget.trace!.formulaDescription != null)
                    Text(
                      widget.trace!.formulaDescription!,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  const SizedBox(height: 6),
                  Text(
                    widget.trace!.outputsSummary.toString(),
                    style: const TextStyle(fontFamily: 'monospace', fontSize: 11),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: AfabButton(
                  label: widget.node.disabled
                      ? (isAr ? 'تفعيل' : 'Enable')
                      : (isAr ? 'تجاوز' : 'Bypass'),
                  variant: AfabButtonVariant.secondary,
                  onPressed: widget.onToggleBypass,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AfabButton(
                  label: isAr ? 'نسخ' : 'Duplicate',
                  variant: AfabButtonVariant.soft,
                  onPressed: widget.onDuplicate,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AfabButton(
                  label: isAr ? 'حذف' : 'Delete',
                  variant: AfabButtonVariant.danger,
                  onPressed: widget.onDelete,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildParamField(
    BuildContext context,
    NodeParameterSpecDto p,
    bool isAr,
  ) {
    final val = _localParams[p.key] ?? p.defaultValue;
    final label = isAr ? p.labelAr : p.labelEn;

    if (p.dataType == 'BOOLEAN') {
      return SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(label, style: const TextStyle(fontSize: 13)),
        value: val == true,
        onChanged: (next) {
          setState(() => _localParams[p.key] = next);
          widget.onParamChanged(p.key, next);
        },
      );
    }

    if (p.dataType == 'ENUM' && p.options.isNotEmpty) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: DropdownButtonFormField<String>(
          initialValue: val?.toString() ?? p.options.first.value,
          decoration: InputDecoration(
            labelText: label,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
            isDense: true,
          ),
          items: [
            for (final opt in p.options)
              DropdownMenuItem(
                value: opt.value,
                child: Text(isAr ? opt.labelAr : opt.labelEn),
              ),
          ],
          onChanged: (next) {
            if (next == null) return;
            setState(() => _localParams[p.key] = next);
            widget.onParamChanged(p.key, next);
          },
        ),
      );
    }

    final isNumeric = p.dataType == 'NUMBER' ||
        p.dataType == 'PERCENTAGE' ||
        p.dataType == 'INTEGER';

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: TextFormField(
        initialValue: val?.toString() ?? '',
        maxLines: p.dataType == 'FORMULA' ? 3 : 1,
        keyboardType: isNumeric
            ? const TextInputType.numberWithOptions(decimal: true, signed: true)
            : TextInputType.text,
        decoration: InputDecoration(
          labelText: label,
          helperText: isAr ? p.helpAr : p.helpEn,
          helperMaxLines: 2,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          isDense: true,
        ),
        onChanged: (txt) {
          dynamic parsed = txt;
          if (p.dataType == 'INTEGER') {
            parsed = int.tryParse(txt.trim()) ?? 0;
          } else if (isNumeric) {
            parsed = double.tryParse(txt.trim()) ?? 0.0;
          }
          _localParams[p.key] = parsed;
          widget.onParamChanged(p.key, parsed);
        },
      ),
    );
  }
}

Future<void> showStudioResultsSheet({
  required BuildContext context,
  required StudioRunDto run,
  required List<StudioNodeTraceDto> traces,
  required bool isArabic,
  required ValueChanged<String> onSelectNode,
  required VoidCallback onOpenCompare,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) {
      final colors = ctx.afabColors;
      final res = run.result;
      if (res == null) {
        return Padding(
          padding: const EdgeInsets.all(24),
          child: Text(run.errorMessage ?? 'No results payload available.'),
        );
      }

      final spotsBase = <FlSpot>[];
      final spotsScen = <FlSpot>[];
      final spotsP10 = <FlSpot>[];
      final spotsP90 = <FlSpot>[];
      for (var i = 0; i < res.monthlyProjections.length; i++) {
        final r = res.monthlyProjections[i];
        spotsBase.add(FlSpot(i.toDouble(), r.cumulativeBaseline.toDouble()));
        spotsScen.add(FlSpot(i.toDouble(), r.cumulativeScenario.toDouble()));
        spotsP10.add(FlSpot(i.toDouble(), r.mcP10Cumulative.toDouble()));
        spotsP90.add(FlSpot(i.toDouble(), r.mcP90Cumulative.toDouble()));
      }

      return DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.85,
        maxChildSize: 0.96,
        builder: (_, scrollCtrl) => ListView(
          controller: scrollCtrl,
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                AfabStatusBadge(
                  label: res.verdict,
                  variant: res.verdict == 'DEFICIT_RISK'
                      ? AfabBadgeVariant.danger
                      : res.verdict == 'TIGHT'
                          ? AfabBadgeVariant.warning
                          : AfabBadgeVariant.success,
                ),
                const Spacer(),
                TextButton.icon(
                  onPressed: () {
                    Navigator.pop(ctx);
                    onOpenCompare();
                  },
                  icon: const Icon(LucideIcons.gitCompare, size: 15),
                  label: Text(isArabic ? 'مقارنة' : 'Compare'),
                ),
              ],
            ),
            const SizedBox(height: 10),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: 2.3,
              mainAxisSpacing: 8,
              crossAxisSpacing: 8,
              children: [
                _ResultTile(
                  label: isArabic ? 'الرصيد النهائي' : 'Ending Cash',
                  val: '${res.endingScenario.toStringAsFixed(0)} ${run.baseCurrency}',
                ),
                _ResultTile(
                  label: isArabic ? 'الأثر الصافي' : 'Net Impact',
                  val: '${res.netScenarioImpact.toStringAsFixed(0)} ${run.baseCurrency}',
                ),
                _ResultTile(
                  label: isArabic ? 'احتمال العجز' : 'Deficit Prob',
                  val: '${res.deficitProbabilityPct.toStringAsFixed(1)}%',
                ),
                _ResultTile(
                  label: 'MC P10 / P90',
                  val:
                      '${res.valueAtRiskP10.toStringAsFixed(0)} / ${res.endingP90.toStringAsFixed(0)}',
                ),
              ],
            ),
            const SizedBox(height: 14),
            if (spotsScen.isNotEmpty)
              AfabCard(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isArabic
                          ? 'مسار التدفق النقدي ومونت كارلو (P10–P90)'
                          : 'Cashflow & Monte Carlo Band (P10-P90)',
                      style: Theme.of(ctx).textTheme.titleSmall,
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 200,
                      child: LineChart(
                        LineChartData(
                          gridData: const FlGridData(show: true),
                          titlesData: const FlTitlesData(
                            topTitles: AxisTitles(
                              sideTitles: SideTitles(showTitles: false),
                            ),
                            rightTitles: AxisTitles(
                              sideTitles: SideTitles(showTitles: false),
                            ),
                          ),
                          lineBarsData: [
                            LineChartBarData(
                              spots: spotsBase,
                              color: colors.textMuted,
                              dashArray: [5, 5],
                              barWidth: 2,
                              dotData: const FlDotData(show: false),
                            ),
                            LineChartBarData(
                              spots: spotsScen,
                              color: colors.primary,
                              barWidth: 3,
                              dotData: const FlDotData(show: true),
                            ),
                            LineChartBarData(
                              spots: spotsP10,
                              color: colors.danger.withValues(alpha: 0.7),
                              barWidth: 1.5,
                              dotData: const FlDotData(show: false),
                            ),
                            LineChartBarData(
                              spots: spotsP90,
                              color: colors.success.withValues(alpha: 0.7),
                              barWidth: 1.5,
                              dotData: const FlDotData(show: false),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            if (res.aiExecutiveBrief != null &&
                res.aiExecutiveBrief!.trim().isNotEmpty) ...[
              const SizedBox(height: 12),
              AfabCard(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isArabic
                          ? 'ملخص Gemma 4 التنفيذي'
                          : 'Gemma 4 Executive Brief',
                      style: Theme.of(ctx)
                          .textTheme
                          .titleSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      res.aiExecutiveBrief!,
                      style: Theme.of(ctx).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),
            Text(
              isArabic ? 'مسار تنفيذ العقد' : 'Per-Node Execution Trace',
              style: Theme.of(ctx)
                  .textTheme
                  .titleSmall
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            for (final tr in traces)
              ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: CircleAvatar(
                  radius: 12,
                  child: Text(
                    '${tr.executionOrder}',
                    style: const TextStyle(fontSize: 10),
                  ),
                ),
                title: Text(tr.nodeLabel ?? tr.nodeId),
                subtitle: Text('${tr.status} · ${tr.durationMs}ms'),
                onTap: () {
                  Navigator.pop(ctx);
                  onSelectNode(tr.nodeId);
                },
              ),
            if (run.snapshotMetadata != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: colors.surfaceInset,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  '${run.snapshotMetadata!.dataCoverageNote}\n${run.snapshotMetadata!.disclaimer}',
                  style: TextStyle(fontSize: 11, color: colors.textMuted),
                ),
              ),
            ],
          ],
        ),
      );
    },
  );
}

class _ResultTile extends StatelessWidget {
  const _ResultTile({required this.label, required this.val});
  final String label;
  final String val;

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: colors.surfaceInset,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 10, color: colors.textMuted),
          ),
          Text(
            val,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context)
                .textTheme
                .titleSmall
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

Future<void> showStudioAiAssistantSheet({
  required BuildContext context,
  required bool isArabic,
  required StudioAiProposalDto? proposal,
  required bool loading,
  required ValueChanged<String> onCompose,
  required VoidCallback onExplain,
  required VoidCallback onDiagnose,
  required VoidCallback onDocument,
  required ValueChanged<StudioAiProposalDto> onApplyProposal,
  required VoidCallback onDiscardProposal,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _AiAssistantSheet(
      isArabic: isArabic,
      proposal: proposal,
      loading: loading,
      onCompose: onCompose,
      onExplain: onExplain,
      onDiagnose: onDiagnose,
      onDocument: onDocument,
      onApplyProposal: onApplyProposal,
      onDiscardProposal: onDiscardProposal,
    ),
  );
}

class _AiAssistantSheet extends StatefulWidget {
  const _AiAssistantSheet({
    required this.isArabic,
    required this.proposal,
    required this.loading,
    required this.onCompose,
    required this.onExplain,
    required this.onDiagnose,
    required this.onDocument,
    required this.onApplyProposal,
    required this.onDiscardProposal,
  });

  final bool isArabic;
  final StudioAiProposalDto? proposal;
  final bool loading;
  final ValueChanged<String> onCompose;
  final VoidCallback onExplain;
  final VoidCallback onDiagnose;
  final VoidCallback onDocument;
  final ValueChanged<StudioAiProposalDto> onApplyProposal;
  final VoidCallback onDiscardProposal;

  @override
  State<_AiAssistantSheet> createState() => _AiAssistantSheetState();
}

class _AiAssistantSheetState extends State<_AiAssistantSheet> {
  final _promptCtrl = TextEditingController();

  @override
  void dispose() {
    _promptCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final colors = context.afabColors;
    final prop = widget.proposal;

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      maxChildSize: 0.94,
      builder: (_, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Icon(LucideIcons.sparkles, color: colors.primary, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  isAr ? 'مساعد Gemma 4 للاستوديو' : 'Gemma 4 Studio Assistant',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _promptCtrl,
            maxLines: 2,
            decoration: InputDecoration(
              hintText: isAr
                  ? 'صف سيناريو لبناء نموذج تدفق...'
                  : 'Describe a financial decision to draft a node flow...',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
          ),
          const SizedBox(height: 8),
          AfabButton(
            label: isAr ? 'إنشاء مسودة نموذج بالذكاء' : 'Describe-to-Graph Draft',
            isLoading: widget.loading,
            onPressed: () {
              final q = _promptCtrl.text.trim();
              if (q.isEmpty) return;
              Navigator.pop(context);
              widget.onCompose(q);
            },
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.pop(context);
                  widget.onExplain();
                },
                icon: const Icon(LucideIcons.helpCircle, size: 15),
                label: Text(isAr ? 'شرح التدفق' : 'Explain Node/Run'),
              ),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.pop(context);
                  widget.onDiagnose();
                },
                icon: const Icon(LucideIcons.wandSparkles, size: 15),
                label: Text(isAr ? 'اقتراح تعديلات' : 'Suggest Patches'),
              ),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.pop(context);
                  widget.onDocument();
                },
                icon: const Icon(LucideIcons.fileText, size: 15),
                label: Text(isAr ? 'توثيق النموذج' : 'Document Flow'),
              ),
            ],
          ),
          if (prop != null) ...[
            const SizedBox(height: 14),
            AfabCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      AfabStatusBadge(
                        label: '${prop.intent} · ${prop.confidence}',
                        variant: prop.aiAvailable
                            ? AfabBadgeVariant.info
                            : AfabBadgeVariant.warning,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(prop.summary, style: Theme.of(context).textTheme.bodyMedium),
                  if (prop.patches.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    for (final p in prop.patches)
                      Container(
                        margin: const EdgeInsets.only(bottom: 6),
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: colors.surfaceInset,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          '${p.op} ${p.targetNodeId}.${p.parameterKey ?? ""}: ${p.beforeValue} -> ${p.afterValue}\n${isAr ? (p.reasonAr ?? p.reasonEn ?? "") : (p.reasonEn ?? "")}',
                          style: const TextStyle(fontSize: 11),
                        ),
                      ),
                  ],
                  if (prop.graphDraft != null || prop.patches.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: AfabButton(
                            label: isAr ? 'اعتماد وتطبيق' : 'Approve & Apply',
                            onPressed: () {
                              Navigator.pop(context);
                              widget.onApplyProposal(prop);
                            },
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: AfabButton(
                            label: isAr ? 'رفض' : 'Discard',
                            variant: AfabButtonVariant.secondary,
                            onPressed: () {
                              Navigator.pop(context);
                              widget.onDiscardProposal();
                            },
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

Future<void> showStudioCompareRunsSheet({
  required BuildContext context,
  required List<StudioRunDto> runs,
  required StudioCompareResponseDto? compareRes,
  required bool isArabic,
  required Future<void> Function(List<String> selectedIds) onRunCompare,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _CompareRunsSheet(
      runs: runs,
      initialCompare: compareRes,
      isArabic: isArabic,
      onRunCompare: onRunCompare,
    ),
  );
}

class _CompareRunsSheet extends StatefulWidget {
  const _CompareRunsSheet({
    required this.runs,
    required this.initialCompare,
    required this.isArabic,
    required this.onRunCompare,
  });

  final List<StudioRunDto> runs;
  final StudioCompareResponseDto? initialCompare;
  final bool isArabic;
  final Future<void> Function(List<String> selectedIds) onRunCompare;

  @override
  State<_CompareRunsSheet> createState() => _CompareRunsSheetState();
}

class _CompareRunsSheetState extends State<_CompareRunsSheet> {
  late final Set<String> _selected = {
    for (final r in widget.runs.take(3)) r.id,
  };
  bool _loading = false;

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final cmp = widget.initialCompare;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      maxChildSize: 0.94,
      builder: (_, scrollCtrl) => ListView(
        controller: scrollCtrl,
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            isAr
                ? 'مقارنة تشغيلات الاستوديو (2–4)'
                : 'Compare Studio Runs & Variants (2-4)',
            style: Theme.of(context)
                .textTheme
                .titleMedium
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          for (final r in widget.runs)
            CheckboxListTile(
              value: _selected.contains(r.id),
              title: Text(r.variantName ?? 'Base Case'),
              subtitle: Text('${r.result?.verdict ?? r.status} · ${r.createdAt}'),
              onChanged: (v) {
                setState(() {
                  if (v == true && _selected.length < 4) {
                    _selected.add(r.id);
                  } else {
                    _selected.remove(r.id);
                  }
                });
              },
            ),
          const SizedBox(height: 8),
          AfabButton(
            label: isAr ? 'مقارنة المحددة' : 'Compare Selected',
            isLoading: _loading,
            onPressed: _selected.length < 2
                ? null
                : () async {
                    setState(() => _loading = true);
                    Navigator.pop(context);
                    await widget.onRunCompare(_selected.toList());
                  },
          ),
          if (cmp != null) ...[
            const SizedBox(height: 12),
            for (final col in cmp.columns)
              AfabCard(
                padding: const EdgeInsets.all(12),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          col.label,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          '${col.verdict} · Risk ${col.deficitProbabilityPct.toStringAsFixed(1)}%',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                    Text(
                      '${col.endingScenario.toStringAsFixed(0)} ${col.baseCurrency}',
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}
