library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

const _expiredSessionMessage = 'Tu sesion expiro. Inicia sesion nuevamente.';

bool isUnauthorizedError(Object error) {
  if (error is! DioException) return false;
  final statusCode = error.response?.statusCode;
  final payload = error.response?.data;
  final message = payload is Map
      ? [
          payload['message'],
          payload['error'],
        ].whereType<String>().join(' ').toLowerCase()
      : '';
  // Un fallo de credenciales al verificar la contraseña actual no revoca sesión.
  final credentialMismatch =
      message.contains('actual no es correcta') ||
      (message.contains('credenciales') && message.contains('invalid'));
  if (statusCode == 401) return !credentialMismatch;

  final code = payload is Map ? payload['code'] : null;
  // Reingresar permite iniciar el flujo obligatorio de cambio de contraseña.
  // Los demás 403 expresan permisos y deben conservar la sesión.
  return statusCode == 403 &&
      (code == 'PASSWORD_CHANGE_REQUIRED' || code == 'COMPANY_NOT_ENABLED');
}

Future<bool> logoutOnUnauthorized(Ref ref, Object error) async {
  if (!isUnauthorizedError(error)) {
    return false;
  }
  if (error is DioException) {
    final header = error.requestOptions.headers.entries
        .where((entry) => entry.key.toLowerCase() == 'authorization')
        .map((entry) => entry.value.toString())
        .firstOrNull;
    if (header != null && header.startsWith('Bearer ')) {
      return ref
          .read(sessionProvider.notifier)
          .logoutIfToken(header.substring(7));
    }
  }
  await ref.read(sessionProvider.notifier).logout();
  return true;
}

String authAwareMessage(
  Object error, {
  String fallback = 'Ha ocurrido un error inesperado.',
}) {
  if (isUnauthorizedError(error)) {
    return _expiredSessionMessage;
  }

  if (error is DioException) {
    final payload = error.response?.data;
    if (payload is Map<String, dynamic>) {
      final message = payload['message'];
      final backendError = payload['error'];

      if (message is String && message.trim().isNotEmpty) {
        return message.trim();
      }
      if (backendError is String && backendError.trim().isNotEmpty) {
        return backendError.trim();
      }
    }

    final dioMessage = error.message?.trim();
    if (dioMessage != null && dioMessage.isNotEmpty) {
      return dioMessage;
    }
  }

  if (error is Exception) {
    final clean = error.toString().replaceFirst('Exception: ', '').trim();
    if (clean.isNotEmpty) {
      return clean;
    }
  }

  return fallback;
}
