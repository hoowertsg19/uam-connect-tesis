import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/config/dev_connection_service.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/providers/startup_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeHttpAdapter implements HttpClientAdapter {
  _FakeHttpAdapter(this.handler);

  final Future<ResponseBody> Function(RequestOptions options) handler;
  final List<RequestOptions> requests = [];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    ApiConfig.resetDevStateForTesting();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
          const MethodChannel('uam_connect/cv_opener'),
          (call) async => null,
        );
  });

  group('Validación y seguridad de direcciones DEBUG', () {
    test('acepta IPs privadas locales y normaliza esquema, puerto y /api/', () {
      final ipOnly = ApiConfig.validateAndNormalizeDevUrl('192.168.1.50');
      expect(ipOnly.isValid, true);
      expect(ipOnly.normalizedUrl, 'http://192.168.1.50:5000/api/');

      final hotspotIp = ApiConfig.validateAndNormalizeDevUrl(
        'http://172.20.10.3:5000',
      );
      expect(hotspotIp.isValid, true);
      expect(hotspotIp.normalizedUrl, 'http://172.20.10.3:5000/api/');

      final corp10 = ApiConfig.validateAndNormalizeDevUrl('10.20.30.40:5050');
      expect(corp10.isValid, true);
      expect(corp10.normalizedUrl, 'http://10.20.30.40:5050/api/');

      final local = ApiConfig.validateAndNormalizeDevUrl('localhost:5000');
      expect(local.isValid, true);
      expect(local.normalizedUrl, 'http://localhost:5000/api/');
    });

    test(
      'rechaza HTTP público, credenciales embebidas, puertos e IPs inválidas',
      () {
        expect(
          ApiConfig.validateAndNormalizeDevUrl(
            'http://example.org/api/',
          ).isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl(
            'http://8.8.8.8:5000/api/',
          ).isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl(
            'http://172.32.0.1:5000/api/',
          ).isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl(
            'http://user:pass@192.168.1.12:5000/api/',
          ).isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl('192.168.999.1:5000').isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl('192.168.1').isValid,
          false,
        );
        expect(
          ApiConfig.validateAndNormalizeDevUrl(
            'http://192.168.1.12:99999/api/',
          ).isValid,
          false,
        );
      },
    );

    test('conserva el comportamiento RELEASE ignorando overrides DEBUG', () {
      expect(
        ApiConfig.resolveEffectiveBaseUrl(
          isDebugMode: false,
          definedBaseUrl: 'https://api.uam.edu.ni/api',
          isWeb: false,
          devOverrideUrl: 'http://192.168.1.50:5000/api/',
          currentUrl: 'http://192.168.1.12:5000/api/',
        ),
        'https://api.uam.edu.ni/api/',
      );

      expect(
        () => ApiConfig.resolveEffectiveBaseUrl(
          isDebugMode: false,
          definedBaseUrl: '',
          isWeb: false,
          devOverrideUrl: 'http://192.168.1.50:5000/api/',
          currentUrl: 'http://192.168.1.12:5000/api/',
        ),
        throwsStateError,
      );

      expect(
        () => ApiConfig.resolveEffectiveBaseUrl(
          isDebugMode: false,
          definedBaseUrl: 'http://api.uam.edu.ni/api',
          isWeb: false,
          devOverrideUrl: null,
          currentUrl: ApiConfig.wifiUrl,
        ),
        throwsStateError,
      );
    });
  });

  group('Diagnóstico de conectividad sin credenciales', () {
    test(
      'reporta servidor conectado cuando /auth/privacy-policy responde 200',
      () async {
        final dio = Dio();
        final adapter = _FakeHttpAdapter((options) async {
          expect(options.path, contains('auth/privacy-policy'));
          expect(options.headers.containsKey('Authorization'), false);
          return ResponseBody.fromString(
            jsonEncode({
              'success': true,
              'data': {'registrationAvailable': true},
            }),
            200,
            headers: {
              Headers.contentTypeHeader: ['application/json'],
            },
          );
        });
        dio.httpClientAdapter = adapter;

        final result = await DevConnectionService.testConnectivity(
          '192.168.1.77:5000',
          dioOverride: dio,
        );
        expect(result.outcome, DevDiagnosticOutcome.connected);
        expect(result.isReachable, true);
        expect(result.message, 'Servidor conectado correctamente.');
        expect(adapter.requests, hasLength(1));
      },
    );

    test(
      'distingue servidor alcanzable con registro cerrado por privacidad',
      () async {
        final dio = Dio();
        dio.httpClientAdapter = _FakeHttpAdapter(
          (_) async => ResponseBody.fromString(
            jsonEncode({
              'success': true,
              'data': {'registrationAvailable': false},
            }),
            200,
            headers: {
              Headers.contentTypeHeader: ['application/json'],
            },
          ),
        );

        final result = await DevConnectionService.testConnectivity(
          'http://192.168.1.12:5000/api/',
          dioOverride: dio,
        );
        expect(
          result.outcome,
          DevDiagnosticOutcome.connectedRegistrationDisabled,
        );
        expect(result.isReachable, true);
      },
    );

    test(
      'clasifica backend apagado, IP inaccesible, timeout y HTTP inesperado',
      () async {
        final invalid = await DevConnectionService.testConnectivity(
          'http://example.org:5000/api/',
        );
        expect(invalid.outcome, DevDiagnosticOutcome.invalidUrl);

        final refusedDio = Dio();
        refusedDio.httpClientAdapter = _FakeHttpAdapter((options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionError,
            error: const SocketException(
              'Connection refused',
              osError: OSError('Connection refused', 111),
            ),
          );
        });
        final refused = await DevConnectionService.testConnectivity(
          '192.168.1.12',
          dioOverride: refusedDio,
        );
        expect(refused.outcome, DevDiagnosticOutcome.backendUnavailable);

        final unreachableDio = Dio();
        unreachableDio.httpClientAdapter = _FakeHttpAdapter((options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionError,
            error: const SocketException(
              'No route to host',
              osError: OSError('No route to host', 113),
            ),
          );
        });
        final unreachable = await DevConnectionService.testConnectivity(
          '192.168.1.99',
          dioOverride: unreachableDio,
        );
        expect(unreachable.outcome, DevDiagnosticOutcome.wrongIpOrUnreachable);

        final timeoutDio = Dio();
        timeoutDio.httpClientAdapter = _FakeHttpAdapter((options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionTimeout,
          );
        });
        final timedOut = await DevConnectionService.testConnectivity(
          '172.20.10.5',
          dioOverride: timeoutDio,
        );
        expect(timedOut.outcome, DevDiagnosticOutcome.timeout);

        final badHttpDio = Dio();
        badHttpDio.httpClientAdapter = _FakeHttpAdapter(
          (_) async => ResponseBody.fromString('bad gateway', 502),
        );
        final badHttp = await DevConnectionService.testConnectivity(
          '192.168.1.12',
          dioOverride: badHttpDio,
        );
        expect(badHttp.outcome, DevDiagnosticOutcome.unexpectedResponse);
      },
    );
  });

  group('Persistencia, perfiles, actualización dinámica de Dio y aislamiento JWT', () {
    test(
      'persiste override DEBUG entre reinicios, actualiza createDio y restaura predeterminado',
      () async {
        final changed = await ApiConfig.applyDevConnection(
          profile: DevNetworkProfile.hotspot,
          customUrl: '192.168.43.88:5000',
        );
        expect(changed, true);
        expect(ApiConfig.baseUrl, 'http://192.168.43.88:5000/api/');
        expect(ApiConfig.devActiveProfile, DevNetworkProfile.hotspot);

        // Un Dio existente creado antes de un segundo cambio debe seguir la nueva URL.
        final dio = ApiConfig.createDio(
          BaseOptions(baseUrl: ApiConfig.baseUrl),
        );
        final observedUrls = <String>[];
        dio.httpClientAdapter = _FakeHttpAdapter((options) async {
          observedUrls.add(options.uri.toString());
          return ResponseBody.fromString('{"success":true}', 200);
        });

        await dio.get<dynamic>('auth/privacy-policy');

        await ApiConfig.applyDevConnection(
          profile: DevNetworkProfile.otraRed,
          customUrl: '10.12.0.14:5000',
        );
        await dio.get<dynamic>('auth/privacy-policy');

        expect(observedUrls, [
          'http://192.168.43.88:5000/api/auth/privacy-policy',
          'http://10.12.0.14:5000/api/auth/privacy-policy',
        ]);

        // Simular reinicio en memoria: determineBaseUrl debe mantener la config guardada.
        ApiConfig.resetDevStateForTesting();
        await ApiConfig.determineBaseUrl();
        expect(ApiConfig.baseUrl, 'http://10.12.0.14:5000/api/');
        expect(ApiConfig.devActiveProfile, DevNetworkProfile.otraRed);

        // Restaurar predeterminado vuelve al comportamiento base sin override.
        await ApiConfig.restoreDefaultDevConfig();
        expect(ApiConfig.devActiveProfile, DevNetworkProfile.predeterminado);
        expect(ApiConfig.devOverrideUrl, isNull);
      },
    );

    test(
      'aisla sesiones JWT cuando cambia el servidor y no envía el token anterior',
      () async {
        await ApiConfig.applyDevConnection(
          profile: DevNetworkProfile.casa,
          customUrl: '192.168.1.12:5000',
        );

        final containerA = ProviderContainer(
          overrides: [startupProvider.overrideWith((ref) async {})],
        );
        addTearDown(containerA.dispose);
        await containerA.read(sessionProvider.future);
        await containerA.read(sessionProvider.notifier).setToken('jwt-de-casa');
        expect(containerA.read(sessionProvider).asData?.value, 'jwt-de-casa');

        // Cambiamos a otro servidor sin haber hecho logout explícito.
        await ApiConfig.applyDevConnection(
          profile: DevNetworkProfile.hotspot,
          customUrl: '172.20.10.5:5000',
        );

        // Al construir la sesión contra el servidor distinto, debe descartarse localmente
        // sin intentar verificar en red con el JWT del servidor anterior.
        final containerB = ProviderContainer(
          overrides: [startupProvider.overrideWith((ref) async {})],
        );
        addTearDown(containerB.dispose);
        final tokenAfterSwitch = await containerB.read(sessionProvider.future);
        expect(tokenAfterSwitch, '');
        expect(
          await const FlutterSecureStorage().read(key: 'company_jwt'),
          isNull,
        );
      },
    );

    testWidgets(
      'UI Conexión de desarrollo cambia perfil, guarda y limpia sesión activa',
      (tester) async {
        await ApiConfig.applyDevConnection(
          profile: DevNetworkProfile.casa,
          customUrl: '192.168.1.12:5000',
        );

        final container = ProviderContainer(
          overrides: [startupProvider.overrideWith((ref) async {})],
        );
        addTearDown(container.dispose);
        await tester.runAsync(() async {
          await container.read(sessionProvider.future);
          await container.read(sessionProvider.notifier).setToken('jwt-activo');
        });

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              home: Builder(
                builder: (context) => Scaffold(
                  body: Center(
                    child: FilledButton(
                      onPressed: () => showDevConnectionSheet(context),
                      child: const Text('Abrir red'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir red'));
        await tester.pumpAndSettle();

        expect(find.text('Conexión de desarrollo'), findsOneWidget);
        expect(find.text('Predeterminado'), findsOneWidget);
        expect(find.text('Hotspot'), findsOneWidget);

        await tester.tap(find.text('Hotspot'));
        await tester.pumpAndSettle();

        // En Hotspot no debe inventar 192.168.137.1 automáticamente.
        final field = tester.widget<TextField>(find.byType(TextField));
        expect(field.controller?.text, isEmpty);

        await tester.enterText(find.byType(TextField), '192.168.88.20:5000');
        await tester.ensureVisible(find.text('Guardar y usar'));
        await tester.pumpAndSettle();
        await tester.runAsync(() async {
          final cleared = Completer<void>();
          final subscription = container.listen(sessionProvider, (_, value) {
            if (value.asData?.value == '' && !cleared.isCompleted) {
              cleared.complete();
            }
          });
          try {
            await tester.tap(find.text('Guardar y usar'));
            await cleared.future.timeout(const Duration(seconds: 3));
          } finally {
            subscription.close();
          }
        });
        await tester.pumpAndSettle();

        expect(ApiConfig.baseUrl, 'http://192.168.88.20:5000/api/');
        expect(container.read(sessionProvider).asData?.value, '');
      },
    );

    testWidgets(
      'UI Conexión de desarrollo precarga perfil iPhone con 172.20.10.2 y lo guarda',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [startupProvider.overrideWith((ref) async {})],
            child: MaterialApp(
              home: Builder(
                builder: (context) => Scaffold(
                  body: Center(
                    child: FilledButton(
                      onPressed: () => showDevConnectionSheet(context),
                      child: const Text('Abrir red'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir red'));
        await tester.pumpAndSettle();

        expect(find.text('iPhone'), findsOneWidget);
        await tester.tap(find.text('iPhone'));
        await tester.pumpAndSettle();

        final field = tester.widget<TextField>(find.byType(TextField));
        expect(field.controller?.text, 'http://172.20.10.2:5000/api/');

        await tester.ensureVisible(find.text('Guardar y usar'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Guardar y usar'));
        await tester.pumpAndSettle();

        expect(ApiConfig.devActiveProfile, DevNetworkProfile.iphone);
        expect(ApiConfig.baseUrl, 'http://172.20.10.2:5000/api/');
      },
    );
  });
}
