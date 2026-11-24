import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_drawing/path_drawing.dart';
import 'package:xml/xml.dart';

const brandSvgAsset = 'assets/logos/logo_outline.svg';

/// Se decodifica una vez por ProviderScope y se libera con él.
final brandLogoProvider = FutureProvider<BrandLogoData?>((ref) async {
  try {
    final source = await rootBundle.loadString(brandSvgAsset);
    final geometry = BrandLogoGeometry.fromSvg(source);
    final details = BrandLogoGeometry.fromSvg(
      await rootBundle.loadString('assets/logos/logo_details.svg'),
    );
    final bytes = await rootBundle.load('assets/logos/logoapp.png');
    final codec = await ui.instantiateImageCodec(
      bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
    );
    final ui.Image image;
    try {
      image = (await codec.getNextFrame()).image;
    } finally {
      codec.dispose();
    }
    final data = BrandLogoData(geometry, image, details: details);
    if (!ref.mounted) {
      data.dispose();
      return null;
    }
    ref.onDispose(data.dispose);
    return data;
  } catch (error) {
    // Un SVG incompleto nunca sustituye silenciosamente el símbolo original.
    debugPrint('Se conserva el PNG de UAM Connect: $error');
    return null;
  }
});

class BrandLogoData {
  BrandLogoData(this.geometry, this.image, {this.details});
  final BrandLogoGeometry geometry;
  final ui.Image image;
  final BrandLogoGeometry? details;
  void dispose() => image.dispose();
}

class BrandLogoContour {
  BrandLogoContour(this.metric) : path = metric.extractPath(0, metric.length);
  final ui.PathMetric metric;
  final ui.Path path;
}

/// Solo admite geometría explícita. Los casos no soportados conservan el PNG,
/// en vez de aproximar contornos, máscaras o imágenes incrustadas.
class BrandLogoGeometry {
  BrandLogoGeometry(this.size, this.contours, this.silhouette)
    : length = contours.fold(0.0, (sum, item) => sum + item.metric.length);
  final ui.Size size;
  final List<BrandLogoContour> contours;
  final double length;
  final ui.Path silhouette;

  factory BrandLogoGeometry.fromSvg(String source) {
    final svg = XmlDocument.parse(source).rootElement;
    final viewBox = _numbers(svg.getAttribute('viewBox') ?? '');
    if (viewBox.length != 4 || viewBox[2] <= 0 || viewBox[3] <= 0) {
      throw const FormatException('El logo necesita un viewBox válido.');
    }
    const unsupported = {
      'image',
      'use',
      'text',
      'mask',
      'clipPath',
      'foreignObject',
    };
    if (svg.descendants.whereType<XmlElement>().any(
      (element) => unsupported.contains(element.name.local),
    )) {
      throw const FormatException(
        'Expande el SVG a trazados sin imágenes ni máscaras.',
      );
    }
    final size = ui.Size(viewBox[2], viewBox[3]);
    var silhouette = ui.Path();
    var hasGeometry = false;
    void visit(XmlElement element, List<double> parent) {
      final name = element.name.local;
      if (const {'defs', 'metadata', 'title', 'desc'}.contains(name)) return;
      final style = element.getAttribute('style') ?? '';
      if (element.getAttribute('display') == 'none' ||
          RegExp(r'display\s*:\s*none').hasMatch(style)) {
        return;
      }
      final transform = _multiply(
        parent,
        _transform(element.getAttribute('transform') ?? ''),
      );
      if (name == 'path') {
        final path = parseSvgPathData(element.getAttribute('d') ?? '')
            .transform(
              Float64List.fromList([
                transform[0],
                transform[1],
                0,
                0,
                transform[2],
                transform[3],
                0,
                0,
                0,
                0,
                1,
                0,
                transform[4],
                transform[5],
                0,
                1,
              ]),
            );
        final corners = [
          const ui.Offset(.01, .01),
          ui.Offset(size.width - .01, .01),
          ui.Offset(.01, size.height - .01),
          ui.Offset(size.width - .01, size.height - .01),
        ];
        if (corners.every(path.contains)) {
          throw const FormatException(
            'El SVG incluye un fondo rectangular; exporta el símbolo con transparencia.',
          );
        }
        silhouette = hasGeometry
            ? ui.Path.combine(ui.PathOperation.union, silhouette, path)
            : path;
        hasGeometry = true;
      } else if (!const {'svg', 'g', 'style'}.contains(name)) {
        throw FormatException(
          'Convierte $name a trazados antes de animar el logo.',
        );
      }
      for (final child in element.childElements) {
        visit(child, transform);
      }
    }

    visit(svg, [1, 0, 0, 1, -viewBox[0], -viewBox[1]]);
    final contours = silhouette
        .computeMetrics()
        .where((m) => m.length > 0)
        .map(BrandLogoContour.new)
        .toList();
    if (contours.isEmpty) {
      throw const FormatException('El SVG no contiene trazados visibles.');
    }
    return BrandLogoGeometry(size, List.unmodifiable(contours), silhouette);
  }
}

List<double> _numbers(String value) => RegExp(
  r'[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?',
).allMatches(value).map((match) => double.parse(match[0]!)).toList();

// Matrices afines SVG: [a b c d e f]. El orden padre × hijo conserva la marca.
List<double> _multiply(List<double> p, List<double> c) => [
  p[0] * c[0] + p[2] * c[1],
  p[1] * c[0] + p[3] * c[1],
  p[0] * c[2] + p[2] * c[3],
  p[1] * c[2] + p[3] * c[3],
  p[0] * c[4] + p[2] * c[5] + p[4],
  p[1] * c[4] + p[3] * c[5] + p[5],
];

List<double> _transform(String value) {
  var result = <double>[1, 0, 0, 1, 0, 0];
  for (final match in RegExp(r'(\w+)\s*\(([^)]*)\)').allMatches(value)) {
    final v = _numbers(match[2]!);
    final List<double> next;
    switch (match[1]) {
      case 'matrix' when v.length == 6:
        next = v;
      case 'translate' when v.isNotEmpty && v.length <= 2:
        next = [1, 0, 0, 1, v[0], v.length == 2 ? v[1] : 0];
      case 'scale' when v.isNotEmpty && v.length <= 2:
        next = [v[0], 0, 0, v.length == 2 ? v[1] : v[0], 0, 0];
      case 'rotate' when v.length == 1 || v.length == 3:
        final angle = v[0] * math.pi / 180;
        final rotation = [
          math.cos(angle),
          math.sin(angle),
          -math.sin(angle),
          math.cos(angle),
          0.0,
          0.0,
        ];
        next = v.length == 1
            ? rotation
            : _multiply(_multiply([1, 0, 0, 1, v[1], v[2]], rotation), [
                1,
                0,
                0,
                1,
                -v[1],
                -v[2],
              ]);
      default:
        throw FormatException('Transformación SVG no compatible: ${match[1]}');
    }
    result = _multiply(result, next);
  }
  return result;
}
