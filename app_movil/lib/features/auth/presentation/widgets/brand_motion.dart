import 'package:flutter/animation.dart';

/// Un guion compartido por el trazo, la luz, el relleno y la navegación.
abstract final class BrandMotion {
  static const drawDuration = Duration(milliseconds: 1800);
  static const landingDuration = Duration(milliseconds: 1100);

  static double phase(
    double t,
    double start,
    double end, [
    Curve curve = Curves.linear,
  ]) => curve.transform(((t - start) / (end - start)).clamp(0.0, 1.0));

  static double trace(double t) => phase(t, .025, .46, Curves.easeInOutCubic);
  static double details(double t) => phase(t, .18, .50, Curves.easeInOutCubic);
  static double fill(double t) => phase(t, .46, .67, Curves.easeInOutCubic);
  static double ink(double t) => 1 - phase(t, .63, .78, Curves.easeOutCubic);
  static double guides(double t) =>
      phase(t, .01, .09) * (1 - phase(t, .52, .76, Curves.easeOutCubic));
  static double scale(double t) =>
      .96 +
      .04 * phase(t, 0, .18, Curves.easeOutCubic) -
      .12 * phase(t, .59, .74, Curves.easeInOutCubic) +
      .12 * phase(t, .86, 1, Curves.easeInCubic);

  static Animation<double> wordmark(Animation<double> parent) => parent.drive(
    TweenSequence([
      TweenSequenceItem(tween: ConstantTween(0.0), weight: 59),
      TweenSequenceItem(
        tween: Tween(
          begin: 0.0,
          end: 1.0,
        ).chain(CurveTween(curve: Curves.easeOutCubic)),
        weight: 15,
      ),
      TweenSequenceItem(tween: ConstantTween(1.0), weight: 12),
      TweenSequenceItem(
        tween: Tween(
          begin: 1.0,
          end: 0.0,
        ).chain(CurveTween(curve: Curves.easeInCubic)),
        weight: 14,
      ),
    ]),
  );

  static Animation<double> caption(Animation<double> parent) => parent.drive(
    TweenSequence([
      TweenSequenceItem(tween: ConstantTween(0.0), weight: 65),
      TweenSequenceItem(
        tween: Tween(
          begin: 0.0,
          end: 1.0,
        ).chain(CurveTween(curve: Curves.easeOutCubic)),
        weight: 14,
      ),
      TweenSequenceItem(tween: ConstantTween(1.0), weight: 7),
      TweenSequenceItem(
        tween: Tween(
          begin: 1.0,
          end: 0.0,
        ).chain(CurveTween(curve: Curves.easeInCubic)),
        weight: 14,
      ),
    ]),
  );
}
