import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';

void main() {
  testWidgets('selecciona departamento local sin permisos ni proveedores', (
    tester,
  ) async {
    final controller = TextEditingController(text: 'Masaya, Nicaragua');
    String? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DepartmentLocationField(
            controller: controller,
            builder: (_, field, focus) =>
                TextField(controller: field, focusNode: focus),
            itemBuilder: (_, name) => ListTile(title: Text(name)),
            onSelected: (name) {
              selected = name;
              controller.text = name;
            },
          ),
        ),
      ),
    );
    expect(controller.text, 'Masaya, Nicaragua');
    expect(find.textContaining('Open-Meteo'), findsNothing);
    await tester.tap(find.byType(DepartmentLocationField));
    await tester.pumpAndSettle();
    expect(nicaraguaDepartments.length, 17);
    await tester.enterText(find.byKey(const Key('department-search')), 'leon');
    await tester.pumpAndSettle();
    await tester.tap(find.text('León'));
    await tester.pumpAndSettle();
    expect(selected, 'León');
    expect(controller.text, 'León');
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    controller.dispose();
  });
  testWidgets(
    'selector incluye regiones, no acepta ubicaciones libres y permite cancelar',
    (tester) async {
      String? selected;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () async {
                  selected = await DepartmentLocationField.pick(context);
                },
                child: const Text('Abrir'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Abrir'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('department-search')),
        'caribe',
      );
      await tester.pumpAndSettle();
      expect(
        find.text('Región Autónoma de la Costa Caribe Norte'),
        findsOneWidget,
      );
      expect(
        find.text('Región Autónoma de la Costa Caribe Sur'),
        findsOneWidget,
      );
      await tester.enterText(
        find.byKey(const Key('department-search')),
        'Madrid',
      );
      await tester.pumpAndSettle();
      expect(find.text('No se encontraron departamentos.'), findsOneWidget);
      await tester.tap(find.byTooltip('Cerrar'));
      await tester.pumpAndSettle();
      expect(selected, isNull);
    },
  );
  for (final scale in [1.0, 2.0]) {
    testWidgets('selector en 320px con teclado y texto $scale', (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      tester.view.viewInsets = const FakeViewPadding(bottom: 240);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetViewInsets);
      String? selected;
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () async {
                  selected = await DepartmentLocationField.pick(context);
                },
                child: const Text('Abrir'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Abrir'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('department-search')), 'rio');
      await tester.pumpAndSettle();
      await tester.drag(find.byType(ListView), const Offset(0, -200));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Río San Juan'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Río San Juan'));
      await tester.pumpAndSettle();
      expect(selected, 'Río San Juan');
      expect(tester.takeException(), isNull);
    });
  }
}
