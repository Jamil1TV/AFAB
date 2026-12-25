import 'package:afab_mobile/core/l10n/l10n_extension.dart';
import 'package:afab_mobile/core/navigation/copilot_prompt_request.dart';
import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/features/currencies/data/currencies_repository.dart';
import 'package:afab_mobile/features/currencies/data/currency_dtos.dart';
import 'package:afab_mobile/features/currencies/domain/currencies_providers.dart';
import 'package:afab_mobile/shared/widgets/afab_bottom_sheet.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_loader.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:decimal/decimal.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

class CurrencyIntelligenceTab extends ConsumerStatefulWidget {
  const CurrencyIntelligenceTab({super.key});

  @override
  ConsumerState<CurrencyIntelligenceTab> createState() =>
      _CurrencyIntelligenceTabState();
}

class _CurrencyIntelligenceTabState
    extends ConsumerState<CurrencyIntelligenceTab> {
  double _selectedShockPct = -5.0;
  final Map<String, double> _customShocks = {};
  FxStressTestResponseDto? _stressRes;
  bool _runningStress = false;
  CurrencyIntelligenceDto? _overrideIntel;
  bool _refreshingAi = false;
  String? _explainingTxId;

  Future<void> _refreshAi(String lang) async {
    setState(() => _refreshingAi = true);
    try {
      final res = await ref
          .read(currenciesRepositoryProvider)
          .getIntelligence(lang: lang, refreshAi: true);
      if (mounted) setState(() => _overrideIntel = res);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _refreshingAi = false);
    }
  }

  Future<void> _runStress(CurrencyIntelligenceDto intel, String lang) async {
    setState(() => _runningStress = true);
    try {
      final map = <String, double>{
        for (final exp in intel.exposures)
          exp.currency: _customShocks[exp.currency] ?? _selectedShockPct,
      };
      final res = await ref
          .read(currenciesRepositoryProvider)
          .stressTest(currencyShocksPct: map, horizonMonths: 12, lang: lang);
      if (mounted) setState(() => _stressRes = res);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _runningStress = false);
    }
  }

  Future<void> _explainTx(String txId, String lang) async {
    setState(() => _explainingTxId = txId);
    try {
      final exp = await ref
          .read(currenciesRepositoryProvider)
          .explainTransactionFx(txId, lang: lang);
      if (!mounted) return;
      await showAfabBottomSheet<void>(
        context: context,
        title: exp.description,
        builder: (_) => SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AfabStatusBadge(
                label: '${exp.transactionDate} · ${exp.fxRateSource}',
                variant: AfabBadgeVariant.primary,
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: _MiniMetricTile(
                      label: lang == 'ar' ? 'الأصلي' : 'Original',
                      value: '${exp.originalAmount} ${exp.originalCurrency}',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _MiniMetricTile(
                      label: lang == 'ar' ? 'المحفوظ' : 'Booked Base',
                      value: '${exp.bookedConvertedAmount} ${exp.baseCurrency}',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: _MiniMetricTile(
                      label: lang == 'ar' ? 'سعر اليوم' : "Today's Spot",
                      value: '${exp.currentSpotEquivalent} ${exp.baseCurrency}',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _MiniMetricTile(
                      label: lang == 'ar' ? 'الفارق' : 'Spot Diff',
                      value:
                          '${exp.revaluationDeltaBase} ${exp.baseCurrency} (${exp.pctDiffVsSpot.toStringAsFixed(2)}%)',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                exp.explanation,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ],
          ),
        ),
      );
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _explainingTxId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    final lang = ref.watch(
      localeNotifierProvider.select((l) => l.languageCode),
    );
    final isAr = lang.startsWith('ar');
    final intelAsync = ref.watch(currencyIntelligenceProvider);
    final intel = _overrideIntel ?? intelAsync.value;

    if (intel == null) {
      if (intelAsync.isLoading) {
        return const Padding(
          padding: EdgeInsets.symmetric(vertical: 48),
          child: Center(child: AfabLoader()),
        );
      }
      return AfabCard(
        child: Text(
          intelAsync.error?.toString() ??
              (isAr
                  ? 'تعذر تحميل تحليلات العملات'
                  : 'Failed to load FX intelligence'),
        ),
      );
    }

    final baseCurr = intel.baseCurrency;
    final riskVariant = switch (intel.overallRiskLevel.toUpperCase()) {
      'HIGH' => AfabBadgeVariant.danger,
      'ELEVATED' => AfabBadgeVariant.warning,
      'MODERATE' => AfabBadgeVariant.primary,
      _ => AfabBadgeVariant.success,
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // KPI Summary Grid
        AfabCard(
          topAccentColor: colors.primary,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    isAr
                        ? 'ملخص التعرض للعملات الأجنبية'
                        : 'FX Exposure Overview',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  AfabStatusBadge(
                    label: intel.overallRiskLevel,
                    variant: riskVariant,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: _MiniMetricTile(
                      label: isAr ? 'حصة العملات الأجنبية' : 'FX Volume Share',
                      value:
                          '${intel.settledForeignSharePct.toStringAsFixed(1)}%',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _MiniMetricTile(
                      label: isAr
                          ? 'فواتير مفتوحة غير محوطة'
                          : 'Open Foreign AR',
                      value:
                          '${intel.totalOpenForeignReceivablesBase.toDouble().toStringAsFixed(2)} $baseCurr',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: _MiniMetricTile(
                      label: isAr
                          ? 'إعادة التقييم التاريخي'
                          : 'Settled Mark-to-Spot',
                      value:
                          '${intel.totalSettledRevaluationDeltaBase >= Decimal.zero ? '+' : ''}${intel.totalSettledRevaluationDeltaBase.toDouble().toStringAsFixed(2)} $baseCurr',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _MiniMetricTile(
                      label: isAr ? 'التقلب المرجح' : 'Portfolio Volatility',
                      value:
                          '${intel.portfolioWeightedVolatilityPct.toStringAsFixed(2)}%',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'Snapshot Audit: ${intel.liveFeedTxCount} Live · ${intel.manualRateTxCount} Manual · ${intel.legacyUnknownTxCount} Legacy',
                style: Theme.of(context).textTheme.labelSmall,
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        // AI FX Advisor Card
        AfabCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Icon(
                        LucideIcons.sparkles,
                        size: 17,
                        color: colors.primary,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        isAr
                            ? 'مستشار العملات (Gemma 4)'
                            : 'AI FX Strategy Advisor',
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                    ],
                  ),
                  IconButton(
                    onPressed: _refreshingAi ? null : () => _refreshAi(lang),
                    icon: _refreshingAi
                        ? const SizedBox(
                            width: 15,
                            height: 15,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(LucideIcons.refreshCw, size: 15),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                intel.aiBrief ??
                    (intel.aiBriefStatus == 'GENERATING'
                        ? (isAr
                              ? 'يقوم Gemma 4 بتحليل التعرض...'
                              : 'Gemma 4 is synthesizing FX controls...')
                        : intel.disclaimer),
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 10),
              AfabButton(
                label: context.l10n.moreHubAskCopilotTooltip,
                compact: true,
                icon: LucideIcons.arrowUpRight,
                onPressed: () => context.go(
                  '/copilot',
                  extra: CopilotPromptRequest(
                    prompt: isAr
                        ? 'راجع مخاطر العملات الأجنبية والفواتير المفتوحة الخاصة بشركتي.'
                        : 'Review my foreign currency exposure and suggest practical pricing and hedging controls.',
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        // Per-Currency Exposure & Shock Presets
        if (intel.exposures.isNotEmpty) ...[
          AfabCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAr
                      ? 'صدمات الأسعار والتعرض المفتوح'
                      : 'Exposure & Shock Matrix',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final pct in const [-10.0, -5.0, -1.0, 1.0, 5.0, 10.0])
                      ChoiceChip(
                        label: Text(
                          pct > 0 ? '+${pct.toInt()}%' : '${pct.toInt()}%',
                        ),
                        selected: _selectedShockPct == pct,
                        onSelected: (_) =>
                            setState(() => _selectedShockPct = pct),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                for (final exp in intel.exposures) ...[
                  Builder(
                    builder: (_) {
                      final shock = exp.shockMatrix.firstWhere(
                        (s) => (s.shockPercent - _selectedShockPct).abs() < 0.1,
                        orElse: () => exp.shockMatrix.first,
                      );
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: colors.secondaryBg,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  '${exp.currency} → $baseCurr (${exp.spotRateToBase.toDouble().toStringAsFixed(4)})',
                                  style: Theme.of(context).textTheme.titleSmall
                                      ?.copyWith(fontWeight: FontWeight.w700),
                                ),
                                AfabStatusBadge(
                                  label:
                                      'Vol ${exp.annualizedVolatilityPct.toStringAsFixed(1)}%',
                                  variant: AfabBadgeVariant.neutral,
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '${isAr ? 'مفتوحة:' : 'Open AR:'} ${exp.openInvoicesBase} $baseCurr (${exp.openInvoiceCount}) · ${isAr ? 'مسواة:' : 'Settled Net:'} ${exp.settledNetBase} $baseCurr',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '${isAr ? 'أثر الصدمة:' : 'Shock Impact:'} ${shock.totalForwardImpactBase} $baseCurr (${shock.shockLabel})',
                              style: Theme.of(context).textTheme.labelMedium
                                  ?.copyWith(
                                    color:
                                        shock.totalForwardImpactBase >=
                                            Decimal.zero
                                        ? colors.success
                                        : colors.danger,
                                    fontWeight: FontWeight.w700,
                                  ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ],
                const Divider(height: 20),
                Text(
                  isAr ? 'اختبار ضغط مخصص' : 'Custom FX Stress Test (12m)',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                for (final exp in intel.exposures) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${exp.currency}/$baseCurr'),
                      Text(
                        '${(_customShocks[exp.currency] ?? _selectedShockPct).toStringAsFixed(0)}%',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  Slider(
                    value: _customShocks[exp.currency] ?? _selectedShockPct,
                    min: -30,
                    max: 30,
                    divisions: 60,
                    onChanged: (v) =>
                        setState(() => _customShocks[exp.currency] = v),
                  ),
                ],
                AfabButton(
                  label: isAr ? 'تشغيل اختبار الضغط' : 'Run Stress Test',
                  isLoading: _runningStress,
                  onPressed: () => _runStress(intel, lang),
                ),
                if (_stressRes != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    _stressRes!.summary,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],

        // Recent Foreign Transactions & Explain FX
        if (intel.recentForeignTransactions.isNotEmpty)
          AfabCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAr
                      ? 'تدقيق معاملات العملات الأجنبية'
                      : 'Recent Foreign FX Ledger',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 8),
                for (final tx in intel.recentForeignTransactions) ...[
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      tx.description,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    subtitle: Text(
                      '${tx.originalAmount} ${tx.originalCurrency} → ${tx.convertedAmount} $baseCurr (${tx.fxRateSource})',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    trailing: TextButton(
                      onPressed: _explainingTxId == tx.id
                          ? null
                          : () => _explainTx(tx.id, lang),
                      child: _explainingTxId == tx.id
                          ? const SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Text(isAr ? 'شرح' : 'Explain'),
                    ),
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }
}

class _MiniMetricTile extends StatelessWidget {
  const _MiniMetricTile({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final colors = context.afabColors;
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: colors.secondaryBg,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.labelSmall,
          ),
          const SizedBox(height: 2),
          Directionality(
            textDirection: TextDirection.ltr,
            child: Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(
                context,
              ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}
