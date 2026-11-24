import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_step2_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_auth_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/create_vacancy_provider.dart';

import 'company_jobs_session_race_test.dart' show Session;
import 'helpers/local_google_fonts.dart';

class _ApprovedPrivacyAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async {
    return ResponseBody.fromString(
      jsonEncode({
        'success': true,
        'data': {
          'status': 'approved',
          'registrationAvailable': true,
          'version': 'pilot-demo-2026-11-13',
          'url': 'http://localhost:3000/privacidad',
          'purpose': 'Piloto demo',
          'retention': '180 días',
          'content': 'Aviso de privacidad de prueba para verificar consentimiento.',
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

  testWidgets(
    'participante: casilla se marca/desmarca y bloquea registro si no está aceptada',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
        ..httpClientAdapter = _ApprovedPrivacyAdapter();
      var navigatedToResult = false;
      final router = GoRouter(
        initialLocation: '/register-auth',
        routes: [
          GoRoute(
            path: '/register-auth',
            builder: (_, _) => const RegisterAuthScreen(),
          ),
          GoRoute(
            path: '/register-result',
            builder: (_, _) {
              navigatedToResult = true;
              return const Scaffold(body: Text('Resultado'));
            },
          ),
        ],
      );

      final container = ProviderContainer(
        overrides: [
          registrationServiceProvider.overrideWithValue(
            RegistrationService(dio),
          ),
        ],
      );
      addTearDown(container.dispose);
      container
          .read(studentRegistrationProvider.notifier)
          .updateInstitutionalCheck(cif: '22010713', role: 'STUDENT');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: ScreenUtilInit(
            designSize: const Size(375, 812),
            builder: (_, _) => MaterialApp.router(routerConfig: router),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'amlopez@uamv.edu.ni');
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(1), 'ClaveDemo#2026');
      await tester.pumpAndSettle();

      final checkboxFinder = find.byType(CheckboxListTile);
      await tester.ensureVisible(checkboxFinder);
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, false);

      // Intentar continuar sin marcar: debe bloquearse.
      final continueBtn = find.text('Continuar');
      await tester.ensureVisible(continueBtn);
      await tester.tap(continueBtn);
      await tester.pumpAndSettle();
      expect(navigatedToResult, false);
      expect(
        find.text('Lee y acepta el aviso de privacidad para crear tu cuenta.'),
        findsOneWidget,
      );
      ScaffoldMessenger.of(
        tester.element(find.byType(Scaffold)),
      ).clearSnackBars();
      await tester.pumpAndSettle();

      // Marcar y luego desmarcar: el estado debe seguir bloqueando si quedó desmarcado.
      await tester.ensureVisible(checkboxFinder);
      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, true);

      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, false);

      await tester.ensureVisible(continueBtn);
      await tester.tap(continueBtn);
      await tester.pumpAndSettle();
      expect(navigatedToResult, false);
      ScaffoldMessenger.of(
        tester.element(find.byType(Scaffold)),
      ).clearSnackBars();
      await tester.pumpAndSettle();

      // Volver a marcar y continuar: actualiza provider con versión vigente y avanza.
      await tester.ensureVisible(checkboxFinder);
      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      await tester.ensureVisible(continueBtn);
      await tester.tap(continueBtn);
      await tester.pumpAndSettle();

      expect(navigatedToResult, true);
      final regState = container.read(studentRegistrationProvider);
      expect(regState.consentAccepted, true);
      expect(regState.consentVersion, 'pilot-demo-2026-11-13');
    },
  );

  testWidgets(
    'empresa: casilla se marca/desmarca y bloquea registro si no está aceptada',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
        ..httpClientAdapter = _ApprovedPrivacyAdapter();
      var navigatedToSuccess = false;
      final router = GoRouter(
        initialLocation: '/company-register-step2',
        routes: [
          GoRoute(
            path: '/company-register-step2',
            builder: (_, _) => const CompanyRegisterStep2Screen(),
          ),
          GoRoute(
            path: '/company-register-success',
            builder: (_, _) {
              navigatedToSuccess = true;
              return const Scaffold(body: Text('Enviado'));
            },
          ),
        ],
      );

      final container = ProviderContainer(
        overrides: [
          registrationServiceProvider.overrideWithValue(
            RegistrationService(dio),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: ScreenUtilInit(
            designSize: const Size(375, 812),
            builder: (_, _) => MaterialApp.router(routerConfig: router),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Contacto Demo');
      await tester.enterText(fields.at(1), 'empresa.demo@ejemplo.com');
      await tester.enterText(fields.at(2), '88887777');
      await tester.enterText(fields.at(3), 'Managua');
      await tester.enterText(fields.at(4), 'Km 7 carretera Masaya');
      await tester.pumpAndSettle();

      final checkboxFinder = find.byType(CheckboxListTile);
      await tester.ensureVisible(checkboxFinder);
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, false);

      final submitBtn = find.text('Enviar Solicitud de Registro');
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();
      expect(navigatedToSuccess, false);
      expect(
        find.text('Lee y acepta el aviso de privacidad del piloto.'),
        findsOneWidget,
      );
      ScaffoldMessenger.of(
        tester.element(find.byType(Scaffold)),
      ).clearSnackBars();
      await tester.pumpAndSettle();

      // Marcar y desmarcar: debe bloquearse nuevamente.
      await tester.ensureVisible(checkboxFinder);
      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, true);

      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      expect(tester.widget<CheckboxListTile>(checkboxFinder).value, false);

      await tester.tap(submitBtn);
      await tester.pumpAndSettle();
      expect(navigatedToSuccess, false);
      ScaffoldMessenger.of(
        tester.element(find.byType(Scaffold)),
      ).clearSnackBars();
      await tester.pumpAndSettle();

      // Volver a marcar y enviar: actualiza provider y avanza.
      await tester.ensureVisible(checkboxFinder);
      await tester.tap(checkboxFinder);
      await tester.pumpAndSettle();
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(navigatedToSuccess, true);
      final companyState = container.read(companyRegistrationProvider);
      expect(companyState.consentAccepted, true);
      expect(companyState.consentVersion, 'pilot-demo-2026-11-13');
    },
  );

  for (final kind in ['timeout', '503']) {
    test('IA ($kind) muestra indisponibilidad clara y permite continuar manualmente', () async {
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              if (kind == 'timeout') {
                handler.reject(
                  DioException(
                    requestOptions: request,
                    type: DioExceptionType.receiveTimeout,
                    message: 'The request took longer than 0:00:25.000000 to receive data',
                  ),
                );
              } else {
                handler.reject(
                  DioException(
                    requestOptions: request,
                    type: DioExceptionType.badResponse,
                    response: Response(
                      requestOptions: request,
                      statusCode: 503,
                      data: {'error': 'Gemini esta temporalmente saturado.'},
                    ),
                  ),
                );
              }
            },
          ),
        );

      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          createVacancyHttpProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);

      final notifier = container.read(createVacancyProvider.notifier);
      await expectLater(
        () => notifier.enhanceDescription('Buscamos pasante de sistemas.'),
        throwsA(isA<DioException>()),
      );

      final state = container.read(createVacancyProvider);
      expect(state.isEnhancing, false);
      expect(
        state.errorMessage,
        'El asistente de IA no está disponible temporalmente. Puedes continuar redactando y publicando la vacante manualmente.',
      );
    });
  }
}
