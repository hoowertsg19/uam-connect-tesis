import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/privacy_notice_link.dart';

class PrivacyAdapter implements HttpClientAdapter {
  bool failOnce = false;
  bool available = true;
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async {
    expect(request.method, 'GET');
    expect(request.path, 'auth/privacy-policy');
    if (failOnce) {
      failOnce = false;
      throw DioException(
        requestOptions: request,
        type: DioExceptionType.connectionError,
      );
    }
    return ResponseBody.fromString(
      jsonEncode({
        'success': true,
        'data': {
          'version': 'pilot-2026-10-24',
          'registrationAvailable': available,
          'url': 'https://example.invalid/privacidad',
          'purpose': 'Piloto académico',
          'retention': 'Sólo datos ficticios; política real pendiente.',
        },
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
  testWidgets('casilla desmarcada acepta sólo la versión consultada', (
    tester,
  ) async {
    final adapter = PrivacyAdapter();
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
      ..httpClientAdapter = adapter;
    final changes = <String>[];
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          registrationServiceProvider.overrideWithValue(
            RegistrationService(dio),
          ),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: PrivacyConsentField(
              onChanged: (accepted, version) =>
                  changes.add('$accepted:$version'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
      false,
    );
    expect(changes, isEmpty);
    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    expect(changes, ['true:pilot-2026-10-24']);
    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    expect(changes.last, 'false:');
  });
  testWidgets('aviso pendiente bloquea aceptación y error permite reintentar', (
    tester,
  ) async {
    final adapter = PrivacyAdapter()
      ..available = false
      ..failOnce = true;
    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
      ..httpClientAdapter = adapter;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          registrationServiceProvider.overrideWithValue(
            RegistrationService(dio),
          ),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: PrivacyConsentField(
              onChanged: (accepted, version) {
                expect(accepted, false);
                expect(version, isEmpty);
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).onChanged,
      isNull,
    );
    expect(
      find.textContaining('registro está temporalmente cerrado'),
      findsOneWidget,
    );
  });
  testWidgets('privacidad conserva piloto y permite reintentar tras error', (
    tester,
  ) async {
    final adapter = PrivacyAdapter()..failOnce = true;
    final dio = Dio()..httpClientAdapter = adapter;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          registrationServiceProvider.overrideWithValue(
            RegistrationService(dio),
          ),
        ],
        child: const MaterialApp(home: Scaffold(body: PrivacyNoticeLink())),
      ),
    );
    await tester.tap(find.text('Consultar privacidad del piloto'));
    await tester.pumpAndSettle();
    expect(find.text('Privacidad del piloto'), findsOneWidget);
    expect(find.text('Reintentar'), findsOneWidget);
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();
    expect(find.text('Piloto académico'), findsOneWidget);
    expect(find.text('Reintentar'), findsNothing);
  });
  testWidgets(
    'aviso usa política y enlace del servidor sin inventar retención ni contacto',
    (tester) async {
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
        ..httpClientAdapter = PrivacyAdapter();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            registrationServiceProvider.overrideWithValue(
              RegistrationService(dio),
            ),
          ],
          child: const MaterialApp(home: Scaffold(body: PrivacyNoticeLink())),
        ),
      );
      await tester.tap(find.text('Consultar privacidad del piloto'));
      await tester.pumpAndSettle();
      expect(
        find.text('Sólo datos ficticios; política real pendiente.'),
        findsOneWidget,
      );
      expect(find.text('https://example.invalid/privacidad'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
