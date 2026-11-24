import 'dart:convert';

import 'package:bolsa_trabajo_uam/core/services/session_store_native.dart';
import 'package:dio/dio.dart';
import 'package:bolsa_trabajo_uam/core/services/session_store_contract.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

String access(String sid, int seconds) {
  final exp = DateTime.now().millisecondsSinceEpoch ~/ 1000 + seconds;
  final payload = base64Url.encode(
    utf8.encode(jsonEncode({'sid': sid, 'exp': exp})),
  );
  return 'fixture.$payload.signature';
}

class FixtureTransport implements HttpClientAdapter {
  final next = access('one', 900);
  int calls = 0;
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async {
    calls++;
    await Future<void>.delayed(const Duration(milliseconds: 5));
    expect(options.uri.host, 'localhost');
    return ResponseBody.fromString(
      jsonEncode({
        'data': {'token': next, 'refreshToken': 'rotated'},
      }),
      200,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test(
    'Renovación nativa concurrente publica un par y conserva el aislamiento',
    () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(
            const MethodChannel('uam_connect/cv_opener'),
            (call) async => null,
          );
      FlutterSecureStorage.setMockInitialValues({});
      const store = LegacySessionStore();
      const base = 'http://localhost:51111/api/';
      final old = access('one', -1);
      final foreign = access('two', -1);
      final adapter = FixtureTransport();
      final dio = Dio(BaseOptions(baseUrl: base))..httpClientAdapter = adapter;
      await store.savePair(old, 'fixture-initial', base);
      expect(await store.accessFor(foreign, base, dio), foreign);
      await expectLater(
        store.accessFor(old, 'http://localhost:51000/api/', dio),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      expect(adapter.calls, 0);
      expect(
        await Future.wait([
          store.accessFor(old, base, dio),
          store.accessFor(old, base, dio),
        ]),
        [adapter.next, adapter.next],
      );
      expect(adapter.calls, 1);
      expect(await store.read(), adapter.next);
      await store.revoke(base, dio);
      expect(adapter.calls, 2);
      await store.delete();
      expect(await store.read(), isNull);
      dio.close();
    },
  );
}
