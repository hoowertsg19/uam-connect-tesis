import 'package:dio/dio.dart';
import 'application_intent_store.dart';

class ApplicationAttemptPending implements Exception {
  final String state;
  const ApplicationAttemptPending(this.state);
  @override
  String toString() =>
      'La confirmación sigue pendiente. Reintenta para consultar el resultado; conservaremos la misma operación.';
}

class ApplicationAttemptFailed implements Exception {
  final String? code;
  const ApplicationAttemptFailed(this.code);
  @override
  String toString() => code == 'JOB_VERSION_CHANGED'
      ? 'La oportunidad tiene una nueva versión. Revisa los cambios.'
      : 'La postulación no se completó. Revisa los datos antes de iniciar otro intento.';
}

/// Reconciliar antes de enviar evita duplicados tras timeout posterior al commit.
class ApplicationSubmissionCoordinator {
  final Dio dio;
  final ApplicationIntentStore store;
  final Map<String, Future<dynamic>> _inFlight = {};
  ApplicationSubmissionCoordinator(this.dio, this.store);
  Future<dynamic> submit({
    required String userId,
    required String token,
    required String jobId,
    required String jobVersionId,
    required Future<dynamic> Function(ApplicationIntent) payload,
  }) {
    final scope = '$userId:$jobId';
    return _inFlight.putIfAbsent(
      scope,
      () =>
          _submit(userId, token, jobId, jobVersionId, payload).whenComplete(() {
            _inFlight.remove(scope);
          }),
    );
  }

  Future<dynamic> _definitive(String userId, String jobId, Map attempt) async {
    if (attempt['state'] == 'SUCCEEDED') {
      final id = attempt['applicationId'];
      if (id is! String || id.trim().isEmpty) {
        throw const ApplicationAttemptPending('UNKNOWN');
      }
      await store.finish(userId, jobId);
      return {
        'success': true,
        'message': 'Postulación confirmada.',
        'data': {'id': attempt['applicationId']},
      };
    }
    if (attempt['state'] == 'FAILED') {
      await store.finish(userId, jobId);
      throw ApplicationAttemptFailed(attempt['errorCode'] as String?);
    }
    throw ApplicationAttemptPending(attempt['state'] as String? ?? 'UNKNOWN');
  }

  Future<Map> _recover(
    ApplicationIntent intent,
    String token,
    String jobId,
  ) async {
    final response = await dio.post(
      'participants/application-attempts/${intent.id}/reconcile',
      data: {'jobId': jobId, 'jobVersionId': intent.jobVersionId},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    final body = response.data;
    if (body is! Map || body['success'] != true || body['data'] is! Map) {
      throw const ApplicationAttemptPending('UNKNOWN');
    }
    return body['data'] as Map;
  }

  /// Acción explícita: comprobar commit o cancelar de forma definitiva el UUID.
  /// Nunca crea una intención ni envía un CV o una postulación nueva.
  Future<dynamic> resolvePending({
    required String userId,
    required String token,
    required String jobId,
  }) {
    final scope = '$userId:$jobId';
    return _inFlight.putIfAbsent(scope, () async {
      try {
        final intent = await store.existing(userId, jobId);
        if (intent == null) {
          throw const ApplicationAttemptFailed('NO_PENDING_ATTEMPT');
        }
        return await _definitive(
          userId,
          jobId,
          await _recover(intent, token, jobId),
        );
      } finally {
        _inFlight.remove(scope);
      }
    });
  }

  Future<dynamic> _submit(
    String userId,
    String token,
    String jobId,
    String version,
    Future<dynamic> Function(ApplicationIntent) payload,
  ) async {
    final intent = await store.begin(userId, jobId, version);
    final options = Options(headers: {'Authorization': 'Bearer $token'});
    final route = 'participants/application-attempts/${intent.id}';
    Future<Map> reconcile() async {
      final Response<dynamic> response;
      try {
        response = await dio.get(
          route,
          queryParameters: {'jobId': jobId},
          options: options,
        );
      } on DioException catch (error) {
        final status = error.response?.statusCode;
        if (status == null || status >= 500) {
          throw const ApplicationAttemptPending('UNKNOWN');
        }
        rethrow;
      }
      final body = response.data;
      if (body is! Map || body['success'] != true || body['data'] is! Map) {
        throw const ApplicationAttemptPending('UNKNOWN');
      }
      return body['data'] as Map;
    }

    final prior = await reconcile();
    if (prior['state'] != 'UNKNOWN') return _definitive(userId, jobId, prior);
    // Si la vacante cambió mientras estaba sin conexión, la operación anterior
    // se conserva hasta conocer su resultado. Nunca confirmar otra versión a ciegas.
    if (intent.jobVersionId != version) {
      return _definitive(userId, jobId, await _recover(intent, token, jobId));
    }
    try {
      final response = await dio.post(
        'participants/jobs/$jobId/apply',
        data: await payload(intent),
        options: options,
      );
      final body = response.data;
      final data = body is Map ? body['data'] : null;
      final id = data is Map ? data['applicationId'] : null;
      if (body is! Map ||
          body['success'] != true ||
          id is! String ||
          id.trim().isEmpty) {
        return _definitive(userId, jobId, await reconcile());
      }
      await store.finish(userId, jobId);
      return body;
    } on DioException catch (error) {
      // También un conflicto puede representar una petición aún en proceso.
      // Solamente SUCCEEDED/FAILED permiten descartar la intención persistida.
      final attempt = await reconcile();
      if (attempt['state'] == 'UNKNOWN' && error.response?.statusCode != null) {
        rethrow;
      }
      return _definitive(userId, jobId, attempt);
    }
  }
}
