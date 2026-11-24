import 'dart:ui' as ui;

import 'package:bolsa_trabajo_uam/core/layout/adaptive_role_shell.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_section_navigation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts(bundledPoppins: true);
  testWidgets(
    'conserva una sola página y su estado al pasar por cuatro tramos',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 600);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var count = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: AdaptiveRoleShell(
            roleLabel: 'Empresas',
            destinations: const [
              AppSectionDestination('Inicio', Icons.home_outlined),
              AppSectionDestination('Vacantes', Icons.work_outline),
            ],
            selected: 0,
            onSelected: (_) {},
            compactNavigation: const Text('Barra compacta'),
            child: Navigator(
              onGenerateRoute: (_) => MaterialPageRoute<void>(
                builder: (context) => StatefulBuilder(
                  builder: (context, setState) => Center(
                    child: TextButton(
                      onPressed: () => setState(() => count++),
                      child: Text('Contenido $count'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Contenido 0'));
      await tester.pumpAndSettle();
      final element = tester.element(find.byType(StatefulBuilder));
      expect(find.text('Barra compacta'), findsOneWidget);
      for (final (width, menu, rail) in [
        (768.0, true, false),
        (1024.0, false, true),
        (1440.0, false, false),
        (390.0, false, false),
      ]) {
        tester.view.physicalSize = Size(width, 480);
        await tester.pumpAndSettle();
        expect(find.text('Contenido 1'), findsOneWidget);
        expect(
          identical(element, tester.element(find.byType(StatefulBuilder))),
          isTrue,
        );
        expect(find.text('Secciones'), menu ? findsOneWidget : findsNothing);
        if (menu) {
          expect(find.bySemanticsLabel('Secciones'), findsOneWidget);
          final trigger = tester.widget<OutlinedButton>(
            find.widgetWithText(OutlinedButton, 'Secciones'),
          );
          trigger.focusNode!.requestFocus();
          await tester.pump();
          await tester.sendKeyEvent(LogicalKeyboardKey.enter);
          await tester.pumpAndSettle();
          expect(find.text('Vacantes'), findsOneWidget);
          await tester.sendKeyEvent(LogicalKeyboardKey.tab);
          await tester.pump();
          expect(trigger.focusNode!.hasFocus, isFalse);
          await tester.sendKeyEvent(LogicalKeyboardKey.escape);
          await tester.pumpAndSettle();
          expect(find.text('Vacantes'), findsNothing);
          expect(trigger.focusNode!.hasFocus, isTrue);
        }
        expect(
          find.byType(NavigationRail),
          rail ? findsOneWidget : findsNothing,
        );
        expect(tester.takeException(), isNull);
      }
    },
    semanticsEnabled: true,
  );

  for (final (role, width) in [('Empresas', 720.0), ('Participantes', 768.0)]) {
    testWidgets(
      '$role comparte orden, foco y activación en Secciones',
      (tester) async {
        tester.view.devicePixelRatio = 1;
        tester.view.physicalSize = Size(width, 600);
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final content = FocusNode();
        addTearDown(content.dispose);
        final selected = ValueNotifier(0);
        addTearDown(selected.dispose);
        final contentButton = Center(
          child: TextButton(
            focusNode: content,
            onPressed: () {},
            child: const Text('Acción de contenido'),
          ),
        );
        final activations = <int>[];
        const labels = [
          'Inicio',
          'Vacantes disponibles',
          'Notificaciones de la cuenta',
          'Mi perfil profesional',
          'Configuración general',
        ];
        await tester.pumpWidget(
          MaterialApp(
            home: ValueListenableBuilder(
              valueListenable: selected,
              builder: (context, index, child) => AdaptiveRoleShell(
                roleLabel: role,
                destinations: [
                  for (final label in labels)
                    AppSectionDestination(label, Icons.work_outline),
                ],
                selected: index,
                onSelected: (index) {
                  activations.add(index);
                  selected.value = index;
                },
                compactNavigation: const SizedBox.shrink(),
                child: child!,
              ),
              child: role == 'Empresas'
                  ? Navigator(
                      onGenerateRoute: (_) => MaterialPageRoute<void>(
                        builder: (_) => contentButton,
                      ),
                    )
                  : contentButton,
            ),
          ),
        );
        await tester.pumpAndSettle();

        Future<void> press(LogicalKeyboardKey key) async {
          await tester.sendKeyEvent(key);
          await tester.pumpAndSettle();
        }

        Future<void> previous() async {
          await tester.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
          await press(LogicalKeyboardKey.tab);
          await tester.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
        }

        void expectFocus(String label) {
          final control = find.bySemanticsLabel(label);
          expect(control, findsOneWidget);
          expect(
            tester
                .getSemantics(control)
                .getSemanticsData()
                .flagsCollection
                .isFocused,
            ui.Tristate.isTrue,
          );
        }

        if (role == 'Empresas') {
          final trigger = find.widgetWithText(OutlinedButton, 'Secciones');
          tester.widget<OutlinedButton>(trigger).focusNode!.requestFocus();
          await tester.pumpAndSettle();
        }
        expectFocus('Secciones');
        for (final key in [
          LogicalKeyboardKey.enter,
          LogicalKeyboardKey.space,
        ]) {
          await press(key);
          for (final label in labels) {
            await press(LogicalKeyboardKey.tab);
            expectFocus(label);
          }
          await press(LogicalKeyboardKey.tab);
          expect(content.hasPrimaryFocus, isTrue);
          for (final label in labels.reversed) {
            await previous();
            expectFocus(label);
          }
          await press(LogicalKeyboardKey.escape);
          expectFocus('Secciones');
          expect(find.bySemanticsLabel(labels.first), findsNothing);

          await press(key);
          final target = tester.getSemantics(find.bySemanticsLabel(labels[2]));
          target.owner!.performAction(target.id, ui.SemanticsAction.focus);
          await tester.pumpAndSettle();
          expectFocus(labels[2]);
          await press(key);
          expectFocus('Secciones');
        }
        expect(activations, [2, 2]);
      },
      semanticsEnabled: true,
    );
  }
}
