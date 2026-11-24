import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'brand_logo_data.dart';
import 'brand_motion.dart';

const uamConnectLogo = AssetImage('assets/logos/logo.png');

class UamConnectMark extends ConsumerWidget {
  const UamConnectMark({super.key, required this.size, this.timeline});
  final double size;
  final Animation<double>? timeline;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final data = ref.watch(brandLogoProvider).asData?.value;
    final progress = MediaQuery.disableAnimationsOf(context)
        ? const AlwaysStoppedAnimation(1.0)
        : timeline ?? const AlwaysStoppedAnimation(1.0);
    return SizedBox.square(
      key: const ValueKey('uam-connect-art'),
      dimension: size,
      child: Semantics(
        image: true,
        label: 'Símbolo de UAM Connect',
        child: RepaintBoundary(
          child: data != null
              ? CustomPaint(painter: _LogoPainter(data, progress))
              : FadeTransition(
                  opacity: progress.drive(
                    CurveTween(
                      curve: const Interval(
                        .02,
                        .5,
                        curve: Curves.easeOutCubic,
                      ),
                    ),
                  ),
                  child: const Image(
                    image: uamConnectLogo,
                    fit: BoxFit.contain,
                    filterQuality: FilterQuality.high,
                    excludeFromSemantics: true,
                  ),
                ),
        ),
      ),
    );
  }
}

class _LogoPainter extends CustomPainter {
  _LogoPainter(this.data, this.timeline) : super(repaint: timeline);
  final BrandLogoData data;
  final Animation<double> timeline;

  @override
  void paint(Canvas canvas, Size size) {
    final p = timeline.value;
    final geometry = data.geometry;
    final rect = Alignment.center.inscribe(
      applyBoxFit(BoxFit.contain, geometry.size, size).destination,
      Offset.zero & size,
    );
    final scale = BrandMotion.scale(p);
    canvas.save();
    canvas.translate(rect.center.dx, rect.center.dy);
    final anticipation = math.sin(BrandMotion.phase(p, .80, 1) * math.pi);
    canvas.rotate(-.012 * anticipation);
    canvas.scale(scale);
    canvas.translate(-rect.center.dx, -rect.center.dy - 2 * anticipation);
    final ink = BrandMotion.ink(p);
    if (ink > 0) {
      _drawContours(
        canvas,
        rect,
        geometry,
        BrandMotion.trace(p),
        ink,
        guides: BrandMotion.guides(p),
      );
      if (data.details case final details?) {
        _drawContours(
          canvas,
          rect,
          details,
          BrandMotion.details(p),
          ink * .80,
          guides: 0,
          detail: true,
        );
      }
    }
    final fill = BrandMotion.fill(p);
    if (fill > 0) {
      canvas.save();
      canvas.translate(rect.left, rect.top);
      canvas.scale(
        rect.width / geometry.size.width,
        rect.height / geometry.size.height,
      );
      canvas.clipPath(geometry.silhouette);
      // Barrido diagonal desde la zona inferior: el relleno no es un fundido global.
      final edge = geometry.size.height * (1.30 - 1.65 * fill);
      final scan = Path()
        ..moveTo(0, edge)
        ..lineTo(geometry.size.width, edge - geometry.size.height * .35)
        ..lineTo(geometry.size.width, geometry.size.height + 1)
        ..lineTo(0, geometry.size.height + 1)
        ..close();
      canvas.clipPath(scan);
      canvas.drawImageRect(
        data.image,
        Rect.fromLTWH(
          0,
          0,
          data.image.width.toDouble(),
          data.image.height.toDouble(),
        ),
        Offset.zero & geometry.size,
        Paint()..filterQuality = FilterQuality.high,
      );
      _shine(canvas, geometry.size, p);
      canvas.restore();
    }
    canvas.restore();
  }

  void _drawContours(
    Canvas canvas,
    Rect rect,
    BrandLogoGeometry geometry,
    double progress,
    double ink, {
    required double guides,
    bool detail = false,
  }) {
    final unit = geometry.size.width / rect.width;
    canvas.save();
    canvas.translate(rect.left, rect.top);
    canvas.scale(
      rect.width / geometry.size.width,
      rect.height / geometry.size.height,
    );
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..strokeWidth = (detail ? .80 : 1.05) * unit
      ..color = const Color(0xFF006B7B).withValues(alpha: ink * .78);
    if (guides > 0) {
      final ghost = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = .55 * unit
        ..color = const Color(0xFF0099A8).withValues(alpha: guides * .12);
      for (final contour in geometry.contours) {
        canvas.drawPath(contour.path, ghost);
      }
    }
    var remaining = geometry.length * progress;
    for (final contour in geometry.contours) {
      final length = contour.metric.length;
      if (remaining > 0) {
        final drawn = remaining.clamp(0.0, length);
        canvas.drawPath(
          drawn >= length ? contour.path : contour.metric.extractPath(0, drawn),
          pen,
        );
        if (drawn < length && progress > 0 && progress < 1) {
          final trail = contour.metric.extractPath(
            math.max(0, drawn - length * .08),
            drawn,
          );
          canvas.drawPath(
            trail,
            Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 2.4 * unit
              ..strokeCap = StrokeCap.round
              ..color = const Color(0xFF00BFD0).withValues(alpha: .24 * ink)
              ..maskFilter = MaskFilter.blur(BlurStyle.normal, 2 * unit),
          );
          final tip = contour.metric.getTangentForOffset(drawn)?.position;
          if (tip != null) {
            canvas.drawCircle(
              tip,
              2.8 * unit,
              Paint()
                ..color = const Color(0xFF00BFD0).withValues(alpha: .22 * ink)
                ..maskFilter = MaskFilter.blur(BlurStyle.normal, 2.6 * unit),
            );
            canvas.drawCircle(
              tip,
              1.35 * unit,
              Paint()..color = const Color(0xFF0099A8).withValues(alpha: ink),
            );
            canvas.drawCircle(
              tip,
              .55 * unit,
              Paint()..color = Colors.white.withValues(alpha: ink),
            );
          }
        }
      }
      if (guides > 0 && !detail) {
        for (final fraction in [0.0, .25, .5, .75]) {
          final anchor = contour.metric
              .getTangentForOffset(length * fraction)
              ?.position;
          if (anchor == null) continue;
          canvas.drawCircle(
            anchor,
            1.1 * unit,
            Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = .6 * unit
              ..color = const Color(0xFF007A87).withValues(alpha: guides * .5),
          );
        }
      }
      remaining -= length;
    }
    canvas.restore();
  }

  void _shine(Canvas canvas, Size size, double t) {
    final p = BrandMotion.phase(t, .63, .84);
    if (p <= 0 || p >= 1) return;
    final band = size.width * .15;
    final x = size.width * (-.3 + 1.8 * p);
    canvas.save();
    canvas.translate(x, size.height / 2);
    canvas.rotate(.28);
    final rect = Rect.fromLTWH(-band, -size.height, band * 2, size.height * 2);
    canvas.drawRect(
      rect,
      Paint()
        ..shader = LinearGradient(
          colors: [
            Colors.white.withValues(alpha: 0),
            Colors.white.withValues(alpha: .60 * math.sin(p * math.pi)),
            Colors.white.withValues(alpha: 0),
          ],
        ).createShader(rect),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LogoPainter oldDelegate) =>
      oldDelegate.data != data || oldDelegate.timeline != timeline;
}
