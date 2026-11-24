library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);
final companyApplicantsHttpProvider = Provider<Dio>((ref) => _dio);

class CompanyApplicantsNotifier extends AsyncNotifier<List<CompanyApplicant>> {
  CompanyApplicantsNotifier(this._jobId);

  final String _jobId;
  int _refreshRequest = 0;
  final _mutating = <String>{};
  bool _owns(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;
  void _ensureOwner(String token) {
    if (!_owns(token)) {
      throw StateError('La sesión cambió. Abre de nuevo los candidatos.');
    }
  }

  @override
  Future<List<CompanyApplicant>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetchApplicants(token);
  }

  Future<List<CompanyApplicant>> _fetchApplicants(String token) async {
    try {
      final response = await ref
          .read(companyApplicantsHttpProvider)
          .get(
            'company/jobs/$_jobId/applications',
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      final envelope = response.data;
      if (envelope is! Map<String, dynamic> || envelope['success'] != true) {
        throw Exception(
          (envelope is Map ? envelope['message'] : null) ??
              'No se pudieron cargar los candidatos.',
        );
      }

      final data = envelope['data'];
      if (data is! Map<String, dynamic>) {
        throw Exception('Respuesta inesperada del servidor.');
      }

      final applications = data['applications'];
      if (applications is! List) {
        throw Exception('No se encontraron candidatos para esta vacante.');
      }

      return applications
          .whereType<Map<String, dynamic>>()
          .map(CompanyApplicant.fromJson)
          .toList();
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar los candidatos.',
        ),
      );
    }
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

  String _extractErrorMessage(Object error) {
    return authAwareMessage(
      error,
      fallback: 'No se pudo completar la operacion.',
    );
  }

  Future<void> refresh({bool showLoading = true}) async {
    final token = _readTokenSync();
    await _refresh(token, showLoading: showLoading);
  }

  Future<void> _refresh(String token, {bool showLoading = true}) async {
    _ensureOwner(token);
    final request = ++_refreshRequest;
    if (showLoading) {
      state = const AsyncLoading();
    }
    final next = await AsyncValue.guard(() => _fetchApplicants(token));
    if (_owns(token) && request == _refreshRequest) {
      state = next;
    }
  }

  Future<void> updateStatus(String applicationId, String newStatus) async {
    final token = _readTokenSync();
    if (!_mutating.add(applicationId)) return;

    try {
      final response = await ref
          .read(companyApplicantsHttpProvider)
          .patch(
            'company/applications/$applicationId/status',
            data: {'status': newStatus},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        final msg = response.data is Map<String, dynamic>
            ? (response.data['message'] as String? ?? '')
            : '';
        throw Exception(
          msg.isNotEmpty ? msg : 'No se pudo actualizar el estado.',
        );
      }

      _ensureOwner(token);
      await _refresh(token, showLoading: false);
      _ensureOwner(token);
    } on DioException catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);

      // Surface backend 409 transition-conflict message directly in Spanish
      final responseData = error.response?.data;
      if (error.response?.statusCode == 409 &&
          responseData is Map<String, dynamic>) {
        final msg = responseData['message'] as String?;
        throw Exception(
          (msg != null && msg.isNotEmpty)
              ? msg
              : 'Transición de estado no permitida.',
        );
      }

      throw Exception(_extractErrorMessage(error));
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(_extractErrorMessage(error));
    } finally {
      _mutating.remove(applicationId);
    }
  }
}

final companyApplicantsProvider =
    AsyncNotifierProvider.family<
      CompanyApplicantsNotifier,
      List<CompanyApplicant>,
      String
    >((jobId) => CompanyApplicantsNotifier(jobId));
