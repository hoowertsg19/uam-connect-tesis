import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/router.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_saved_job_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_settings_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_settings_info_screens.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_preferences_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_profile_tab.dart';

class Session extends SessionNotifier {
  static int exits = 0;
  static bool fail = false;
  static Completer<void>? pendingExit;
  void changeAccount() => state = const AsyncData('other-account');
  void useToken(String token) => state = AsyncData(token);
  @override
  Future<String> build() async => 'account';
  @override
  Future<bool> logoutIfToken(String expected, {bool revoke = false}) async {
    exits++;
    await pendingExit?.future;
    if (fail) throw Exception('storage unavailable');
    state = const AsyncData('');
    return true;
  }
}

class Notifications extends StudentNotificationsNotifier {
  @override
  Future<List<StudentNotification>> build() async {
    await ref.watch(sessionProvider.future);
    return [
      StudentNotification.fromJson({
        'id': 'n',
        'message': 'Aviso',
        'isRead': false,
      }),
    ];
  }
}

class Saved extends StudentSavedJobsNotifier {
  @override
  Future<List<StudentSavedJob>> build() async => [];
}

class Profile extends StudentProfileNotifier {
  static bool failSave = false;
  static int saves = 0;
  static bool failLoad = false;
  static Completer<void>? pendingLoad;
  @override
  Future<StudentProfileData> build() async {
    await ref.watch(sessionProvider.future);
    await pendingLoad?.future;
    if (failLoad) throw Exception('network');
    return StudentProfileData.fromJson({
      'id': 'p',
      'userId': 'u',
      'firstName': 'Ana',
      'lastName': 'López',
      'email': 'test@example.invalid',
      'cif': '22010001',
      'role': 'ALUMNI',
      'approvalStatus': 'PENDING',
      'preferredCity': 'León',
      'availability': 'Flexible',
      'preferredTracks': ['Datos'],
      'preferredModalities': ['Remoto'],
    });
  }

  @override
  Future<StudentProfileData> updateProfile({
    List<String>? skills,
    dynamic languages,
    List<String>? preferredTracks,
    List<String>? preferredModalities,
    String? preferredCity,
    String? availability,
    String? experience,
  }) async {
    saves++;
    if (failSave) throw Exception('network');
    final next = state.value!.copyWith(
      preferredTracks: preferredTracks,
      preferredModalities: preferredModalities,
      preferredCity: preferredCity,
      availability: availability,
    );
    state = AsyncData(next);
    return next;
  }
}

Future<GoRouter> mount(
  WidgetTester tester, {
  String path = '/student-settings',
  bool profile = false,
  bool settle = true,
}) async {
  final router = GoRouter(
    initialLocation: path,
    routes: [
      GoRoute(
        path: '/profile',
        builder: (_, _) =>
            const Scaffold(body: SafeArea(child: StudentProfileTab())),
      ),
      GoRoute(
        path: '/student-settings',
        builder: (_, _) => const StudentSettingsScreen(),
      ),
      GoRoute(
        path: '/student-account',
        builder: (_, _) => const StudentAccountScreen(),
      ),
      GoRoute(
        path: '/student-help',
        builder: (_, _) => const StudentHelpScreen(),
      ),
      GoRoute(
        path: '/student-preferences',
        builder: (_, _) => const StudentPreferencesScreen(),
      ),
      for (final route in [
        '/student-notifications',
        '/student-account-security',
        '/login',
      ])
        GoRoute(
          path: route,
          builder: (_, _) => Scaffold(body: Text('destino $route')),
        ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        studentProfileProvider.overrideWith(Profile.new),
        studentNotificationsProvider.overrideWith(Notifications.new),
        studentSavedJobsProvider.overrideWith(Saved.new),
        appPackageInfoProvider.overrideWith(
          (ref) async => PackageInfo(
            appName: 'UAM',
            packageName: 'test',
            version: '2.3.4',
            buildNumber: '17',
          ),
        ),
      ],
      child: ScreenUtilInit(
        designSize: const Size(375, 812),
        builder: (_, _) => profile
            ? const MaterialApp(
                home: Scaffold(body: SafeArea(child: StudentProfileTab())),
              )
            : MaterialApp.router(routerConfig: router),
      ),
    ),
  );
  if (settle) await tester.pumpAndSettle();
  return router;
}

void main() {
  setUp(() {
    Session.exits = 0;
    Session.fail = false;
    Session.pendingExit = null;
    Profile.saves = 0;
    Profile.failSave = false;
    Profile.failLoad = false;
    Profile.pendingLoad = null;
  });
  for (final path in ['/student-account', '/student-preferences']) {
    testWidgets('$path carga con skeleton y permite reintentar', (
      tester,
    ) async {
      Profile.pendingLoad = Completer<void>();
      await mount(tester, path: path, settle: false);
      // El skeleton tiene animación continua: liberar la petición antes de settle.
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.byType(ContentSkeleton), findsOneWidget);
      Profile.failLoad = true;
      Profile.pendingLoad!.complete();
      await tester.pumpAndSettle();
      expect(find.text('Reintentar'), findsOneWidget);
      Profile.failLoad = false;
      await tester.tap(find.text('Reintentar'));
      await tester.pumpAndSettle();
      expect(find.text('Reintentar'), findsNothing);
    });
  }
  testWidgets('la guía local funciona sin consultar perfil', (tester) async {
    Profile.failLoad = true;
    await mount(tester, path: '/student-help');
    await tester.tap(find.text('Registro y aprobación'));
    await tester.pumpAndSettle();
    expect(
      find.text(StudentHelpScreen.topics['Registro y aprobación']!),
      findsOneWidget,
    );
  });
  testWidgets('una confirmación anterior no cierra otra cuenta', (
    tester,
  ) async {
    await mount(tester);
    await tester.scrollUntilVisible(find.text('Cerrar sesión'), 250);
    await tester.ensureVisible(find.text('Cerrar sesión'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cerrar sesión'));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(
      tester.element(find.byType(StudentSettingsScreen)),
    );
    (container.read(sessionProvider.notifier) as Session).changeAccount();
    await tester.tap(find.widgetWithText(FilledButton, 'Cerrar sesión'));
    await tester.pumpAndSettle();
    expect(Session.exits, 0);
    expect(container.read(sessionProvider).value, 'other-account');
  });
  testWidgets('cerrar sesión bloquea pulsaciones durante almacenamiento', (
    tester,
  ) async {
    Session.pendingExit = Completer<void>();
    await mount(tester);
    await tester.scrollUntilVisible(find.text('Cerrar sesión'), 250);
    await tester.ensureVisible(find.text('Cerrar sesión'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cerrar sesión'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Cerrar sesión'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cerrando sesión…'));
    expect(Session.exits, 1);
    Session.pendingExit!.complete();
    await tester.pumpAndSettle();
    expect(find.text('destino /login'), findsOneWidget);
  });
  testWidgets('rutas de configuración exigen sesión y rol participante', (
    tester,
  ) async {
    await mount(tester);
    final container = ProviderScope.containerOf(
      tester.element(find.byType(StudentSettingsScreen)),
    );
    final notifier = RouterNotifier(container.read(Provider((ref) => ref)));
    addTearDown(notifier.dispose);
    final context = tester.element(find.byType(StudentSettingsScreen));
    for (final role in ['STUDENT', 'ALUMNI', 'COMPANY']) {
      final token =
          'e30.${base64Url.encode(utf8.encode(jsonEncode({'role': role}))).replaceAll('=', '')}.signature';
      (container.read(sessionProvider.notifier) as Session).useToken(token);
      for (final path in [
        '/student-settings',
        '/student-account',
        '/student-preferences',
        '/student-help',
        '/student-company/company',
      ]) {
        final state = GoRouterState(
          GoRouter.of(context).configuration,
          uri: Uri.parse(path),
          matchedLocation: path,
          name: null,
          path: path,
          fullPath: path,
          pathParameters: {},
          pageKey: ValueKey(path),
        );
        expect(
          notifier.redirect(context, state),
          role == 'COMPANY' ? '/company-dashboard' : isNull,
        );
        (container.read(sessionProvider.notifier) as Session).useToken('');
        expect(notifier.redirect(context, state), '/login');
        (container.read(sessionProvider.notifier) as Session).useToken(token);
      }
    }
  });
  testWidgets('perfil tiene un único acceso de configuración', (tester) async {
    await mount(tester, profile: true);
    expect(find.byTooltip('Configuración'), findsOneWidget);
    expect(find.byTooltip('Cuenta y seguridad'), findsNothing);
    expect(find.byTooltip('Cerrar sesion'), findsNothing);
  });
  testWidgets('Guardadas en perfil es un acceso a la colección del catálogo', (
    tester,
  ) async {
    await mount(tester, path: '/profile');
    var opened = 0;
    await tester.pumpWidget(
      ProviderScope(
        key: UniqueKey(),
        overrides: [
          studentProfileProvider.overrideWith(Profile.new),
          sessionProvider.overrideWith(Session.new),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp(
            home: Scaffold(
              body: StudentProfileTab(onOpenSaved: () => opened++),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Guardadas'));
    expect(opened, 1);
    expect(
      find.text('Tus oportunidades, reunidas en Vacantes'),
      findsOneWidget,
    );
  });
  for (final entry in {
    'Datos de mi cuenta': '/student-account',
    'Cambiar contraseña': '/student-account-security',
    'Personalizar oportunidades': '/student-preferences',
    'Mis notificaciones': '/student-notifications',
    'Guía de uso': '/student-help',
  }.entries) {
    testWidgets('fila ${entry.key} abre su destino', (tester) async {
      final router = await mount(tester);
      await tester.scrollUntilVisible(find.text(entry.key), 180);
      await tester.ensureVisible(find.text(entry.key));
      await tester.pumpAndSettle();
      await tester.tap(find.text(entry.key));
      await tester.pumpAndSettle();
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        entry.value,
      );
    });
  }
  for (final width in [320.0, 430.0]) {
    for (final path in [
      '/student-account',
      '/student-preferences',
      '/student-help',
    ]) {
      testWidgets('$path admite $width px y texto al 200%', (tester) async {
        tester.view.physicalSize = Size(width, 568);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        tester.platformDispatcher.textScaleFactorTestValue = 2;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await mount(tester, path: path);
        for (var i = 0; i < 8; i++) {
          await tester.drag(
            find.byType(Scrollable).first,
            const Offset(0, -300),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
        }
      });
    }
    testWidgets('centro accesible a $width px, texto 200% y versión real', (
      tester,
    ) async {
      tester.view.physicalSize = Size(width, 812);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await mount(tester);
      await tester.scrollUntilVisible(
        find.text('Acerca de UAM Connect'),
        220,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Acerca de UAM Connect'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Acerca de UAM Connect'));
      await tester.pumpAndSettle();
      expect(find.text('Versión 2.3.4\nCompilación 17'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('datos de cuenta muestran condición y aprobación sin editar', (
    tester,
  ) async {
    await mount(tester, path: '/student-account');
    expect(find.text('22010001'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Pendiente de aprobación'),
      150,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Egresado'), findsOneWidget);
    expect(find.byType(TextFormField), findsNothing);
  });
  testWidgets('cancelar salida conserva sesión y un fallo permite reintentar', (
    tester,
  ) async {
    await mount(tester);
    await tester.scrollUntilVisible(
      find.text('Cerrar sesión'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(find.text('Cerrar sesión'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cerrar sesión').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(Session.exits, 0);
    Session.fail = true;
    await tester.tap(find.text('Cerrar sesión').last);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Cerrar sesión'));
    await tester.pumpAndSettle();
    expect(
      find.text('No se pudo cerrar sesión. Intenta nuevamente.'),
      findsOneWidget,
    );
    Session.fail = false;
    await tester.tap(find.text('Cerrar sesión').last);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Cerrar sesión'));
    await tester.pumpAndSettle();
    expect(find.text('destino /login'), findsOneWidget);
  });
  testWidgets(
    'preferencias precargadas, error conserva cambios y guardado sin CV',
    (tester) async {
      await mount(tester, path: '/student-preferences');
      expect(
        tester
            .widget<FilterChip>(find.widgetWithText(FilterChip, 'Datos'))
            .selected,
        true,
      );
      await tester.tap(find.widgetWithText(FilterChip, 'Negocio'));
      // Espera el aviso de cambios antes de calcular el desplazamiento al botón.
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Guardar preferencias'),
        180,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Guardar preferencias'));
      await tester.pumpAndSettle();
      Profile.failSave = true;
      await tester.tap(find.text('Guardar preferencias'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Conservamos tus cambios'), findsOneWidget);
      Profile.failSave = false;
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Guardar preferencias'));
      await tester.pumpAndSettle();
      expect(Profile.saves, 2);
      expect(find.text('Preferencias guardadas.'), findsOneWidget);
    },
  );
  testWidgets('volver con cambios permite continuar editando o descartarlos', (
    tester,
  ) async {
    final router = await mount(tester);
    router.push('/student-preferences');
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilterChip, 'Negocio'));
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Seguir editando'));
    await tester.pumpAndSettle();
    expect(find.text('Preferencias'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Descartar'));
    await tester.pumpAndSettle();
    expect(find.text('Configuración'), findsOneWidget);
    expect(Profile.saves, 0);
  });
}
