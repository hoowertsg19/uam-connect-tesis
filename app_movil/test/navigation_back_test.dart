import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/router.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'helpers/local_google_fonts.dart';

class EmptySession extends SessionNotifier {
  @override
  Future<String> build() async => '';
}

Future<GoRouter> mount(WidgetTester tester, String route) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final container = ProviderContainer(
    overrides: [sessionProvider.overrideWith(EmptySession.new)],
  );
  addTearDown(container.dispose);
  await container.read(sessionProvider.future);
  final router = container.read(routerProvider);
  addTearDown(router.dispose);
  router.go(route);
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
  return router;
}

void main() {
  useLocalGoogleFonts();
  for (final participant in [true, false]) {
    testWidgets(
      'login sin pila vuelve hasta selector: participante=$participant',
      (tester) async {
        final router = await mount(
          tester,
          participant ? '/login' : '/company-login',
        );
        await tester.tap(find.byIcon(Icons.arrow_back_ios_new_rounded));
        await tester.pumpAndSettle();
        expect(
          router.routerDelegate.currentConfiguration.last.matchedLocation,
          '/role-selection',
        );
        expect(find.text('Participante UAM'), findsOneWidget);
        expect(find.text('Empresa'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
    testWidgets(
      'Atrás del sistema en bienvenida sin pila: participante=$participant',
      (tester) async {
        final router = await mount(
          tester,
          participant ? '/student-welcome' : '/company-welcome',
        );
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(
          router.routerDelegate.currentConfiguration.last.matchedLocation,
          '/role-selection',
        );
      },
    );
  }
  for (final participant in [true, false]) {
    testWidgets('rol abre acceso directo y permite registrarse: $participant', (
      tester,
    ) async {
      final router = await mount(tester, '/role-selection');
      await tester.pump(const Duration(seconds: 1));
      await tester.tap(find.text(participant ? 'Participante UAM' : 'Empresa'));
      await tester.pumpAndSettle();
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        participant ? '/login' : '/company-login',
      );
      final register = find.text(
        participant
            ? 'Crear cuenta de participante'
            : 'Solicitar acceso para mi empresa',
      );
      await tester.ensureVisible(register);
      await tester.tap(register);
      await tester.pumpAndSettle();
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        participant ? '/register-cif' : '/company-terms',
      );
      expect(tester.takeException(), isNull);
    });
  }
  for (final size in [const Size(320, 568), const Size(768, 1024)]) {
    testWidgets('selector ilustrado permite elegir con texto grande en $size', (
      tester,
    ) async {
      final router = await mount(tester, '/role-selection');
      tester.view.physicalSize = size;
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Empresa'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Empresa'));
      await tester.pumpAndSettle();
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        '/company-login',
      );
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('selector abierto directamente vuelve a bienvenida', (
    tester,
  ) async {
    final router = await mount(tester, '/role-selection');
    await tester.tap(find.byTooltip('Volver'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(
      router.routerDelegate.currentConfiguration.last.matchedLocation,
      '/welcome',
    );
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets('una pila normal regresa a la pantalla anterior', (tester) async {
    final router = await mount(tester, '/role-selection');
    await tester.tap(find.text('Participante UAM'));
    await tester.pumpAndSettle();
    expect(router.canPop(), true);
    await tester.tap(find.byIcon(Icons.arrow_back_ios_new_rounded));
    await tester.pumpAndSettle();
    expect(
      router.routerDelegate.currentConfiguration.last.matchedLocation,
      '/role-selection',
    );
  });
  for (final route in [
    '/company-settings',
    '/create-vacancy',
    '/student-settings',
  ]) {
    testWidgets('sesión cerrada protege $route y conserva el rol del login', (
      tester,
    ) async {
      final router = await mount(tester, route);
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        route.startsWith('/student-') ? '/login' : '/company-login',
      );
    });
  }
}
