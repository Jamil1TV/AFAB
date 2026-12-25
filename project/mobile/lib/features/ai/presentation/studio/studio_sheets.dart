import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:material_ui/material_ui.dart';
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
                  label: Text(
                    isAr
                        ? 'العقد (${widget.catalog.nodes.length})'
                        : 'Nodes (${widget.catalog.nodes.length})',
                  ),
                  onSelected: (_) => setState(() => _showTemplates = false),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  selected: _showTemplates,
                  label: Text(
                    isAr
                        ? 'القوالب (${widget.catalog.templates.length})'
                        : 'Templates (${widget.catalog.templates.length})',
                  ),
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
                  hintText: isAr
                      ? 'ابحث عن عقدة مالية...'
                      : 'Search financial nodes...',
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
                                          ?.copyWith(
                                            fontWeight: FontWeight.w700,
                                          ),
                                    ),
                                  ),
                                  Chip(
                                    visualDensity: VisualDensity.compact,
                                    label: Text(
                                      '${tpl.recommendedHorizonMonths}M',
                                    ),
                                  ),
                                ],
                              ),
                              Text(
                                isAr ? tpl.descriptionAr : tpl.descriptionEn,
                                style: Theme.of(context).textTheme.bodySmall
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
                            child: Icon(
                              LucideIcons.plus,
                              size: 14,
                              color: accent,
                            ),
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
    final params =
        widget.descriptor?.parameters ?? const <NodeParameterSpecDto>[];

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
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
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
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
              ),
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
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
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
                    style: const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 11,
                    ),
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

    final isNumeric =
        p.dataType == 'NUMBER' ||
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
                  val:
                      '${res.endingScenario.toStringAsFixed(0)} ${run.baseCurrency}',
                ),
                _ResultTile(
                  label: isArabic ? 'الأثر الصافي' : 'Net Impact',
                  val:
                      '${res.netScenarioImpact.toStringAsFixed(0)} ${run.baseCurrency}',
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
                      style: Theme.of(ctx).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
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
              style: Theme.of(
                ctx,
              ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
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
            style: Theme.of(
              context,
            ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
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
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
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
            label: isAr
                ? 'إنشاء مسودة نموذج بالذكاء'
                : 'Describe-to-Graph Draft',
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
                  Text(
                    prop.summary,
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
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
                          p.op == 'ADD_NODE'
                              ? '+ ${p.nodeToAdd?.label ?? p.targetNodeType} (${p.targetNodeId})\n${isAr ? (p.reasonAr ?? p.reasonEn ?? "") : (p.reasonEn ?? "")}'
                              : p.op == 'ADD_EDGE' && p.edgeToAdd != null
                              ? '🔗 ${p.edgeToAdd!.sourceNodeId}.${p.edgeToAdd!.sourcePortId} -> ${p.edgeToAdd!.targetNodeId}.${p.edgeToAdd!.targetPortId}\n${isAr ? (p.reasonAr ?? p.reasonEn ?? "") : (p.reasonEn ?? "")}'
                              : p.op == 'REMOVE_EDGE'
                              ? '✂ ${p.targetNodeId} (${p.parameterKey ?? ""})\n${isAr ? (p.reasonAr ?? p.reasonEn ?? "") : (p.reasonEn ?? "")}'
                              : '${p.op} ${p.targetNodeId}.${p.parameterKey ?? ""}: ${p.beforeValue} -> ${p.afterValue}\n${isAr ? (p.reasonAr ?? p.reasonEn ?? "") : (p.reasonEn ?? "")}',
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
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          for (final r in widget.runs)
            CheckboxListTile(
              value: _selected.contains(r.id),
              title: Text(r.variantName ?? 'Base Case'),
              subtitle: Text(
                '${r.result?.verdict ?? r.status} · ${r.createdAt}',
              ),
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

Future<void> showStudioGoalSeekSheet({
  required BuildContext context,
  required String baseCurrency,
  required bool isArabic,
  required Future<StudioGoalSeekResponseDto?> Function(
    String objective,
    double targetValue,
  )
  onSolve,
  required Future<void> Function(
    List<StudioAiPatchOpDto> patches,
    String summary,
  )
  onApplySolution,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _GoalSeekSheet(
      baseCurrency: baseCurrency,
      isArabic: isArabic,
      onSolve: onSolve,
      onApplySolution: onApplySolution,
    ),
  );
}

class _GoalSeekSheet extends StatefulWidget {
  const _GoalSeekSheet({
    required this.baseCurrency,
    required this.isArabic,
    required this.onSolve,
    required this.onApplySolution,
  });

  final String baseCurrency;
  final bool isArabic;
  final Future<StudioGoalSeekResponseDto?> Function(
    String objective,
    double targetValue,
  )
  onSolve;
  final Future<void> Function(List<StudioAiPatchOpDto> patches, String summary)
  onApplySolution;

  @override
  State<_GoalSeekSheet> createState() => _GoalSeekSheetState();
}

class _GoalSeekSheetState extends State<_GoalSeekSheet> {
  String _objective = 'LOWEST_CASH_MIN';
  late final TextEditingController _targetCtrl;
  bool _solving = false;
  bool _applying = false;
  StudioGoalSeekResponseDto? _result;

  @override
  void initState() {
    super.initState();
    _targetCtrl = TextEditingController(text: '0');
  }

  @override
  void dispose() {
    _targetCtrl.dispose();
    super.dispose();
  }

  Future<void> _solve() async {
    final parsed = double.tryParse(_targetCtrl.text.trim());
    if (parsed == null) return;
    setState(() => _solving = true);
    try {
      final res = await widget.onSolve(_objective, parsed);
      if (mounted) setState(() => _result = res);
    } finally {
      if (mounted) setState(() => _solving = false);
    }
  }

  Future<void> _apply(List<StudioAiPatchOpDto> patches, String label) async {
    setState(() => _applying = true);
    try {
      Navigator.pop(context);
      await widget.onApplySolution(patches, label);
    } finally {
      if (mounted) setState(() => _applying = false);
    }
  }

  String _fmtVal(double val) {
    if (_objective == 'MAX_DEFICIT_PROB_PCT') {
      return '${val.toStringAsFixed(1)}%';
    }
    return '${val.toStringAsFixed(0)} ${widget.baseCurrency}';
  }

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final colors = context.afabColors;
    final isPct = _objective == 'MAX_DEFICIT_PROB_PCT';
    final res = _result;

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.78,
        maxChildSize: 0.94,
        builder: (ctx, scrollCtrl) => ListView(
          controller: scrollCtrl,
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Icon(
                  Icons.track_changes_rounded,
                  size: 20,
                  color: colors.primary,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    isAr
                        ? 'محرك البحث العكسي للأهداف'
                        : 'Deterministic Goal-Seek Solver',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              isAr
                  ? 'يحسب بدقة أقل التعديلات اللازمة على الافتراضات لتحقيق هدف السيولة أو المخاطر.'
                  : 'Deterministically solves exact minimum assumption adjustments needed to meet your cash or risk target.',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: colors.textMuted),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                ChoiceChip(
                  selected: _objective == 'LOWEST_CASH_MIN',
                  label: Text(isAr ? 'أدنى سيولة >=' : 'Lowest Cash >='),
                  onSelected: (_) => setState(() {
                    _objective = 'LOWEST_CASH_MIN';
                    _targetCtrl.text = '0';
                    _result = null;
                  }),
                ),
                ChoiceChip(
                  selected: _objective == 'ENDING_CASH_MIN',
                  label: Text(isAr ? 'النقد النهائي >=' : 'Ending Cash >='),
                  onSelected: (_) => setState(() {
                    _objective = 'ENDING_CASH_MIN';
                    _targetCtrl.text = '50000';
                    _result = null;
                  }),
                ),
                ChoiceChip(
                  selected: _objective == 'MAX_DEFICIT_PROB_PCT',
                  label: Text(isAr ? 'احتمال العجز <=' : 'Deficit Risk <='),
                  onSelected: (_) => setState(() {
                    _objective = 'MAX_DEFICIT_PROB_PCT';
                    _targetCtrl.text = '15';
                    _result = null;
                  }),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _targetCtrl,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                      signed: true,
                    ),
                    decoration: InputDecoration(
                      labelText: isAr
                          ? 'العتبة المطلوبة (${isPct ? "%" : widget.baseCurrency})'
                          : 'Target Threshold (${isPct ? "%" : widget.baseCurrency})',
                      border: const OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                AfabButton(
                  label: isAr ? 'حساب الحل' : 'Solve',
                  compact: true,
                  isLoading: _solving,
                  icon: LucideIcons.play,
                  onPressed: _solve,
                ),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              children: [
                for (final preset
                    in isPct
                        ? const [
                            ('<= 5%', '5'),
                            ('<= 15%', '15'),
                            ('<= 25%', '25'),
                          ]
                        : const [
                            ('0', '0'),
                            ('+15k', '15000'),
                            ('+50k', '50000'),
                          ])
                  ActionChip(
                    visualDensity: VisualDensity.compact,
                    label: Text(
                      preset.$1,
                      style: const TextStyle(fontSize: 11),
                    ),
                    onPressed: () =>
                        setState(() => _targetCtrl.text = preset.$2),
                  ),
              ],
            ),
            if (res != null) ...[
              const SizedBox(height: 14),
              AfabCard(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        AfabStatusBadge(
                          label: res.alreadyMet
                              ? (isAr ? 'الهدف متحقق' : 'TARGET MET')
                              : (isAr ? 'يتطلب تعديلاً' : 'ACTION NEEDED'),
                          variant: res.alreadyMet
                              ? AfabBadgeVariant.success
                              : AfabBadgeVariant.warning,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${_fmtVal(res.currentMetricValue)} -> ${_fmtVal(res.targetValue)}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      isAr ? res.summaryAr : res.summaryEn,
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    if (!res.alreadyMet &&
                        res.combinedMinimumPatches.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: colors.surfaceInset,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: colors.primary.withValues(alpha: 0.45),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              isAr
                                  ? 'الخطة المتوازنة الأدنى (${_fmtVal(res.combinedAchievedMetricValue)})'
                                  : 'Balanced Minimum Plan (${_fmtVal(res.combinedAchievedMetricValue)})',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 12,
                                color: colors.primary,
                              ),
                            ),
                            const SizedBox(height: 6),
                            for (final op in res.combinedMinimumPatches)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 3),
                                child: Text(
                                  '• ${isAr ? (op.reasonAr ?? op.reasonEn ?? "") : (op.reasonEn ?? "")}',
                                  style: const TextStyle(fontSize: 11),
                                ),
                              ),
                            const SizedBox(height: 8),
                            AfabButton(
                              label: isAr
                                  ? 'تطبيق الخطة المتوازنة وتشغيل'
                                  : 'Apply Balanced Plan & Run',
                              isLoading: _applying,
                              onPressed: () => _apply(
                                res.combinedMinimumPatches,
                                'Goal-Seek combined plan',
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (res.solutions.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(
                  isAr
                      ? 'خيارات التعديل الفردي'
                      : 'Ranked Single-Lever Options',
                  style: Theme.of(
                    context,
                  ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                for (final sol in res.solutions)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AfabCard(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '#${sol.rank} ${sol.nodeLabel} · ${isAr ? sol.parameterLabelAr : sol.parameterLabelEn}',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                              AfabStatusBadge(
                                label: sol.targetMet
                                    ? (isAr ? 'يحقق الهدف' : 'Met')
                                    : (isAr ? 'حد جزئي' : 'Max Lever'),
                                variant: sol.targetMet
                                    ? AfabBadgeVariant.success
                                    : AfabBadgeVariant.warning,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            '${sol.beforeValue} -> ${sol.afterValue} · ${isAr ? "النتيجة:" : "Achieves:"} ${_fmtVal(sol.achievedMetricValue)}',
                            style: TextStyle(
                              fontSize: 12,
                              color: colors.textMuted,
                            ),
                          ),
                          const SizedBox(height: 8),
                          AfabButton(
                            label: isAr ? 'تطبيق وتشغيل' : 'Apply & Re-run',
                            compact: true,
                            isLoading: _applying,
                            onPressed: () => _apply([
                              sol.patch,
                            ], 'Goal-Seek: ${sol.nodeLabel}'),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

Future<void> showStudioQuickGuideSheet({
  required BuildContext context,
  required bool isArabic,
  required VoidCallback onLaunchTestLab,
  required VoidCallback onLaunchBadLab,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _StudioQuickGuideSheet(
      isArabic: isArabic,
      onLaunchTestLab: onLaunchTestLab,
      onLaunchBadLab: onLaunchBadLab,
    ),
  );
}

class _StudioQuickGuideSheet extends StatefulWidget {
  const _StudioQuickGuideSheet({
    required this.isArabic,
    required this.onLaunchTestLab,
    required this.onLaunchBadLab,
  });

  final bool isArabic;
  final VoidCallback onLaunchTestLab;
  final VoidCallback onLaunchBadLab;

  @override
  State<_StudioQuickGuideSheet> createState() => _StudioQuickGuideSheetState();
}

class _StudioQuickGuideSheetState extends State<_StudioQuickGuideSheet> {
  int _step = 0;

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final colors = context.afabColors;
    final steps = [
      (
        title: isAr
            ? '١. ابدأ بمختبر جاهز أو مسار فارغ'
            : '1. Launch a Pre-Wired Lab or Template',
        body: isAr
            ? 'اضغط "مختبر جاهز (14 عقدة)" لتشغيل تدفق متكامل فوراً مع صدمة صرف -8% ومونت كارلو، أو "نموذج أزمة" لتجربة إصلاح العجز بالذكاء.'
            : 'Tap "Test Lab (14n)" to run a connected live-ledger pipeline with -8% FX stress and Monte Carlo, or try "Bad Lab + AI Fix" to stress-test crisis recovery.',
        action: isAr
            ? 'خطوة 1: جرّب القوالب الجاهزة'
            : 'Next: Edit Blocks & Wires',
      ),
      (
        title: isAr
            ? '٢. اللوحة التفاعلية ووضع القائمة'
            : '2. Interactive Canvas & Accessible Outline',
        body: isAr
            ? 'بدّل بين وضع "اللوحة" البصرية للسحب والتكبير أو وضع "القائمة" لقراءة كل عقدة ومدخلاتها وتعديلها بسهولة.'
            : 'Switch between the zoomable visual Canvas and clean Outline view to inspect nodes, ports, and wire validations on any screen size.',
        action: isAr
            ? 'اضغط أي عقدة لفتح خصائصها'
            : 'Tap any node to edit parameters',
      ),
      (
        title: isAr
            ? '٣. إصلاح الربط تلقائياً مع Gemma AI'
            : '3. Auto-Wire & AI Fix Validation Gate',
        body: isAr
            ? 'إذا أضفت عقدة بدون مدخلاتها المطلوبة، اضغط "إصلاح الربط بالذكاء" ليقترح المساعد العقد والأسلاك الناقصة وتعاينها قبل الاعتماد.'
            : 'Dropped a block with missing inputs? Tap "Fix Wiring with AI" to auto-suggest missing upstream sources and wires, then Approve & Apply.',
        action: isAr
            ? 'لا يُعدَّل أي تدفق إلا بموافقتك'
            : 'Requires your approval before saving',
      ),
      (
        title: isAr
            ? '٤. محرك البحث العكسي للأهداف (Goal-Seek)'
            : '4. Deterministic Goal-Seek Solver',
        body: isAr
            ? 'حدد هدفاً مثل "أدنى سيولة >= 0" وسيحسب المحرك الحتمي أقل تعديلات مطلوبة على التوظيف أو المصروفات أو التحصيل لتحقيق الهدف.'
            : 'Set a target like Lowest Cash >= 0 or Deficit Risk <= 15% and let the deterministic binary solver find the minimum assumption shifts.',
        action: isAr
            ? 'حساب رياضي دقيق 100% على الخادم'
            : '100% deterministic server BigDecimal math',
      ),
      (
        title: isAr
            ? '٥. تشغيل 1,000 مسار مونت كارلو ومقارنة الفروع'
            : '5. Run 1,000-Path Monte Carlo & Compare Branches',
        body: isAr
            ? 'اضغط "تشغيل" لحساب الحكم النهائي ونطاق P10–P90 وشجرة الحساسية وتتبع كل عقدة، ثم قارن الفروع لاختيار القرار الأفضل.'
            : 'Tap Run to simulate 1,000 Monte Carlo paths, view the P10-P90 fan chart, sensitivity drivers, per-node traces, and compare what-if branches.',
        action: isAr ? 'جاهز للبدء!' : 'You are ready to simulate!',
      ),
    ];

    final cur = steps[_step];

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(LucideIcons.helpCircle, size: 18, color: colors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    isAr
                        ? 'دليل استوديو القرارات (${_step + 1}/${steps.length})'
                        : 'Studio Interactive Guide (${_step + 1}/${steps.length})',
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                for (int i = 0; i < steps.length; i++)
                  Expanded(
                    child: Container(
                      margin: EdgeInsets.only(
                        right: i < steps.length - 1 ? 4 : 0,
                      ),
                      height: 4,
                      decoration: BoxDecoration(
                        color: i <= _step ? colors.primary : colors.border,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            Text(
              cur.title,
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              cur.body,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(height: 1.45),
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: colors.primary.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                cur.action,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: colors.primary,
                ),
              ),
            ),
            const SizedBox(height: 14),
            if (_step == 0) ...[
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      widget.onLaunchTestLab();
                    },
                    icon: const Icon(LucideIcons.play, size: 14),
                    label: Text(
                      isAr ? 'تشغيل مختبر 14 عقدة' : 'Run 14-Node Test Lab',
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      widget.onLaunchBadLab();
                    },
                    icon: const Icon(LucideIcons.sparkles, size: 14),
                    label: Text(
                      isAr ? 'نموذج أزمة + إصلاح AI' : 'Run Bad Lab + AI Fix',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
            ],
            Row(
              children: [
                if (_step > 0)
                  Expanded(
                    child: AfabButton(
                      label: isAr ? 'السابق' : 'Back',
                      variant: AfabButtonVariant.secondary,
                      onPressed: () => setState(() => _step--),
                    ),
                  ),
                if (_step > 0) const SizedBox(width: 8),
                Expanded(
                  child: AfabButton(
                    label: _step < steps.length - 1
                        ? (isAr ? 'التالي' : 'Next')
                        : (isAr ? 'إنهاء الدليل' : 'Finish Guide'),
                    onPressed: () {
                      if (_step < steps.length - 1) {
                        setState(() => _step++);
                      } else {
                        Navigator.pop(context);
                      }
                    },
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

Future<void> showStudioPortConnectorSheet({
  required BuildContext context,
  required StudioGraphDocumentDto graph,
  required Map<String, NodeTypeDescriptorDto> descriptors,
  required StudioNodeDto anchorNode,
  NodePortSpecDto? focusPort,
  bool focusIsInput = false,
  required bool isArabic,
  required void Function(
    String srcNodeId,
    String srcPortId,
    String dstNodeId,
    String dstPortId,
  )
  onConnectPorts,
  required ValueChanged<String> onDeleteEdge,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _StudioPortConnectorSheet(
      graph: graph,
      descriptors: descriptors,
      anchorNode: anchorNode,
      focusPort: focusPort,
      focusIsInput: focusIsInput,
      isArabic: isArabic,
      onConnectPorts: onConnectPorts,
      onDeleteEdge: onDeleteEdge,
    ),
  );
}

class _StudioPortConnectorSheet extends StatefulWidget {
  const _StudioPortConnectorSheet({
    required this.graph,
    required this.descriptors,
    required this.anchorNode,
    this.focusPort,
    this.focusIsInput = false,
    required this.isArabic,
    required this.onConnectPorts,
    required this.onDeleteEdge,
  });

  final StudioGraphDocumentDto graph;
  final Map<String, NodeTypeDescriptorDto> descriptors;
  final StudioNodeDto anchorNode;
  final NodePortSpecDto? focusPort;
  final bool focusIsInput;
  final bool isArabic;
  final void Function(
    String srcNodeId,
    String srcPortId,
    String dstNodeId,
    String dstPortId,
  )
  onConnectPorts;
  final ValueChanged<String> onDeleteEdge;

  @override
  State<_StudioPortConnectorSheet> createState() =>
      _StudioPortConnectorSheetState();
}

class _StudioPortConnectorSheetState extends State<_StudioPortConnectorSheet> {
  late bool _wireInputsMode;

  @override
  void initState() {
    super.initState();
    if (widget.focusPort != null) {
      _wireInputsMode = widget.focusIsInput;
    } else {
      final desc = widget.descriptors[widget.anchorNode.type];
      final hasMissingReqInput = (desc?.inputs ?? const <NodePortSpecDto>[])
          .any(
            (inp) =>
                inp.required &&
                !widget.graph.edges.any(
                  (e) =>
                      e.targetNodeId == widget.anchorNode.id &&
                      e.targetPortId == inp.id,
                ),
          );
      _wireInputsMode =
          hasMissingReqInput ||
          ((desc?.outputs ?? const <NodePortSpecDto>[]).isEmpty);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAr = widget.isArabic;
    final colors = context.afabColors;
    final anchor = widget.anchorNode;
    final desc = widget.descriptors[anchor.type];
    final nodeMap = {for (final n in widget.graph.nodes) n.id: n};

    final existingIncoming = widget.graph.edges
        .where(
          (e) =>
              e.targetNodeId == anchor.id &&
              (widget.focusPort == null ||
                  !widget.focusIsInput ||
                  e.targetPortId == widget.focusPort!.id),
        )
        .toList();

    final existingOutgoing = widget.graph.edges
        .where(
          (e) =>
              e.sourceNodeId == anchor.id &&
              (widget.focusPort == null ||
                  widget.focusIsInput ||
                  e.sourcePortId == widget.focusPort!.id),
        )
        .toList();

    final inputCandidates =
        <
          ({
            StudioNodeDto srcNode,
            NodePortSpecDto srcPort,
            NodePortSpecDto dstPort,
            StudioEdgeDto? replacingEdge,
          })
        >[];

    final inputPortsToMatch = widget.focusPort != null && widget.focusIsInput
        ? [widget.focusPort!]
        : (desc?.inputs ?? const <NodePortSpecDto>[]);

    for (final dp in inputPortsToMatch) {
      final currentEdge = widget.graph.edges
          .where((e) => e.targetNodeId == anchor.id && e.targetPortId == dp.id)
          .firstOrNull;
      for (final cand in widget.graph.nodes) {
        if (cand.id == anchor.id) continue;
        if (wouldStudioEdgeCreateCycle(
          widget.graph.edges,
          cand.id,
          anchor.id,
        )) {
          continue;
        }
        final cDesc = widget.descriptors[cand.type];
        if (cDesc == null) continue;
        for (final sp in cDesc.outputs) {
          if (!areStudioPortsCompatible(
            sp.portType,
            dp.portType,
            dp.acceptedTypes,
          )) {
            continue;
          }
          final dupExact = widget.graph.edges.any(
            (e) =>
                e.sourceNodeId == cand.id &&
                e.sourcePortId == sp.id &&
                e.targetNodeId == anchor.id &&
                e.targetPortId == dp.id,
          );
          if (dupExact) continue;
          inputCandidates.add((
            srcNode: cand,
            srcPort: sp,
            dstPort: dp,
            replacingEdge: !dp.allowMultiple ? currentEdge : null,
          ));
        }
      }
    }

    final outputCandidates =
        <
          ({
            NodePortSpecDto srcPort,
            StudioNodeDto dstNode,
            NodePortSpecDto dstPort,
          })
        >[];

    final outputPortsToMatch = widget.focusPort != null && !widget.focusIsInput
        ? [widget.focusPort!]
        : (desc?.outputs ?? const <NodePortSpecDto>[]);

    for (final sp in outputPortsToMatch) {
      for (final cand in widget.graph.nodes) {
        if (cand.id == anchor.id) continue;
        if (wouldStudioEdgeCreateCycle(
          widget.graph.edges,
          anchor.id,
          cand.id,
        )) {
          continue;
        }
        final cDesc = widget.descriptors[cand.type];
        if (cDesc == null) continue;
        for (final dp in cDesc.inputs) {
          if (!areStudioPortsCompatible(
            sp.portType,
            dp.portType,
            dp.acceptedTypes,
          )) {
            continue;
          }
          final alreadyConnected = widget.graph.edges.any(
            (e) => e.targetNodeId == cand.id && e.targetPortId == dp.id,
          );
          if (!dp.allowMultiple && alreadyConnected) continue;
          outputCandidates.add((srcPort: sp, dstNode: cand, dstPort: dp));
        }
      }
    }

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.72,
        maxChildSize: 0.92,
        builder: (ctx, scrollCtrl) => ListView(
          controller: scrollCtrl,
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Icon(LucideIcons.link2, size: 18, color: colors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    widget.focusPort != null
                        ? '${anchor.label} · ${isAr ? widget.focusPort!.labelAr : widget.focusPort!.labelEn}'
                        : (isAr
                              ? 'توصيل منافذ «${anchor.label}»'
                              : 'Connect Ports · ${anchor.label}'),
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            if (widget.focusPort == null) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                children: [
                  ChoiceChip(
                    selected: _wireInputsMode,
                    label: Text(isAr ? 'استقبال مدخلات <-' : 'Wire Inputs <-'),
                    onSelected: (_) => setState(() => _wireInputsMode = true),
                  ),
                  ChoiceChip(
                    selected: !_wireInputsMode,
                    label: Text(
                      isAr ? 'إرسال مخرجات ->' : 'Connect Outputs ->',
                    ),
                    onSelected: (_) => setState(() => _wireInputsMode = false),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 12),
            if (_wireInputsMode) ...[
              if (existingIncoming.isNotEmpty) ...[
                Text(
                  isAr
                      ? 'الروابط الحالية (اضغط لفك الرابط)'
                      : 'Connected Inputs',
                  style: Theme.of(
                    context,
                  ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                for (final edge in existingIncoming)
                  Card(
                    child: ListTile(
                      dense: true,
                      leading: Icon(
                        LucideIcons.gitCommitHorizontal,
                        color: colors.success,
                      ),
                      title: Text(
                        '${nodeMap[edge.sourceNodeId]?.label ?? edge.sourceNodeId}.${edge.sourcePortId}',
                      ),
                      subtitle: Text('-> ${edge.targetPortId}'),
                      trailing: IconButton(
                        tooltip: isAr ? 'فك الرابط' : 'Disconnect',
                        icon: Icon(
                          LucideIcons.trash2,
                          size: 17,
                          color: colors.danger,
                        ),
                        onPressed: () {
                          Navigator.pop(context);
                          widget.onDeleteEdge(edge.id);
                        },
                      ),
                    ),
                  ),
                const SizedBox(height: 10),
              ],
              Text(
                isAr ? 'مصادر متوافقة للربط' : 'Available Upstream Sources',
                style: Theme.of(
                  context,
                ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 6),
              if (inputCandidates.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  child: Text(
                    isAr
                        ? 'لا توجد عقد مصدر متوافقة حالياً في هذا المسار.'
                        : 'No compatible upstream outputs available in this graph.',
                    style: TextStyle(color: colors.textMuted),
                  ),
                )
              else
                for (final c in inputCandidates)
                  ListTile(
                    leading: Icon(
                      LucideIcons.circleCheck,
                      color: studioPortColor(c.srcPort.portType),
                      size: 18,
                    ),
                    title: Text(c.srcNode.label),
                    subtitle: Text(
                      '${isAr ? c.srcPort.labelAr : c.srcPort.labelEn} -> ${isAr ? c.dstPort.labelAr : c.dstPort.labelEn} (${c.dstPort.portType})'
                      '${c.replacingEdge != null ? (isAr ? " · يستبدل الحالي" : " · replaces existing") : ""}',
                    ),
                    onTap: () {
                      Navigator.pop(context);
                      if (c.replacingEdge != null) {
                        widget.onDeleteEdge(c.replacingEdge!.id);
                      }
                      widget.onConnectPorts(
                        c.srcNode.id,
                        c.srcPort.id,
                        anchor.id,
                        c.dstPort.id,
                      );
                    },
                  ),
            ] else ...[
              if (existingOutgoing.isNotEmpty) ...[
                Text(
                  isAr ? 'المخرجات المتصلة حالياً' : 'Connected Outputs',
                  style: Theme.of(
                    context,
                  ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                for (final edge in existingOutgoing)
                  Card(
                    child: ListTile(
                      dense: true,
                      leading: Icon(
                        LucideIcons.gitCommitHorizontal,
                        color: colors.primary,
                      ),
                      title: Text(
                        '-> ${nodeMap[edge.targetNodeId]?.label ?? edge.targetNodeId}.${edge.targetPortId}',
                      ),
                      subtitle: Text(edge.sourcePortId),
                      trailing: IconButton(
                        tooltip: isAr ? 'فك الرابط' : 'Disconnect',
                        icon: Icon(
                          LucideIcons.trash2,
                          size: 17,
                          color: colors.danger,
                        ),
                        onPressed: () {
                          Navigator.pop(context);
                          widget.onDeleteEdge(edge.id);
                        },
                      ),
                    ),
                  ),
                const SizedBox(height: 10),
              ],
              Text(
                isAr
                    ? 'أهداف متوافقة للتوصيل'
                    : 'Compatible Downstream Targets',
                style: Theme.of(
                  context,
                ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 6),
              if (outputCandidates.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  child: Text(
                    isAr
                        ? 'لا توجد منافذ مستقبِلة متوافقة متاحة حالياً.'
                        : 'No compatible unconnected downstream input ports available.',
                    style: TextStyle(color: colors.textMuted),
                  ),
                )
              else
                for (final c in outputCandidates)
                  ListTile(
                    leading: Icon(
                      LucideIcons.gitBranch,
                      color: studioPortColor(c.dstPort.portType),
                      size: 18,
                    ),
                    title: Text(c.dstNode.label),
                    subtitle: Text(
                      '${isAr ? c.srcPort.labelAr : c.srcPort.labelEn} -> ${isAr ? c.dstPort.labelAr : c.dstPort.labelEn} (${c.dstPort.portType})',
                    ),
                    onTap: () {
                      Navigator.pop(context);
                      widget.onConnectPorts(
                        anchor.id,
                        c.srcPort.id,
                        c.dstNode.id,
                        c.dstPort.id,
                      );
                    },
                  ),
            ],
          ],
        ),
      ),
    );
  }
}
