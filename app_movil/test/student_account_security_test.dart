import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_security_success_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_account_security_screen.dart';
import 'helpers/local_google_fonts.dart';

class FakeSecurity extends CompanySecurityService {
  FakeSecurity(super.ref);
  String? oldPassword;
  String? password;
  bool rejectCurrent = false;
  @override
  Future<void> updatePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    if (rejectCurrent) throw Exception('La contraseña actual es incorrecta.');
    oldPassword = currentPassword;
    password = newPassword;
  }
}

void main() {
  useLocalGoogleFonts();
  for (final participant in [true, false]) {
    testWidgets('recuperación vuelve al login del rol $participant', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(375, 812);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final router = GoRouter(
        routes: [
          GoRoute(
            path: '/',
            builder: (_, _) => CompanySecuritySuccessScreen(
              fromRecovery: true,
              participant: participant,
            ),
          ),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('Login participante')),
          ),
          GoRoute(
            path: '/company-login',
            builder: (_, _) => const Scaffold(body: Text('Login empresa')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Volver al Inicio de Sesión'));
      await tester.pumpAndSettle();
      expect(
        find.text(participant ? 'Login participante' : 'Login empresa'),
        findsOneWidget,
      );
    });
  }
  testWidgets('exige confirmación y conserva espacios en contraseña', (
    tester,
  ) async {
    late FakeSecurity fake;
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const StudentAccountSecurityScreen(),
        ),
        GoRoute(
          path: '/login',
          builder: (_, _) => const Scaffold(body: Text('Login participante')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          companySecurityServiceProvider.overrideWith(
            (ref) => fake = FakeSecurity(ref),
          ),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.enterText(
      find.byKey(const ValueKey('current-password')),
      ' actual ',
    );
    await tester.enterText(
      find.byKey(const ValueKey('new-password')),
      ' Nueva123! ',
    );
    await tester.enterText(
      find.byKey(const ValueKey('confirm-password')),
      'otra',
    );
    await tester.tap(find.text('Actualizar contraseña'));
    await tester.pumpAndSettle();
    expect(find.text('Las contraseñas no coinciden.'), findsOneWidget);
    await tester.enterText(
      find.byKey(const ValueKey('confirm-password')),
      ' Nueva123! ',
    );
    fake =
        ProviderScope.containerOf(
              tester.element(find.byType(StudentAccountSecurityScreen)),
            ).read(companySecurityServiceProvider)
            as FakeSecurity;
    fake.rejectCurrent = true;
    await tester.tap(find.text('Actualizar contraseña'));
    await tester.pumpAndSettle();
    expect(find.text('La contraseña actual es incorrecta.'), findsOneWidget);
    expect(find.byKey(const ValueKey('current-password')), findsOneWidget);
    fake.rejectCurrent = false;
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Actualizar contraseña'));
    await tester.pumpAndSettle();
    expect(fake.oldPassword, ' actual ');
    expect(fake.password, ' Nueva123! ');
    expect(find.text('Login participante'), findsOneWidget);
  });
}
