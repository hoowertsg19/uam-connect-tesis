import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/welcome_transition.dart';
import 'dart:math' as math;

import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/brand_logo_data.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/uam_connect_mark.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'dart:ui' as ui;
import 'package:flutter/services.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/brand_motion.dart';
import 'package:flutter_test/flutter_test.dart';

const _svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<g transform="translate(10 20) scale(2)">
<path fill="#0099a8" d="M0 0 L20 0 L20 10 Z"/>
</g></svg>''';

void main() {
  test('el zoom solo avanza, cubre el viewport y desaparece sin encoger', () {
    const begin = Rect.fromLTWH(90, 260, 210, 210);
    const model = PortalZoom(origin: begin, viewport: Size(390, 844));
    expect(model.rectAt(0), begin);
    var width = begin.width;
    for (var i = 1; i <= 20; i++) {
      final current = model.rectAt(i / 20).width;
      expect(current, greaterThanOrEqualTo(width));
      width = current;
    }
    expect(model.rectAt(1).width, greaterThan(844 * 8));
    expect(model.opacityAt(1), 0);
    expect(model.whiteAt(0), 1);
    expect(model.whiteAt(.7), 0);
    expect(BrandMotion.fill(.40), 0);
    expect(BrandMotion.fill(.80), 1);
  });

  testWidgets(
    'los detalles interiores son trazados de manchas dentro del jaguar',
    (tester) async {
      final source = await tester.runAsync(
        () => rootBundle.loadString('assets/logos/logo_details.svg'),
      );
      final geometry = BrandLogoGeometry.fromSvg(source!);
      expect(geometry.contours.length, greaterThanOrEqualTo(6));
      const region = Rect.fromLTRB(258, 408, 542, 772);
      for (final contour in geometry.contours) {
        final bounds = contour.path.getBounds();
        expect(region.contains(bounds.topLeft), isTrue);
        expect(region.contains(bounds.bottomRight), isTrue);
      }
    },
  );

  test('los límites entre capas de color no añaden trazos interiores', () {
    final geometry = BrandLogoGeometry.fromSvg('''
      <svg viewBox="0 0 100 100">
        <path d="M10 10H30V30H10Z"/>
        <path d="M30 10H50V30H30Z"/>
      </svg>''');
    expect(geometry.contours, hasLength(1));
    expect(geometry.length, closeTo(120, .01));
  });

  testWidgets('la silueta de producción coincide con el PNG de origen', (
    tester,
  ) async {
    final ratio = await tester.runAsync(() async {
      final source = await rootBundle.loadString(brandSvgAsset);
      final geometry = BrandLogoGeometry.fromSvg(source);
      final bytes = await rootBundle.load('assets/logos/logoapp.png');
      final codec = await ui.instantiateImageCodec(
        bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
      );
      final image = (await codec.getNextFrame()).image;
      codec.dispose();
      for (final viewport in [
        const Size(320, 568),
        const Size(390, 844),
        const Size(768, 1024),
        const Size(844, 390),
        const Size(768, 768),
      ]) {
        final zoom = PortalZoom(
          origin: const Rect.fromLTWH(90, 260, 210, 210),
          viewport: viewport,
        ).rectAt(1);
        for (var y = 0; y <= 10; y++) {
          for (var x = 0; x <= 10; x++) {
            final point = Offset(
              (viewport.width * x / 10 - zoom.left) /
                  zoom.width *
                  geometry.size.width,
              (viewport.height * y / 10 - zoom.top) /
                  zoom.height *
                  geometry.size.height,
            );
            expect(
              geometry.silhouette.contains(point),
              isTrue,
              reason: 'El zoom completo debe cubrir toda la pantalla $viewport',
            );
          }
        }
      }
      final pixels = (await image.toByteData())!.buffer.asUint8List();
      var intersection = 0;
      var union = 0;
      var farMisses = 0;
      for (var y = 0; y < image.height; y += 4) {
        for (var x = 0; x < image.width; x += 4) {
          final i = (y * image.width + x) * 4;
          final bitmap =
              math.min(pixels[i], math.min(pixels[i + 1], pixels[i + 2])) < 235;
          final vector = geometry.silhouette.contains(
            Offset(
              (x + .5) * geometry.size.width / image.width,
              (y + .5) * geometry.size.height / image.height,
            ),
          );
          if (bitmap || vector) union++;
          if (bitmap && vector) intersection++;
          if (bitmap != vector) {
            var nearEdge = false;
            for (final dy in [-2, 0, 2]) {
              for (final dx in [-2, 0, 2]) {
                final nx = (x + dx).clamp(0, image.width - 1);
                final ny = (y + dy).clamp(0, image.height - 1);
                if (bitmap) {
                  nearEdge |= geometry.silhouette.contains(
                    Offset(nx + .5, ny + .5),
                  );
                } else {
                  final ni = (ny * image.width + nx) * 4;
                  nearEdge |=
                      math.min(
                        pixels[ni],
                        math.min(pixels[ni + 1], pixels[ni + 2]),
                      ) <
                      235;
                }
              }
            }
            if (!nearEdge) farMisses++;
          }
        }
      }
      image.dispose();
      debugPrint('Diferencias fuera del borde de 2 px: $farMisses / $union');
      expect(farMisses / union, lessThan(.0001));
      return intersection / union;
    });
    expect(ratio, greaterThan(.99));
    debugPrint(
      'Coincidencia de silueta (IoU): ${(ratio! * 100).toStringAsFixed(2)}%',
    );
  });

  test(
    'conserva coordenadas, escala y longitud de los trazados originales',
    () {
      final geometry = BrandLogoGeometry.fromSvg(_svg);
      expect(geometry.size, const Size(100, 100));
      expect(
        geometry.contours.single.path.getBounds(),
        const Rect.fromLTWH(10, 20, 40, 20),
      );
      expect(geometry.length, closeTo(2 * (30 + math.sqrt(500)), .02));
    },
  );

  test('no permite PNG incrustado ni un fondo vectorizado como símbolo', () {
    for (final source in [
      '<svg viewBox="0 0 100 100"><image href="data:image/png;base64,AA=="/></svg>',
      '<svg viewBox="0 0 100 100"><path d="M0 0H100V100H0Z"/></svg>',
      '<svg viewBox="0 0 100 100"><use href="#logo"/></svg>',
    ]) {
      expect(() => BrandLogoGeometry.fromSvg(source), throwsFormatException);
    }
  });

  test('omite definiciones y aplica el origen del viewBox', () {
    final geometry = BrandLogoGeometry.fromSvg('''
      <svg viewBox="10 20 100 100">
        <defs><path d="M0 0H9999"/></defs>
        <g transform="matrix(1 0 0 1 10 20)"><path d="M0 0L10 0"/></g>
      </svg>''');
    expect(geometry.contours, hasLength(1));
    expect(geometry.contours.single.path.getBounds().left, 0);
    expect(geometry.length, 10);
  });

  testWidgets(
    'dibuja trazado primero y relleno después, con píxeles vectoriales',
    (tester) async {
      final geometry = BrandLogoGeometry.fromSvg(_svg);
      final recorder = ui.PictureRecorder();
      Canvas(
        recorder,
      ).drawPath(geometry.silhouette, Paint()..color = const Color(0xFF0099A8));
      final picture = recorder.endRecording();
      final image = await tester.runAsync(() => picture.toImage(100, 100));
      picture.dispose();
      final data = BrandLogoData(geometry, image!);
      final clock = AnimationController(vsync: tester);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [brandLogoProvider.overrideWith((ref) async => data)],
          child: MaterialApp(
            home: Center(child: UamConnectMark(size: 200, timeline: clock)),
          ),
        ),
      );
      await tester.pump();
      final boundary = tester.renderObject<RenderRepaintBoundary>(
        find.descendant(
          of: find.byKey(const ValueKey('uam-connect-art')),
          matching: find.byType(RepaintBoundary),
        ),
      );
      Future<int> paintedPixels() async {
        final image = await boundary.toImage();
        final bytes = (await image.toByteData())!.buffer.asUint8List();
        var count = 0;
        for (var i = 3; i < bytes.length; i += 4) {
          if (bytes[i] > 0) count++;
        }
        image.dispose();
        return count;
      }

      Future<int> opaqueBrandPixels() async {
        final image = await boundary.toImage();
        final bytes = (await image.toByteData())!.buffer.asUint8List();
        var count = 0;
        for (var i = 0; i < bytes.length; i += 4) {
          if (bytes[i] == 0 &&
              bytes[i + 1] == 153 &&
              bytes[i + 2] == 168 &&
              bytes[i + 3] == 255) {
            count++;
          }
        }
        image.dispose();
        return count;
      }

      final empty = await tester.runAsync(paintedPixels);
      clock.value = .32;
      await tester.pump();
      final traced = await tester.runAsync(paintedPixels);
      clock.value = .565;
      await tester.pump();
      final wiped = await tester.runAsync(opaqueBrandPixels);
      clock.value = 1;
      await tester.pump();
      final completeColor = await tester.runAsync(opaqueBrandPixels);
      final filled = await tester.runAsync(paintedPixels);
      // El barrido pinta una región opaca y deja otra sin rellenar;
      // un fundido global no produciría estos píxeles opacos a medio recorrido.
      expect(wiped, greaterThan(0));
      expect(completeColor, greaterThan(wiped! * 2));
      expect(empty, 0);
      expect(traced, greaterThan(0));
      expect(filled, greaterThan(traced! * 2));
      await tester.pumpWidget(const SizedBox.shrink());
      clock.dispose();
      data.dispose();
    },
  );
}
