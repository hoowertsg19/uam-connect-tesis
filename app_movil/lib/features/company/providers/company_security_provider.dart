library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);

class CompanySecurityService {
  CompanySecurityService(this._ref);

  final Ref _ref;

  bool _owns(String token) =>
      _ref.mounted && _ref.read(sessionProvider).asData?.value == token;

  // ── Flujo de configuración: verificar + cambiar desde sesión activa ──────

  Future<void> verifyCurrentPassword({required String currentPassword}) async {
    final token = await _ref.read(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('Tu sesión expiró. Inicia sesión nuevamente.');
    }

    try {
      final response = await _dio.post(
        'auth/verify-current-password',
        data: {'currentPassword': currentPassword},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (!_owns(token)) throw StateError('La sesión cambió.');
      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo verificar tu contraseña actual.',
        );
      }
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(_ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo verificar tu contraseña actual.',
        ),
      );
    }
  }

  Future<void> updatePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final token = await _ref.read(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('Tu sesión expiró. Inicia sesión nuevamente.');
    }

    try {
      final response = await _dio.patch(
        'auth/update-password',
        data: {'currentPassword': currentPassword, 'newPassword': newPassword},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo actualizar la contraseña. Inténtalo nuevamente.',
        );
      }
      if (!_owns(token)) {
        throw Exception('La sesión cambió durante la operación.');
      }
      final loggedOut = await _ref
          .read(sessionProvider.notifier)
          .logoutIfToken(token);
      if (!loggedOut) {
        throw Exception('La sesión cambió durante la operación.');
      }
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(_ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback:
              'No se pudo actualizar la contraseña. Inténtalo nuevamente.',
        ),
      );
    }
  }

  // ── Flujo de recuperación: sin sesión activa (público) ───────────────────

  /// Solicita el OTP al backend. No requiere JWT.
  Future<void> forgotPassword({required String email}) async {
    try {
      final response = await _dio.post(
        'auth/forgot-password',
        data: {'email': email},
      );
      if (response.statusCode != 200) {
        throw Exception(
          response.data['message'] ?? 'Error al enviar el código.',
        );
      }
    } on DioException catch (e) {
      final msg = e.response?.data['message'] as String?;
      throw Exception(msg ?? 'Error de red. Verifica tu conexión.');
    }
  }

  /// Valida que el OTP exista y no haya expirado. No lo consume.
  Future<void> verifyOtp({required String email, required String otp}) async {
    try {
      final response = await _dio.post(
        'auth/verify-otp',
        data: {'email': email, 'otp': otp},
      );
      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ?? 'Código inválido o expirado.',
        );
      }
    } on DioException catch (e) {
      final msg = e.response?.data['message'] as String?;
      throw Exception(msg ?? 'El código es inválido o ya expiró.');
    }
  }

  /// Cambia la contraseña usando el OTP como token.
  Future<void> resetPasswordWithOtp({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    try {
      final response = await _dio.post(
        'auth/reset-password',
        data: {'email': email, 'token': otp, 'newPassword': newPassword},
      );
      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ?? 'No se pudo restablecer la contraseña.',
        );
      }
      await _ref.read(sessionProvider.notifier).logout();
    } on DioException catch (e) {
      final msg = e.response?.data['message'] as String?;
      throw Exception(
        msg ?? 'No se pudo restablecer la contraseña. Inténtalo nuevamente.',
      );
    }
  }
}

final companySecurityServiceProvider = Provider<CompanySecurityService>(
  (ref) => CompanySecurityService(ref),
);
