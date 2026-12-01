import 'package:afab_mobile/core/theme/appearance_settings.dart';
import 'package:afab_mobile/features/auth/domain/auth_notifier.dart';
import 'package:afab_mobile/features/notifications/data/notification_dto.dart';
import 'package:afab_mobile/features/notifications/data/notifications_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class NotificationsNotifier extends AsyncNotifier<NotificationsResponseDto> {
  String _resolveLang({bool watch = false}) {
    return watch
        ? ref.watch(localeNotifierProvider.select((l) => l.languageCode))
        : ref.read(localeNotifierProvider).languageCode;
  }

  @override
  Future<NotificationsResponseDto> build() async {
    final session = ref.watch(authNotifierProvider);
    final lang = _resolveLang(watch: true);
    if (!session.isAuthenticated ||
        session.needsEmailVerification ||
        session.needsOnboarding) {
      return const NotificationsResponseDto(unreadCount: 0, notifications: []);
    }
    return ref
        .read(notificationsRepositoryProvider)
        .fetchNotifications(lang: lang);
  }

  Future<void> refresh() async {
    final lang = _resolveLang();
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () => ref
          .read(notificationsRepositoryProvider)
          .fetchNotifications(lang: lang),
    );
  }

  Future<void> markRead(String id) async {
    final next = await ref
        .read(notificationsRepositoryProvider)
        .markRead(id, lang: _resolveLang());
    state = AsyncValue.data(next);
  }

  Future<void> markAllRead() async {
    final next = await ref
        .read(notificationsRepositoryProvider)
        .markAllRead(lang: _resolveLang());
    state = AsyncValue.data(next);
  }

  Future<void> dismiss(String id) async {
    final previous = state.value;
    if (previous != null) {
      final filtered =
          previous.notifications.where((n) => n.id != id).toList();
      final nextUnread = filtered.where((n) => !n.read).length;
      state = AsyncValue.data(
        NotificationsResponseDto(
          unreadCount: nextUnread,
          notifications: filtered,
        ),
      );
    }
    try {
      final next = await ref
          .read(notificationsRepositoryProvider)
          .dismiss(id, lang: _resolveLang());
      state = AsyncValue.data(next);
    } catch (_) {
      if (previous != null) {
        state = AsyncValue.data(previous);
      }
    }
  }

  Future<void> clearRead() async {
    final next = await ref
        .read(notificationsRepositoryProvider)
        .clearRead(lang: _resolveLang());
    state = AsyncValue.data(next);
  }
}

final notificationsProvider =
    AsyncNotifierProvider<NotificationsNotifier, NotificationsResponseDto>(
  NotificationsNotifier.new,
);

final unreadNotificationCountProvider = Provider<int>((ref) {
  return ref.watch(notificationsProvider).value?.unreadCount ?? 0;
});
