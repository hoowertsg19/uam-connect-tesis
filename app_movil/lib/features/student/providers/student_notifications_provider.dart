library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);

class StudentNotificationsNotifier
    extends AsyncNotifier<List<StudentNotification>> {
  @override
  Future<List<StudentNotification>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesión nuevamente.');
    }
    return _fetchNotifications(token);
  }

  String _readTokenSync() {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');

    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesión nuevamente.');
    }

    return token;
  }

  Future<List<StudentNotification>> _fetchNotifications(String token) async {
    try {
      final response = await _dio.get(
        'notifications',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data is Map<String, dynamic>
              ? (response.data['message'] ??
                    'No se pudieron cargar las notificaciones.')
              : 'No se pudieron cargar las notificaciones.',
        );
      }

      final data = response.data['data'];
      if (data is! Map<String, dynamic>) {
        throw Exception('Respuesta inesperada del servidor.');
      }

      final notifications = data['notifications'];
      if (notifications is! List) {
        throw Exception('Formato de notificaciones inesperado.');
      }

      return notifications
          .whereType<Map<String, dynamic>>()
          .map(StudentNotification.fromJson)
          .toList();
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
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
    state = const AsyncLoading();
    final next = await AsyncValue.guard(() => _fetchNotifications(token));
    if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
      state = next;
    }
  }

  Future<void> markAsRead(String notificationId) async {
    final current = state.value ?? const <StudentNotification>[];
    final target = current
        .where((item) => item.id == notificationId)
        .firstOrNull;
    if (target == null || target.isRead) return;

    state = AsyncData(
      current
          .map(
            (item) =>
                item.id == notificationId ? item.copyWith(isRead: true) : item,
          )
          .toList(),
    );

    final token = _readTokenSync();
    try {
      final response = await _dio.patch(
        'notifications/$notificationId/read',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data is Map<String, dynamic>
              ? (response.data['message'] ??
                    'No se pudo marcar la notificación como leída.')
              : 'No se pudo marcar la notificación como leída.',
        );
      }
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        final latest = state.value ?? const <StudentNotification>[];
        state = AsyncData(
          latest
              .map(
                (item) => item.id == notificationId
                    ? item.copyWith(isRead: false)
                    : item,
              )
              .toList(),
        );
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo marcar la notificación como leída.',
        ),
      );
    }
  }

  Future<void> markAllAsRead() async {
    final current = state.value ?? const <StudentNotification>[];
    if (current.isEmpty || current.every((item) => item.isRead)) return;

    state = AsyncData(
      current.map((item) => item.copyWith(isRead: true)).toList(),
    );

    final token = _readTokenSync();
    try {
      final response = await _dio.patch(
        'notifications/read-all',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data is Map<String, dynamic>
              ? (response.data['message'] ??
                    'No se pudieron marcar todas como leídas.')
              : 'No se pudieron marcar todas como leídas.',
        );
      }
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        final unreadIds = current
            .where((item) => !item.isRead)
            .map((item) => item.id)
            .toSet();
        final latest = state.value ?? const <StudentNotification>[];
        state = AsyncData(
          latest
              .map(
                (item) => unreadIds.contains(item.id)
                    ? item.copyWith(isRead: false)
                    : item,
              )
              .toList(),
        );
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron marcar todas como leídas.',
        ),
      );
    }
  }

  /// Optimistically removes [notificationId] from local state, then calls the
  /// DELETE endpoint. Rolls back if the request fails.
  Future<void> deleteNotification(String notificationId) async {
    final current = state.value ?? const <StudentNotification>[];
    final index = current.indexWhere((item) => item.id == notificationId);
    if (index == -1) return;

    final removed = current[index];
    final updated = [...current]..removeAt(index);
    state = AsyncData(updated);

    final token = _readTokenSync();
    try {
      final response = await _dio.delete(
        'notifications/$notificationId',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data is Map<String, dynamic>
              ? (response.data['message'] ??
                    'No se pudo eliminar la notificación.')
              : 'No se pudo eliminar la notificación.',
        );
      }
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      // Restore: insert back at original position (list may have changed).
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        final current2 = state.value ?? <StudentNotification>[];
        if (!current2.any((item) => item.id == notificationId)) {
          final insertAt = index <= current2.length ? index : current2.length;
          state = AsyncData([...current2]..insert(insertAt, removed));
        }
      }
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo eliminar la notificación.',
        ),
      );
    }
  }
}

final studentNotificationsProvider =
    AsyncNotifierProvider<
      StudentNotificationsNotifier,
      List<StudentNotification>
    >(StudentNotificationsNotifier.new);

final unreadStudentNotificationsCountProvider = Provider<int>((ref) {
  return ref
      .watch(studentNotificationsProvider)
      .when(
        loading: () => 0,
        error: (_, _) => 0,
        data: (items) => items.where((item) => !item.isRead).length,
      );
});
