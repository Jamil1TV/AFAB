import 'package:afab_mobile/core/l10n/l10n_extension.dart';
import 'package:afab_mobile/core/navigation/copilot_prompt_request.dart';
import 'package:afab_mobile/core/theme/afab_colors.dart';
import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/presentation/studio/studio_workspace_tab.dart';
import 'package:afab_mobile/shared/widgets/afab_button.dart';
import 'package:afab_mobile/shared/widgets/afab_card.dart';
import 'package:afab_mobile/shared/widgets/afab_loader.dart';
import 'package:afab_mobile/shared/widgets/afab_segmented_bar.dart';
import 'package:afab_mobile/shared/widgets/afab_status_badge.dart';
import 'package:afab_mobile/shared/widgets/afab_toast.dart';
import 'package:afab_mobile/shared/widgets/money_text.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

class DecisionLabScreen extends ConsumerStatefulWidget {
  const DecisionLabScreen({super.key});

  @override
  ConsumerState<DecisionLabScreen> createState() => _DecisionLabScreenState();
}

class _DecisionLabScreenState extends ConsumerState<DecisionLabScreen> {
  int _tab = 0; // 0: Visual Studio, 1: Quick Builder, 2: Vault & Compare
  String? _activeStudioId;
  bool _convertingStudio = false;
  bool _canvasTouchLocked = false;
  DecisionLabContextDto? _context;
  DecisionLabSimulationResultDto? _result;
  List<ScenarioSummaryDto> _saved = const [];
  final Set<String> _compareSelectedIds = {};
  CompareScenariosResponseDto? _compareRes;

  bool _loading = true;
  bool _simulating = false;
  bool _saving = false;
  bool _comparing = false;

  String _preset = 'HIRE_EMPLOYEE';
  int _horizon = 6;
  final _nameCtrl = TextEditingController();
  final _startingCashCtrl = TextEditingController(text: '0');
  final _extraExpCtrl = TextEditingController(text: '2500');
  final _overheadCtrl = TextEditingController(text: '15');
  final _revPctCtrl = TextEditingController(text: '0');
  final _expPctCtrl = TextEditingController(text: '0');
  String? _selectedCustId;
  int _delayDays = 45;
  String? _selectedFxCurr;
  double _fxShockPct = -10;

  @override
  void initState() {
    super.initState();
    Future.microtask(_initLoad);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _startingCashCtrl.dispose();
    _extraExpCtrl.dispose();
    _overheadCtrl.dispose();
    _revPctCtrl.dispose();
    _expPctCtrl.dispose();
    super.dispose();
  }

  String _lang() => ref.read(localeNotifierProvider).languageCode;

  Future<void> _initLoad() async {
    setState(() => _loading = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final lang = _lang();
      final results = await Future.wait([
        repo.getDecisionLabContext(lang: lang),
        repo.listScenarios(),
        repo.simulateScenario({
          'presetType': 'HIRE_EMPLOYEE',
          'horizonMonths': 6,
          'extraMonthlyExpense': 2500,
          'employerOverheadPct': 15,
          'startMonth': 1,
        }, lang: lang),
      ]);
      if (!mounted) return;
      final ctx = results[0] as DecisionLabContextDto;
      final saved = results[1] as List<ScenarioSummaryDto>;
      final sim = results[2] as DecisionLabSimulationResultDto;
      setState(() {
        _context = ctx;
        _saved = saved;
        _result = sim;
        if (ctx.customers.isNotEmpty) _selectedCustId = ctx.customers.first.id;
        if (ctx.exposedCurrencies.isNotEmpty) {
          _selectedFxCurr = ctx.exposedCurrencies.first.currency;
        }
      });
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Map<String, dynamic> _buildPayload({bool refreshAi = false}) {
    final cust = _context?.customers
        .where((c) => c.id == _selectedCustId)
        .firstOrNull;
    final startCash = double.tryParse(_startingCashCtrl.text.trim()) ?? 0.0;
    return {
      if (_nameCtrl.text.trim().isNotEmpty) 'name': _nameCtrl.text.trim(),
      'presetType': _preset,
      'horizonMonths': _horizon,
      if (startCash > 0) 'startingCashOverride': startCash,
      'extraMonthlyExpense': double.tryParse(_extraExpCtrl.text.trim()) ?? 0.0,
      'employerOverheadPct': double.tryParse(_overheadCtrl.text.trim()) ?? 0.0,
      'revenueChangePct': double.tryParse(_revPctCtrl.text.trim()) ?? 0.0,
      'expenseChangePct': double.tryParse(_expPctCtrl.text.trim()) ?? 0.0,
      if (_selectedCustId != null && _selectedCustId!.isNotEmpty)
        'affectedCustomerId': _selectedCustId,
      if (cust != null) 'affectedCustomerName': cust.name,
      if (_preset == 'PAYMENT_DELAY' || _preset == 'CUSTOM_COMPOSITE')
        'delayedCustomerPaymentDays': _delayDays,
      if (_selectedFxCurr != null) 'fxShockCurrency': _selectedFxCurr,
      if (_preset == 'CURRENCY_SHOCK' || _preset == 'CUSTOM_COMPOSITE')
        'fxShockPct': _fxShockPct,
      'refreshAi': refreshAi,
    };
  }

  Future<void> _runSim({bool refreshAi = false}) async {
    setState(() => _simulating = true);
    try {
      final res = await ref
          .read(aiRepositoryProvider)
          .simulateScenario(_buildPayload(refreshAi: refreshAi), lang: _lang());
      if (mounted) setState(() => _result = res);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _simulating = false);
    }
  }

  Future<void> _saveScenario() async {
    setState(() => _saving = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      final res = await repo.saveScenario(_buildPayload(), lang: _lang());
      final updatedList = await repo.listScenarios();
      if (mounted) {
        setState(() {
          _result = res;
          _saved = updatedList;
        });
        AfabToast.showSuccess(
          context,
          _lang().startsWith('ar')
              ? 'تم حفظ السيناريو بنجاح'
              : 'Scenario saved to vault',
        );
      }
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _loadSaved(String id) async {
    setState(() {
      _tab = 1;
      _simulating = true;
    });
    try {
      final res = await ref
          .read(aiRepositoryProvider)
          .getScenario(id, lang: _lang());
      if (mounted) setState(() => _result = res);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _simulating = false);
    }
  }

  Future<void> _openLegacyInStudio({
    String? legacyScenarioId,
    String? overrideName,
  }) async {
    setState(() => _convertingStudio = true);
    try {
      final repo = ref.read(aiRepositoryProvider);
      var scId = legacyScenarioId;
      if (scId == null || scId.isEmpty) {
        final saved = await repo.saveScenario(_buildPayload(), lang: _lang());
        scId = saved.scenarioId;
        if (mounted) setState(() => _result = saved);
      }
      if (scId == null || scId.isEmpty) {
        throw Exception('Missing scenario id');
      }
      final created = await repo.createStudio(
        sourceType: 'LEGACY_SCENARIO',
        legacyScenarioId: scId,
        name: overrideName,
      );
      if (!mounted) return;
      setState(() {
        _activeStudioId = created.id;
        _tab = 0;
      });
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _convertingStudio = false);
    }
  }

  Future<void> _compareSelected() async {
    if (_compareSelectedIds.length < 2) return;
    setState(() => _comparing = true);
    try {
      final res = await ref
          .read(aiRepositoryProvider)
          .compareScenarios(_compareSelectedIds.toList(), lang: _lang());
      if (mounted) setState(() => _compareRes = res);
    } catch (e) {
      if (mounted) AfabToast.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _comparing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = context.afabColors;
    final localeCode = Localizations.localeOf(context).languageCode;
    final isAr = localeCode.startsWith('ar');

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.decisionLabTitle),
        actions: [
          IconButton(
            onPressed: _initLoad,
            icon: const Icon(LucideIcons.refreshCw, size: 18),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: AfabLoader())
          : ListView(
              physics: _tab == 0 && _canvasTouchLocked
                  ? const NeverScrollableScrollPhysics()
                  : null,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 36),
              children: [
                Text(
                  l10n.decisionLabSubtitle,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                AfabSegmentedBar<int>(
                  items: [
                    AfabSegmentItem(value: 0, label: l10n.decisionLabTabStudio),
                    AfabSegmentItem(
                      value: 1,
                      label: l10n.decisionLabTabQuickBuilder,
                    ),
                    AfabSegmentItem(
                      value: 2,
                      label: '${l10n.decisionLabTabVault} (${_saved.length})',
                    ),
                  ],
                  selectedValue: _tab,
                  onSelected: (v) => setState(() {
                    _tab = v;
                    if (v != 0) _canvasTouchLocked = false;
                  }),
                ),
                const SizedBox(height: 14),
                if (_tab == 0)
                  StudioWorkspaceTab(
                    isArabic: isAr,
                    langCode: localeCode,
                    initialStudioId: _activeStudioId,
                    onCanvasInteractionLock: (locked) {
                      if (_canvasTouchLocked != locked && mounted) {
                        setState(() => _canvasTouchLocked = locked);
                      }
                    },
                  )
                else if (_tab == 1)
                  _buildSimulatorTab(context, colors, isAr)
                else
                  _buildVaultAndCompareTab(context, colors, isAr),
              ],
            ),
    );
  }

  Widget _buildSimulatorTab(
    BuildContext context,
    AfabColors colors,
    bool isAr,
  ) {
    final presets = const [
      ('HIRE_EMPLOYEE', 'Hire', 'توظيف'),
      ('REVENUE_DROP', 'Rev Drop', 'تراجع'),
      ('OPERATING_COST_INCREASE', 'Cost +', 'تكاليف'),
      ('LOSE_MAJOR_CUSTOMER', 'Lose Cust', 'عميل'),
      ('CURRENCY_SHOCK', 'FX Shock', 'صرف'),
      ('PAYMENT_DELAY', 'Delay', 'تأخير'),
      ('CUSTOM_COMPOSITE', 'Composite', 'مركب'),
    ];

    final res = _result;
    final curr = res?.baseCurrency ?? _context?.baseCurrency ?? 'USD';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AfabCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final p in presets)
                    ChoiceChip(
                      label: Text(isAr ? p.$3 : p.$2),
                      selected: _preset == p.$1,
                      onSelected: (_) {
                        setState(() {
                          _preset = p.$1;
                          if (p.$1 == 'REVENUE_DROP') _revPctCtrl.text = '-25';
                          if (p.$1 == 'OPERATING_COST_INCREASE') {
                            _expPctCtrl.text = '15';
                          }
                        });
                      },
                    ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _nameCtrl,
                decoration: InputDecoration(
                  labelText: isAr ? 'اسم السيناريو (اختياري)' : 'Scenario Name',
                  isDense: true,
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<int>(
                      initialValue: _horizon,
                      decoration: InputDecoration(
                        labelText: isAr ? 'الأشهر' : 'Horizon',
                        isDense: true,
                      ),
                      items: const [3, 6, 9, 12]
                          .map(
                            (m) => DropdownMenuItem(
                              value: m,
                              child: Text('${m}m'),
                            ),
                          )
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setState(() => _horizon = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _startingCashCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: isAr ? 'رصيد افتراضي' : 'Cash Reserve (Opt)',
                        isDense: true,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (_preset == 'HIRE_EMPLOYEE' ||
                  _preset == 'OPERATING_COST_INCREASE' ||
                  _preset == 'CUSTOM_COMPOSITE')
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _extraExpCtrl,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(
                          labelText: isAr
                              ? 'تكلفة شهرية ($curr)'
                              : 'Extra Monthly ($curr)',
                          isDense: true,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _overheadCtrl,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(
                          labelText: isAr ? 'أعباء %' : 'Overhead %',
                          isDense: true,
                        ),
                      ),
                    ),
                  ],
                ),
              if (_preset == 'REVENUE_DROP' ||
                  _preset == 'CUSTOM_COMPOSITE') ...[
                const SizedBox(height: 10),
                TextField(
                  controller: _revPctCtrl,
                  keyboardType: const TextInputType.numberWithOptions(
                    signed: true,
                  ),
                  decoration: InputDecoration(
                    labelText: isAr ? 'تغير الإيرادات %' : 'Revenue Change %',
                    isDense: true,
                  ),
                ),
              ],
              if (_preset == 'LOSE_MAJOR_CUSTOMER' ||
                  _preset == 'PAYMENT_DELAY') ...[
                const SizedBox(height: 10),
                if (_context != null && _context!.customers.isNotEmpty)
                  DropdownButtonFormField<String>(
                    initialValue: _selectedCustId,
                    isExpanded: true,
                    decoration: InputDecoration(
                      labelText: isAr ? 'العميل' : 'Customer',
                      isDense: true,
                    ),
                    items: _context!.customers
                        .map(
                          (c) => DropdownMenuItem(
                            value: c.id,
                            child: Text(
                              '${c.name} (AR ${c.openReceivables})',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setState(() => _selectedCustId = v),
                  ),
                if (_preset == 'PAYMENT_DELAY') ...[
                  const SizedBox(height: 6),
                  Text(
                    '${isAr ? 'التأخير:' : 'Delay:'} ${_delayDays}d',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  Slider(
                    value: _delayDays.toDouble(),
                    min: 15,
                    max: 150,
                    divisions: 27,
                    onChanged: (v) => setState(() => _delayDays = v.toInt()),
                  ),
                ],
              ],
              if (_preset == 'CURRENCY_SHOCK') ...[
                const SizedBox(height: 10),
                Text(
                  '${isAr ? 'صدمة الصرف:' : 'FX Shock:'} ${_fxShockPct.toStringAsFixed(0)}%',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                Slider(
                  value: _fxShockPct,
                  min: -30,
                  max: 30,
                  divisions: 60,
                  onChanged: (v) => setState(() => _fxShockPct = v),
                ),
              ],
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: AfabButton(
                      label: isAr ? 'تشغيل المحاكاة' : 'Simulate',
                      icon: LucideIcons.play,
                      isLoading: _simulating,
                      onPressed: () => _runSim(),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: AfabButton(
                      label: isAr ? 'حفظ' : 'Save',
                      variant: AfabButtonVariant.secondary,
                      icon: LucideIcons.bookmark,
                      isLoading: _saving,
                      onPressed: _saveScenario,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (res != null) ...[
          const SizedBox(height: 14),
          AfabCard(
            topAccentColor: res.verdict == 'DEFICIT_RISK'
                ? colors.danger
                : (res.verdict == 'TIGHT' ? colors.warning : colors.success),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        res.name,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                    AfabStatusBadge(
                      label: res.verdict,
                      variant: res.verdict == 'DEFICIT_RISK'
                          ? AfabBadgeVariant.danger
                          : (res.verdict == 'TIGHT'
                                ? AfabBadgeVariant.warning
                                : AfabBadgeVariant.success),
                    ),
                    const SizedBox(width: 6),
                    IconButton(
                      tooltip: context.l10n.openInVisualStudio,
                      onPressed: _convertingStudio
                          ? null
                          : () => _openLegacyInStudio(
                              legacyScenarioId: res.scenarioId,
                              overrideName: res.name,
                            ),
                      icon: Icon(
                        LucideIcons.workflow,
                        size: 17,
                        color: colors.primary,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: _LabKpi(
                        label: isAr ? 'صافي الأثر' : 'Net Impact',
                        value: '${res.netScenarioImpact} $curr',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _LabKpi(
                        label: isAr ? 'احتمال العجز' : 'Deficit Prob',
                        value:
                            '${res.deficitProbabilityPct.toStringAsFixed(1)}%',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: _LabKpi(
                        label:
                            '${isAr ? 'أدنى نقطة' : 'Trough'} (${res.lowestCashMonth})',
                        value: '${res.lowestCashPoint} $curr',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _LabKpi(
                        label: isAr ? 'زيادة مطلوبة/ش' : 'Uplift Needed',
                        value: '${res.requiredMonthlyRevenueUplift} $curr',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (res.monthlyProjections.isNotEmpty)
                  SizedBox(
                    height: 210,
                    child: LineChart(
                      LineChartData(
                        gridData: const FlGridData(show: true),
                        borderData: FlBorderData(show: false),
                        titlesData: FlTitlesData(
                          topTitles: const AxisTitles(
                            sideTitles: SideTitles(showTitles: false),
                          ),
                          rightTitles: const AxisTitles(
                            sideTitles: SideTitles(showTitles: false),
                          ),
                          bottomTitles: AxisTitles(
                            sideTitles: SideTitles(
                              showTitles: true,
                              getTitlesWidget: (val, _) {
                                final idx = val.toInt();
                                if (idx < 0 ||
                                    idx >= res.monthlyProjections.length) {
                                  return const SizedBox.shrink();
                                }
                                return Text(
                                  res.monthlyProjections[idx].month.substring(
                                    5,
                                  ),
                                  style: const TextStyle(fontSize: 10),
                                );
                              },
                            ),
                          ),
                        ),
                        lineBarsData: [
                          LineChartBarData(
                            spots: [
                              for (
                                var i = 0;
                                i < res.monthlyProjections.length;
                                i++
                              )
                                FlSpot(
                                  i.toDouble(),
                                  res.monthlyProjections[i].mcP90Cumulative,
                                ),
                            ],
                            color: colors.success.withValues(alpha: 0.6),
                            dashArray: const [4, 4],
                            dotData: const FlDotData(show: false),
                          ),
                          LineChartBarData(
                            spots: [
                              for (
                                var i = 0;
                                i < res.monthlyProjections.length;
                                i++
                              )
                                FlSpot(
                                  i.toDouble(),
                                  res.monthlyProjections[i].mcP10Cumulative,
                                ),
                            ],
                            color: colors.danger.withValues(alpha: 0.6),
                            dashArray: const [4, 4],
                            dotData: const FlDotData(show: false),
                          ),
                          LineChartBarData(
                            spots: [
                              for (
                                var i = 0;
                                i < res.monthlyProjections.length;
                                i++
                              )
                                FlSpot(
                                  i.toDouble(),
                                  res.monthlyProjections[i].cumulativeBaseline,
                                ),
                            ],
                            color: colors.info,
                            dashArray: const [6, 3],
                            dotData: const FlDotData(show: false),
                          ),
                          LineChartBarData(
                            spots: [
                              for (
                                var i = 0;
                                i < res.monthlyProjections.length;
                                i++
                              )
                                FlSpot(
                                  i.toDouble(),
                                  res.monthlyProjections[i].cumulativeScenario,
                                ),
                            ],
                            color: colors.primary,
                            barWidth: 3,
                            dotData: const FlDotData(show: true),
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                Text(
                  res.dataCoverageNote,
                  style: Theme.of(context).textTheme.labelSmall,
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // AI Strategic Brief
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
                          size: 16,
                          color: colors.primary,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          isAr ? 'موجز القرار الذكي' : 'AI Decision Brief',
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ],
                    ),
                    IconButton(
                      onPressed: () => _runSim(refreshAi: true),
                      icon: const Icon(LucideIcons.refreshCw, size: 15),
                    ),
                  ],
                ),
                Text(
                  res.aiBrief ??
                      (res.aiBriefStatus == 'GENERATING'
                          ? (isAr
                                ? 'جاري صياغة الموجز عبر Gemma 4...'
                                : 'Synthesizing brief with Gemma 4...')
                          : res.copilotPrompt),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 10),
                AfabButton(
                  label: context.l10n.moreHubAskCopilotTooltip,
                  compact: true,
                  icon: LucideIcons.arrowUpRight,
                  onPressed: () => context.go(
                    '/copilot',
                    extra: CopilotPromptRequest(prompt: res.copilotPrompt),
                  ),
                ),
              ],
            ),
          ),
          if (res.forecastVsActual.isNotEmpty) ...[
            const SizedBox(height: 12),
            AfabCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isAr ? 'الخطة مقابل الواقع' : 'Forecast vs Actual',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 8),
                  for (final f in res.forecastVsActual)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text(f.month),
                      subtitle: Text(
                        'Proj ${f.projectedNet} · Act ${f.actualNet}',
                      ),
                      trailing: MoneyText(
                        amount: f.netVariance,
                        currency: curr,
                        showSign: true,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: f.netVariance.toDouble() >= 0
                              ? colors.success
                              : colors.danger,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ],
      ],
    );
  }

  Widget _buildVaultAndCompareTab(
    BuildContext context,
    AfabColors colors,
    bool isAr,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_saved.length >= 2)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AfabButton(
              label: isAr
                  ? 'مقارنة المحددة (${_compareSelectedIds.length})'
                  : 'Compare Selected (${_compareSelectedIds.length})',
              isLoading: _comparing,
              onPressed: _compareSelectedIds.length >= 2
                  ? _compareSelected
                  : null,
            ),
          ),
        if (_compareRes != null) ...[
          AfabCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAr ? 'مقارنة السيناريوهات' : 'Scenario Comparison',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                if (_compareRes!.aiComparisonBrief != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    _compareRes!.aiComparisonBrief!,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        for (final sc in _saved) ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: AfabCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Checkbox(
                        value: _compareSelectedIds.contains(sc.id),
                        onChanged: (checked) {
                          setState(() {
                            if (checked == true &&
                                _compareSelectedIds.length < 4) {
                              _compareSelectedIds.add(sc.id);
                            } else {
                              _compareSelectedIds.remove(sc.id);
                            }
                          });
                        },
                      ),
                      Expanded(
                        child: Text(
                          sc.name,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ),
                      AfabStatusBadge(
                        label: sc.verdict,
                        variant: sc.verdict == 'DEFICIT_RISK'
                            ? AfabBadgeVariant.danger
                            : AfabBadgeVariant.success,
                      ),
                    ],
                  ),
                  Text(
                    '${sc.presetType} · ${sc.horizonMonths}m · Risk ${sc.deficitProbabilityPct.toStringAsFixed(1)}%',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Wrap(
                        spacing: 6,
                        children: [
                          AfabButton(
                            label: isAr ? 'فتح' : 'Inspect',
                            compact: true,
                            onPressed: () => _loadSaved(sc.id),
                          ),
                          OutlinedButton.icon(
                            onPressed: _convertingStudio
                                ? null
                                : () => _openLegacyInStudio(
                                    legacyScenarioId: sc.id,
                                    overrideName: sc.name,
                                  ),
                            icon: const Icon(LucideIcons.workflow, size: 14),
                            label: Text(isAr ? 'استوديو' : 'Flow'),
                          ),
                        ],
                      ),
                      IconButton(
                        icon: Icon(
                          LucideIcons.trash2,
                          size: 17,
                          color: colors.danger,
                        ),
                        onPressed: () async {
                          await ref
                              .read(aiRepositoryProvider)
                              .deleteScenario(sc.id);
                          final next = await ref
                              .read(aiRepositoryProvider)
                              .listScenarios();
                          if (mounted) setState(() => _saved = next);
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _LabKpi extends StatelessWidget {
  const _LabKpi({required this.label, required this.value});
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
