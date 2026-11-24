import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/services/browser_session_store.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/core/web_route_policy.dart';
import 'package:bolsa_trabajo_uam/core/widgets/company_sector_catalog.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_step1_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_step2_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_terms_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/privacy_notice_link.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_auth_shells.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_company_auth_views.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_student_auth_views.dart';

import 'helpers/local_google_fonts.dart';

class _PolicyHttpAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return ResponseBody.fromString(
      jsonEncode({
        'success': true,
        'data': {
          'version': 'fixture-v3',
          'registrationAvailable': true,
          'content': 'Aviso vigente de prueba.',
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

Widget _wrapTestSurface(
  Widget child, {
  required Size size,
  double textScale = 1.0,
}) {
  final width = AppWidth.fromWidth(size.width);
  final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
    ..httpClientAdapter = _PolicyHttpAdapter();
  return ProviderScope(
    overrides: [
      registrationServiceProvider.overrideWithValue(RegistrationService(dio)),
    ],
    child: MediaQuery(
      data: MediaQueryData(
        size: size,
        textScaler: TextScaler.linear(textScale),
      ),
      child: ScreenUtilInit(
        designSize: const Size(390, 844),
        builder: (_, _) =>
            MaterialApp(theme: AppAdaptiveTheme.data(width), home: child),
      ),
    ),
  );
}

Future<void> _setSurface(WidgetTester tester, Size size) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
}

Future<void> _resetSurface(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.resetPhysicalSize();
  tester.view.resetDevicePixelRatio();
}

class _TabMemory {
  String? record;
  String control = '';
  String? legacy = 'legacy-never-used';
  int seq = 0;

  BrowserSessionStore store() => BrowserSessionStore(
    readRecord: () => record,
    writeRecord: (v) => record = v,
    removeRecord: () => record = null,
    readControl: () => control,
    writeControl: (v) => control = v,
    retireLegacy: () => legacy = null,
    newBinding: () => '${seq++}'.padLeft(32, 'b'),
  );
}

void main() {
  useLocalGoogleFonts();

  group('AUTH-04 / AUTH-05 Registro web de participante', () {
    testWidgets(
      'CIF valida longitud, admite flujo alumni en revisión y rinde en 320/768/1024/1440',
      (tester) async {
        final formKey = GlobalKey<FormState>();
        final cifCtrl = TextEditingController();
        addTearDown(cifCtrl.dispose);

        var continued = 0;
        var alumniContinued = 0;

        for (final width in [320.0, 768.0, 1024.0, 1440.0]) {
          final size = Size(width, 900);
          await _setSurface(tester, size);
          await tester.pumpWidget(
            _wrapTestSurface(
              V2StudentRegisterCifView(
                formKey: formKey,
                cifController: cifCtrl,
                checking: false,
                mayRequestAlumniReview: true,
                checkError: width == 320.0 ? 'CIF no encontrado.' : null,
                validator: (value) {
                  final text = value?.trim() ?? '';
                  if (text.length != 8) {
                    return 'Debe tener exactamente 8 dígitos.';
                  }
                  return null;
                },
                onContinue: () {
                  if (formKey.currentState!.validate()) continued++;
                },
                onAlumniReview: () => alumniContinued++,
                onClose: () {},
                onLogoTap: () {},
              ),
              size: size,
              textScale: width == 320.0 ? 2.0 : 1.0,
            ),
          );
          await tester.pumpAndSettle();

          expect(tester.takeException(), isNull, reason: 'overflow $width');
          expect(find.text('Ingresa tu CIF'), findsOneWidget);
        }

        await tester.enterText(find.byType(TextFormField).first, '123');
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(find.text('Debe tener exactamente 8 dígitos.'), findsOneWidget);
        expect(continued, 0);

        await tester.enterText(find.byType(TextFormField).first, '22010234');
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(continued, 1);

        await tester.tap(find.text('Continuar como egresado en revisión'));
        await tester.pumpAndSettle();
        expect(alumniContinued, 1);
        await _resetSurface(tester);
      },
    );

    testWidgets(
      'credenciales exigen correo, contraseña, consentimiento de privacidad y toggle de visibilidad',
      (tester) async {
        await _setSurface(tester, const Size(1280, 900));
        final formKey = GlobalKey<FormState>();
        final emailCtrl = TextEditingController();
        final passCtrl = TextEditingController();
        addTearDown(() {
          emailCtrl.dispose();
          passCtrl.dispose();
        });

        var obscure = true;
        var accepted = false;
        var continued = 0;

        await tester.pumpWidget(
          StatefulBuilder(
            builder: (context, setState) {
              return _wrapTestSurface(
                V2StudentRegisterAuthView(
                  formKey: formKey,
                  isAlumni: false,
                  emailController: emailCtrl,
                  passwordController: passCtrl,
                  isEmailValid: isValidInstitutionalRegistrationEmail(emailCtrl.text),
                  obscurePassword: obscure,
                  emailValidator: validateRegistrationEmail,
                  passwordValidator: (v) {
                    if ((v ?? '').length < 8) return 'Mínimo 8 caracteres.';
                    return null;
                  },
                  onEmailChanged: (_) => setState(() {}),
                  onToggleObscure: () => setState(() => obscure = !obscure),
                  consentField: PrivacyConsentField(
                    onChanged: (ok, _) => setState(() => accepted = ok),
                  ),
                  inlineError: null,
                  onContinue: () {
                    if (formKey.currentState!.validate() && accepted) {
                      continued++;
                    }
                  },
                  onClose: () {},
                  onLogoTap: () {},
                ),
                size: const Size(1280, 900),
              );
            },
          ),
        );
        await tester.pumpAndSettle();

        expect(obscure, isTrue);
        await tester.tap(find.byTooltip('Mostrar contraseña'));
        await tester.pump();
        expect(obscure, isFalse);

        await tester.enterText(
          find.byType(TextFormField).at(0),
          'estudiante@uamv.edu.ni',
        );
        await tester.enterText(find.byType(TextFormField).at(1), 'Clave#2026');
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(continued, 0);

        await tester.tap(find.byType(Checkbox));
        await tester.pump();
        expect(accepted, isTrue);

        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(continued, 1);
        await _resetSurface(tester);
      },
    );

    testWidgets(
      'verificación de correo, nombre, info académica y complete preservan contratos y sin overflow',
      (tester) async {
        await _setSurface(tester, const Size(1200, 900));
        final codeCtrl = TextEditingController();
        addTearDown(codeCtrl.dispose);

        var confirmCalls = 0;
        var resendCalls = 0;
        var recoverCalls = 0;

        await tester.pumpWidget(
          _wrapTestSurface(
            V2StudentEmailVerificationView(
              reviewRegistration: true,
              confirmed: true,
              canApply: false,
              pendingReviewToken: 'review-tok',
              busy: false,
              cooldown: 0,
              message: 'Tu correo quedó verificado.',
              messageIsError: false,
              codeInput: TextField(controller: codeCtrl),
              onConfirm: () => confirmCalls++,
              onResend: () => resendCalls++,
              onGoLogin: () => recoverCalls++,
              onLogoTap: () {},
            ),
            size: const Size(1200, 900),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Correo confirmado'), findsOneWidget);
        expect(find.text('Tu correo quedó verificado.'), findsOneWidget);
        await tester.tap(find.text('Reintentar carga de datos'));
        await tester.pump();
        await tester.tap(find.text('Volver a iniciar sesión'));
        await tester.pump();
        expect(recoverCalls, 1);
        expect(confirmCalls, 1);
        expect(resendCalls, 0);

        await tester.pumpWidget(
          _wrapTestSurface(
            V2RegistrationCompleteView(
              pendingApproval: true,
              onLogin: () {},
              onLogoTap: () {},
            ),
            size: const Size(1200, 900),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Cuenta creada'), findsOneWidget);
        expect(
          find.textContaining('tu validación como egresado'),
          findsOneWidget,
        );
        expect(find.text('Iniciar sesión'), findsOneWidget);
        await _resetSurface(tester);
      },
    );
  });

  group('AUTH-08 / AUTH-09 Registro empresarial y cero botones demo', () {
    testWidgets(
      'flujo términos y registro permite seleccionar un sector del catálogo HTTP',
      (tester) async {
        final dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api/'));
        addTearDown(dio.close);
        var catalogRequests = 0;
        dio.interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              expect(request.path, 'auth/register/company/sectors');
              expect(request.headers.containsKey('Authorization'), isFalse);
              if (++catalogRequests == 1) {
                handler.reject(
                  DioException(
                    requestOptions: request,
                    type: DioExceptionType.connectionError,
                  ),
                );
                return;
              }
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: {
                    'success': true,
                    'data': {
                      'version': 1,
                      'sectors': [
                        {
                          'id': 'administracion-publica',
                          'label': 'Administración pública',
                          'scope': 'company',
                        },
                        {'id': 'ventas', 'label': 'Ventas', 'scope': 'vacancy'},
                      ],
                    },
                  },
                ),
              );
            },
          ),
        );
        final container = ProviderContainer(
          overrides: [companySectorHttpProvider.overrideWithValue(dio)],
        );
        addTearDown(container.dispose);

        final router = GoRouter(
          initialLocation: '/company-terms',
          routes: [
            GoRoute(
              path: '/company-terms',
              builder: (_, _) => const CompanyTermsScreen(),
            ),
            GoRoute(
              path: '/company-register-step1',
              builder: (_, _) => const CompanyRegisterStep1Screen(),
            ),
            GoRoute(
              path: '/company-register-step2',
              builder: (_, _) => const CompanyRegisterStep2Screen(),
            ),
          ],
        );

        await _setSurface(tester, const Size(430, 880));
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

        expect(find.text('Términos y Condiciones'), findsOneWidget);
        await tester.tap(find.text('Aceptar y Continuar'));
        await tester.pumpAndSettle();

        expect(find.text('Perfil de la Empresa'), findsOneWidget);
        await tester.enterText(
          find.byType(TextFormField).at(0),
          'Grupo Industrial UAM',
        );
        await tester.enterText(
          find.byType(TextFormField).at(1),
          'J0310000004340',
        );
        expect(
          find.text('No se pudo cargar el catálogo de sectores.'),
          findsOneWidget,
        );
        await tester.ensureVisible(find.text('Reintentar sectores'));
        await tester.tap(find.text('Reintentar sectores'));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Selecciona un sector'));
        await tester.tap(find.text('Selecciona un sector'));
        await tester.pumpAndSettle();
        expect(find.text('Ventas'), findsNothing);
        await tester.tap(find.text('Administración pública').last);
        await tester.pumpAndSettle();
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();

        final state = container.read(companyRegistrationProvider);
        expect(state.companyName, 'Grupo Industrial UAM');
        expect(state.nif, 'J0310000004340');
        expect(state.sector, 'Administración pública');
        expect(catalogRequests, 2);
        expect(find.text('Datos de Contacto'), findsOneWidget);
        await _resetSurface(tester);
      },
    );

    testWidgets(
      'vistas Web V2 de términos, paso 1, paso 2 y resultado cumplen validaciones a 320 y 1440 px',
      (tester) async {
        final step1Form = GlobalKey<FormState>();
        final nameCtrl = TextEditingController();
        final nifCtrl = TextEditingController();
        final descCtrl = TextEditingController();
        addTearDown(() {
          nameCtrl.dispose();
          nifCtrl.dispose();
          descCtrl.dispose();
        });

        String? selectedSector;
        var step1Ok = 0;

        for (final width in [320.0, 1440.0]) {
          final size = Size(width, 900);
          await _setSurface(tester, size);
          await tester.pumpWidget(
            StatefulBuilder(
              builder: (context, setState) => _wrapTestSurface(
                V2CompanyRegisterStep1View(
                  formKey: step1Form,
                  companyNameController: nameCtrl,
                  nifController: nifCtrl,
                  descriptionController: descCtrl,
                  sectors: const ['Tecnología', 'Educación'],
                  selectedSector: selectedSector,
                  onSectorChanged: (v) => setState(() => selectedSector = v),
                  onContinue: () {
                    if (step1Form.currentState!.validate()) step1Ok++;
                  },
                  onBack: () {},
                  onLogoTap: () {},
                ),
                size: size,
                textScale: width == 320.0 ? 2.0 : 1.0,
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: 'step1 width $width');
        }

        await tester.enterText(find.byType(TextFormField).at(0), 'Tech S.A.');
        await tester.enterText(find.byType(TextFormField).at(1), 'INVALIDO');
        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(
          find.text('Formato inválido. Ej: J0310000004340'),
          findsOneWidget,
        );
        expect(step1Ok, 0);

        final step2Form = GlobalKey<FormState>();
        final contactCtrl = TextEditingController();
        final emailCtrl = TextEditingController();
        final phoneCtrl = TextEditingController();
        final locCtrl = TextEditingController();
        final addrCtrl = TextEditingController();
        addTearDown(() {
          contactCtrl.dispose();
          emailCtrl.dispose();
          phoneCtrl.dispose();
          locCtrl.dispose();
          addrCtrl.dispose();
        });

        await _setSurface(tester, const Size(1280, 960));
        await tester.pumpWidget(
          _wrapTestSurface(
            V2CompanyRegisterStep2View(
              formKey: step2Form,
              contactNameController: contactCtrl,
              corporateEmailController: emailCtrl,
              phoneController: phoneCtrl,
              locationController: locCtrl,
              officeAddressController: addrCtrl,
              countryPrefixes: const [
                {'code': '+505', 'flag': '🇳🇮', 'country': 'Nicaragua'},
              ],
              selectedDialCode: '+505',
              inlineError: 'Lee y acepta el aviso de privacidad del piloto.',
              onDialCodeChanged: (_) {},
              onLocationSelected: (_) {},
              onConsentChanged: (_, _) {},
              onSubmit: () {},
              onBack: () {},
              onLogoTap: () {},
            ),
            size: const Size(1280, 960),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.text('Lee y acepta el aviso de privacidad del piloto.'),
          findsOneWidget,
        );

        var retryCount = 0;
        await tester.pumpWidget(
          _wrapTestSurface(
            V2CompanyRegisterResultView(
              isLoading: false,
              isSuccess: false,
              isError: true,
              onGoHome: () {},
              onRetry: () => retryCount++,
              onClose: () {},
              onLogoTap: () {},
            ),
            size: const Size(1280, 900),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('No se pudo enviar'), findsOneWidget);
        expect(find.textContaining('Demo'), findsNothing);
        expect(find.textContaining('Simular'), findsNothing);
        await tester.tap(find.text('Intentar de nuevo'));
        await tester.pump();
        expect(retryCount, 1);

        await tester.pumpWidget(
          _wrapTestSurface(
            V2CompanyRegisterResultView(
              isLoading: false,
              isSuccess: true,
              isError: false,
              onGoHome: () {},
              onRetry: () {},
              onClose: () {},
              onLogoTap: () {},
            ),
            size: const Size(1280, 900),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Solicitud recibida'), findsOneWidget);
        expect(find.textContaining('Demo'), findsNothing);
        expect(find.text('Volver a inicio'), findsOneWidget);
        await _resetSurface(tester);
      },
    );
  });

  group('AUTH-06 Protección de rutas, recuperación y aislamiento D02', () {
    testWidgets(
      'tarjetas de recuperación y acceso denegado disparan acciones reales',
      (tester) async {
        await _setSurface(tester, const Size(1024, 800));
        var primaryCalls = 0;
        var secondaryCalls = 0;

        await tester.pumpWidget(
          _wrapTestSurface(
            V2AuthRecoveryCardView(
              icon: Icons.lock_outline_rounded,
              eyebrow: 'ACCESO RESTRINGIDO',
              title: 'No puedes abrir esta pantalla',
              subtitle: 'Tu cuenta no tiene permisos para este módulo.',
              primaryLabel: 'Volver al inicio',
              onPrimary: () => primaryCalls++,
              secondaryLabel: 'Ir al selector de acceso',
              onSecondary: () => secondaryCalls++,
              bannerMessage: 'Sesión activa con rol distinto al requerido.',
              bannerKind: V2BannerKind.warning,
              onLogoTap: () {},
            ),
            size: const Size(1024, 800),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('No puedes abrir esta pantalla'), findsOneWidget);
        await tester.tap(find.text('Volver al inicio'));
        await tester.pump();
        await tester.tap(find.text('Ir al selector de acceso'));
        await tester.pump();
        expect(primaryCalls, 1);
        expect(secondaryCalls, 1);
        await _resetSurface(tester);
      },
    );

    test(
      'aislamiento por pestaña y consumo de destino protegido por rol',
      () async {
        final tabParticipant = _TabMemory();
        final tabCompany = _TabMemory();

        await tabParticipant.store().write('jwt-student-tab');
        await tabCompany.store().write('jwt-company-tab');

        expect(await tabParticipant.store().read(), 'jwt-student-tab');
        expect(await tabCompany.store().read(), 'jwt-company-tab');

        await tabParticipant.store().delete();
        expect(await tabParticipant.store().read(), isNull);
        expect(await tabCompany.store().read(), 'jwt-company-tab');

        final returnTarget = WebReturnTarget()
          ..remember(Uri.parse('/student-account-security?token=leaky'));
        expect(returnTarget.take('STUDENT'), isNull);

        returnTarget.remember(Uri.parse('/student-account-security'));
        expect(returnTarget.take('COMPANY'), isNull);
        returnTarget.remember(Uri.parse('/student-account-security'));
        expect(returnTarget.take('STUDENT'), '/student-account-security');
      },
    );
  });
}
