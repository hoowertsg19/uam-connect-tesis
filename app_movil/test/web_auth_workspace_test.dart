import 'dart:ui' as ui;

import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_section_navigation.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/auth_workspace.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/web_login_form.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts(bundledPoppins: true);

  testWidgets(
    'selector del registro enlaza foco semántico y teclado',
    (tester) async {
      final controller = TextEditingController();
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: DepartmentLocationField(
              singleFocusSemantics: true,
              controller: controller,
              builder: (context, text, focus) =>
                  TextField(controller: text, focusNode: focus),
              itemBuilder: (_, label) => Text(label),
              onSelected: (_) {},
            ),
          ),
        ),
      );
      final control = find.bySemanticsLabel('Seleccionar departamento');
      final node = tester.getSemantics(control);
      node.owner!.performAction(node.id, ui.SemanticsAction.focus);
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();
      expect(find.text('Departamento o región'), findsOneWidget);
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(find.text('Departamento o región'), findsNothing);
      expect(
        tester
            .getSemantics(control)
            .getSemanticsData()
            .flagsCollection
            .isFocused,
        ui.Tristate.isTrue,
      );
    },
    semanticsEnabled: true,
  );

  testWidgets('acceso web conserva campos y foco al redimensionar', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 780);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final email = TextEditingController();
    final password = TextEditingController();
    addTearDown(email.dispose);
    addTearDown(password.dispose);
    var submits = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: WebLoginForm(
          track: AuthTrack.participant,
          email: email,
          password: password,
          busy: false,
          error: null,
          onSubmit: () => submits++,
          onBack: () {},
          onRecovery: () {},
          onRegister: () {},
        ),
      ),
    );
    final fields = find.byType(EditableText);
    final submit = find.widgetWithText(FilledButton, 'Iniciar sesión');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(
      tester.widget<EditableText>(fields.first).focusNode.hasFocus,
      isTrue,
    );
    expect(find.text('Ingresa tu correo electrónico.'), findsOneWidget);
    expect(submits, 0);
    await tester.enterText(fields.first, 'qa@example.invalid');
    for (final width in [768.0, 1024.0, 1440.0, 390.0]) {
      tester.view.physicalSize = Size(width, 780);
      await tester.pumpAndSettle();
      expect(email.text, 'qa@example.invalid');
      expect(
        tester.widget<EditableText>(fields.first).focusNode.hasFocus,
        isTrue,
      );
      expect(tester.takeException(), isNull);
    }
    await tester.enterText(fields.last, 'Sintetica!123');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(submits, 1);
  });

  testWidgets('el acceso web admite texto aumentado y scroll', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(720, 500);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final email = TextEditingController();
    final password = TextEditingController();
    addTearDown(email.dispose);
    addTearDown(password.dispose);
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: WebLoginForm(
          track: AuthTrack.company,
          email: email,
          password: password,
          busy: false,
          error: 'La conexión se interrumpió. Inténtalo de nuevo.',
          onSubmit: () {},
          onBack: () {},
          onRecovery: () {},
          onRegister: () {},
        ),
      ),
    );
    await tester.ensureVisible(
      find.text('¿Tu empresa aún no es parte? Solicita el registro.'),
    );
    await tester.pumpAndSettle();
    expect(find.text('Correo electrónico'), findsOneWidget);
    expect(
      find.text('La conexión se interrumpió. Inténtalo de nuevo.'),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });

  group('W01 V2 Role Selection (AUTH-01)', () {
    for (final width in [320.0, 768.0, 1024.0, 1440.0]) {
      for (final scale in [1.0, 2.0]) {
        testWidgets(
          'sin overflow ni errores a ${width.toInt()} px y texto $scale',
          (tester) async {
            tester.view.devicePixelRatio = 1;
            tester.view.physicalSize = Size(width, 900);
            tester.platformDispatcher.textScaleFactorTestValue = scale;
            addTearDown(tester.view.resetPhysicalSize);
            addTearDown(tester.view.resetDevicePixelRatio);
            addTearDown(
              tester.platformDispatcher.clearTextScaleFactorTestValue,
            );

            await tester.pumpWidget(
              MaterialApp(
                home: WebRoleSelectionView(
                  onSelectParticipant: () {},
                  onSelectCompany: () {},
                  onBack: () {},
                ),
              ),
            );
            await tester.pumpAndSettle();

            expect(find.text('¿Cómo quieres ingresar?'), findsOneWidget);
            expect(find.text('Soy participante'), findsOneWidget);
            expect(find.text('Soy empresa'), findsOneWidget);
            if (width >= 1024 && scale == 1.0) {
              expect(
                find.text('Talento que\nconecta con\nel futuro.'),
                findsOneWidget,
              );
            }
            expect(tester.takeException(), isNull);
          },
        );
      }
    }

    testWidgets('navega por teclado (Tab, Shift+Tab, Enter) entre roles', (
      tester,
    ) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(1440, 900);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      var participantTaps = 0;
      var companyTaps = 0;
      var backTaps = 0;

      await tester.pumpWidget(
        MaterialApp(
          home: WebRoleSelectionView(
            onSelectParticipant: () => participantTaps++,
            onSelectCompany: () => companyTaps++,
            onBack: () => backTaps++,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tab 1: botón Volver
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      // Tab 2: Tarjeta 01 Soy participante
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      expect(participantTaps, 1);

      // Tab 3: Tarjeta 02 Soy empresa
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      expect(companyTaps, 1);

      // Shift+Tab vuelve a participante, otro Shift+Tab a Volver
      await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
      await tester.pump();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      expect(backTaps, 1);
    });
  });

  group('W01 V2 Logins (AUTH-02 y AUTH-03)', () {
    for (final track in [AuthTrack.participant, AuthTrack.company]) {
      for (final width in [320.0, 768.0, 1024.0, 1440.0]) {
        testWidgets(
          '${track.name} rinde V2 sin overflow a ${width.toInt()} px',
          (tester) async {
            tester.view.devicePixelRatio = 1;
            tester.view.physicalSize = Size(width, 900);
            addTearDown(tester.view.resetPhysicalSize);
            addTearDown(tester.view.resetDevicePixelRatio);

            final email = TextEditingController();
            final password = TextEditingController();
            addTearDown(email.dispose);
            addTearDown(password.dispose);

            await tester.pumpWidget(
              MaterialApp(
                home: WebLoginForm(
                  track: track,
                  email: email,
                  password: password,
                  busy: false,
                  error: null,
                  onSubmit: () {},
                  onBack: () {},
                  onRecovery: () {},
                  onRegister: () {},
                ),
              ),
            );
            await tester.pumpAndSettle();

            expect(find.text('Te damos la bienvenida'), findsOneWidget);
            expect(
              find.text(
                track == AuthTrack.company
                    ? 'ESPACIO EMPRESA'
                    : 'ESTUDIANTES Y EGRESADOS',
              ),
              findsOneWidget,
            );
            expect(
              find.text(
                'Tu sesión web es privada e independiente en cada pestaña.',
              ),
              findsOneWidget,
            );
            expect(find.text('¿Olvidaste tu contraseña?'), findsOneWidget);
            expect(
              find.widgetWithText(FilledButton, 'Iniciar sesión'),
              findsAtLeastNWidgets(1),
            );
            expect(tester.takeException(), isNull);
          },
        );
      }
    }
  });

  testWidgets('V2RoleSidebar cumple diseño blanco oficial participante/empresa', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Row(
            children: [
              V2RoleSidebar.participant(
                destinations: const [
                  AppSectionDestination('Inicio', Icons.home_outlined),
                  AppSectionDestination('Vacantes', Icons.work_outline),
                ],
                selected: 0,
                onSelected: (_) {},
              ),
              V2RoleSidebar.company(
                destinations: const [
                  AppSectionDestination('Inicio', Icons.home_outlined),
                  AppSectionDestination('Vacantes', Icons.work_outline),
                ],
                selected: 1,
                onSelected: (_) {},
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('MI ESPACIO'), findsOneWidget);
    expect(find.text('ESPACIO EMPRESA'), findsOneWidget);
    expect(
      find.text('Tu información permanece privada por pestaña.'),
      findsOneWidget,
    );
    expect(
      find.text('Cuenta empresarial protegida por pestaña.'),
      findsOneWidget,
    );
    expect(AppAdaptiveTokens.v2Brand, const Color(0xFF0099A8));
    expect(AppAdaptiveTokens.v2SidebarActive, const Color(0xFFE6F7F5));
    expect(AppAdaptiveTokens.v2ActionContrast, const Color(0xFF007A87));
    expect(tester.takeException(), isNull);
  });
}
