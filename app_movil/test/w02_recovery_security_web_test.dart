import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_force_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_forgot_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

import 'helpers/local_google_fonts.dart';

class _FakeSecurityService extends CompanySecurityService {
  _FakeSecurityService(super.ref);

  final List<String> forgotEmails = [];
  String? errorToThrow;

  @override
  Future<void> forgotPassword({required String email}) async {
    forgotEmails.add(email);
    if (errorToThrow != null) throw Exception(errorToThrow);
  }

  @override
  Future<void> verifyOtp({required String email, required String otp}) async {
    if (otp != '123456') throw Exception('El código OTP es inválido.');
  }

  @override
  Future<void> resetPasswordWithOtp({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    if (newPassword == 'FailPass#1') {
      throw Exception('La contraseña no fue aceptada por el servidor.');
    }
  }
}

Widget _wrap(Widget child, Size size, {double textScale = 1.0}) {
  final width = AppWidth.fromWidth(size.width);
  return MediaQuery(
    data: MediaQueryData(
      size: size,
      textScaler: TextScaler.linear(textScale),
    ),
    child: ScreenUtilInit(
      designSize: const Size(390, 844),
      builder: (_, _) => MaterialApp(
        theme: AppAdaptiveTheme.data(width),
        home: child,
      ),
    ),
  );
}

Future<void> _useViewport(WidgetTester tester, Size size) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
}

Future<void> _resetViewport(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.resetPhysicalSize();
  tester.view.resetDevicePixelRatio();
}

void main() {
  useLocalGoogleFonts();

  group('AUTH-02 Recuperación participante y empresa (V2)', () {
    testWidgets(
      'V2ForgotPasswordView valida correo vacío/inválido, adapta etiqueta participante vs empresa y muestra error HTTP inline',
      (tester) async {
        final formKey = GlobalKey<FormState>();
        final ctrl = TextEditingController();
        final focus = FocusNode();
        addTearDown(() {
          ctrl.dispose();
          focus.dispose();
        });

        var sent = 0;

        for (final size in const [
          Size(320, 800),
          Size(768, 900),
          Size(1024, 900),
          Size(1440, 900),
        ]) {
          await _useViewport(tester, size);
          await tester.pumpWidget(
            _wrap(
              V2ForgotPasswordView(
                participant: true,
                fromSettings: false,
                formKey: formKey,
                emailController: ctrl,
                emailFocusNode: focus,
                isLoading: false,
                inlineError: size.width == 320
                    ? 'No se encontró una cuenta con ese correo.'
                    : null,
                onSend: () {
                  if (formKey.currentState!.validate()) sent++;
                },
                onBack: () {},
                onLogoTap: () {},
              ),
              size,
              textScale: size.width == 320 ? 2.0 : 1.0,
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: 'forgot ${size.width}');
        }

        expect(find.text('Correo registrado'), findsOneWidget);

        await tester.enterText(find.byType(TextFormField).first, 'invalido');
        await tester.tap(find.text('Enviar código'));
        await tester.pumpAndSettle();
        expect(find.text('Ingresa un correo válido.'), findsOneWidget);
        expect(sent, 0);

        await tester.enterText(
          find.byType(TextFormField).first,
          'estudiante@uamv.edu.ni',
        );
        await tester.tap(find.text('Enviar código'));
        await tester.pumpAndSettle();
        expect(sent, 1);

        await tester.pumpWidget(
          _wrap(
            V2ForgotPasswordView(
              participant: false,
              fromSettings: true,
              formKey: GlobalKey<FormState>(),
              emailController: ctrl,
              emailFocusNode: FocusNode(),
              isLoading: false,
              inlineError: 'Límite de envíos temporalmente alcanzado.',
              onSend: () {},
              onBack: () {},
              onLogoTap: () {},
            ),
            const Size(1280, 900),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Correo de la empresa'), findsOneWidget);
        expect(
          find.text('Límite de envíos temporalmente alcanzado.'),
          findsOneWidget,
        );
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'V2OtpVerifyView respeta cooldown progresivo, expiración y reenvío',
      (tester) async {
        await _useViewport(tester, const Size(1200, 900));

        final codeCtrl = TextEditingController();
        final focus = FocusNode();
        addTearDown(() {
          codeCtrl.dispose();
          focus.dispose();
        });

        var verifyCalls = 0;
        var resendCalls = 0;

        await tester.pumpWidget(
          _wrap(
            V2OtpVerifyView(
              participant: false,
              maskedEmail: 'c*****o@empresa.com',
              codeController: codeCtrl,
              focusNode: focus,
              isVerifying: false,
              isResending: false,
              isComplete: false,
              secondsLeft: 60,
              timerDisplay: '01:00',
              errorMessage: 'El código ingresado es incorrecto.',
              resendNotice: null,
              onCodeChanged: () {},
              onVerify: () => verifyCalls++,
              onResend: () => resendCalls++,
              onBack: () {},
              onLogoTap: () {},
            ),
            const Size(1200, 900),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('El código ingresado es incorrecto.'), findsOneWidget);
        expect(find.text('Puedes reenviar en 01:00'), findsOneWidget);

        await tester.tap(find.text('Verificar código'));
        await tester.pump();
        expect(verifyCalls, 0);

        await tester.pumpWidget(
          _wrap(
            V2OtpVerifyView(
              participant: false,
              maskedEmail: 'c*****o@empresa.com',
              codeController: codeCtrl,
              focusNode: focus,
              isVerifying: false,
              isResending: false,
              isComplete: true,
              secondsLeft: 0,
              timerDisplay: '00:00',
              errorMessage: null,
              resendNotice: 'Nuevo código enviado a contacto@empresa.com.',
              onCodeChanged: () {},
              onVerify: () => verifyCalls++,
              onResend: () => resendCalls++,
              onBack: () {},
              onLogoTap: () {},
            ),
            const Size(1200, 900),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text('Nuevo código enviado a contacto@empresa.com.'),
          findsOneWidget,
        );
        await tester.tap(find.text('¿No recibiste el código? Reenviar'));
        await tester.pump();
        expect(resendCalls, 1);

        await tester.pumpWidget(
          _wrap(
            V2OtpVerifyView(
              participant: true,
              maskedEmail: 'e*****e@uamv.edu.ni',
              codeController: codeCtrl,
              focusNode: focus,
              isVerifying: false,
              isResending: false,
              isComplete: true,
              secondsLeft: 45,
              timerDisplay: '00:45',
              errorMessage: null,
              resendNotice: null,
              onCodeChanged: () {},
              onVerify: () => verifyCalls++,
              onResend: () => resendCalls++,
              onBack: () {},
              onLogoTap: () {},
            ),
            const Size(1200, 900),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('Verificar código'));
        await tester.pump();
        expect(verifyCalls, 1);
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'V2ResetPasswordView valida coincidencia, medidor de fortaleza, error HTTP y éxito',
      (tester) async {
        await _useViewport(tester, const Size(1200, 920));

        final formKey = GlobalKey<FormState>();
        final newCtrl = TextEditingController();
        final confirmCtrl = TextEditingController();
        addTearDown(() {
          newCtrl.dispose();
          confirmCtrl.dispose();
        });

        var submitted = 0;

        await tester.pumpWidget(
          StatefulBuilder(
            builder: (context, setState) {
              final text = newCtrl.text;
              final hasLen = text.trim().length >= 8;
              final hasUp = RegExp(r'[A-Z]').hasMatch(text);
              final hasNum = RegExp(r'\d').hasMatch(text);
              final hasSym = RegExp(r'[^A-Za-z0-9\s]').hasMatch(text);
              final score =
                  (hasLen ? 1 : 0) +
                  (hasUp ? 1 : 0) +
                  (hasNum ? 1 : 0) +
                  (hasSym ? 1 : 0);
              return _wrap(
                V2ResetPasswordView(
                  participant: true,
                  formKey: formKey,
                  newPasswordController: newCtrl,
                  confirmPasswordController: confirmCtrl,
                  obscureNew: true,
                  obscureConfirm: true,
                  autoValidate: false,
                  isSubmitting: false,
                  hasMinLength: hasLen,
                  hasUppercase: hasUp,
                  hasNumber: hasNum,
                  hasSymbol: hasSym,
                  strengthScore: score,
                  strengthText: score >= 4
                      ? 'Seguridad alta'
                      : score >= 2
                      ? 'Seguridad media'
                      : 'Seguridad baja',
                  strengthColor: const Color(0xFF0A7F88),
                  inlineError: null,
                  onNewPasswordChanged: () => setState(() {}),
                  onToggleNew: () {},
                  onToggleConfirm: () {},
                  onSubmit: () {
                    if (formKey.currentState!.validate() && score == 4) {
                      submitted++;
                    }
                  },
                  onBack: () {},
                  onLogoTap: () {},
                ),
                const Size(1200, 920),
              );
            },
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Seguridad baja'), findsOneWidget);
        await tester.enterText(find.byType(TextFormField).at(0), 'ClaveFuerte#9');
        await tester.pump();
        expect(find.text('Seguridad alta'), findsOneWidget);

        await tester.enterText(find.byType(TextFormField).at(1), 'Otra#9');
        await tester.tap(find.text('Establecer Contraseña'));
        await tester.pumpAndSettle();
        expect(find.text('Las contraseñas no coinciden.'), findsOneWidget);
        expect(submitted, 0);

        await tester.enterText(
          find.byType(TextFormField).at(1),
          'ClaveFuerte#9',
        );
        await tester.tap(find.text('Establecer Contraseña'));
        await tester.pumpAndSettle();
        expect(submitted, 1);

        var continueCount = 0;
        await tester.pumpWidget(
          _wrap(
            V2SecuritySuccessView(
              fromRecovery: true,
              participant: true,
              onContinue: () => continueCount++,
              onLogoTap: () {},
            ),
            const Size(1200, 840),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('¡Contraseña Actualizada!'), findsOneWidget);
        await tester.tap(find.text('Volver al Inicio de Sesión'));
        await tester.pump();
        expect(continueCount, 1);
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'CompanyForgotPasswordScreen envía correo al provider simulado y navega con participant=true',
      (tester) async {
        late _FakeSecurityService fakeService;
        final router = GoRouter(
          initialLocation: '/company-forgot-password',
          routes: [
            GoRoute(
              path: '/company-forgot-password',
              builder: (_, _) =>
                  const CompanyForgotPasswordScreen(participant: true),
            ),
            GoRoute(
              path: '/company-otp-verify',
              builder: (_, state) {
                final extra = state.extra as Map<String, dynamic>;
                return Scaffold(
                  body: Text('OTP:${extra['email']}:${extra['participant']}'),
                );
              },
            ),
          ],
        );

        await _useViewport(tester, const Size(420, 860));

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              companySecurityServiceProvider.overrideWith((ref) {
                fakeService = _FakeSecurityService(ref);
                return fakeService;
              }),
            ],
            child: ScreenUtilInit(
              designSize: const Size(390, 844),
              builder: (_, _) => MaterialApp.router(routerConfig: router),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.enterText(
          find.byType(TextFormField).first,
          'talento@uamv.edu.ni',
        );
        await tester.tap(find.text('Enviar código'));
        await tester.pumpAndSettle();

        expect(fakeService.forgotEmails, ['talento@uamv.edu.ni']);
        expect(find.text('OTP:talento@uamv.edu.ni:true'), findsOneWidget);
        await _resetViewport(tester);
      },
    );
  });

  group('AUTH-03 Cambio obligatorio de contraseña empresarial (V2)', () {
    testWidgets(
      'V2ForcePasswordView exige reglas de complejidad, coincidencia y reporta token expirado inline',
      (tester) async {
        final formKey = GlobalKey<FormState>();
        final newCtrl = TextEditingController();
        final confirmCtrl = TextEditingController();
        addTearDown(() {
          newCtrl.dispose();
          confirmCtrl.dispose();
        });

        final passwordRegex = RegExp(
          r'^(?=.*[0-9])(?=.*[A-Z])(?=.*[!@#\$%\^&\*\(\),\.\?":\{\}\|<>\[\]_\-\+=~`\\/;]).{8,}$',
        );
        var confirmCalls = 0;

        for (final width in [320.0, 1440.0]) {
          final size = Size(width, 900);
          await _useViewport(tester, size);
          await tester.pumpWidget(
            _wrap(
              V2ForcePasswordView(
                formKey: formKey,
                newPasswordController: newCtrl,
                confirmPasswordController: confirmCtrl,
                obscureNewPassword: true,
                obscureConfirmPassword: true,
                autoValidate: false,
                isSubmitting: false,
                passwordRegex: passwordRegex,
                inlineError: width == 320.0
                    ? 'Tu sesión de cambio de contraseña expiró. Inicia sesión nuevamente.'
                    : null,
                onToggleNewPassword: () {},
                onToggleConfirmPassword: () {},
                onConfirm: () {
                  if (formKey.currentState!.validate()) confirmCalls++;
                },
                onBackToLogin: () {},
                onLogoTap: () {},
              ),
              size,
              textScale: width == 320.0 ? 2.0 : 1.0,
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: 'force $width');
        }

        await tester.enterText(find.byType(TextFormField).at(0), 'debil');
        await tester.enterText(find.byType(TextFormField).at(1), 'debil');
        await tester.tap(find.text('Confirmar Nueva Contraseña'));
        await tester.pumpAndSettle();
        expect(
          find.text(
            'Debe tener al menos 8 caracteres, una mayúscula, un número y un símbolo',
          ),
          findsOneWidget,
        );
        expect(confirmCalls, 0);

        await tester.enterText(find.byType(TextFormField).at(0), 'Empresa#2026');
        await tester.enterText(find.byType(TextFormField).at(1), 'Empresa#2026');
        await tester.tap(find.text('Confirmar Nueva Contraseña'));
        await tester.pumpAndSettle();
        expect(confirmCalls, 1);

        await _useViewport(tester, const Size(420, 880));
        await tester.pumpWidget(
          ProviderScope(
            child: ScreenUtilInit(
              designSize: const Size(390, 844),
              builder: (_, _) => const MaterialApp(
                home: CompanyForcePasswordScreen(accessToken: ''),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Confirmar Nueva Contraseña'), findsOneWidget);
        await _resetViewport(tester);
      },
    );
  });
}
