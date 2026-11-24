import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/motion.dart';
import 'brand_logo_data.dart';
import 'brand_motion.dart';

class SplashArrival {
  const SplashArrival(this.logoRect);
  final Rect logoRect;
}

/// Zoom de avance: jamás vuelve a encoger el logo. El foco está dentro del
/// jaguar y al final la tinta cubre todo el viewport antes de revelar el video.
class PortalZoom {
  const PortalZoom({required this.origin, required this.viewport});
  final Rect origin;
  final Size viewport;
  static const focus = Offset(.565, .46);
  Rect rectAt(double t) {
    final extent = viewport.longestSide * 10;
    final target = Rect.fromLTWH(
      viewport.width / 2 - extent * focus.dx,
      viewport.height / 2 - extent * focus.dy,
      extent,
      extent,
    );
    return Rect.lerp(
      origin,
      target,
      BrandMotion.phase(t, 0, .62, Curves.easeInCubic),
    )!;
  }

  double opacityAt(double t) =>
      1 - BrandMotion.phase(t, .62, .96, Curves.easeInOutCubic);
  double whiteAt(double t) =>
      1 - BrandMotion.phase(t, .32, .56, Curves.easeInOutCubic);
}

class WelcomeTransition extends ConsumerWidget {
  const WelcomeTransition({
    super.key,
    required this.animation,
    required this.child,
    this.arrival,
  });
  final Animation<double> animation;
  final Widget child;
  final SplashArrival? arrival;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    final data = ref.watch(brandLogoProvider).asData?.value;
    if (arrival == null || data == null) {
      return AppPageTransition(
        animation: animation,
        secondary: const AlwaysStoppedAnimation(0),
        kind: MotionKind.root,
        child: child,
      );
    }
    final model = PortalZoom(
      origin: arrival!.logoRect,
      viewport: MediaQuery.sizeOf(context),
    );
    return Stack(
      fit: StackFit.expand,
      children: [
        child,
        IgnorePointer(
          child: RepaintBoundary(
            child: CustomPaint(
              key: const ValueKey('splash-zoom-overlay'),
              painter: _PortalPainter(animation, data, model),
            ),
          ),
        ),
        IgnorePointer(child: CustomPaint(painter: _ArrivalLight(animation))),
      ],
    );
  }
}

class _PortalPainter extends CustomPainter {
  _PortalPainter(this.animation, this.data, this.model)
    : super(repaint: animation);
  final Animation<double> animation;
  final BrandLogoData data;
  final PortalZoom model;

  @override
  void paint(Canvas canvas, Size size) {
    final t = animation.value;
    final white = model.whiteAt(t);
    final alpha = model.opacityAt(t);
    if (white > 0) {
      canvas.drawRect(
        Offset.zero & size,
        Paint()..color = Colors.white.withValues(alpha: white),
      );
    }
    if (alpha <= 0) return;
    final rect = model.rectAt(t);
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    // La capa conserva el tamaño del viewport: el zoom no crea texturas enormes.
    canvas.saveLayer(
      Offset.zero & size,
      Paint()..color = Colors.white.withValues(alpha: alpha),
    );
    canvas.translate(rect.left, rect.top);
    canvas.scale(
      rect.width / data.geometry.size.width,
      rect.height / data.geometry.size.height,
    );
    canvas.clipPath(data.geometry.silhouette);
    canvas.drawImageRect(
      data.image,
      Rect.fromLTWH(
        0,
        0,
        data.image.width.toDouble(),
        data.image.height.toDouble(),
      ),
      Offset.zero & data.geometry.size,
      Paint()..filterQuality = FilterQuality.high,
    );
    canvas.restore();
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PortalPainter oldDelegate) =>
      animation != oldDelegate.animation ||
      data != oldDelegate.data ||
      model.origin != oldDelegate.model.origin ||
      model.viewport != oldDelegate.model.viewport;
}

class _ArrivalLight extends CustomPainter {
  _ArrivalLight(this.animation) : super(repaint: animation);
  final Animation<double> animation;

  @override
  void paint(Canvas canvas, Size size) {
    final p = BrandMotion.phase(animation.value, .57, 1);
    if (p <= 0 || p >= 1) return;
    final intensity = math.sin(p * math.pi);
    final x = size.width * (.3 + .38 * p);
    final path = Path()
      ..moveTo(x - 24, -20)
      ..cubicTo(
        x + 48,
        size.height * .22,
        x - 48,
        size.height * .29,
        x,
        size.height * .42,
      )
      ..cubicTo(
        x + 24,
        size.height * .55,
        x - 56,
        size.height * .69,
        x + 12,
        size.height + 20,
      );
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 9
        ..color = const Color(0xFF00B8C7).withValues(alpha: intensity * .09)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 10),
    );
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = .7
        ..color = Colors.white.withValues(alpha: intensity * .25),
    );
  }

  @override
  bool shouldRepaint(_ArrivalLight oldDelegate) =>
      oldDelegate.animation != animation;
}
