library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_notification_model.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);
final companyNotificationsHttpProvider = Provider<Dio>((ref) => _dio);

class PendingDeletedCompanyNotification {
  const PendingDeletedCompanyNotification(
    this._ownerToken, {
    required this.notification,
    required this.index,
  });

  final CompanyNotification notification;
  final int index;
  final String _ownerToken;
}

class CompanyNotificationsNotifier
    extends AsyncNotifier<List<CompanyNotification>> {
  int _revision = 0;
  Dio get _client => ref.read(companyNotificationsHttpProvider);
  bool _owns(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;

  @override
  Future<List<CompanyNotification>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetchNotifications(token);
  }

  String _readTokenSync() {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');

    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    return token;
  }

  Future<List<CompanyNotification>> _fetchNotifications(String token) async {
    try {
      final response = await _client.get(
        'notifications',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudieron cargar las notificaciones.',
        );
      }

      final data = response.data['data'];
      if (data is! Map<String, dynamic>) {
        return const [];
      }

      final notifications = data['notifications'];
      if (notifications is! List) {
        return const [];
      }

      return notifications
          .whereType<Map<String, dynamic>>()
          .map(CompanyNotification.fromJson)
          .toList();
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar las notificaciones.',
        ),
      );
    }
  }

  Future<void> refresh() async {
    final token = _readTokenSync();
    final revision = ++_revision;
    state = const AsyncLoading();
    final next = await AsyncValue.guard(() => _fetchNotifications(token));
    if (_owns(token) && revision == _revision) state = next;
  }

  Future<void> markAsRead(String notificationId) async {
    final token = _readTokenSync();
    final current = state.asData?.value ?? const <CompanyNotification>[];
    final target = current
        .where((item) => item.id == notificationId)
        .firstOrNull;
    if (target == null || target.isRead) {
      return;
    }

    state = AsyncData(
      current
          .map(
            (item) =>
                item.id == notificationId ? item.copyWith(isRead: true) : item,
          )
          .toList(),
    );

    try {
      final response = await _client.patch(
        'notifications/$notificationId/read',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo marcar la notificacion como leida.',
        );
      }
    } catch (error) {
      if (_owns(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_owns(token)) {
          state = AsyncData(
            (state.asData?.value ?? const <CompanyNotification>[])
                .map(
                  (item) => item.id == notificationId
                      ? item.copyWith(isRead: false)
                      : item,
                )
                .toList(),
          );
        }
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo marcar la notificacion como leida.',
        ),
      );
    }
  }

  Future<void> markAllAsRead() async {
    final token = _readTokenSync();
    final current = state.asData?.value ?? const <CompanyNotification>[];
    if (current.isEmpty || current.every((item) => item.isRead)) {
      return;
    }

    state = AsyncData(
      current.map((item) => item.copyWith(isRead: true)).toList(),
    );

    try {
      final response = await _client.patch(
        'notifications/read-all',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudieron marcar todas como leidas.',
        );
      }
    } catch (error) {
      if (_owns(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_owns(token)) state = AsyncData(current);
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron marcar todas como leidas.',
        ),
      );
    }
  }

  PendingDeletedCompanyNotification? removeNotificationLocally(
    String notificationId,
  ) {
    final token = _readTokenSync();
    final current = state.asData?.value ?? const <CompanyNotification>[];
    final index = current.indexWhere((item) => item.id == notificationId);
    if (index == -1) return null;

    final removed = current[index];
    final updated = [...current]..removeAt(index);
    state = AsyncData(updated);

    return PendingDeletedCompanyNotification(
      token,
      notification: removed,
      index: index,
    );
  }

  void restoreNotificationLocally(PendingDeletedCompanyNotification pending) {
    if (!_owns(pending._ownerToken)) return;
    final current = state.asData?.value ?? const <CompanyNotification>[];
    if (current.any((item) => item.id == pending.notification.id)) {
      return;
    }

    final insertionIndex = pending.index < 0
        ? 0
        : (pending.index > current.length ? current.length : pending.index);

    final restored = [...current];
    restored.insert(insertionIndex, pending.notification);
    state = AsyncData(restored);
  }

  Future<void> commitDeleteNotification(
    PendingDeletedCompanyNotification pending,
  ) async {
    if (!_owns(pending._ownerToken)) return;
    final token = _readTokenSync();
    try {
      final response = await _client.delete(
        'notifications/${Uri.encodeComponent(pending.notification.id)}',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ?? 'No se pudo eliminar la notificacion.',
        );
      }
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo eliminar la notificacion.',
        ),
      );
    }
  }

  Future<void> deleteNotification(String notificationId) async {
    final pending = removeNotificationLocally(notificationId);
    if (pending == null) return;

    try {
      await commitDeleteNotification(pending);
    } catch (error) {
      restoreNotificationLocally(pending);
      rethrow;
    }
  }

  Future<void> clearAllNotifications() async {
    final token = _readTokenSync();
    final current = state.asData?.value ?? const <CompanyNotification>[];
    if (current.isEmpty) return;

    state = const AsyncData([]);

    try {
      final response = await _client.delete(
        'notifications/clear-all',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudieron limpiar las notificaciones.',
        );
      }
    } catch (error) {
      if (_owns(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_owns(token)) state = AsyncData(current);
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron limpiar las notificaciones.',
        ),
      );
    }
  }
}

final companyNotificationsProvider =
    AsyncNotifierProvider<
      CompanyNotificationsNotifier,
      List<CompanyNotification>
    >(CompanyNotificationsNotifier.new);

final unreadCompanyNotificationsCountProvider = Provider<int>((ref) {
  final asyncNotifications = ref.watch(companyNotificationsProvider);
  return asyncNotifications.when(
    loading: () => 0,
    error: (_, _) => 0,
    data: (items) => items.where((item) => !item.isRead).length,
  );
});

final companyNoticeProvider = FutureProvider.autoDispose
    .family<CompanyNotification, String>((ref, id) async {
      final token = await ref.watch(sessionProvider.future);
      bool owns() =>
          ref.mounted &&
          token.isNotEmpty &&
          ref.read(sessionProvider).asData?.value == token;
      if (!owns()) throw StateError('La sesión cambió.');
      final client = ref.read(companyNotificationsHttpProvider);
      final options = Options(headers: {'Authorization': 'Bearer $token'});
      final path = 'notifications/${Uri.encodeComponent(id)}';
      try {
        final response = await client.get(path, options: options);
        if (!owns()) throw StateError('La sesión cambió.');
        final notice = CompanyNotification.fromJson(
          response.data['data'] as Map<String, dynamic>,
        );
        if (!notice.isRead) {
          final marked = await client.patch('$path/read', options: options);
          if (!owns()) throw StateError('La sesión cambió.');
          if (marked.data['success'] != true) {
            throw StateError('Aviso no actualizado.');
          }
          ref.invalidate(companyNotificationsProvider);
        }
        return notice;
      } catch (error) {
        if (owns()) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    }, retry: (_, _) => null);
