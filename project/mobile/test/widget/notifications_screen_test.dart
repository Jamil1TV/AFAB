import 'package:afab_mobile/core/l10n/generated/app_localizations.dart';
import 'package:afab_mobile/core/network/dio_client.dart';
import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/core/theme/appearance_theme_builder.dart';
import 'package:afab_mobile/features/auth/data/auth_dtos.dart';
import 'package:afab_mobile/features/auth/domain/auth_notifier.dart';
import 'package:afab_mobile/features/auth/domain/session_state.dart';
import 'package:afab_mobile/features/notifications/data/notification_dto.dart';
import 'package:afab_mobile/features/notifications/data/notifications_repository.dart';
import 'package:afab_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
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

class _FakeNotificationsRepo extends NotificationsRepository {
  _FakeNotificationsRepo() : super(Dio());

  List<NotificationItemDto> _items = [
    NotificationItemDto(
      id: 'n-1',
      type: 'PULSE_HIGH_ALERT',
      severity: 'ERROR',
      title: 'Over budget: Marketing & Ads',
      message: 'Consumed 176.6%',
      actionUrl: '/dashboard/pulse',
      read: false,
      createdAt: DateTime(2026, 11, 30, 12, 0),
    ),
    NotificationItemDto(
      id: 'n-2',
      type: 'TRIAL_STARTED',
      severity: 'SUCCESS',
      title: 'Trial started',
      message: 'Welcome to AFAB Plus',
      actionUrl: '/dashboard/settings/subscription',
      read: true,
      createdAt: DateTime(2026, 11, 29, 9, 0),
    ),
  ];

  final List<String> dismissedIds = [];
  bool clearReadCalled = false;
  final List<String> markedReadIds = [];

  NotificationsResponseDto _snapshot() {
    final unread = _items.where((e) => !e.read).length;
    return NotificationsResponseDto(unreadCount: unread, notifications: _items);
  }

  @override
  Future<NotificationsResponseDto> fetchNotifications({String? lang}) async =>
      _snapshot();

  @override
  Future<NotificationsResponseDto> markRead(String id, {String? lang}) async {
    markedReadIds.add(id);
    _items = [
      for (final item in _items)
        if (item.id == id)
          NotificationItemDto(
            id: item.id,
            type: item.type,
            severity: item.severity,
            title: item.title,
            message: item.message,
            actionUrl: item.actionUrl,
            read: true,
            createdAt: item.createdAt,
          )
        else
          item,
    ];
    return _snapshot();
  }

  @override
  Future<NotificationsResponseDto> dismiss(String id, {String? lang}) async {
    dismissedIds.add(id);
    _items = _items.where((e) => e.id != id).toList();
    return _snapshot();
  }

  @override
  Future<NotificationsResponseDto> clearRead({String? lang}) async {
    clearReadCalled = true;
    _items = _items.where((e) => !e.read).toList();
    return _snapshot();
  }
}

void main() {
  setUpAll(() async {
    await configureWidgetTestFonts();
  });

  testWidgets(
    'NotificationsScreen supports swipe-to-dismiss, clear read, and /pulse navigation',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final repo = _FakeNotificationsRepo();

      final router = GoRouter(
        initialLocation: '/notifications',
        routes: [
          GoRoute(
            path: '/notifications',
            builder: (_, _) => const NotificationsScreen(),
          ),
          GoRoute(
            path: '/pulse',
            builder: (_, _) => const Scaffold(body: Text('PulseTarget')),
          ),
          GoRoute(
            path: '/plans',
            builder: (_, _) => const Scaffold(body: Text('PlansTarget')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            authNotifierProvider.overrideWith(_AuthStub.new),
            notificationsRepositoryProvider.overrideWithValue(repo),
          ],
          child: MaterialApp.router(
            routerConfig: router,
            locale: const Locale('en'),
            supportedLocales: AppLocalizations.supportedLocales,
            localizationsDelegates: const [
              AppLocalizations.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            theme: AppearanceThemeBuilder.build(
              settings: const AppearanceSettings(),
              brightness: Brightness.light,
              locale: const Locale('en'),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Over budget: Marketing & Ads'), findsOneWidget);
      expect(find.text('Trial started'), findsOneWidget);
      expect(find.text('Clear read'), findsOneWidget);

      await tester.tap(find.text('Clear read'));
      await tester.pumpAndSettle();
      expect(repo.clearReadCalled, isTrue);
      expect(find.text('Trial started'), findsNothing);

      await tester.tap(find.text('Over budget: Marketing & Ads'));
      await tester.pumpAndSettle();
      expect(repo.markedReadIds, ['n-1']);
      expect(find.text('PulseTarget'), findsOneWidget);

      router.go('/notifications');
      await tester.pumpAndSettle();
      expect(find.text('Over budget: Marketing & Ads'), findsOneWidget);

      await tester.drag(
        find.text('Over budget: Marketing & Ads'),
        const Offset(-500, 0),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(repo.dismissedIds, ['n-1']);
      expect(find.text('You\'re all caught up'), findsOneWidget);
    },
  );
}
