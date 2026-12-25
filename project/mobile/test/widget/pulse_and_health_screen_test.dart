import 'package:afab_mobile/core/l10n/generated/app_localizations.dart';
import 'package:afab_mobile/core/network/connectivity_provider.dart';
import 'package:afab_mobile/core/network/dio_client.dart';
import 'package:afab_mobile/core/network/global_events.dart';
import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/core/theme/appearance_theme_builder.dart';
import 'package:afab_mobile/features/ai/data/ai_dtos.dart';
import 'package:afab_mobile/features/ai/data/ai_repository.dart';
import 'package:afab_mobile/features/ai/presentation/pulse_and_health_screen.dart';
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

class _FakePulseAiRepo extends AiRepository {
  _FakePulseAiRepo()
    : super(dio: Dio(), sseDio: Dio(), eventBus: GlobalEventBus());

  bool feedbackCalled = false;
  bool? lastSaveToMemory;
  String? lastDismissedId;

  @override
  Future<List<AiInsightDto>> listInsights({
    String status = 'ACTIVE',
    String? lang,
  }) async {
    if (status == 'ACTIVE' && lastDismissedId != 'ins-1') {
      return [
        AiInsightDto(
          id: 'ins-1',
          fingerprint: 'spike-fuel',
          kind: 'SPENDING_SPIKE',
          severity: 'HIGH',
          title: 'Fuel spend up 45% vs 3-mo avg',
          summary: 'Spent 650.00 TND vs 448.00 TND 3-month average.',
          periodFrom: '2026-11-01',
          periodTo: '2026-11-28',
          periodIncomplete: true,
          metricValue: Decimal.parse('650.00'),
          currency: 'TND',
          calculationMethod: 'current_vs_3m_average',
          calculation: const {'deltaPercent': 45},
          evidence: [
            AiEvidenceItemDto(
              type: 'TRANSACTION',
              id: 'tx-1',
              title: 'Total Station',
              subtitle: 'Fuel',
              amount: Decimal.parse('350.00'),
              currency: 'TND',
            ),
          ],
          evidenceStrength: 'HIGH',
          copilotPrompt: 'Explain my fuel spike',
          status: 'ACTIVE',
          memoryAnnotation:
              'Matches approved memory (Supplier Pattern): Fuel Fleet Card',
        ),
      ];
    }
    return const [];
  }

  @override
  Future<List<AiInsightDto>> refreshInsights({String? lang}) =>
      listInsights(status: 'ACTIVE', lang: lang);

  @override
  Future<AiInsightDto> submitInsightFeedback(
    String insightId, {
    required String feedbackType,
    String? note,
    bool? dismiss,
    int? snoozeDays,
    bool? saveToMemory,
    String? lang,
  }) async {
    feedbackCalled = true;
    lastSaveToMemory = saveToMemory;
    if (dismiss == true) lastDismissedId = insightId;
    return const AiInsightDto(
      id: 'ins-1',
      fingerprint: 'spike-fuel',
      kind: 'SPENDING_SPIKE',
      severity: 'HIGH',
      title: 'Fuel spend up 45% vs 3-mo avg',
      summary: 'Dismissed',
      calculationMethod: 'current_vs_3m_average',
      status: 'DISMISSED',
    );
  }

  @override
  Future<AiWeeklyBriefingDto> getWeeklyBriefing({
    String? lang,
    bool refreshAi = false,
  }) async {
    return AiWeeklyBriefingDto(
      currency: 'TND',
      periodFrom: '2026-11-22',
      periodTo: '2026-11-28',
      previousPeriodFrom: '2026-11-15',
      previousPeriodTo: '2026-11-21',
      weekRevenue: Decimal.parse('3200.00'),
      prevWeekRevenue: Decimal.parse('2800.00'),
      revenueDeltaPct: 14.3,
      weekExpenses: Decimal.parse('1100.00'),
      prevWeekExpenses: Decimal.parse('1000.00'),
      expenseDeltaPct: 10.0,
      weekNet: Decimal.parse('2100.00'),
      prevWeekNet: Decimal.parse('1800.00'),
      overdueCount: 1,
      overdueTotal: Decimal.parse('450.00'),
      topExpenseCategory: 'Fuel',
      dataCoverageNote: 'Cash-basis completed transactions.',
      aiNarrative:
          'Revenue rose 14.3% while fuel spend stayed within your fleet pattern.',
      aiNarrativeModel: 'gemma4:e4b',
      aiNarrativeStatus: 'READY',
      highlights: const [
        AiBriefingHighlightDto(
          kind: 'REVENUE_DELTA',
          severity: 'INFO',
          headline: '7-day revenue up 14.3%',
          detail: '3200 TND vs 2800 TND.',
          copilotPrompt: 'Compare 7-day revenue',
        ),
      ],
    );
  }

  @override
  Future<AiHealthGuardianDto> getHealthGuardian({
    String? lang,
    bool refreshAi = false,
  }) async {
    return const AiHealthGuardianDto(
      currency: 'TND',
      overallStatus: 'WATCH',
      coveredDimensionsCount: 5,
      totalDimensionsCount: 6,
      disclaimer:
          'Informational financial observations — not regulated accounting advice.',
      dimensions: [
        AiHealthDimensionDto(
          key: 'PROFITABILITY',
          status: 'STABLE',
          headlineValue: '34.2% cash margin',
          summary: 'Positive 90-day cash operating profit.',
          formulaDescription: '(Income - Expense) / Income',
          periodFrom: '2026-09-01',
          periodTo: '2026-11-28',
          dataCoverage: 'FULL',
          copilotPrompt: 'Analyze profitability',
        ),
        AiHealthDimensionDto(
          key: 'LIQUIDITY_COVERAGE',
          status: 'NO_DATA',
          headlineValue: 'Partial data unavailable',
          summary: 'No open invoices or recurring commitments yet.',
          formulaDescription: 'Receivables vs recurring obligations',
          dataCoverage: 'NO_DATA',
          caveat: 'Opening balances and supplier AP bills are not tracked yet.',
          copilotPrompt: 'Explain cash coverage gaps',
        ),
      ],
    );
  }
}

void _setViewport(WidgetTester tester, Size size, {double textScale = 1.0}) {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
}

Widget _wrap({
  required SharedPreferences prefs,
  required _FakePulseAiRepo repo,
  int initialTab = 0,
  Locale locale = const Locale('en'),
  Brightness brightness = Brightness.light,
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
        brightness: brightness,
        locale: locale,
      ),
      home: PulseAndHealthScreen(
        key: ValueKey('tab-$initialTab-${locale.languageCode}'),
        initialTab: initialTab,
      ),
    ),
  );
}

void main() {
  setUpAll(() async {
    await configureWidgetTestFonts();
  });

  group('PulseAndHealthScreen', () {
    late SharedPreferences prefs;

    setUp(() async {
      SharedPreferences.setMockInitialValues({});
      prefs = await SharedPreferences.getInstance();
    });

    testWidgets(
      'renders weekly briefing, expands evidence, and submits feedback',
      (tester) async {
        _setViewport(tester, const Size(420, 860));
        final repo = _FakePulseAiRepo();

        await tester.pumpWidget(_wrap(prefs: prefs, repo: repo));
        await tester.pumpAndSettle();

        expect(find.text('Weekly Executive Briefing'), findsOneWidget);
        expect(find.text('AI Executive Synthesis'), findsOneWidget);
        expect(
          find.textContaining('within your fleet pattern'),
          findsOneWidget,
        );
        await tester.drag(find.byType(ListView), const Offset(0, -360));
        await tester.pumpAndSettle();
        expect(find.text('Fuel spend up 45% vs 3-mo avg'), findsOneWidget);
        expect(find.textContaining('Fuel Fleet Card'), findsOneWidget);
        expect(find.text('Calculation & Evidence (1)'), findsOneWidget);

        await tester.ensureVisible(find.text('Calculation & Evidence (1)'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Calculation & Evidence (1)'));
        await tester.pumpAndSettle();
        expect(find.text('Formula: current_vs_3m_average'), findsOneWidget);
        expect(find.text('Change %: 45'), findsOneWidget);

        await tester.ensureVisible(find.text('Dismiss'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Dismiss'));
        await tester.pumpAndSettle();
        expect(find.text('Feedback & Learning'), findsOneWidget);

        await tester.ensureVisible(find.text('Submit & Dismiss'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Submit & Dismiss'));
        await tester.pumpAndSettle();
        expect(repo.feedbackCalled, isTrue);
        expect(repo.lastDismissedId, 'ins-1');
      },
    );

    testWidgets(
      'renders Health Guardian dimensions & NO_DATA distinction + zero overflow 320x568 EN and 1280x800 AR RTL',
      (tester) async {
        final repo = _FakePulseAiRepo();

        _setViewport(tester, const Size(320, 568), textScale: 1.3);
        await tester.pumpWidget(_wrap(prefs: prefs, repo: repo, initialTab: 1));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        await tester.drag(find.byType(ListView), const Offset(0, -300));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('Profitability'), findsOneWidget);
        expect(find.text('34.2% cash margin'), findsOneWidget);

        _setViewport(tester, const Size(1280, 800), textScale: 1.0);
        await tester.pumpWidget(
          _wrap(
            prefs: prefs,
            repo: repo,
            initialTab: 0,
            locale: const Locale('ar'),
            brightness: Brightness.dark,
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        await tester.drag(find.byType(ListView), const Offset(0, -400));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('عالي'), findsOneWidget);
        expect(find.text('الأدلة: قوية'), findsOneWidget);
      },
    );
  });
}
