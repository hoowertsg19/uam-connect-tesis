import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

class Adapter implements HttpClientAdapter {
  Adapter(this.status, this.body);
  final int status;
  final Map<String, dynamic> body;
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? data,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );
  @override
  void close({bool force = false}) {}
}

void main() {
  test('comprueba revisión pendiente de sesión válida', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://api.invalid/api/'));
    dio.httpClientAdapter = Adapter(200, {
      'success': true,
      'data': {'role': 'STUDENT', 'requiresRegistrationReview': true},
    });
    final data = await verifyStoredSession(dio, 'token');
    expect(data['requiresRegistrationReview'], true);
  });
  test('error 503 conserva clasificación temporal', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://api.invalid/api/'));
    dio.httpClientAdapter = Adapter(503, {'success': false});
    await expectLater(
      verifyStoredSession(dio, 'token'),
      throwsA(isA<SessionUnavailable>()),
    );
  });
  test('401 indica sesión revocada', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://api.invalid/api/'));
    dio.httpClientAdapter = Adapter(401, {'success': false});
    await expectLater(
      verifyStoredSession(dio, 'token'),
      throwsA(isA<SessionInvalid>()),
    );
  });
}
