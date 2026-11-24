library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_coach_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';

final _coachDio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 26),
  ),
);

class ApplicationCoachNotifier extends AsyncNotifier<ApplicationCoach?> {
  ApplicationCoachNotifier(this._jobId);

  final String _jobId;

  @override
  Future<ApplicationCoach?> build() async {
    ref.watch(sessionProvider);
    ref.listen(studentProfileProvider, (previous, next) {
      if (previous != null && previous.asData?.value != next.asData?.value) {
        state = const AsyncData(null);
      }
    });
    return null;
  }

  String _readTokenSync() {
    return ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
  }

  Future<ApplicationCoach> _fetch(String token) async {
    try {
      final response = await _coachDio.get(
        'participants/jobs/$_jobId/application-coach',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudo generar el coach IA.'
              : 'No se pudo generar el coach IA.',
        );
      }
      final data = body['data'];
      if (data is! Map<String, dynamic>) {
        throw Exception('Respuesta inesperada del servidor.');
      }
      return ApplicationCoach.fromJson(data);
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo generar el coach IA.'),
      );
    }
  }

  Future<void> refresh() async {
    final token = _readTokenSync();
    if (token.isEmpty) {
      state = AsyncError(
        Exception('No autenticado. Inicia sesion nuevamente.'),
        StackTrace.current,
      );
      return;
    }
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      // Sólo se lee el perfil después de que la persona solicita orientación.
      final profile = await ref.read(studentProfileProvider.future);
      final result = await _fetch(token);
      if (_readTokenSync() != token ||
          ref.read(studentProfileProvider).asData?.value != profile) {
        throw Exception('El perfil o la sesión cambiaron. Vuelve a consultar.');
      }
      return result;
    });
  }
}

final applicationCoachProvider =
    AsyncNotifierProvider.family<
      ApplicationCoachNotifier,
      ApplicationCoach?,
      String
    >((jobId) => ApplicationCoachNotifier(jobId));
