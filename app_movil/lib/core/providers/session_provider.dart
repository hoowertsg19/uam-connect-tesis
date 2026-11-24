/// lib/core/providers/session_provider.dart
///
/// Fuente única de verdad para la sesión de la empresa.
///
/// Responsabilidades:
///   1. Al iniciar la app → lee el JWT del adaptador de la plataforma.
///   2. Al hacer login/onboarding → persiste el JWT en storage + memoria.
///   3. Al cerrar sesión → elimina el JWT de storage + memoria.
///   4. El GoRouter lo observa (refreshListenable) para redirigir.

library;

import '../services/push_notifications.dart';

import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/session_store.dart';
import '../services/session_signals.dart';
import 'package:dio/dio.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'startup_provider.dart';

class SessionUnavailable implements Exception {
  const SessionUnavailable();
}

class SessionInvalid implements Exception {
  const SessionInvalid();
}

class SessionReviewRequired implements Exception {
  const SessionReviewRequired(this.token);
  final String token;
}

class SessionEmailRequired implements Exception {
  const SessionEmailRequired(this.requestId);
  final String? requestId;
}

Future<Map<String, dynamic>> verifyStoredSession(Dio dio, String token) async {
  try {
    final response = await dio.get(
      'auth/me',
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    final body = response.data;
    if (body is! Map || body['success'] != true || body['data'] is! Map) {
      throw const SessionUnavailable();
    }
    return Map<String, dynamic>.from(body['data'] as Map);
  } on DioException catch (error) {
    if (error.response?.statusCode == 401) throw const SessionInvalid();
    throw const SessionUnavailable();
  }
}

Future<void> _setNativeCvSession(String? token) async {
  if (!kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS)) {
    await const MethodChannel(
      'uam_connect/cv_opener',
    ).invokeMethod<void>('setSession', {'token': token});
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SessionNotifier — AsyncNotifier<String> (token o '' si no hay sesión)
// ═══════════════════════════════════════════════════════════════════════════
class SessionNotifier extends AsyncNotifier<String>
    with ChangeNotifier /* para compat. con GoRouter refreshListenable */ {
  Future<void> _storageTail = Future.value();
  SessionStore get _store => ref.read(sessionStoreProvider);
  Future<T> _withStorageLock<T>(Future<T> Function() action) async {
    final previous = _storageTail;
    final done = Completer<void>();
    _storageTail = done.future;
    await previous;
    try {
      return await action();
    } finally {
      done.complete();
    }
  }

  // ── build: lectura inicial desde disco ──────────────────────────────────
  @override
  Future<String> build() async {
    if (!kIsWeb && _store is LegacySessionStore) {
      final subscription = LegacySessionStore.rotations.listen((pair) {
        if (ref.mounted && state.asData?.value == pair.$1) {
          state = AsyncData(pair.$2);
          notifyListeners();
        }
      });
      ref.onDispose(subscription.cancel);
    }
    await ref.watch(startupProvider.future);
    String stored;
    try {
      stored = await _store.read().timeout(const Duration(seconds: 5)) ?? '';
    } catch (_) {
      throw const SessionUnavailable();
    }
    if (stored.isEmpty) return '';
    if (kDebugMode &&
        !(await ApiConfig.isStoredSessionCompatibleWithCurrentServer())) {
      await _withStorageLock(() async {
        final latest = await _store.read();
        if (latest == stored) {
          await _setNativeCvSession(null);
          try {
            await _store.delete();
          } catch (_) {}
          await ApiConfig.clearAuthenticatedSessionOrigin();
        }
      });
      return '';
    }
    final dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 12),
      ),
    );
    try {
      final info = await verifyStoredSession(dio, stored);
      final latest = await _store.read();
      if (latest != stored) return await build();
      if (info['requiresEmailVerification'] == true) {
        throw SessionEmailRequired(info['verificationRequestId'] as String?);
      }
      if (info['requiresRegistrationReview'] == true) {
        throw SessionReviewRequired(stored);
      }
      final stillCurrent = await _withStorageLock(() async {
        if (await _store.read() != stored) return false;
        await _setNativeCvSession(stored);
        await ApiConfig.recordAuthenticatedSessionOrigin();
        return true;
      });
      return stillCurrent ? stored : await build();
    } on SessionInvalid {
      final latest = await _withStorageLock(() async {
        final latest = await _store.read();
        if (latest == stored) {
          await _setNativeCvSession(null);
          await _store.delete();
          await ApiConfig.clearAuthenticatedSessionOrigin();
          return '';
        }
        return latest ?? '';
      });
      return latest.isEmpty ? '' : await build();
    } finally {
      dio.close(force: true);
    }
  }

  // ── Guardar token (login / onboarding) ──────────────────────────────────
  Future<void> setToken(String token, {String? refreshToken}) async {
    await _withStorageLock(() async {
      await _setNativeCvSession(token);
      try {
        final store = _store;
        if (!kIsWeb && store is LegacySessionStore && refreshToken != null) {
          await store.savePair(token, refreshToken, ApiConfig.baseUrl);
        } else {
          await store.write(token);
        }
      } on SessionStorageUnavailable {
        _hideUnavailableWebSession();
        throw const SessionUnavailable();
      }
      await ApiConfig.recordAuthenticatedSessionOrigin();
      state = AsyncData(token);
      // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
      notifyListeners();
      ref.read(sessionSignalsProvider).notifyChange();
    });
  }

  // ── Obtener token actual de forma sincrónica ─────────────────────────────
  String get currentToken =>
      state.when(data: (t) => t, loading: () => '', error: (e, s) => '');

  // ── Cerrar sesión ────────────────────────────────────────────────────────
  Future<void> _revokeNative() async {
    final store = _store;
    if (!kIsWeb && store is LegacySessionStore) {
      final base = ApiConfig.baseUrl;
      final transport = ApiConfig.sessionTransport(base);
      try {
        await store.revoke(base, transport);
      } on DioException {
        throw const SessionUnavailable();
      } finally {
        transport.close();
      }
    }
  }

  Future<void> logout() async {
    await _withStorageLock(() async {
      await ref
          .read(pushServiceProvider)
          .detachSession(state.asData?.value ?? '');
      await _revokeNative();
      await _setNativeCvSession(null);
      try {
        await _store.delete();
      } catch (_) {
        // No fingir cierre persistente ni dejar información privada visible.
        state = AsyncError(const SessionUnavailable(), StackTrace.current);
        notifyListeners();
        if (kIsWeb) ref.read(sessionSignalsProvider).notifyChange();
        throw const SessionUnavailable();
      }
      await ApiConfig.clearAuthenticatedSessionOrigin();
      state = const AsyncData('');
      // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
      notifyListeners();
      ref.read(sessionSignalsProvider).notifyChange();
    });
  }

  Future<bool> logoutIfToken(String expected, {bool revoke = false}) async {
    if (state.asData?.value != expected) return false;
    return _withStorageLock(() async {
      String? stored;
      try {
        stored = await _store.read();
      } on SessionStorageUnavailable {
        // Una sesión web que no puede comprobarse deja de ser utilizable.
        try {
          await _store.delete();
        } catch (_) {
          // La invalidación por pestaña precede al borrado del registro.
        }
        _hideUnavailableWebSession();
        throw const SessionUnavailable();
      }
      if (stored != expected || state.asData?.value != expected) return false;
      await ref
          .read(pushServiceProvider)
          .detachSession(state.asData?.value ?? '');
      if (revoke) await _revokeNative();
      await _setNativeCvSession(null);
      try {
        await _store.delete();
      } on SessionStorageUnavailable {
        _hideUnavailableWebSession();
        throw const SessionUnavailable();
      }
      await ApiConfig.clearAuthenticatedSessionOrigin();
      state = const AsyncData('');
      notifyListeners();
      ref.read(sessionSignalsProvider).notifyChange();
      return true;
    });
  }

  /// Limpia la sesión local cuando cambia el servidor en DEBUG sin enviar
  /// peticiones ni reutilizar el JWT emitido por el backend anterior.
  Future<void> clearForServerSwitch() async {
    await _withStorageLock(() async {
      await _setNativeCvSession(null);
      try {
        await _store.delete();
      } catch (_) {
        // Si falla la limpieza física, ocultamos la sesión en memoria.
      }
      await ApiConfig.clearAuthenticatedSessionOrigin();
      if (!ref.mounted) return;
      state = const AsyncData('');
      // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
      notifyListeners();
      ref.read(sessionSignalsProvider).notifyChange();
    });
  }

  Future<void> revalidate() async {
    final token = state.asData?.value ?? '';
    if (token.isEmpty) return;
    if (kDebugMode &&
        !(await ApiConfig.isStoredSessionCompatibleWithCurrentServer())) {
      await clearForServerSwitch();
      return;
    }
    final dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 12),
      ),
    );
    try {
      final info = await verifyStoredSession(dio, token);
      if (!ref.mounted || state.asData?.value != token) return;
      if (info['requiresEmailVerification'] == true) {
        state = AsyncError(
          SessionEmailRequired(info['verificationRequestId'] as String?),
          StackTrace.current,
        );
      } else if (info['requiresRegistrationReview'] == true) {
        state = AsyncError(SessionReviewRequired(token), StackTrace.current);
      }
    } on SessionInvalid {
      await logoutIfToken(token);
    } catch (error, stack) {
      if (ref.mounted && state.asData?.value == token) {
        state = AsyncError(error, stack);
      }
    } finally {
      dio.close(force: true);
    }
  }

  void _hideUnavailableWebSession() {
    state = AsyncError(const SessionUnavailable(), StackTrace.current);
    notifyListeners();
    if (kIsWeb) ref.read(sessionSignalsProvider).notifyChange();
  }

  /// Revalida la sesión de esta pestaña. Una señal remota no cambia su dueño.
  /// Si cambia el registro local, se descarta la vista privada antes de restaurar.
  Future<void> synchronizeFromStorage({
    bool revalidateUnchanged = false,
  }) async {
    final verify = await _withStorageLock<String?>(() async {
      try {
        final stored =
            await _store.read().timeout(const Duration(seconds: 5)) ?? '';
        if (!ref.mounted) return null;
        if (stored == state.asData?.value) {
          return revalidateUnchanged && stored.isNotEmpty ? stored : null;
        }
        state = const AsyncLoading();
        notifyListeners();
        ref.invalidateSelf();
      } catch (_) {
        if (!ref.mounted) return null;
        state = AsyncError(const SessionUnavailable(), StackTrace.current);
        notifyListeners();
      }
      return null;
    });
    // Fuera del lock: una respuesta 401 puede requerir borrar la sesión.
    if (verify != null && ref.mounted && state.asData?.value == verify) {
      try {
        await revalidate();
      } on SessionUnavailable {
        // logoutIfToken ya bloqueó el acceso privado al fallar el borrado.
      }
    }
  }
}

/// Provider global — usado por router, dashboard y login screens.
final sessionProvider = AsyncNotifierProvider<SessionNotifier, String>(
  SessionNotifier.new,
);

Future<String> readStoredSessionToken() async {
  try {
    final token =
        await currentSessionStore.read().timeout(const Duration(seconds: 5)) ??
        '';
    final store = currentSessionStore;
    if (kIsWeb ||
        store is! LegacySessionStore ||
        !LegacySessionStore.hasSession(token)) {
      return token;
    }
    final base = ApiConfig.baseUrl;
    final transport = ApiConfig.sessionTransport(base);
    try {
      return await store.accessFor(token, base, transport);
    } finally {
      transport.close();
    }
  } catch (_) {
    return '';
  }
}

String? sessionHomeRouteForToken(String token) {
  return switch (sessionRoleFromToken(token)) {
    'COMPANY' => '/company-dashboard',
    'STUDENT' || 'ALUMNI' => '/student-dashboard',
    _ => null,
  };
}

String? sessionRoleFromToken(String token) {
  final parts = token.split('.');
  if (parts.length < 2) return null;

  try {
    final normalizedPayload = base64Url.normalize(parts[1]);
    final decodedPayload = utf8.decode(base64Url.decode(normalizedPayload));
    final payload = jsonDecode(decodedPayload);
    if (payload is! Map<String, dynamic>) return null;
    return payload['role']?.toString().toUpperCase();
  } catch (_) {
    return null;
  }
}

/// Identificador para particionar UI local; la autorización sigue en la API.
String? sessionAccountIdFromToken(String token) {
  try {
    final payload = jsonDecode(
      utf8.decode(base64Url.decode(base64Url.normalize(token.split('.')[1]))),
    );
    if (payload is! Map) return null;
    final id = payload['userId'] ?? payload['id'];
    return id is String && id.isNotEmpty && id.length <= 128 ? id : null;
  } catch (_) {
    return null;
  }
}
