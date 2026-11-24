library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_saved_job_model.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);
final studentSavedJobsDioProvider = Provider<Dio>((ref) => _dio);

class StudentSavedJobsNotifier extends AsyncNotifier<List<StudentSavedJob>> {
  Dio get _client => ref.read(studentSavedJobsDioProvider);
  final Map<String, Future<StudentSavedJobToggleResult>> _toggleFutures =
      <String, Future<StudentSavedJobToggleResult>>{};

  @override
  Future<List<StudentSavedJob>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('Sesión no disponible. Inicia sesión nuevamente.');
    }
    return _fetchSavedJobs(token);
  }

  String _readTokenSync() {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');

    if (token.isEmpty) {
      throw Exception('Sesión no disponible. Inicia sesión nuevamente.');
    }

    return token;
  }

  Future<List<StudentSavedJob>> refresh() async {
    final token = _readTokenSync();
    state = const AsyncLoading();

    try {
      final savedJobs = await _fetchSavedJobs(token);
      if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
        throw Exception('La sesión cambió durante la consulta.');
      }
      state = AsyncData(savedJobs);
      return savedJobs;
    } catch (error, stackTrace) {
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        state = AsyncError(error, stackTrace);
      }
      rethrow;
    }
  }

  Future<List<StudentSavedJob>> _fetchSavedJobs(String token) async {
    try {
      final response = await _client.get(
        'participants/jobs/saved',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ??
                    'No se pudieron cargar las vacantes guardadas.'
              : 'No se pudieron cargar las vacantes guardadas.',
        );
      }

      final raw = body['data'];
      if (raw is! List) {
        throw Exception('La respuesta del servidor no es válida.');
      }

      return raw
          .map(StudentSavedJob.tryParse)
          .whereType<StudentSavedJob>()
          .toList();
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar las vacantes guardadas.',
        ),
      );
    }
  }

  Future<StudentSavedJobToggleResult> toggleSaved(String jobId) {
    final normalizedJobId = jobId.trim();
    if (normalizedJobId.isEmpty) {
      return Future<StudentSavedJobToggleResult>.error(
        Exception('La vacante no es válida.'),
      );
    }

    final scope = '${_readTokenSync()}:$normalizedJobId';
    final running = _toggleFutures[scope];
    if (running != null) return running;

    final future = _toggleSaved(normalizedJobId);
    _toggleFutures[scope] = future;
    future.then<void>(
      (_) {
        _toggleFutures.remove(scope);
      },
      onError: (_, _) {
        _toggleFutures.remove(scope);
      },
    );
    return future;
  }

  Future<StudentSavedJobToggleResult> _toggleSaved(String jobId) async {
    try {
      final token = _readTokenSync();
      final response = await _client.post(
        'participants/jobs/$jobId/save',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
        throw Exception('La sesión cambió durante la operación.');
      }

      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudo actualizar la vacante guardada.'
              : 'No se pudo actualizar la vacante guardada.',
        );
      }

      final result = StudentSavedJobToggleResult.tryParse(
        body['data'],
        message: body['message'] as String?,
      );
      if (result == null) {
        throw Exception('La respuesta del servidor no es válida.');
      }

      if (result.saved) {
        final previousState = state;
        try {
          final savedJobs = await _fetchSavedJobs(token);
          if (!ref.mounted ||
              ref.read(sessionProvider).asData?.value != token) {
            throw Exception('La sesión cambió durante la consulta.');
          }
          state = AsyncData(savedJobs);
        } catch (_) {
          if (!ref.mounted ||
              ref.read(sessionProvider).asData?.value != token) {
            rethrow;
          }
          state = previousState;
        }
      } else {
        final current = state.value;
        if (current != null) {
          state = AsyncData(
            current.where((item) => item.jobId != result.jobId).toList(),
          );
        }
      }

      return result;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo actualizar la vacante guardada.',
        ),
      );
    }
  }
}

final studentSavedJobsProvider =
    AsyncNotifierProvider<StudentSavedJobsNotifier, List<StudentSavedJob>>(
      StudentSavedJobsNotifier.new,
    );
