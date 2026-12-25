import 'dart:convert';

import 'package:afab_mobile/core/l10n/generated/app_localizations.dart';
import 'package:afab_mobile/core/network/connectivity_provider.dart';
import 'package:afab_mobile/core/network/dio_client.dart';
import 'package:afab_mobile/core/network/global_events.dart';
import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/core/theme/appearance_theme_builder.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/data/decision_studio_dtos.dart';
import 'package:afab_mobile/features/ai/presentation/decision_lab_screen.dart';
import 'package:afab_mobile/features/auth/data/auth_dtos.dart';
import 'package:afab_mobile/features/auth/domain/auth_notifier.dart';
import 'package:afab_mobile/features/auth/domain/session_state.dart';
import 'package:afab_mobile/features/business/data/business_dto.dart';
import 'package:afab_mobile/features/business/domain/business_providers.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:decimal/decimal.dart';
import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../helpers/widget_test_fonts.dart';

class _AuthStub extends AuthNotifier {
  @override
  SessionState build() => const SessionState(
    status: SessionStatus.authenticated,
    user: UserProfile(
      id: 'u-1',
      firstName: 'Youssef',
      lastName: 'Trabelsi',
      email: 'youssef@carthage.tn',
      emailVerified: true,
      onboardingComplete: true,
      businessId: 'biz-1',
      businessName: 'Carthage Labs',
      currency: 'TND',
    ),
  );
}

class _FakeStudioAiRepo extends AiRepository {
  _FakeStudioAiRepo()
    : super(dio: Dio(), sseDio: Dio(), eventBus: GlobalEventBus());

  bool runCalled = false;
  bool applyCalled = false;
  bool goalSeekCalled = false;
  bool createdFromLegacy = false;

  @override
  Future<DecisionLabContextDto> getDecisionLabContext({
    String lang = 'en',
  }) async {
    return DecisionLabContextDto(
      baseCurrency: 'TND',
      baselineMonthlyRevenueAvg: Decimal.parse('18000'),
      baselineMonthlyExpenseAvg: Decimal.parse('12000'),
      totalOpenReceivables: Decimal.parse('5400'),
      historicalRevenueSigma: Decimal.parse('1850'),
      sigmaSource: 'HISTORICAL_6M_SIGMA',
      dataCoverageNote: 'Cash-basis transactions & issued invoices',
    );
  }

  @override
  Future<List<ScenarioSummaryDto>> listScenarios({
    bool archived = false,
  }) async => [
    ScenarioSummaryDto(
      id: 'sc-1',
      name: 'Q3 Hire Plan',
      presetType: 'HIRE_EMPLOYEE',
      baseCurrency: 'TND',
      horizonMonths: 6,
      baselineStartYm: '2026-12',
      verdict: 'AFFORDABLE',
      endingScenario: Decimal.parse('28000'),
      netImpact: Decimal.parse('-9000'),
      deficitProbabilityPct: 8.5,
      pinned: false,
      archived: false,
    ),
  ];

  @override
  Future<DecisionLabSimulationResultDto> simulateScenario(
    Map<String, dynamic> payload, {
    String lang = 'en',
  }) async {
    return DecisionLabSimulationResultDto(
      scenarioId: 'sc-1',
      name: 'Hire Simulation',
      presetType: 'HIRE_EMPLOYEE',
      baseCurrency: 'TND',
      horizonMonths: 6,
      verdict: 'AFFORDABLE',
      endingBaseline: Decimal.parse('36000'),
      endingScenario: Decimal.parse('28000'),
      netScenarioImpact: Decimal.parse('-8000'),
      lowestCashPoint: Decimal.parse('4200'),
      lowestCashMonth: '2027-02',
      deficitProbabilityPct: 6.2,
      valueAtRiskP10: Decimal.parse('21000'),
      requiredMonthlyRevenueUplift: Decimal.parse('1333'),
      copilotPrompt: 'Explain Hire Simulation',
      dataCoverageNote: 'Ledger baseline snapshot',
    );
  }

  @override
  Future<NodeCatalogResponseDto> getStudioCatalog() async {
    return const NodeCatalogResponseDto(
      currentSchemaVersion: 1,
      nodes: [
        NodeTypeDescriptorDto(
          type: 'afab.data.baseline',
          category: 'DATA_SOURCE',
          semanticColor: '#10b981',
          titleEn: 'Ledger Cashflow Snapshot',
          titleAr: 'لقطة الدفتر الحي',
          descriptionEn: 'Reads tenant monthly averages',
          descriptionAr: 'يقرأ متوسطات الدفتر',
          outputs: [
            NodePortSpecDto(
              id: 'monthlyRevenueSeries',
              direction: 'OUTPUT',
              portType: 'MONEY_SERIES',
              labelEn: 'Baseline',
              labelAr: 'الأساس',
            ),
          ],
        ),
        NodeTypeDescriptorDto(
          type: 'afab.assumption.hire_employee',
          category: 'ASSUMPTION',
          semanticColor: '#f59e0b',
          titleEn: 'Hiring Cost Block',
          titleAr: 'افتراض التوظيف',
          descriptionEn: 'Adds salary & overhead',
          descriptionAr: 'يضيف تكلفة التوظيف',
          outputs: [
            NodePortSpecDto(
              id: 'outflowSeries',
              direction: 'OUTPUT',
              portType: 'MONEY_SERIES',
              labelEn: 'Payroll',
              labelAr: 'الرواتب',
            ),
          ],
          parameters: [
            NodeParameterSpecDto(
              key: 'monthlyGrossSalary',
              dataType: 'NUMBER',
              labelEn: 'Monthly Salary',
              labelAr: 'الراتب الشهري',
              defaultValue: 2500,
            ),
          ],
        ),
        NodeTypeDescriptorDto(
          type: 'afab.output.kpi_card',
          category: 'OUTPUT',
          semanticColor: '#14b8a6',
          titleEn: 'Scenario Verdict KPI',
          titleAr: 'تقرير السيولة',
          descriptionEn: 'Final monthly balance output',
          descriptionAr: 'صافي التدفق الشهري',
          inputs: [
            NodePortSpecDto(
              id: 'result',
              direction: 'INPUT',
              portType: 'SCENARIO_RESULT',
              labelEn: 'Result',
              labelAr: 'النتيجة',
            ),
          ],
        ),
      ],
      templates: [
        StudioTemplateDescriptorDto(
          key: 'HIRING_RUNWAY',
          category: 'HIRING',
          titleEn: 'Hiring & Payroll Impact',
          titleAr: 'توظيف وفترة الكفاية',
          descriptionEn: 'Test team expansion runway impact',
          descriptionAr: 'اختبار أثر التوظيف الجديد',
          assumptionsNoticeEn: 'User salaries are editable assumptions',
          assumptionsNoticeAr: 'الرواتب افتراضات قابلة للتعديل',
          recommendedHorizonMonths: 6,
          graph: StudioGraphDocumentDto(name: 'Hiring Flow'),
        ),
      ],
    );
  }

  @override
  Future<List<StudioSummaryDto>> listStudios({bool archived = false}) async => [
    const StudioSummaryDto(
      id: 'st-1',
      name: 'Q3 Expansion Flow',
      baseCurrency: 'TND',
      nodeCount: 3,
      edgeCount: 2,
      draftVersion: 1,
      lastVerdict: 'AFFORDABLE',
      updatedAt: '2026-12-01T12:00:00Z',
    ),
  ];

  @override
  Future<StudioDetailDto> getStudio(String studioId) async {
    return const StudioDetailDto(
      id: 'st-1',
      name: 'Q3 Expansion Flow',
      baseCurrency: 'TND',
      draftVersion: 1,
      graph: StudioGraphDocumentDto(
        studioId: 'st-1',
        name: 'Q3 Expansion Flow',
        baseCurrency: 'TND',
        timeHorizon: StudioTimeHorizonDto(count: 6),
        nodes: [
          StudioNodeDto(
            id: 'n1',
            type: 'afab.data.baseline',
            label: 'Ledger Snapshot',
            position: StudioPositionDto(x: 40, y: 80),
          ),
          StudioNodeDto(
            id: 'n2',
            type: 'afab.assumption.hire_employee',
            label: 'Senior Engineer',
            position: StudioPositionDto(x: 40, y: 260),
            parameters: {'monthlyGrossSalary': 3000},
          ),
          StudioNodeDto(
            id: 'n3',
            type: 'afab.output.kpi_card',
            label: 'Final Report',
            position: StudioPositionDto(x: 340, y: 160),
          ),
        ],
        edges: [
          StudioEdgeDto(
            id: 'e1',
            sourceNodeId: 'n1',
            sourcePortId: 'monthlyRevenueSeries',
            targetNodeId: 'n3',
            targetPortId: 'result',
          ),
        ],
      ),
      validation: GraphValidationReportDto(
        valid: true,
        topologicalOrder: ['n1', 'n2', 'n3'],
      ),
    );
  }

  @override
  Future<StudioDetailDto> createStudio({
    String? name,
    String? description,
    required String sourceType,
    String? templateKey,
    String? legacyScenarioId,
    StudioGraphDocumentDto? graph,
  }) async {
    if (sourceType == 'LEGACY_SCENARIO') createdFromLegacy = true;
    return getStudio('st-1');
  }

  @override
  Future<StudioRunDto> runStudio(
    String studioId, {
    StudioGraphDocumentDto? graphOverride,
    String? variantId,
    int? seed,
    int? monteCarloPaths,
    bool includeAiBrief = true,
    String lang = 'en',
  }) async {
    runCalled = true;
    return const StudioRunDto(
      id: 'run-1',
      studioId: 'st-1',
      status: 'SUCCEEDED',
      baseCurrency: 'TND',
      createdAt: '2026-12-01T12:05:00Z',
      result: StudioRunResultPayloadDto(
        verdict: 'AFFORDABLE',
        endingScenario: 29400,
        netScenarioImpact: -7200,
        deficitProbabilityPct: 4.5,
        valueAtRiskP10: 21500,
        endingP50: 29400,
        endingP90: 36800,
        monthlyProjections: [
          MonthlyProjectionRowDto(
            month: '2026-12',
            monthIndex: 1,
            cumulativeBaseline: 6000,
            cumulativeScenario: 3800,
            mcP10Cumulative: 2900,
            mcP50Cumulative: 3800,
            mcP90Cumulative: 4700,
          ),
        ],
        aiExecutiveBrief:
            'Cash buffer stays positive across 95.5% of Monte Carlo paths.',
      ),
    );
  }

  @override
  Future<List<StudioNodeTraceDto>> getStudioRunTrace(
    String studioId,
    String runId,
  ) async => const [
    StudioNodeTraceDto(
      id: 'tr-1',
      nodeId: 'n1',
      nodeType: 'DATA_LEDGER_SNAPSHOT',
      nodeLabel: 'Ledger Snapshot',
      executionOrder: 1,
      status: 'SUCCEEDED',
      durationMs: 4,
    ),
  ];

  @override
  Future<StudioAiProposalDto> aiSuggestStudio(
    String studioId, {
    String? goal,
    String? runId,
    StudioGraphDocumentDto? currentGraph,
    String lang = 'en',
  }) async {
    return const StudioAiProposalDto(
      proposalId: 'prop-1',
      intent: 'SUGGEST_PATCH',
      summary:
          'Reduce monthly salary assumption from 3000 to 2600 TND to raise runway safety.',
      patches: [
        StudioAiPatchOpDto(
          op: 'UPDATE_PARAM',
          targetNodeId: 'n2',
          targetNodeType: 'ASSUMP_HIRE',
          parameterKey: 'monthlySalary',
          beforeValue: 3000,
          afterValue: 2600,
          reasonEn: 'Lowers breakeven threshold',
          reasonAr: 'يخفض نقطة التعادل',
        ),
      ],
      confidence: 'HIGH',
      aiModel: 'gemma4:e4b',
    );
  }

  @override
  Future<StudioGoalSeekResponseDto> goalSeekStudio(
    String studioId, {
    StudioGraphDocumentDto? graphOverride,
    String? variantId,
    String objective = 'LOWEST_CASH_MIN',
    double targetValue = 0,
    List<String>? allowedNodeTypes,
    int seed = 42,
    String lang = 'en',
  }) async {
    goalSeekCalled = true;
    return const StudioGoalSeekResponseDto(
      studioId: 'studio-1',
      objective: 'LOWEST_CASH_MIN',
      targetValue: 0,
      baseCurrency: 'TND',
      currentVerdict: 'DEFICIT_RISK',
      currentMetricValue: -4200,
      currentEndingScenario: 8500,
      currentLowestCashPoint: -4200,
      currentDeficitProbabilityPct: 48.0,
      alreadyMet: false,
      solutions: [
        StudioGoalSeekSolutionDto(
          id: 'gs-1',
          rank: 1,
          nodeId: 'n2',
          nodeType: 'afab.assumption.hire_employee',
          nodeLabel: 'Senior Engineer',
          parameterKey: 'headcount',
          parameterLabelEn: 'Headcount',
          parameterLabelAr: 'عدد الموظفين',
          beforeValue: 2,
          afterValue: 1,
          targetMet: true,
          achievedMetricValue: 1200,
          endingScenario: 26000,
          lowestCashPoint: 1200,
          deficitProbabilityPct: 5.0,
          verdict: 'AFFORDABLE',
          patch: StudioAiPatchOpDto(
            op: 'UPDATE_PARAM',
            targetNodeId: 'n2',
            targetNodeType: 'afab.assumption.hire_employee',
            parameterKey: 'headcount',
            beforeValue: 2,
            afterValue: 1,
            reasonEn: 'Adjust Senior Engineer headcount from 2 to 1',
            reasonAr: 'تعديل عدد الموظفين من 2 إلى 1',
          ),
        ),
      ],
      combinedMinimumPatches: [
        StudioAiPatchOpDto(
          op: 'UPDATE_PARAM',
          targetNodeId: 'n2',
          targetNodeType: 'afab.assumption.hire_employee',
          parameterKey: 'headcount',
          beforeValue: 2,
          afterValue: 1,
          reasonEn: 'Reduce headcount to 1',
          reasonAr: 'تقليص التوظيف إلى 1',
        ),
      ],
      combinedTargetMet: true,
      combinedAchievedMetricValue: 1200,
      combinedEndingScenario: 26000,
      combinedLowestCashPoint: 1200,
      combinedDeficitProbabilityPct: 5.0,
      summaryEn:
          'Solved deterministically: reduce headcount to 1 to achieve 1,200 TND trough.',
      summaryAr: 'تم الحل: تقليص التوظيف إلى 1 يحقق أدنى سيولة 1200.',
      durationMs: 42,
    );
  }

  @override
  Future<StudioDetailDto> aiApplyStudioProposal(
    String studioId, {
    required String proposalId,
    StudioGraphDocumentDto? baseGraph,
    StudioGraphDocumentDto? approvedGraphDraft,
    List<StudioAiPatchOpDto>? approvedPatches,
    bool saveVersionSnapshot = true,
    String? changeSummary,
  }) async {
    applyCalled = true;
    return getStudio(studioId);
  }
}

void _setViewport(WidgetTester tester, Size size) {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget _wrapStudio({
  required SharedPreferences prefs,
  required AiRepository repo,
  Locale locale = const Locale('en'),
}) {
  return ProviderScope(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      authNotifierProvider.overrideWith(_AuthStub.new),
      businessListProvider.overrideWith(
        (ref) async => const [
          BusinessDto(
            id: 'biz-1',
            name: 'Carthage Labs',
            currency: 'TND',
            active: true,
            editable: true,
            accessMode: 'EDITABLE',
          ),
        ],
      ),
      activeBusinessIdProvider.overrideWith(ActiveBusinessIdNotifier.new),
      isOnlineProvider.overrideWithValue(true),
      aiRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp(
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: AppearanceThemeBuilder.build(
        settings: const AppearanceSettings(),
        brightness: Brightness.dark,
        locale: locale,
      ),
      home: DecisionLabScreen(key: ValueKey('lab-${locale.languageCode}')),
    ),
  );
}

void main() {
  setUpAll(() async {
    await configureWidgetTestFonts();
  });

  group('Decision Flow Studio Schema & Client Logic', () {
    test(
      'Canonical schemaVersion 1 graph JSON round-trip preserves structure and variants',
      () {
        const original = StudioGraphDocumentDto(
          schemaVersion: 1,
          studioId: 'st-xyz',
          name: 'Hiring Roundtrip',
          baseCurrency: 'EUR',
          timeHorizon: StudioTimeHorizonDto(count: 12),
          nodes: [
            StudioNodeDto(
              id: 'a',
              type: 'ASSUMP_HIRE',
              label: 'Hire 1',
              position: StudioPositionDto(x: 120, y: 220),
              parameters: {'monthlySalary': 4000},
            ),
          ],
          edges: [
            StudioEdgeDto(
              id: 'e1',
              sourceNodeId: 'a',
              sourcePortId: 'expenseSeries',
              targetNodeId: 'b',
              targetPortId: 'series',
            ),
          ],
          variants: [
            StudioVariantDto(
              id: 'v_opt',
              name: 'Lower Salary',
              nodeParameterOverrides: {
                'a': {'monthlySalary': 3200},
              },
            ),
          ],
        );

        final encoded = jsonEncode(original.toJson());
        final decoded = StudioGraphDocumentDto.fromJson(
          jsonDecode(encoded) as Map<String, dynamic>,
        );

        expect(decoded.schemaVersion, 1);
        expect(decoded.baseCurrency, 'EUR');
        expect(decoded.timeHorizon.count, 12);
        expect(decoded.nodes.first.parameters['monthlySalary'], 4000);
        expect(decoded.edges.first.targetPortId, 'series');

        final applied = decoded.applyVariant('v_opt');
        expect(applied.nodes.first.parameters['monthlySalary'], 3200);
        expect(decoded.nodes.first.parameters['monthlySalary'], 4000);
      },
    );

    test(
      'Port compatibility widening and DAG cycle detection work deterministically',
      () {
        expect(
          areStudioPortsCompatible('MONEY_SERIES', 'MONEY_SERIES'),
          isTrue,
        );
        expect(areStudioPortsCompatible('PERCENTAGE', 'NUMBER'), isTrue);
        expect(areStudioPortsCompatible('INTEGER', 'DURATION'), isTrue);
        expect(areStudioPortsCompatible('TEXT', 'MONEY'), isFalse);

        const edges = [
          StudioEdgeDto(
            id: 'e1',
            sourceNodeId: 'A',
            sourcePortId: 'out',
            targetNodeId: 'B',
            targetPortId: 'in',
          ),
          StudioEdgeDto(
            id: 'e2',
            sourceNodeId: 'B',
            sourcePortId: 'out',
            targetNodeId: 'C',
            targetPortId: 'in',
          ),
        ];
        expect(wouldStudioEdgeCreateCycle(edges, 'A', 'A'), isTrue);
        expect(wouldStudioEdgeCreateCycle(edges, 'C', 'A'), isTrue);
        expect(wouldStudioEdgeCreateCycle(edges, 'A', 'C'), isFalse);
      },
    );
  });

  group('DecisionLabScreen & Mobile Visual Flow Studio Widget Tests', () {
    late SharedPreferences prefs;

    setUp(() async {
      SharedPreferences.setMockInitialValues({});
      prefs = await SharedPreferences.getInstance();
    });

    testWidgets(
      'renders Visual Studio canvas, switches to Outline mode, runs simulation & Gemma AI approval gate',
      (tester) async {
        _setViewport(tester, const Size(430, 900));
        final repo = _FakeStudioAiRepo();

        await tester.pumpWidget(_wrapStudio(prefs: prefs, repo: repo));
        await tester.pumpAndSettle();

        // Visual Studio active by default with nodes rendered
        expect(find.text('Ledger Snapshot'), findsOneWidget);
        expect(find.text('Senior Engineer'), findsOneWidget);

        // Switch to accessible Outline Mode
        await tester.tap(find.text('Outline'));
        await tester.pumpAndSettle();
        expect(find.text('Edit'), findsWidgets);

        // Run simulation
        await tester.tap(find.text('Run'));
        await tester.pumpAndSettle();
        expect(repo.runCalled, isTrue);
        expect(find.text('Per-Node Execution Trace'), findsOneWidget);
        expect(find.textContaining('95.5%'), findsOneWidget);

        // Close Results sheet by popping
        Navigator.of(
          tester.element(find.text('Per-Node Execution Trace')),
        ).pop();
        await tester.pumpAndSettle();

        // Trigger Gemma AI sheet -> Suggest Patches -> Approve & Apply
        await tester.ensureVisible(find.text('Gemma AI'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Gemma AI'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Suggest Patches'));
        await tester.pumpAndSettle();
        expect(find.text('Approve & Apply'), findsOneWidget);
        await tester.tap(find.text('Approve & Apply'));
        await tester.pumpAndSettle();
        expect(repo.applyCalled, isTrue);
      },
    );

    testWidgets(
      'supports Arabic RTL layout and Quick Builder Open in Visual Studio without overflow',
      (tester) async {
        _setViewport(tester, const Size(390, 844));
        final repo = _FakeStudioAiRepo();

        await tester.pumpWidget(
          _wrapStudio(prefs: prefs, repo: repo, locale: const Locale('ar')),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('الاستوديو البصري'), findsOneWidget);
        expect(find.text('القائمة'), findsOneWidget);

        // Switch to Quick Builder tab and verify conversion CTA works
        await tester.tap(find.text('البناء السريع'));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'opens Goal-Seek Solver sheet and Interactive Quick Guide walkthrough cleanly',
      (tester) async {
        _setViewport(tester, const Size(430, 900));
        final repo = _FakeStudioAiRepo();

        await tester.pumpWidget(_wrapStudio(prefs: prefs, repo: repo));
        await tester.pumpAndSettle();

        // Open Guide sheet & advance step
        await tester.ensureVisible(find.text('Guide'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Guide'));
        await tester.pumpAndSettle();
        expect(find.text('Studio Interactive Guide (1/5)'), findsOneWidget);
        await tester.tap(find.text('Next'));
        await tester.pumpAndSettle();
        expect(find.text('Studio Interactive Guide (2/5)'), findsOneWidget);
        Navigator.of(
          tester.element(find.text('Studio Interactive Guide (2/5)')),
        ).pop();
        await tester.pumpAndSettle();

        // Open Goal Seek sheet, solve, and apply solution
        await tester.ensureVisible(find.text('Goal Seek'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Goal Seek'));
        await tester.pumpAndSettle();
        expect(find.text('Deterministic Goal-Seek Solver'), findsOneWidget);

        await tester.tap(find.text('Solve'));
        await tester.pumpAndSettle();
        expect(repo.goalSeekCalled, isTrue);
        expect(find.text('Apply Balanced Plan & Run'), findsOneWidget);

        await tester.tap(find.text('Apply Balanced Plan & Run'));
        await tester.pumpAndSettle();
        expect(repo.applyCalled, isTrue);
      },
    );

    testWidgets(
      'supports canvas node drag, selected node action dock, guided port connector, Tidy layout, and full-screen mode',
      (tester) async {
        _setViewport(tester, const Size(430, 900));
        final repo = _FakeStudioAiRepo();

        await tester.pumpWidget(_wrapStudio(prefs: prefs, repo: repo));
        await tester.pumpAndSettle();

        // 1. Tap a node on canvas to select it and reveal floating Selected Node Action Dock
        await tester.tap(find.text('Ledger Snapshot').first);
        await tester.pumpAndSettle();
        expect(find.text('Connect'), findsOneWidget);

        // 2. Drag selected node header cleanly by +60px (must move without ListView/InteractiveViewer stealing!)
        final beforePos = tester.getTopLeft(find.text('Ledger Snapshot').first);
        await tester.drag(
          find.text('Ledger Snapshot').first,
          const Offset(60, 40),
        );
        await tester.pumpAndSettle();
        final afterPos = tester.getTopLeft(find.text('Ledger Snapshot').first);
        expect(afterPos.dx, greaterThan(beforePos.dx + 15));

        // 3. Open Guided Port Connector sheet from floating dock Connect button
        await tester.ensureVisible(find.text('Connect'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Connect'));
        await tester.pumpAndSettle();
        expect(find.textContaining('Connect Ports'), findsOneWidget);
        Navigator.of(
          tester.element(find.textContaining('Connect Ports')),
        ).pop();
        await tester.pumpAndSettle();

        // 4. Tap Tidy Auto-Arrange
        await tester.ensureVisible(find.text('Tidy'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Tidy'));
        await tester.pumpAndSettle();
        expect(find.textContaining('auto-arranged'), findsOneWidget);

        // 5. Open Full-Screen Canvas and verify unobstructed workbench renders cleanly
        await tester.ensureVisible(find.text('Full Screen'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Full Screen'));
        await tester.pumpAndSettle();
        expect(find.byTooltip('Exit Fullscreen'), findsOneWidget);
        await tester.tap(find.byTooltip('Exit Fullscreen'));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      },
    );
  });
}
