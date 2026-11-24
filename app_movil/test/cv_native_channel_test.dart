import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener_io.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('uam_connect/cv_opener');
  tearDown(
    () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null),
  );
  test('abridor nativo envía autenticación separada de la URL', () async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
          expect(call.method, 'openUrl');
          expect(call.arguments['url'], 'https://api.example.invalid/api/cv');
          expect(call.arguments['authToken'], 'synthetic-token');
          return true;
        });
    expect(
      (await openCvUrlPlatform(
        'https://api.example.invalid/api/cv',
        filename: 'CV.pdf',
        authToken: 'synthetic-token',
      )).opened,
      true,
    );
  });
  test('cambio de sesión nativo devuelve error recuperable', () async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (_) async {
          throw PlatformException(
            code: 'SESSION_CHANGED',
            message: 'La sesión cambió durante la descarga.',
          );
        });
    final result = await openCvUrlPlatform(
      'https://api.example.invalid/api/cv',
      filename: 'CV.pdf',
      authToken: 'synthetic-token',
    );
    expect(result.opened, false);
    expect(result.message, contains('sesión cambió'));
  });
}
