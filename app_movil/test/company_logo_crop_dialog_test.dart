import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_logo_crop_dialog.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as image;

void main() {
  Future<void> open(
    WidgetTester tester,
    ValueChanged<Uint8List?> result,
  ) async {
    final source = image.Image(width: 120, height: 60);
    image.fill(source, color: image.ColorRgb8(255, 0, 0));
    image.fillRect(
      source,
      x1: 60,
      y1: 0,
      x2: 119,
      y2: 59,
      color: image.ColorRgb8(0, 0, 255),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            child: const Text('Abrir'),
            onPressed: () async => result(
              await showDialog<Uint8List>(
                context: context,
                builder: (_) => CompanyLogoCropDialog(source: source),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Abrir'));
    await tester.pumpAndSettle();
  }

  testWidgets('el desplazamiento modifica el JPEG cuadrado exportado', (
    tester,
  ) async {
    Uint8List? result;
    await open(tester, (bytes) => result = bytes);
    for (var i = 0; i < 5; i++) {
      await tester.tap(find.byTooltip('Mover recorte a la derecha'));
      await tester.pump();
    }
    await tester.tap(find.text('Aplicar'));
    await tester.pumpAndSettle();
    final decoded = image.decodeJpg(result!)!;
    expect(decoded.width, 60);
    expect(decoded.height, 60);
    expect(decoded.getPixel(10, 30).b, greaterThan(240));
  });

  testWidgets('Escape cancela el diálogo compacto sin exportar una imagen', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 450);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    var closed = false;
    await open(tester, (bytes) {
      closed = true;
      expect(bytes, isNull);
    });
    expect(tester.takeException(), isNull);
    expect(tester.getRect(find.text('Aplicar')).bottom, lessThan(450));
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(closed, isTrue);
  });
}
