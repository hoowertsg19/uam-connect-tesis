import 'dart:convert';
import 'dart:typed_data';

import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/login_screen_student.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_auth_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_email_verification_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/privacy_notice_link.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_student_auth_views.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_forgot_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'helpers/local_google_fonts.dart';

class _PolicyOnlyAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final data = switch (options.path) {
      'auth/privacy-policy' => {
        'version': 't19-policy',
        'registrationAvailable': true,
        'content': 'Aviso de privacidad de prueba.',
      },
      'auth/register/student/personal-information' => {'enabled': false},
      'auth/email-verification/confirm' => {
        'emailVerified': true,
        'verified': true,
        'approvalStatus': 'APPROVED',
        'canApply': true,
      },
      'auth/email-verification/request' => {'requestId': 'req-t19-2'},
      _ => throw StateError('Ruta inesperada: ${options.path}'),
    };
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

class _FakeSecurityService extends CompanySecurityService {
  _FakeSecurityService(super.ref);

  final List<String> forgotEmails = [];

  @override
  Future<void> forgotPassword({required String email}) async {
    forgotEmails.add(email);
  }
}

class _IdleSession extends SessionNotifier {
  @override
  Future<String> build() async => '';
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts(bundledPoppins: true);

  group('T19 Rollback · Correo institucional obligatorio @uamv.edu.ni', () {
    test('acepta sintaxis general en utilitario base y exige @uamv.edu.ni exacto para participantes', () {
      const generalValid = [
        'estudiante@gmail.com',
        'egresado@outlook.com',
        'usuario@yahoo.com',
        'persona@empresa.com',
        'amlopez@uamv.edu.ni',
        '  Ana.Lopez+uam@GMAIL.com  ',
      ];
      for (final raw in generalValid) {
        expect(isValidRegistrationEmail(raw), isTrue, reason: 'Sintaxis general válida: $raw');
      }

      const institutionalValid = [
        'usuario@uamv.edu.ni',
        '  USUARIO@UAMV.EDU.NI  ',
        'ana.lopez+uam@uamv.edu.ni',
        '  Estudiante.UAM+2026@UAMV.EDU.NI  ',
      ];
      for (final raw in institutionalValid) {
        expect(isValidInstitutionalRegistrationEmail(raw), isTrue, reason: 'Esperado válido: $raw');
        expect(validateRegistrationEmail(raw), isNull, reason: 'Sin error para: $raw');
      }
      expect(
        normalizeRegistrationEmail('  Ana.Lopez+uam@UAMV.EDU.NI  '),
        'ana.lopez+uam@uamv.edu.ni',
      );
    });

    test('rechaza Gmail, Outlook, Yahoo, personalizados, subdominios, parecidos y vacíos en registro participante', () {
      final tooLong = '${'a' * 245}@uamv.edu.ni';
      final invalid = [
        null,
        '',
        '   ',
        'sin-arroba',
        'usuario@gmail.com',
        'usuario@outlook.com',
        'usuario@yahoo.com',
        'usuario@empresa.com',
        'usuario@uamv.edu.ni.ejemplo.com',
        'usuario@sub.uamv.edu.ni',
        '@uamv.edu.ni',
        'usuario@',
        'us..er@uamv.edu.ni',
        'user name@uamv.edu.ni',
        '<script>@uamv.edu.ni',
        tooLong,
      ];
      for (final raw in invalid) {
        if (raw != null) {
          expect(isValidInstitutionalRegistrationEmail(raw), isFalse, reason: 'Esperado inválido: $raw');
        }
        expect(
          validateRegistrationEmail(raw),
          invalidInstitutionalEmailMessage,
          reason: 'Error esperado para: $raw',
        );
      }
    });
  });

  for (final role in ['STUDENT', 'ALUMNI']) {
    testWidgets(
      'RegisterAuthScreen ($role) exige correo institucional @uamv.edu.ni, normaliza y rechaza externos',
      (tester) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);

        final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
          ..httpClientAdapter = _PolicyOnlyAdapter();
        final container = ProviderContainer(
          overrides: [
            registrationServiceProvider.overrideWithValue(RegistrationService(dio)),
          ],
        );
        addTearDown(container.dispose);
        container
            .read(studentRegistrationProvider.notifier)
            .updateInstitutionalCheck(cif: '00123456', role: role);

        String? pushedRoute;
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
                pushedRoute = '/register-result';
                return const Scaffold(body: Text('Resultado'));
              },
            ),
          ],
        );
        addTearDown(router.dispose);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: ScreenUtilInit(
              designSize: const Size(390, 844),
              builder: (_, _) => MaterialApp.router(routerConfig: router),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Correo institucional'), findsOneWidget);
        expect(find.text(invalidInstitutionalEmailMessage), findsOneWidget);

        for (final rejected in [
          'usuario@gmail.com',
          'usuario@outlook.com',
          'usuario@uamv.edu.ni.ejemplo.com',
          'usuario@sub.uamv.edu.ni',
        ]) {
          await tester.enterText(find.byType(TextFormField).first, rejected);
          await tester.pumpAndSettle();
          expect(find.text('Define tu contraseña aquí'), findsNothing, reason: 'No debe desbloquear para $rejected');
        }

        await tester.enterText(
          find.byType(TextFormField).first,
          '  Estudiante.UAM+t19@UAMV.EDU.NI  ',
        );
        await tester.pumpAndSettle();
        expect(find.text('Define tu contraseña aquí'), findsOneWidget);

        await tester.enterText(find.byType(TextFormField).last, 'ClaveSegura2026!');
        final consent = find.byType(CheckboxListTile);
        await tester.ensureVisible(consent);
        await tester.tap(consent);
        await tester.pumpAndSettle();

        final next = find.text('Continuar');
        await tester.ensureVisible(next);
        await tester.tap(next);
        await tester.pumpAndSettle();

        expect(pushedRoute, '/register-result');
        expect(
          container.read(studentRegistrationProvider).email,
          'estudiante.uam+t19@uamv.edu.ni',
        );
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpAndSettle();
      },
    );
  }

  testWidgets('V2StudentRegisterAuthView y V2RegistrationCompleteView exigen correo institucional @uamv.edu.ni', (tester) async {
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
      ..httpClientAdapter = _PolicyOnlyAdapter();
    final formKey = GlobalKey<FormState>();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    addTearDown(() {
      emailCtrl.dispose();
      passCtrl.dispose();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          registrationServiceProvider.overrideWithValue(RegistrationService(dio)),
        ],
        child: MediaQuery(
          data: const MediaQueryData(size: Size(1280, 900)),
          child: MaterialApp(
            theme: AppAdaptiveTheme.data(AppWidth.wide),
            home: StatefulBuilder(
              builder: (_, setState) => V2StudentRegisterAuthView(
                formKey: formKey,
                isAlumni: false,
                emailController: emailCtrl,
                passwordController: passCtrl,
                isEmailValid: isValidInstitutionalRegistrationEmail(emailCtrl.text),
                obscurePassword: true,
                emailValidator: validateRegistrationEmail,
                passwordValidator: (v) => (v ?? '').length >= 8 ? null : 'Corta',
                onEmailChanged: (_) => setState(() {}),
                onToggleObscure: () {},
                consentField: PrivacyConsentField(onChanged: (_, _) {}),
                inlineError: null,
                onContinue: () => formKey.currentState!.validate(),
                onClose: () {},
                onLogoTap: () {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Correo institucional'), findsOneWidget);
    expect(find.text(invalidInstitutionalEmailMessage), findsWidgets);

    await tester.enterText(find.byType(TextFormField).at(0), 'persona@outlook.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'ClaveSegura2026!');
    await tester.pumpAndSettle();
    expect(formKey.currentState!.validate(), isFalse);

    await tester.enterText(find.byType(TextFormField).at(0), 'persona@uamv.edu.ni');
    await tester.pumpAndSettle();
    expect(formKey.currentState!.validate(), isTrue);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();

    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(size: Size(1280, 900)),
        child: MaterialApp(
          theme: AppAdaptiveTheme.data(AppWidth.wide),
          home: V2RegistrationCompleteView(
            pendingApproval: false,
            onLogin: () {},
            onLogoTap: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('correo institucional o CIF'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });

  testWidgets('verificación OTP con correo institucional', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
      ..httpClientAdapter = _PolicyOnlyAdapter();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          registrationServiceProvider.overrideWithValue(RegistrationService(dio)),
        ],
        child: const MaterialApp(
          home: RegisterEmailVerificationScreen(requestId: 'req-t19-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '654321');
    await tester.ensureVisible(find.text('Confirmar correo'));
    await tester.tap(find.text('Confirmar correo'));
    await tester.pumpAndSettle();
    expect(find.text('Correo confirmado'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });

  testWidgets('recuperación móvil y web mantiene soporte para correos registrados históricos', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    late _FakeSecurityService fakeSecurity;
    final recoveryRouter = GoRouter(
      initialLocation: '/forgot',
      routes: [
        GoRoute(
          path: '/forgot',
          builder: (_, _) => const CompanyForgotPasswordScreen(participant: true),
        ),
        GoRoute(
          path: '/company-otp-verify',
          builder: (_, state) {
            final extra = state.extra! as Map<String, dynamic>;
            return Scaffold(body: Text('OTP:${extra['email']}:${extra['participant']}'));
          },
        ),
      ],
    );
    addTearDown(recoveryRouter.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          companySecurityServiceProvider.overrideWith((ref) {
            fakeSecurity = _FakeSecurityService(ref);
            return fakeSecurity;
          }),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => MaterialApp.router(routerConfig: recoveryRouter),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Correo electrónico registrado'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), '  Egresado@YAHOO.com ');
    await tester.ensureVisible(find.text('Enviar código'));
    await tester.tap(find.text('Enviar código'));
    await tester.pumpAndSettle();
    expect(fakeSecurity.forgotEmails, ['egresado@yahoo.com']);
    expect(find.text('OTP:egresado@yahoo.com:true'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();

    final v2Key = GlobalKey<FormState>();
    final v2Email = TextEditingController();
    final v2Focus = FocusNode();
    addTearDown(() {
      v2Email.dispose();
      v2Focus.dispose();
    });
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(size: Size(1280, 900)),
        child: MaterialApp(
          theme: AppAdaptiveTheme.data(AppWidth.wide),
          home: V2ForgotPasswordView(
            participant: true,
            fromSettings: false,
            formKey: v2Key,
            emailController: v2Email,
            emailFocusNode: v2Focus,
            isLoading: false,
            inlineError: null,
            onSend: () {},
            onBack: () {},
            onLogoTap: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField), 'invalido');
    expect(v2Key.currentState!.validate(), isFalse);
    await tester.enterText(find.byType(TextFormField), 'persona@uamv.edu.ni');
    expect(v2Key.currentState!.validate(), isTrue);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });

  testWidgets('LoginScreenStudent muestra etiqueta institucional', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sessionProvider.overrideWith(_IdleSession.new)],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => const MaterialApp(home: LoginScreenStudent()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    if (const bool.fromEnvironment('PARTICIPANT_CIF_LOGIN')) {
      expect(find.text('CIF'), findsOneWidget);
      await tester.ensureVisible(find.text('Usar correo electrónico'));
      await tester.tap(find.text('Usar correo electrónico'));
      await tester.pumpAndSettle();
    }
    expect(find.text('Correo institucional'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });
}
