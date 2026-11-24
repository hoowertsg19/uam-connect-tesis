import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';

void main() {
  for (final width in [320.0, 430.0]) {
    for (final layout in SkeletonLayout.values) {
      testWidgets('skeleton $layout adaptable a $width px y texto 200%', (
        tester,
      ) async {
        tester.view.physicalSize = Size(width, 568);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final semantics = tester.ensureSemantics();
        await tester.pumpWidget(
          MaterialApp(
            home: MediaQuery(
              data: MediaQueryData(
                size: Size(width, 568),
                textScaler: const TextScaler.linear(2),
                disableAnimations: true,
              ),
              child: Scaffold(body: ContentSkeleton(layout: layout)),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.bySemanticsLabel('Cargando contenido'), findsOneWidget);
        expect(find.byType(Scrollable), findsOneWidget);
        semantics.dispose();
      });
    }
  }
  testWidgets('carga animada se elimina sin dejar tickers', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: ContentSkeleton())),
    );
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
  testWidgets('skeleton embebido funciona dentro de una lista', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ContentSkeleton(scrollable: false),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    expect(tester.takeException(), isNull);
  });
}
