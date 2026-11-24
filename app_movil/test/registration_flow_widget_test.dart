import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'helpers/local_google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_cif_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_auth_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_result_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/registration_complete_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_email_verification_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_name_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_info_screen.dart';

class _NoSession extends SessionNotifier {
  @override
  Future<String> build() async => '';
}

class _RegistrationAdapter implements HttpClientAdapter {
  int confirms = 0;
  int signups = 0;
  String role = 'STUDENT';
  int profiles = 0;
  bool failFirstProfile = false;
  bool failFirstComplete = false;
  int completionAttempts = 0;
  Map<String, dynamic>? signup;
  Map<String, dynamic>? completed;
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) async {
    Map<String, dynamic> data;
    switch (request.path) {
      case 'auth/register/student/personal-information':
        data = role == 'STUDENT'
            ? {
                'enabled': true,
                'purposes': {
                  'ethnicity': 'Finalidad sintética de prueba.',
                  'disability': null,
                },
              }
            : {'enabled': false};
      case 'auth/privacy-policy':
        data = {
          'version': 'fixture-v3',
          'registrationAvailable': true,
          'content': 'Aviso ficticio',
        };
      case 'auth/institutional-check':
        data = {'eligible': true, 'academicStatus': role};
      case 'auth/register/student':
        signups++;
        signup = Map<String, dynamic>.from(request.data as Map);
        data = {
          'requiresEmailVerification': true,
          'verificationRequestId': 'request-1',
        };
      case 'auth/email-verification/confirm':
        confirms++;
        expect(request.data['reviewRegistration'], true);
        data = {
          'emailVerified': true,
          'reviewToken': 'private-review',
          'approvalStatus': role == 'ALUMNI' ? 'PENDING' : 'APPROVED',
        };
      case 'auth/registration-review':
        expect(request.headers['Authorization'], 'Bearer private-review');
        if (request.method == 'PUT') {
          completionAttempts++;
          if (failFirstComplete && completionAttempts == 1) {
            throw DioException(
              requestOptions: request,
              type: DioExceptionType.connectionError,
            );
          }
          completed = Map<String, dynamic>.from(request.data as Map);
          data = {
            'completed': true,
            'approvalStatus': role == 'ALUMNI' ? 'PENDING' : 'APPROVED',
          };
        } else {
          profiles++;
          if (failFirstProfile && profiles == 1) {
            throw DioException(
              requestOptions: request,
              type: DioExceptionType.connectionError,
            );
          }
          data = {
            'cif': '22010001',
            'role': role,
            'email': 'amlopez@uamv.edu.ni',
            'firstName': 'Ana María',
            'lastName': 'López Pérez',
            'major': 'Ingeniería en Sistemas de Información',
            'gender': 'Femenino',
            'graduationYear': 2027,
          };
        }
      default:
        throw StateError(
          'Consulta inesperada: ${request.method} ${request.path}',
        );
    }
    return ResponseBody.fromString(
      jsonEncode({'success': true, 'data': data}),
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

  for (final scenario in [
    (320.0, 740.0, 1.0, 'STUDENT'),
    (430.0, 740.0, 1.0, 'STUDENT'),
    (320.0, 568.0, 1.3, 'STUDENT'),
    (320.0, 740.0, 1.0, 'ALUMNI'),
  ]) {
    final (width, height, textScale, role) = scenario;
    testWidgets(
      'registro CIF→credenciales→OTP→datos precargados en $width px / texto $textScale',
      (tester) async {
        tester.view.physicalSize = Size(width, height);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final adapter = _RegistrationAdapter()
          ..failFirstProfile = true
          ..failFirstComplete = true
          ..role = role;
        final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
          ..httpClientAdapter = adapter;
        final container = ProviderContainer(
          overrides: [
            sessionProvider.overrideWith(_NoSession.new),
            registrationServiceProvider.overrideWithValue(
              RegistrationService(dio),
            ),
          ],
        );
        addTearDown(container.dispose);
        final router = GoRouter(
          initialLocation: '/register-cif',
          routes: [
            GoRoute(
              path: '/register-cif',
              builder: (_, _) => const RegisterCifScreen(),
            ),
            GoRoute(
              path: '/register-auth',
              builder: (_, _) => const RegisterAuthScreen(),
            ),
            GoRoute(
              path: '/register-result',
              builder: (_, _) => const RegisterResultScreen(),
            ),
            GoRoute(
              path: '/register-email-verification',
              builder: (_, state) {
                final extra = state.extra! as Map;
                return RegisterEmailVerificationScreen(
                  requestId: extra['requestId'] as String,
                  reviewRegistration: extra['reviewRegistration'] == true,
                );
              },
            ),
            GoRoute(
              path: '/register-name',
              builder: (_, _) => const RegisterNameScreen(),
            ),
            GoRoute(
              path: '/register-info',
              builder: (_, _) => const RegisterInfoScreen(),
            ),
            GoRoute(
              path: '/registration-complete',
              builder: (_, state) => const RegistrationCompleteScreen(),
            ),
            GoRoute(
              path: '/login',
              builder: (_, _) => const Scaffold(body: Text('Inicio de sesión')),
            ),
          ],
        );
        addTearDown(router.dispose);
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: ScreenUtilInit(
              designSize: const Size(390, 844),
              builder: (_, _) => MaterialApp.router(
                routerConfig: router,
                builder: (context, child) => MediaQuery(
                  data: MediaQuery.of(
                    context,
                  ).copyWith(textScaler: TextScaler.linear(textScale)),
                  child: child!,
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.enterText(find.byType(TextFormField), '22010001');
        await tester.ensureVisible(find.text('Continuar'));
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(find.byType(RegisterAuthScreen), findsOneWidget);
        await tester.enterText(
          find.byType(TextFormField).first,
          'amlopez@uamv.edu.ni',
        );
        await tester.pumpAndSettle();
        await tester.enterText(
          find.byType(TextFormField).last,
          'ClaveSegura1!',
        );
        await tester.testTextInput.receiveAction(TextInputAction.done);
        await tester.ensureVisible(find.byType(CheckboxListTile));
        await tester.tap(find.byType(CheckboxListTile));
        if (role == 'STUDENT') {
          final ethnicity = find.byKey(const ValueKey('ethnicity'));
          await tester.ensureVisible(ethnicity);
          await tester.tap(ethnicity);
          await tester.pumpAndSettle();
          await tester.tap(find.text('Deseo declarar').last);
          await tester.pumpAndSettle();
          final disclosure = find.widgetWithText(
            TextFormField,
            'Etnicidad declarada',
          );
          await tester.ensureVisible(disclosure);
          await tester.enterText(disclosure, 'Etnicidad QA');
          final disability = find.byKey(const ValueKey('disability'));
          await tester.ensureVisible(disability);
          await tester.tap(disability);
          await tester.pumpAndSettle();
          expect(find.text('Deseo declarar'), findsOneWidget);
          await tester.tap(find.text('Prefiero no declarar').last);
          await tester.pumpAndSettle();
        } else {
          expect(find.textContaining('desde Mi perfil'), findsOneWidget);
        }
        await tester.ensureVisible(find.text('Continuar'));
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(find.byType(RegisterEmailVerificationScreen), findsOneWidget);
        expect(adapter.signup!['prefillFromRoster'], true);
        expect(adapter.signup!.containsKey('firstName'), false);
        expect(
          adapter.signup!['personalInformation'],
          role == 'STUDENT'
              ? {
                  'ethnicity': {'state': 'DECLARED', 'value': 'Etnicidad QA'},
                  'disability': {'state': 'DECLINED'},
                }
              : null,
        );
        expect(
          container
              .read(studentRegistrationProvider)
              .toRegistrationPayload()
              .containsKey('personalInformation'),
          false,
        );
        expect(container.read(studentRegistrationProvider).password, isEmpty);
        expect(container.read(studentRegistrationProvider).firstName, isEmpty);
        await tester.enterText(find.byType(TextField), '123456');
        await tester.ensureVisible(find.text('Confirmar correo'));
        await tester.tap(find.text('Confirmar correo'));
        await tester.pumpAndSettle();
        expect(find.text('Reintentar carga de datos'), findsOneWidget);
        expect(adapter.confirms, 1);
        await tester.ensureVisible(find.text('Reintentar carga de datos'));
        await tester.tap(find.text('Reintentar carga de datos'));
        await tester.pumpAndSettle();
        expect(adapter.confirms, 1);
        expect(adapter.profiles, 2);
        expect(find.byType(RegisterNameScreen), findsOneWidget);
        expect(find.widgetWithText(TextFormField, 'Ana María'), findsOneWidget);
        expect(
          find.widgetWithText(TextFormField, 'López Pérez'),
          findsOneWidget,
        );
        await tester.enterText(find.byType(TextFormField).first, 'Ana Mariana');
        await tester.ensureVisible(find.text('Continuar'));
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(find.byType(RegisterInfoScreen), findsOneWidget);
        expect(
          find.text('Ingeniería en Sistemas de Información'),
          findsOneWidget,
        );
        expect(find.text('2027'), findsOneWidget);
        await tester.ensureVisible(find.text('Finalizar registro'));
        await tester.tap(find.text('Finalizar registro'));
        await tester.pumpAndSettle();
        expect(find.byType(RegisterInfoScreen), findsOneWidget);
        expect(
          container.read(studentRegistrationProvider).reviewToken,
          'private-review',
        );
        ScaffoldMessenger.of(
          tester.element(find.byType(RegisterInfoScreen)),
        ).hideCurrentSnackBar();
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Finalizar registro'));
        await tester.tap(find.text('Finalizar registro'));
        await tester.pumpAndSettle();
        expect(adapter.completionAttempts, 2);
        expect(find.text('Cuenta creada'), findsOneWidget);
        if (role == 'ALUMNI') {
          expect(
            find.textContaining(
              'aprobación de tu cuenta de egresado está pendiente',
            ),
            findsOneWidget,
          );
        }
        expect(adapter.signups, 1);
        await tester.ensureVisible(find.text('Iniciar sesión'));
        await tester.tap(find.text('Iniciar sesión'));
        await tester.pumpAndSettle();
        expect(find.text('Inicio de sesión'), findsOneWidget);
        expect(adapter.confirms, 1);
        expect(adapter.completed!['firstName'], 'Ana Mariana');
        expect(adapter.completed!['gender'], 'Mujer');
        expect(adapter.completed!.containsKey('cif'), false);
        expect(
          container.read(studentRegistrationProvider).reviewToken,
          isEmpty,
        );
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox());
      },
    );
  }
}
