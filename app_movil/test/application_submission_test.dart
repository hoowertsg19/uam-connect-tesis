import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_submission_coordinator.dart';

class ScriptedAdapter implements HttpClientAdapter {
  final Future<Map<String, dynamic>> Function(RequestOptions) handle;
  ScriptedAdapter(this.handle);
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async => ResponseBody.fromString(
    jsonEncode({'success': true, 'data': await handle(request)}),
    200,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );
  @override
  void close({bool force = false}) {}
}

ApplicationIntentStore memoryStore(Map<String, String> saved) =>
    ApplicationIntentStore(
      read: (k) async => saved[k],
      write: (k, v) async {
        saved[k] = v;
      },
      remove: (k) async {
        saved.remove(k);
      },
    );
void main() {
  test(
    'intentos pendientes enumeran solo la cuenta y reconocen entradas dañadas',
    () async {
      final saved = <String, String>{};
      final store = ApplicationIntentStore(
        read: (k) async => saved[k],
        write: (k, v) async {
          saved[k] = v;
        },
        remove: (k) async {
          saved.remove(k);
        },
        readAll: () async => Map.of(saved),
      );
      await store.begin('u1', 'j1', 'v1');
      await store.begin('u2', 'j2', 'v2');
      saved['application_intent_u1_bad'] = 'invalid';
      final items = await store.listForUser('u1');
      expect(items.map((item) => item.jobId).toSet(), {'j1', 'bad'});
      expect(items.singleWhere((item) => item.jobId == 'bad').intent, isNull);
      expect(items.singleWhere((item) => item.jobId == 'j1').intent, isNotNull);
    },
  );
  test('conflicto 409 con intento pendiente conserva UUID', () async {
    final saved = <String, String>{};
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
    var submitted = false;
    dio.httpClientAdapter = ScriptedAdapter((request) async {
      if (request.method == 'GET') {
        return {'state': submitted ? 'PENDING' : 'UNKNOWN'};
      }
      submitted = true;
      throw DioException(
        requestOptions: request,
        response: Response(
          requestOptions: request,
          statusCode: 409,
          data: {'code': 'APPLICATION_ATTEMPT_PENDING'},
        ),
        type: DioExceptionType.badResponse,
      );
    });
    final coordinator = ApplicationSubmissionCoordinator(
      dio,
      memoryStore(saved),
    );
    await expectLater(
      coordinator.submit(
        userId: 'u1',
        token: 'token',
        jobId: 'j1',
        jobVersionId: 'v1',
        payload: (intent) async => {'idempotencyId': intent.id},
      ),
      throwsA(isA<ApplicationAttemptPending>()),
    );
    expect(saved, isNotEmpty);
  });
  test('UNKNOWN con versión cambiada no elimina intención anterior', () async {
    final saved = <String, String>{};
    final store = memoryStore(saved);
    final original = await store.begin('u1', 'j1', 'v1');
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
    dio.httpClientAdapter = ScriptedAdapter(
      (request) async => {'state': 'UNKNOWN'},
    );
    final coordinator = ApplicationSubmissionCoordinator(dio, store);
    await expectLater(
      coordinator.submit(
        userId: 'u1',
        token: 'token',
        jobId: 'j1',
        jobVersionId: 'v2',
        payload: (intent) async => {},
      ),
      throwsA(isA<ApplicationAttemptPending>()),
    );
    expect((await store.begin('u1', 'j1', 'v2')).id, original.id);
  });
  test('si también falla la consulta se conserva la intención original', () async {
    final saved = <String, String>{};
    final store = memoryStore(saved);
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
    var posts = 0;
    dio.httpClientAdapter = ScriptedAdapter((request) async {
      if (request.method == 'POST') posts++;
      if (posts == 0) return {'state': 'UNKNOWN'};
      throw DioException(
        requestOptions: request,
        type: DioExceptionType.connectionError,
      );
    });
    final coordinator = ApplicationSubmissionCoordinator(dio, store);
    final original = await store.begin('u1', 'j1', 'v1');
    Future<dynamic> submit() => coordinator.submit(
      userId: 'u1',
      token: 'token',
      jobId: 'j1',
      jobVersionId: 'v1',
      payload: (intent) async => {'idempotencyId': intent.id},
    );
    await expectLater(submit(), throwsA(isA<ApplicationAttemptPending>()));
    await expectLater(submit(), throwsA(isA<ApplicationAttemptPending>()));
    expect(posts, 1);
    expect((await store.existing('u1', 'j1'))?.id, original.id);
  });

  test('timeout posterior al commit se confirma sin volver a enviar', () async {
    final saved = <String, String>{};
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
    var committed = false;
    var posts = 0;
    dio.httpClientAdapter = ScriptedAdapter((request) async {
      if (request.method == 'GET') {
        return {
          'state': committed ? 'SUCCEEDED' : 'UNKNOWN',
          'applicationId': 'a1',
        };
      }
      posts++;
      expect(request.data['cvDocumentId'], 'own-doc');
      committed = true;
      throw DioException(
        requestOptions: request,
        type: DioExceptionType.receiveTimeout,
      );
    });
    final coordinator = ApplicationSubmissionCoordinator(
      dio,
      memoryStore(saved),
    );
    final result = await coordinator.submit(
      userId: 'u1',
      token: 'token',
      jobId: 'j1',
      jobVersionId: 'v1',
      payload: (intent) async => {
        'idempotencyId': intent.id,
        'jobVersionId': intent.jobVersionId,
        'cvDocumentId': 'own-doc',
      },
    );
    expect(result['data']['id'], 'a1');
    expect(posts, 1);
    expect(saved, isEmpty);
  });
  test(
    'doble toque comparte operación; reintento tras reinicio conserva UUID',
    () async {
      final saved = <String, String>{};
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      var state = 'UNKNOWN';
      final ids = <String>[];
      dio.httpClientAdapter = ScriptedAdapter((request) async {
        if (request.method == 'GET') return {'state': state};
        ids.add(request.data['idempotencyId'] as String);
        state = 'PENDING';
        throw DioException(
          requestOptions: request,
          type: DioExceptionType.receiveTimeout,
        );
      });
      final coordinator = ApplicationSubmissionCoordinator(
        dio,
        memoryStore(saved),
      );
      Future<dynamic> send(ApplicationSubmissionCoordinator c) => c.submit(
        userId: 'u1',
        token: 'token',
        jobId: 'j1',
        jobVersionId: 'v1',
        payload: (intent) async => {
          'idempotencyId': intent.id,
          'jobVersionId': intent.jobVersionId,
        },
      );
      final first = send(coordinator);
      final second = send(coordinator);
      await expectLater(first, throwsA(isA<ApplicationAttemptPending>()));
      await expectLater(second, throwsA(isA<ApplicationAttemptPending>()));
      expect(ids.length, 1);
      final storedId = (jsonDecode(saved.values.single) as Map)['id'];
      expect(storedId, ids.single);
      state = 'UNKNOWN';
      await expectLater(
        send(ApplicationSubmissionCoordinator(dio, memoryStore(saved))),
        throwsA(isA<ApplicationAttemptPending>()),
      );
      expect(ids, [storedId, storedId]);
    },
  );
  test(
    'UNKNOWN versión anterior se resuelve sin enviar CV ni crear otra intención',
    () async {
      final saved = <String, String>{};
      final store = memoryStore(saved);
      final original = await store.begin('u1', 'j1', 'v1');
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      var recovery = 0;
      var payloads = 0;
      dio.httpClientAdapter = ScriptedAdapter((request) async {
        if (request.method == 'GET') return {'state': 'UNKNOWN'};
        expect(
          request.path,
          'participants/application-attempts/${original.id}/reconcile',
        );
        expect(request.data, {'jobId': 'j1', 'jobVersionId': 'v1'});
        recovery++;
        return {'state': 'FAILED', 'errorCode': 'JOB_VERSION_CHANGED'};
      });
      await expectLater(
        ApplicationSubmissionCoordinator(dio, store).submit(
          userId: 'u1',
          token: 'token',
          jobId: 'j1',
          jobVersionId: 'v2',
          payload: (intent) async {
            payloads++;
            return {};
          },
        ),
        throwsA(
          isA<ApplicationAttemptFailed>().having(
            (e) => e.code,
            'code',
            'JOB_VERSION_CHANGED',
          ),
        ),
      );
      expect(recovery, 1);
      expect(payloads, 0);
      expect(saved, isEmpty);
    },
  );
  test(
    'resolución explícita confirma una postulación ya comprometida sin reenviar',
    () async {
      final saved = <String, String>{};
      final store = memoryStore(saved);
      final original = await store.begin('u1', 'j1', 'v1');
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      dio.httpClientAdapter = ScriptedAdapter((request) async {
        expect(request.method, 'POST');
        expect(
          request.path,
          'participants/application-attempts/${original.id}/reconcile',
        );
        expect(request.data, {'jobId': 'j1', 'jobVersionId': 'v1'});
        return {'state': 'SUCCEEDED', 'applicationId': 'a1'};
      });
      final result = await ApplicationSubmissionCoordinator(
        dio,
        store,
      ).resolvePending(userId: 'u1', token: 'token', jobId: 'j1');
      expect(result['data']['id'], 'a1');
      expect(saved, isEmpty);
    },
  );
  test(
    'POST incompleto reconcilia sin fingir éxito ni borrar el UUID',
    () async {
      final saved = <String, String>{};
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      var reads = 0;
      dio.httpClientAdapter = ScriptedAdapter((request) async {
        if (request.method == 'GET') {
          return {'state': reads++ == 0 ? 'UNKNOWN' : 'PENDING'};
        }
        return {};
      });
      await expectLater(
        ApplicationSubmissionCoordinator(dio, memoryStore(saved)).submit(
          userId: 'u1',
          token: 'token',
          jobId: 'j1',
          jobVersionId: 'v1',
          payload: (intent) async => {},
        ),
        throwsA(isA<ApplicationAttemptPending>()),
      );
      expect(reads, 2);
      expect(saved, isNotEmpty);
    },
  );
  test(
    'SUCCEEDED sin applicationId conserva la intención para consultar otra vez',
    () async {
      final saved = <String, String>{};
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      dio.httpClientAdapter = ScriptedAdapter(
        (request) async => {'state': 'SUCCEEDED'},
      );
      await expectLater(
        ApplicationSubmissionCoordinator(dio, memoryStore(saved)).submit(
          userId: 'u1',
          token: 'token',
          jobId: 'j1',
          jobVersionId: 'v1',
          payload: (intent) async => {},
        ),
        throwsA(isA<ApplicationAttemptPending>()),
      );
      expect(saved, isNotEmpty);
    },
  );
}
