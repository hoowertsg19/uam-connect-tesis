import 'dart:convert';
import 'helpers/local_google_fonts.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_email_verification_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/application_coach_provider.dart';

class VerificationAdapter implements HttpClientAdapter {
  int confirms = 0;
  int resends = 0;
  String? confirmedRequest;
  String? confirmedCode;
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async {
    final resend = request.path.endsWith('/request');
    if (resend) {
      resends++;
    } else {
      confirms++;
      confirmedRequest = request.data['requestId'] as String?;
      confirmedCode = request.data['code'] as String?;
    }
    return ResponseBody.fromString(
      jsonEncode({
        'success': true,
        'data': resend
            ? {'requestId': 'r2'}
            : {
                'verified': true,
                'approvalStatus': 'PENDING',
                'canApply': false,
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
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();
  test('montar ayuda no consulta perfil ni servidor automáticamente', () async {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    expect(
      await container.read(applicationCoachProvider('job-1').future),
      isNull,
    );
  });
  for (final size in [
    const Size(320, 568),
    const Size(375, 667),
    const Size(430, 932),
  ]) {
    testWidgets(
      'OTP cabe en $size y diferencia correo confirmado de aprobación alumni',
      (tester) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
        final adapter = VerificationAdapter();
        dio.httpClientAdapter = adapter;
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              registrationServiceProvider.overrideWithValue(
                RegistrationService(dio),
              ),
            ],
            child: MaterialApp(
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(context).copyWith(
                  textScaler: TextScaler.linear(size.width == 320 ? 1.3 : 1),
                ),
                child: child!,
              ),
              home: const RegisterEmailVerificationScreen(requestId: 'r1'),
            ),
          ),
        );
        await tester.ensureVisible(find.text('Confirmar correo'));
        await tester.tap(find.text('Confirmar correo'));
        await tester.pump();
        expect(adapter.confirms, 0);
        expect(find.textContaining('Ingresa los seis'), findsOneWidget);
        await tester.enterText(find.byType(TextField), '123456');
        tester.view.viewInsets = const FakeViewPadding(bottom: 280);
        addTearDown(tester.view.resetViewInsets);
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Confirmar correo'));
        await tester.tap(find.text('Confirmar correo'));
        await tester.pumpAndSettle();
        expect(adapter.confirms, 1);
        expect(find.textContaining('pendiente de revisión'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox());
      },
    );
  }
  testWidgets(
    'casillas conservan pegado, edición, reenvío y envío por teclado',
    (tester) async {
      final adapter = VerificationAdapter();
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
        ..httpClientAdapter = adapter;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            registrationServiceProvider.overrideWithValue(
              RegistrationService(dio),
            ),
          ],
          child: const MaterialApp(
            home: RegisterEmailVerificationScreen(requestId: 'r1'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(TextField), findsOneWidget);
      await tester.ensureVisible(find.byType(TextField));
      await tester.tap(find.byType(TextField));
      // Usa el portapapeles y el mecanismo de pegado real de EditableText.
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'Clipboard.getData') return {'text': '248610'};
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
      await tester
          .state<EditableTextState>(find.byType(EditableText))
          .pasteText(SelectionChangedCause.toolbar);
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        '248610',
      );
      for (var i = 0; i < 6; i++) {
        expect(
          find.descendant(
            of: find.byKey(ValueKey('otp-cell-$i')),
            matching: find.text('248610'[i]),
          ),
          findsOneWidget,
        );
      }
      tester.testTextInput.updateEditingValue(
        const TextEditingValue(
          text: '248910',
          selection: TextSelection.collapsed(offset: 4),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        '248910',
      );
      expect(adapter.confirms, 0);
      await tester.pump(const Duration(seconds: 60));
      await tester.ensureVisible(find.text('Reenviar código'));
      await tester.tap(find.text('Reenviar código'));
      await tester.pumpAndSettle();
      expect(adapter.resends, 1);
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        isEmpty,
      );
      await tester.enterText(find.byType(TextField), '246810');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      expect(adapter.confirmedRequest, 'r2');
      expect(adapter.confirmedCode, '246810');
      expect(adapter.confirms, 1);
      expect(find.textContaining('pendiente de revisión'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
}
