library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/company/data/candidate_radar_model.dart';

final _radarDio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 28),
  ),
);

class CompanyCandidateRadarNotifier extends AsyncNotifier<CandidateRadar> {
  CompanyCandidateRadarNotifier(this._jobId);

  final String _jobId;

  @override
  Future<CandidateRadar> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetch(token);
  }

  String _readTokenSync() {
    return ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
  }

  Future<CandidateRadar> _fetch(String token) async {
    try {
      final response = await _radarDio.get(
        'company/jobs/$_jobId/candidate-radar',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudo generar el radar IA.'
              : 'No se pudo generar el radar IA.',
        );
      }
      final data = body['data'];
      if (data is! Map<String, dynamic>) {
        throw Exception('Respuesta inesperada del servidor.');
      }
      return CandidateRadar.fromJson(data);
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo generar el radar IA.'),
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
    state = await AsyncValue.guard(() => _fetch(token));
  }
}

final companyCandidateRadarProvider =
    AsyncNotifierProvider.family<
      CompanyCandidateRadarNotifier,
      CandidateRadar,
      String
    >((jobId) => CompanyCandidateRadarNotifier(jobId));
