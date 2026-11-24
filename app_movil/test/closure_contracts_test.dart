import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_history.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';

class ReplyAdapter implements HttpClientAdapter {
  final Map<String, dynamic> Function(RequestOptions) reply;
  ReplyAdapter(this.reply);
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async => ResponseBody.fromString(
    jsonEncode({'success': true, 'data': reply(options)}),
    200,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );
  @override
  void close({bool force = false}) {}
}

void main() {
  test('consulta padrón y permite solo excepción alumni explícita', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
    dio.httpClientAdapter = ReplyAdapter((request) {
      expect(request.path, 'auth/institutional-check');
      expect(request.data, {'cif': '00000001'});
      return {'eligible': false, 'mayRequestAlumniReview': true};
    });
    final check = await RegistrationService(dio).checkCif('00000001');
    expect(check.eligible, false);
    expect(check.mayRequestAlumniReview, true);
    expect(check.academicStatus, isNull);
  });
  test(
    'confirmación exige requestId y código; reenvío reemplaza requestId',
    () async {
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
      dio.httpClientAdapter = ReplyAdapter((request) {
        if (request.path.endsWith('confirm')) {
          expect(request.data, {'requestId': 'request-1', 'code': '123456'});
          return {
            'verified': true,
            'approvalStatus': 'PENDING',
            'canApply': false,
          };
        }
        expect(request.data, {'requestId': 'request-1'});
        return {'requestId': 'request-2'};
      });
      final service = RegistrationService(dio);
      final result = await service.confirmEmail('request-1', '123456');
      expect(result.canApply, false);
      expect(result.approvalStatus, 'PENDING');
      expect(await service.resendEmail('request-1'), 'request-2');
    },
  );
  test('release rechaza vacío, HTTP y URL con credenciales', () {
    expect(ApiConfig.releaseConfigurationError(''), isNotNull);
    expect(
      ApiConfig.releaseConfigurationError('http://example.org/api/'),
      isNotNull,
    );
    expect(
      ApiConfig.releaseConfigurationError(
        'https://user:secret@example.org/api/',
      ),
      isNotNull,
    );
    expect(
      ApiConfig.releaseConfigurationError('https://example.org/api/'),
      isNull,
    );
  });
  test(
    'intención conserva UUID y versión entre reinicios y no almacena CV',
    () async {
      final saved = <String, String>{};
      ApplicationIntentStore store() => ApplicationIntentStore(
        read: (key) async => saved[key],
        write: (key, value) async {
          saved[key] = value;
        },
        remove: (key) async {
          saved.remove(key);
        },
      );
      final first = store();
      final intent = await first.begin('user-1', 'job-1', 'version-1');
      expect(
        intent.id,
        matches(
          RegExp(
            r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
          ),
        ),
      );
      final second = store();
      final resumed = await second.begin('user-1', 'job-1', 'version-2');
      expect(resumed.id, intent.id);
      expect(resumed.jobVersionId, 'version-1');
      expect(saved.values.single, isNot(contains('cv')));
      await second.finish('user-1', 'job-1');
      expect(
        (await second.begin('user-1', 'job-1', 'version-2')).id,
        isNot(intent.id),
      );
    },
  );
  test('historial conserva versión, actor, motivo y CV anteriores', () {
    final history = ApplicationHistory.fromJson({
      'applicationId': 'a1',
      'jobVersion': {
        'id': 'v1',
        'version': 2,
        'snapshot': {'title': 'Analista'},
      },
      'events': [
        {
          'id': 'e1',
          'eventType': 'CV_REPLACED',
          'actor': {'id': 'u1', 'name': 'Participante', 'role': 'STUDENT'},
          'createdAt': '2026-10-24T10:00:00Z',
          'fromStatus': 'PENDING',
          'toStatus': 'PENDING',
          'reason': 'Corrección',
          'previousCvDocumentId': 'd1',
          'newCvDocumentId': 'd2',
        },
      ],
      'documents': [
        {
          'id': 'd1',
          'originalName': 'anterior.pdf',
          'sha256': 'abc',
          'byteSize': 100,
        },
      ],
    });
    expect(history.jobVersion['id'], 'v1');
    expect(history.events.single.actorName, 'Participante');
    expect(history.events.single.previousCvDocumentId, 'd1');
    expect(history.events.single.reason, 'Corrección');
    expect(history.documents.single.originalName, 'anterior.pdf');
  });
}
