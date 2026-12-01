import 'dart:ui' show PlatformDispatcher;

import 'package:afab_mobile/core/storage/prefs_store.dart';
import 'package:dio/dio.dart';

/// Holds the active business UUID in RAM so `TenantInterceptor` can synchronously
/// attach `X-Business-Id` to all business-scoped API requests.
class ActiveBusinessHolder {
  String? _businessId;

  String? get businessId => _businessId;

  void setBusinessId(String? id) {
    _businessId = (id == null || id.trim().isEmpty) ? null : id.trim();
  }

  void clear() {
    _businessId = null;
  }
}

class TenantInterceptor extends Interceptor {
  TenantInterceptor(this._holder);

  final ActiveBusinessHolder _holder;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    if (!options.path.contains('/auth/') &&
        !options.headers.containsKey('X-Business-Id')) {
      final id = _holder.businessId;
      if (id != null && id.isNotEmpty) {
        options.headers['X-Business-Id'] = id;
      }
    }
    handler.next(options);
  }
}

/// Attaches `Accept-Language` reflecting the user's active locale setting
/// (falling back to OS locale) so localized backend endpoints always match the UI.
class LocaleInterceptor extends Interceptor {
  LocaleInterceptor(this._prefsStore);

  final PrefsStore _prefsStore;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    final saved = _prefsStore.getLocaleCode();
    final String lang;
    if (saved == 'ar') {
      lang = 'ar';
    } else if (saved == null || saved.isEmpty || saved == 'system') {
      lang = PlatformDispatcher.instance.locale.languageCode == 'ar'
          ? 'ar'
          : 'en';
    } else {
      lang = 'en';
    }
    options.headers.putIfAbsent('Accept-Language', () => lang);
    handler.next(options);
  }
}
