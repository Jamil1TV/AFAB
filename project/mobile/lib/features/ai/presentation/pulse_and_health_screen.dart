import 'package:afab_mobile/core/error/app_failure.dart';
import 'package:afab_mobile/core/l10n/l10n_extension.dart';
import 'package:afab_mobile/core/money/money_formatter.dart';
import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/domain/ai_providers.dart';
import 'package:afab_mobile/features/ai/domain/message_direction_resolver.dart';
import 'package:afab_mobile/features/business/domain/business_providers.dart';
import 'package:afab_mobile/shared/widgets/afab_bottom_sheet.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_empty_state.dart';
import 'package:afab_mobile/shared/widgets/afab_segmented_bar.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:afab_mobile/shared/widgets/money_text.dart';
import 'package:decimal/decimal.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shimmer/shimmer.dart';

class PulseAndHealthScreen extends ConsumerStatefulWidget {
  const PulseAndHealthScreen({super.key, this.initialTab = 0});

  final int initialTab;

  @override
  ConsumerState<PulseAndHealthScreen> createState() =>
      _PulseAndHealthScreenState();
}

class _PulseAndHealthScreenState extends ConsumerState<PulseAndHealthScreen> {
  late int _tabIndex;
  bool _refreshing = false;
  final Map<String, bool> _expandedInsights = {};
  String? _busyInsightId;

  @override
  void initState() {
    super.initState();
    _tabIndex = widget.initialTab.clamp(0, 1);
  }

  Future<void> _refreshAll() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    try {
      final filter = ref.read(aiInsightsFilterProvider);
      await ref.read(aiInsightsProvider(filter).notifier).refreshScan();
      ref.invalidate(aiHealthGuardianProvider);
    } on AppFailure catch (e) {
      if (mounted) AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  void _openCopilotWithPrompt(String prompt, Map<String, String> ctx) {
    ref.read(copilotLauncherProvider.notifier).openCopilot(
          prompt: prompt,
          autoSend: true,
          screenContext: ctx,
        );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final isReadOnly = ref.watch(activeBusinessProvider)?.isReadOnly ?? false;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.pulseHubTitle),
        actions: [
          IconButton(
            tooltip: l10n.pulseRefreshScan,
            onPressed: _refreshing ? null : _refreshAll,
            icon: _refreshing
                ? SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: colors.primary,
                    ),
                  )
                : const Icon(LucideIcons.refreshCw, size: 19),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: AfabSegmentedBar<int>(
                items: [
                  AfabSegmentItem(value: 0, label: l10n.pulseTabFeed),
                  AfabSegmentItem(value: 1, label: l10n.pulseTabHealth),
                ],
                selectedValue: _tabIndex,
                onSelected: (v) => setState(() => _tabIndex = v),
              ),
            ),
          ),
          Expanded(
            child: _tabIndex == 0
                ? _buildPulseTab(context, isReadOnly)
                : _buildHealthTab(context),
          ),
        ],
      ),
    );
  }

  Widget _buildPulseTab(BuildContext context, bool isReadOnly) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final filter = ref.watch(aiInsightsFilterProvider);
    final insightsAsync = ref.watch(aiInsightsProvider(filter));
    final briefingAsync = ref.watch(aiWeeklyBriefingProvider);

    return RefreshIndicator(
      onRefresh: _refreshAll,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 6, 16, 32),
        children: [
          briefingAsync.when(
            loading: () => _shimmerBox(colors, height: 150),
            error: (_, _) => const SizedBox.shrink(),
            data: (briefing) => _WeeklyBriefingCard(
              briefing: briefing,
              onNarrate: () => _openCopilotWithPrompt(
                'Narrate my weekly executive briefing (${briefing.periodFrom} to ${briefing.periodTo}) clearly in my active language using verified figures.',
                const {'source': 'WeeklyBriefing'},
              ),
              onAskHighlight: (h) => _openCopilotWithPrompt(
                h.copilotPrompt,
                {'source': 'WeeklyHighlight', 'kind': h.kind},
              ),
            ),
          ),
          const SizedBox(height: 14),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: AfabSegmentedBar<String>(
              items: [
                AfabSegmentItem(value: 'ACTIVE', label: l10n.pulseFilterActive),
                AfabSegmentItem(
                  value: 'ACKNOWLEDGED',
                  label: l10n.pulseFilterAcknowledged,
                ),
                AfabSegmentItem(value: 'SNOOZED', label: l10n.pulseFilterSnoozed),
                AfabSegmentItem(
                  value: 'DISMISSED',
                  label: l10n.pulseFilterDismissed,
                ),
                AfabSegmentItem(
                  value: 'RESOLVED',
                  label: l10n.pulseFilterResolved,
                ),
              ],
              selectedValue: filter,
              onSelected: (s) =>
                  ref.read(aiInsightsFilterProvider.notifier).setStatus(s),
            ),
          ),
          const SizedBox(height: 12),
          insightsAsync.when(
            loading: () => Column(
              children: [
                _shimmerBox(colors, height: 110),
                const SizedBox(height: 10),
                _shimmerBox(colors, height: 110),
              ],
            ),
            error: (err, _) => AfabErrorState(
              title: l10n.errorGenericTitle,
              message: err.toString(),
              retryLabel: l10n.commonRetry,
              onRetry: () => ref.invalidate(aiInsightsProvider(filter)),
            ),
            data: (items) {
              if (items.isEmpty) {
                return AfabEmptyState(
                  icon: LucideIcons.activity,
                  title: l10n.pulseEmptyFeed,
                  description: l10n.pulseHubTitle,
                );
              }
              return Column(
                children: [
                  for (final ins in items) ...[
                    _InsightCard(
                      insight: ins,
                      isReadOnly: isReadOnly,
                      busy: _busyInsightId == ins.id,
                      expanded: _expandedInsights[ins.id] ?? false,
                      onToggleExpanded: () => setState(
                        () => _expandedInsights[ins.id] =
                            !(_expandedInsights[ins.id] ?? false),
                      ),
                      onInvestigate: ins.copilotPrompt == null
                          ? null
                          : () => _openCopilotWithPrompt(
                                ins.copilotPrompt!,
                                {'source': 'PulseInsight', 'insightId': ins.id},
                              ),
                      onUseful: () => _handleUseful(filter, ins),
                      onSnooze: () => _handleSnooze(filter, ins),
                      onDismissWithFeedback: () =>
                          _openDismissSheet(filter, ins),
                      onRestore: () => _handleRestore(filter, ins),
                      onOpenEvidenceRoute: (href) =>
                          context.go(mapWebHrefToMobileRoute(href)),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildHealthTab(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final healthAsync = ref.watch(aiHealthGuardianProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(aiHealthGuardianProvider);
        await ref.read(aiHealthGuardianProvider.future).catchError(
              (_) => const AiHealthGuardianDto(
                currency: 'USD',
                overallStatus: 'INSUFFICIENT_DATA',
                disclaimer: '',
              ),
            );
      },
      child: healthAsync.when(
        loading: () => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _shimmerBox(colors, height: 110),
            const SizedBox(height: 12),
            _shimmerBox(colors, height: 140),
            const SizedBox(height: 12),
            _shimmerBox(colors, height: 140),
          ],
        ),
        error: (err, _) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            AfabErrorState(
              title: l10n.errorGenericTitle,
              message: err.toString(),
              retryLabel: l10n.commonRetry,
              onRetry: () => ref.invalidate(aiHealthGuardianProvider),
            ),
          ],
        ),
        data: (report) => ListView(
          padding: const EdgeInsets.fromLTRB(16, 6, 16, 32),
          children: [
            AfabCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      Text(
                        l10n.healthOverallStatus,
                        style: Theme.of(context).textTheme.labelMedium,
                      ),
                      AfabStatusBadge(
                        label: _localizedHealthStatus(context, report.overallStatus),
                        variant: _healthBadgeVariant(report.overallStatus),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      Text(
                        l10n.healthDimensionsCovered(
                          report.coveredDimensionsCount,
                          report.totalDimensionsCount,
                        ),
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      Directionality(
                        textDirection: TextDirection.ltr,
                        child: Text(
                          '${report.analysisVersion} · ${report.currency}',
                          style: Theme.of(context)
                              .textTheme
                              .labelSmall
                              ?.copyWith(color: colors.textMuted),
                        ),
                      ),
                    ],
                  ),
                  if (report.disclaimer.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    AfabInsetPanel(
                      borderColor: colors.warning.withValues(alpha: 0.35),
                      child: Text(
                        report.disclaimer,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 12),
            for (final dim in report.dimensions) ...[
              _HealthDimensionCard(
                dimension: dim,
                title: _localizedDimTitle(context, dim.key),
                statusLabel: _localizedHealthStatus(context, dim.status),
                badgeVariant: _healthBadgeVariant(dim.status),
                coverageLabel: _localizedCoverage(context, dim.dataCoverage),
                onAskCopilot: () => _openCopilotWithPrompt(
                  dim.copilotPrompt,
                  {'source': 'HealthGuardian', 'dimension': dim.key},
                ),
              ),
              const SizedBox(height: 10),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _handleUseful(String filter, AiInsightDto ins) async {
    setState(() => _busyInsightId = ins.id);
    try {
      await ref.read(aiInsightsProvider(filter).notifier).submitFeedback(
            insightId: ins.id,
            feedbackType: 'USEFUL',
          );
      if (mounted) AfabToast.showSuccess(context, context.l10n.pulseFeedbackSaved);
    } on AppFailure catch (e) {
      if (mounted) AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _busyInsightId = null);
    }
  }

  Future<void> _handleSnooze(String filter, AiInsightDto ins) async {
    setState(() => _busyInsightId = ins.id);
    try {
      await ref.read(aiInsightsProvider(filter).notifier).updateStatus(
            insightId: ins.id,
            status: 'SNOOZED',
            snoozeDays: 7,
          );
      if (mounted) AfabToast.showSuccess(context, context.l10n.pulseFeedbackSaved);
    } on AppFailure catch (e) {
      if (mounted) AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _busyInsightId = null);
    }
  }

  Future<void> _handleRestore(String filter, AiInsightDto ins) async {
    setState(() => _busyInsightId = ins.id);
    try {
      await ref.read(aiInsightsProvider(filter).notifier).updateStatus(
            insightId: ins.id,
            status: 'ACTIVE',
          );
    } on AppFailure catch (e) {
      if (mounted) AfabToast.showError(context, e.message);
    } finally {
      if (mounted) setState(() => _busyInsightId = null);
    }
  }

  Future<void> _openDismissSheet(String filter, AiInsightDto ins) async {
    final l10n = context.l10n;
    var reason = 'NOT_RELEVANT';
    var saveMemory = false;
    final noteCtrl = TextEditingController();

    await showAfabBottomSheet<void>(
      context: context,
      title: l10n.pulseFeedbackTitle,
      builder: (sheetCtx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                for (final pair in [
                  ('NOT_RELEVANT', l10n.pulseFeedbackNotRelevant),
                  ('WRONG_CATEGORY', l10n.pulseFeedbackWrongCategory),
                  ('ALREADY_KNOWN', l10n.pulseFeedbackAlreadyKnown),
                ])
                  ChoiceChip(
                    label: Text(pair.$2),
                    selected: reason == pair.$1,
                    onSelected: (_) => setSheetState(() => reason = pair.$1),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            TextField(
              controller: noteCtrl,
              maxLength: 400,
              decoration: InputDecoration(hintText: l10n.pulseFeedbackNoteHint),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(l10n.pulseFeedbackSaveMemory),
              value: saveMemory,
              onChanged: (v) => setSheetState(() => saveMemory = v),
            ),
            const SizedBox(height: 8),
            AfabButton(
              label: l10n.pulseFeedbackSubmit,
              expand: true,
              onPressed: () async {
                Navigator.of(sheetCtx).pop();
                setState(() => _busyInsightId = ins.id);
                try {
                  await ref
                      .read(aiInsightsProvider(filter).notifier)
                      .submitFeedback(
                        insightId: ins.id,
                        feedbackType: reason,
                        note: noteCtrl.text.trim().isEmpty
                            ? null
                            : noteCtrl.text.trim(),
                        dismiss: true,
                        saveToMemory: saveMemory,
                      );
                  if (mounted) {
                    AfabToast.showSuccess(context, l10n.pulseFeedbackSaved);
                  }
                } on AppFailure catch (e) {
                  if (mounted) AfabToast.showError(context, e.message);
                } finally {
                  if (mounted) setState(() => _busyInsightId = null);
                }
              },
            ),
          ],
        ),
      ),
    );
    noteCtrl.dispose();
  }

  Widget _shimmerBox(AfabColors colors, {required double height}) {
    return Shimmer.fromColors(
      baseColor: colors.border,
      highlightColor: colors.surface,
      child: AfabCard(
        child: SizedBox(height: height, width: double.infinity),
      ),
    );
  }

  String _localizedHealthStatus(BuildContext context, String status) {
    final l10n = context.l10n;
    return switch (status.toUpperCase()) {
      'STABLE' => l10n.healthStatusStable,
      'WATCH' => l10n.healthStatusWatch,
      'NEEDS_ATTENTION' => l10n.healthStatusNeedsAttention,
      'INSUFFICIENT_DATA' => l10n.healthStatusInsufficient,
      _ => l10n.healthStatusNoData,
    };
  }

  AfabBadgeVariant _healthBadgeVariant(String status) {
    return switch (status.toUpperCase()) {
      'STABLE' => AfabBadgeVariant.success,
      'WATCH' => AfabBadgeVariant.warning,
      'NEEDS_ATTENTION' => AfabBadgeVariant.danger,
      _ => AfabBadgeVariant.neutral,
    };
  }

  String _localizedCoverage(BuildContext context, String cov) {
    final l10n = context.l10n;
    return switch (cov.toUpperCase()) {
      'FULL' => l10n.healthCoverageFull,
      'PARTIAL' => l10n.healthCoveragePartial,
      _ => l10n.healthCoverageNoData,
    };
  }

  String _localizedDimTitle(BuildContext context, String key) {
    final l10n = context.l10n;
    return switch (key) {
      'REVENUE_STABILITY' => l10n.healthDimRevenueStability,
      'EXPENSE_CONTROL' => l10n.healthDimExpenseControl,
      'TRANSACTION_QUALITY' => l10n.healthDimTransactionQuality,
      'PROFITABILITY' => l10n.healthDimProfitability,
      'LIQUIDITY_COVERAGE' => l10n.healthDimLiquidityCoverage,
      'CURRENCY_EXPOSURE' => l10n.healthDimCurrencyExposure,
      _ => key,
    };
  }
}

class _WeeklyBriefingCard extends StatelessWidget {
  const _WeeklyBriefingCard({
    required this.briefing,
    required this.onNarrate,
    required this.onAskHighlight,
  });

  final AiWeeklyBriefingDto briefing;
  final VoidCallback onNarrate;
  final ValueChanged<AiBriefingHighlightDto> onAskHighlight;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    return AfabCard(
      borderColor: colors.primary.withValues(alpha: 0.3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 8,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(LucideIcons.calendarDays, size: 16, color: colors.primary),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          l10n.pulseWeeklyTitle,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(
                      '${briefing.periodFrom} → ${briefing.periodTo}',
                      style: Theme.of(context)
                          .textTheme
                          .labelSmall
                          ?.copyWith(color: colors.textMuted),
                    ),
                  ),
                ],
              ),
              AfabButton(
                label: l10n.pulseWeeklyNarrate,
                icon: LucideIcons.sparkles,
                compact: true,
                onPressed: onNarrate,
              ),
            ],
          ),
          const SizedBox(height: 12),
          LayoutBuilder(
            builder: (context, constraints) {
              final cols = constraints.maxWidth >= 520 ? 4 : 2;
              const gap = 8.0;
              final tileW = (constraints.maxWidth - gap * (cols - 1)) / cols;
              return Wrap(
                spacing: gap,
                runSpacing: gap,
                children: [
                  _BriefingMetricTile(
                    width: tileW,
                    label: l10n.pulseWeeklyRevenue,
                    amount: briefing.weekRevenue,
                    currency: briefing.currency,
                    deltaPct: briefing.revenueDeltaPct,
                  ),
                  _BriefingMetricTile(
                    width: tileW,
                    label: l10n.pulseWeeklyExpenses,
                    amount: briefing.weekExpenses,
                    currency: briefing.currency,
                    deltaPct: briefing.expenseDeltaPct,
                  ),
                  _BriefingMetricTile(
                    width: tileW,
                    label: l10n.pulseWeeklyNet,
                    amount: briefing.weekNet,
                    currency: briefing.currency,
                  ),
                  _BriefingMetricTile(
                    width: tileW,
                    label: l10n.pulseWeeklyOverdue,
                    amount: briefing.overdueTotal,
                    currency: briefing.currency,
                    subtitle: '${briefing.overdueCount}',
                  ),
                ],
              );
            },
          ),
          if (briefing.highlights.isNotEmpty) ...[
            const SizedBox(height: 12),
            for (final h in briefing.highlights.take(3)) ...[
              AfabInsetPanel(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      h.headline,
                      style: Theme.of(context).textTheme.labelMedium,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      h.detail,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: TextButton(
                        onPressed: () => onAskHighlight(h),
                        child: Text(l10n.pulseInvestigate),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 6),
            ],
          ],
        ],
      ),
    );
  }
}

class _BriefingMetricTile extends StatelessWidget {
  const _BriefingMetricTile({
    required this.width,
    required this.label,
    required this.amount,
    required this.currency,
    this.deltaPct,
    this.subtitle,
  });

  final double width;
  final String label;
  final Decimal amount;
  final String currency;
  final double? deltaPct;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      child: AfabInsetPanel(
        padding: const EdgeInsets.all(10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelSmall,
            ),
            const SizedBox(height: 4),
            MoneyText(
              amount: amount,
              currency: currency,
              style: Theme.of(context)
                  .textTheme
                  .titleSmall
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            if (deltaPct != null)
              Directionality(
                textDirection: TextDirection.ltr,
                child: Text(
                  '${deltaPct! >= 0 ? '+' : ''}${deltaPct!.toStringAsFixed(1)}%',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: deltaPct! >= 0
                            ? context.afabColors.success
                            : context.afabColors.danger,
                        fontWeight: FontWeight.w700,
                      ),
                ),
              )
            else if (subtitle != null)
              Directionality(
                textDirection: TextDirection.ltr,
                child: Text(
                  subtitle!,
                  style: Theme.of(context).textTheme.labelSmall,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _InsightCard extends StatelessWidget {
  const _InsightCard({
    required this.insight,
    required this.isReadOnly,
    required this.busy,
    required this.expanded,
    required this.onToggleExpanded,
    this.onInvestigate,
    required this.onUseful,
    required this.onSnooze,
    required this.onDismissWithFeedback,
    required this.onRestore,
    required this.onOpenEvidenceRoute,
  });

  final AiInsightDto insight;
  final bool isReadOnly;
  final bool busy;
  final bool expanded;
  final VoidCallback onToggleExpanded;
  final VoidCallback? onInvestigate;
  final VoidCallback onUseful;
  final VoidCallback onSnooze;
  final VoidCallback onDismissWithFeedback;
  final VoidCallback onRestore;
  final ValueChanged<String> onOpenEvidenceRoute;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final suppressed =
        insight.status == 'DISMISSED' || insight.status == 'SNOOZED';

    return AfabCard(
      borderColor: insight.severity.toUpperCase() == 'HIGH'
          ? colors.danger.withValues(alpha: 0.35)
          : colors.border,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              AfabStatusBadge(
                label: insight.severity.toUpperCase(),
                variant: switch (insight.severity.toUpperCase()) {
                  'HIGH' => AfabBadgeVariant.danger,
                  'MEDIUM' => AfabBadgeVariant.warning,
                  _ => AfabBadgeVariant.info,
                },
              ),
              AfabStatusBadge(
                label: l10n.pulseEvidenceStrength(insight.evidenceStrength),
                variant: AfabBadgeVariant.neutral,
              ),
              if (insight.periodIncomplete)
                AfabStatusBadge(
                  label: l10n.pulseIncompletePeriod,
                  variant: AfabBadgeVariant.warning,
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            insight.title,
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 4),
          Text(
            insight.summary,
            style: Theme.of(context).textTheme.bodySmall,
          ),
          if (insight.recommendedNextStep != null &&
              insight.recommendedNextStep!.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              insight.recommendedNextStep!,
              style: Theme.of(context)
                  .textTheme
                  .labelSmall
                  ?.copyWith(color: colors.primary),
            ),
          ],
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              TextButton.icon(
                onPressed: onToggleExpanded,
                icon: Icon(
                  expanded ? LucideIcons.chevronUp : LucideIcons.chevronDown,
                  size: 14,
                ),
                label: Text(
                  expanded
                      ? l10n.pulseHideEvidence
                      : l10n.pulseShowEvidence(insight.evidence.length),
                ),
              ),
              if (onInvestigate != null)
                TextButton.icon(
                  onPressed: onInvestigate,
                  icon: const Icon(LucideIcons.sparkles, size: 14),
                  label: Text(l10n.pulseInvestigate),
                ),
              if (!isReadOnly) ...[
                if (suppressed)
                  TextButton.icon(
                    onPressed: busy ? null : onRestore,
                    icon: const Icon(LucideIcons.rotateCcw, size: 14),
                    label: Text(l10n.pulseRestore),
                  )
                else ...[
                  TextButton.icon(
                    onPressed: busy ? null : onUseful,
                    icon: const Icon(LucideIcons.thumbsUp, size: 14),
                    label: Text(l10n.pulseMarkUseful),
                  ),
                  TextButton.icon(
                    onPressed: busy ? null : onSnooze,
                    icon: const Icon(LucideIcons.clock, size: 14),
                    label: Text(l10n.pulseSnooze7d),
                  ),
                  TextButton.icon(
                    onPressed: busy ? null : onDismissWithFeedback,
                    icon: const Icon(LucideIcons.thumbsDown, size: 14),
                    label: Text(l10n.pulseDismiss),
                  ),
                ],
              ],
            ],
          ),
          if (expanded) ...[
            const SizedBox(height: 8),
            AfabInsetPanel(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(
                      insight.calculationMethod,
                      style: Theme.of(context)
                          .textTheme
                          .labelSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (insight.evidence.isNotEmpty) const SizedBox(height: 8),
                  for (final ev in insight.evidence)
                    InkWell(
                      onTap: ev.href != null
                          ? () => onOpenEvidenceRoute(ev.href!)
                          : null,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${ev.title}${ev.subtitle != null ? ' · ${ev.subtitle}' : ''}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ),
                            if (ev.amount != null) ...[
                              const SizedBox(width: 8),
                              Directionality(
                                textDirection: TextDirection.ltr,
                                child: Text(
                                  MoneyFormatter.formatDecimal(
                                    ev.amount!,
                                    currency: ev.currency ??
                                        insight.currency ??
                                        'USD',
                                  ),
                                  style: Theme.of(context)
                                      .textTheme
                                      .labelSmall
                                      ?.copyWith(fontWeight: FontWeight.w700),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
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

class _HealthDimensionCard extends StatelessWidget {
  const _HealthDimensionCard({
    required this.dimension,
    required this.title,
    required this.statusLabel,
    required this.badgeVariant,
    required this.coverageLabel,
    required this.onAskCopilot,
  });

  final AiHealthDimensionDto dimension;
  final String title;
  final String statusLabel;
  final AfabBadgeVariant badgeVariant;
  final String coverageLabel;
  final VoidCallback onAskCopilot;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    return AfabCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              Text(title, style: Theme.of(context).textTheme.titleSmall),
              AfabStatusBadge(label: statusLabel, variant: badgeVariant),
            ],
          ),
          const SizedBox(height: 6),
          Directionality(
            textDirection: TextDirection.ltr,
            child: Text(
              dimension.headlineValue,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: colors.primary,
                    fontWeight: FontWeight.w800,
                  ),
            ),
          ),
          const SizedBox(height: 6),
          Text(dimension.summary, style: Theme.of(context).textTheme.bodySmall),
          if (dimension.status == 'NO_DATA') ...[
            const SizedBox(height: 4),
            Text(
              l10n.healthNoDataDistinct,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: colors.textMuted,
                    fontStyle: FontStyle.italic,
                  ),
            ),
          ],
          const SizedBox(height: 10),
          AfabInsetPanel(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  coverageLabel,
                  style: Theme.of(context).textTheme.labelSmall,
                ),
                const SizedBox(height: 4),
                Text(
                  '${l10n.healthFormulaLabel}: ${dimension.formulaDescription}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                if (dimension.caveat != null && dimension.caveat!.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    '${l10n.healthCaveatLabel}: ${dimension.caveat!}',
                    style: Theme.of(context)
                        .textTheme
                        .bodySmall
                        ?.copyWith(color: colors.warning),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 6),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton.icon(
              onPressed: onAskCopilot,
              icon: const Icon(LucideIcons.sparkles, size: 14),
              label: Text(l10n.healthAskCopilot),
            ),
          ),
        ],
      ),
    );
  }
}
