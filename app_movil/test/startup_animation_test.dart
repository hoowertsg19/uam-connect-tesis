import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/auth_entrance.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/brand_motion.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/welcome_transition.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/brand_logo_data.dart';
import 'dart:async';
import 'dart:convert';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/providers/startup_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_login_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/login_screen_student.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/welcome_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/uam_connect_mark.dart';
import 'package:bolsa_trabajo_uam/features/auth/splash_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'helpers/local_google_fonts.dart';

class _Session extends SessionNotifier {
  _Session(this.result);
  final Future<String> result;
  @override
  Future<String> build() => result;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();

  Future<GoRouter> mountSplash(
    WidgetTester tester, {
    required Future<String> session,
    bool reducedMotion = false,
  }) async {
    final router = GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => const SplashScreen()),
        GoRoute(
          path: '/welcome',
          pageBuilder: (_, state) => CustomTransitionPage(
            key: state.pageKey,
            transitionDuration: BrandMotion.landingDuration,
            transitionsBuilder: (_, animation, _, child) => WelcomeTransition(
              animation: animation,
              arrival: state.extra as SplashArrival?,
              child: child,
            ),
            child: WelcomeScreen(onScrollDown: () {}),
          ),
        ),
        for (final path in ['/student-dashboard', '/company-dashboard'])
          GoRoute(
            path: path,
            builder: (_, _) => Scaffold(body: Text(path)),
          ),
      ],
    );
    addTearDown(router.dispose);
    final container = ProviderContainer(
      overrides: [
        startupProvider.overrideWith((ref) async {}),
        sessionProvider.overrideWith(() => _Session(session)),
      ],
    );
    addTearDown(container.dispose);
    await tester.runAsync(() => container.read(brandLogoProvider.future));
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          minTextAdapt: true,
          splitScreenMode: true,
          builder: (_, _) => MaterialApp.router(
            theme: AppTheme.lightTheme,
            routerConfig: router,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(disableAnimations: reducedMotion),
              child: child!,
            ),
          ),
        ),
      ),
    );
    await tester.runAsync(() async {
      final context = tester.element(find.byType(SplashScreen));
      await precacheImage(uamConnectLogo, context);
    });
    await tester.pump();
    return router;
  }

  test(
    'la sesión espera la configuración antes de leer el almacenamiento',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final ready = Completer<void>();
      final container = ProviderContainer(
        overrides: [startupProvider.overrideWith((ref) => ready.future)],
      );
      addTearDown(container.dispose);
      final session = container.read(sessionProvider.future);
      await Future<void>.delayed(Duration.zero);
      expect(container.read(sessionProvider).isLoading, isTrue);
      ready.complete();
      expect(await session, '');
    },
  );

  testWidgets('zoom completo de avance y transición a Ingresar', (
    tester,
  ) async {
    final router = await mountSplash(tester, session: Future.value(''));
    expect(
      tester.widget<Scaffold>(find.byType(Scaffold)).backgroundColor,
      Colors.white,
    );
    await tester.pump(
      BrandMotion.drawDuration - const Duration(milliseconds: 100),
    );
    expect(router.routeInformationProvider.value.uri.path, '/');
    final initialMark = tester.getRect(
      find.byKey(const ValueKey('uam-connect-art')),
    );
    await tester.pump(const Duration(milliseconds: 100));
    for (var frame = 0; frame < 10; frame++) {
      await tester.pump(const Duration(milliseconds: 1));
      if (find.byType(WelcomeScreen).evaluate().isNotEmpty) break;
    }
    expect(find.byType(WelcomeScreen), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1));
    await tester.pump(const Duration(milliseconds: 265));
    expect(router.routeInformationProvider.value.uri.path, '/welcome');
    final transition = tester.widget<WelcomeTransition>(
      find.byType(WelcomeTransition),
    );
    expect(transition.arrival, isNotNull);
    final model = PortalZoom(
      origin: transition.arrival!.logoRect,
      viewport: const Size(800, 600),
    );
    final firstZoom = model.rectAt(transition.animation.value);
    expect(firstZoom.width, greaterThan(initialMark.width));
    expect(find.byKey(const ValueKey('splash-zoom-overlay')), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 500));
    final fullZoom = model.rectAt(transition.animation.value);
    expect(fullZoom.width, greaterThan(firstZoom.width));
    expect(fullZoom.width, greaterThan(800));
    await tester.pumpAndSettle();
    expect(model.opacityAt(1), 0);
    expect(find.byType(SplashScreen), findsNothing);
    expect(find.text('Ingresar'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'Ingresar introduce cada elemento incluso después de terminar el zoom',
    (tester) async {
      await mountSplash(tester, session: Future.value(''));
      await tester.pump(BrandMotion.drawDuration);
      for (var frame = 0; frame < 10; frame++) {
        await tester.pump(const Duration(milliseconds: 1));
        if (find.byType(WelcomeScreen).evaluate().isNotEmpty) break;
      }
      await tester.pump();
      double opacity(int order) {
        final item = find.byWidgetPredicate(
          (w) => w is AuthEntranceItem && w.order == order,
        );
        return tester
            .widget<FadeTransition>(
              find
                  .descendant(of: item, matching: find.byType(FadeTransition))
                  .first,
            )
            .opacity
            .value;
      }

      await tester.pump(const Duration(milliseconds: 770));
      for (var i = 0; i < 5; i++) {
        expect(opacity(i), 0, reason: 'El contenido espera al final del zoom');
      }
      await tester.pump(const Duration(milliseconds: 110));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 140));
      expect(opacity(0), greaterThan(0));
      expect(opacity(1), 0);
      for (var i = 1; i < 5; i++) {
        await tester.pump(const Duration(milliseconds: 180));
        expect(
          opacity(i),
          greaterThan(0),
          reason: 'Debe entrar el elemento $i',
        );
        if (i < 4) expect(opacity(i + 1), 0);
      }
      final route = tester.widget<WelcomeTransition>(
        find.byType(WelcomeTransition),
      );
      expect(route.animation.isCompleted, isTrue);
      expect(
        opacity(4),
        lessThan(1),
        reason: 'El último elemento continúa suavemente después del vuelo',
      );
      await tester.pumpAndSettle();
      for (var i = 0; i < 5; i++) {
        expect(opacity(i), 1);
      }
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'desmontar durante la entrada de Ingresar libera reloj y escucha de ruta',
    (tester) async {
      await mountSplash(tester, session: Future.value(''));
      await tester.pump(BrandMotion.drawDuration);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 950));
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 2));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('la sesión lenta no se omite al terminar el movimiento', (
    tester,
  ) async {
    final session = Completer<String>();
    final router = await mountSplash(tester, session: session.future);
    await tester.pump(const Duration(seconds: 4));
    expect(router.routeInformationProvider.value.uri.path, '/');
    session.complete('');
    await tester.pumpAndSettle();
    expect(router.routeInformationProvider.value.uri.path, '/welcome');
  });

  for (final role in ['STUDENT', 'ALUMNI', 'COMPANY']) {
    testWidgets('restaura $role sin pasar por una entrada pública', (
      tester,
    ) async {
      final payload = base64Url.encode(utf8.encode(jsonEncode({'role': role})));
      final router = await mountSplash(
        tester,
        session: Future.value('header.$payload.signature'),
      );
      await tester.pumpAndSettle();
      expect(
        router.routeInformationProvider.value.uri.path,
        role == 'COMPANY' ? '/company-dashboard' : '/student-dashboard',
      );
      expect(find.byType(WelcomeScreen), findsNothing);
    });
  }

  testWidgets('movimiento reducido elimina la espera visual', (tester) async {
    final router = await mountSplash(
      tester,
      session: Future.value(''),
      reducedMotion: true,
    );
    await tester.pump();
    expect(router.routeInformationProvider.value.uri.path, '/welcome');
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('desmontar durante la precarga libera el controlador', (
    tester,
  ) async {
    final session = Completer<String>();
    await mountSplash(tester, session: session.future);
    await tester.pumpWidget(const SizedBox.shrink());
    session.complete('');
    await tester.pump(const Duration(seconds: 3));
    expect(tester.takeException(), isNull);
  });

  for (final size in [
    const Size(320, 568),
    const Size(375, 667),
    const Size(390, 844),
    const Size(430, 932),
    const Size(768, 1024),
  ]) {
    for (final company in [false, true]) {
      testWidgets(
        'login ${company ? 'empresa' : 'estudiante'} $size con teclado',
        (tester) async {
          tester.view.devicePixelRatio = 1;
          tester.view.physicalSize = size;
          addTearDown(tester.view.reset);
          final router = GoRouter(
            routes: [
              GoRoute(
                path: '/',
                builder: (_, _) => company
                    ? const CompanyLoginScreen()
                    : const LoginScreenStudent(),
              ),
            ],
          );
          addTearDown(router.dispose);
          await tester.pumpWidget(
            ProviderScope(
              overrides: [
                startupProvider.overrideWith((ref) async {}),
                brandLogoProvider.overrideWith((ref) async => null),
                sessionProvider.overrideWith(() => _Session(Future.value(''))),
              ],
              child: ScreenUtilInit(
                designSize: const Size(375, 812),
                minTextAdapt: true,
                splitScreenMode: true,
                builder: (_, _) => MaterialApp.router(
                  theme: AppTheme.lightTheme,
                  routerConfig: router,
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          if (!company && const bool.fromEnvironment('PARTICIPANT_CIF_LOGIN')) {
            expect(find.text('CIF'), findsOneWidget);
            final alternative = find.text('Usar correo electrónico');
            await tester.ensureVisible(alternative);
            await tester.tap(alternative);
            await tester.pumpAndSettle();
            expect(find.text('Correo institucional'), findsOneWidget);
            expect(find.text('Usar CIF'), findsOneWidget);
          }
          final password = find.byType(TextField).last;
          tester.view.viewInsets = const FakeViewPadding(bottom: 280);
          await tester.pump();
          await tester.showKeyboard(password);
          await tester.ensureVisible(password);
          await tester.pumpAndSettle();
          expect(
            tester.getRect(password).bottom,
            lessThanOrEqualTo(size.height - 280),
          );
          expect(tester.takeException(), isNull);
          await tester.enterText(password, 'prueba');
          expect(find.text('prueba'), findsOneWidget);
          await tester.pumpWidget(const SizedBox.shrink());
        },
      );
    }
  }
}
