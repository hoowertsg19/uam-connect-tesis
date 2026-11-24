import 'package:flutter/material.dart';
import 'brand_motion.dart';

/// Rejilla de construcción transitoria, como en la referencia. Fondo blanco.
class SplashBlueprint extends StatelessWidget {
  const SplashBlueprint({super.key, required this.timeline});
  final Animation<double> timeline;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: RepaintBoundary(
      child: CustomPaint(painter: _BlueprintPainter(timeline)),
    ),
  );
}

class _BlueprintPainter extends CustomPainter {
  _BlueprintPainter(this.timeline) : super(repaint: timeline);
  final Animation<double> timeline;

  @override
  void paint(Canvas canvas, Size size) {
    final alpha = BrandMotion.guides(timeline.value);
    if (alpha == 0) return;
    final center = Offset(size.width / 2, size.height * .43);
    final spacing = (size.width / 10).clamp(28.0, 46.0);
    canvas.drawCircle(
      center,
      size.width * .46,
      Paint()
        ..shader =
            RadialGradient(
              colors: [
                const Color(0xFF0099A8).withValues(alpha: .035 * alpha),
                Colors.white.withValues(alpha: 0),
              ],
            ).createShader(
              Rect.fromCircle(center: center, radius: size.width * .46),
            ),
    );
    final line = Paint()
      ..strokeWidth = .55
      ..color = const Color(0xFF007A87).withValues(alpha: .075 * alpha);
    for (double x = center.dx % spacing; x < size.width; x += spacing) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), line);
    }
    for (double y = center.dy % spacing; y < size.height; y += spacing) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), line);
    }
    line.color = const Color(0xFF007A87).withValues(alpha: .12 * alpha);
    canvas.drawLine(Offset(0, center.dy), Offset(size.width, center.dy), line);
    canvas.drawLine(Offset(center.dx, 0), Offset(center.dx, size.height), line);
    line.color = const Color(0xFF007A87).withValues(alpha: .06 * alpha);
    canvas.drawLine(
      center - Offset(size.width, size.width),
      center + Offset(size.width, size.width),
      line,
    );
    canvas.drawLine(
      center - Offset(size.width, -size.width),
      center + Offset(size.width, -size.width),
      line,
    );
  }

  @override
  bool shouldRepaint(_BlueprintPainter oldDelegate) =>
      oldDelegate.timeline != timeline;
}
