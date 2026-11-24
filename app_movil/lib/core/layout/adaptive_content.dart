import 'package:flutter/material.dart';

import '../theme/app_adaptive_tokens.dart';
import 'app_breakpoints.dart';

/// Centra y limita la lectura o el formulario sin fijar su altura.
class AdaptiveContent extends StatelessWidget {
  const AdaptiveContent({
    super.key,
    required this.child,
    this.maxWidth = AppAdaptiveTokens.content,
    this.withGutter = true,
    this.alignment = Alignment.topCenter,
  }) : assert(maxWidth > 0 && maxWidth < double.infinity);

  final Widget child;
  final double maxWidth;
  final bool withGutter;
  final AlignmentGeometry alignment;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = constraints.hasBoundedWidth
          ? constraints.maxWidth
          : maxWidth;
      final gutter = withGutter ? AppWidth.fromWidth(width).gutter : 0.0;
      return Align(
        alignment: alignment,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: gutter),
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: maxWidth),
            child: SizedBox(width: double.infinity, child: child),
          ),
        ),
      );
    },
  );
}

/// Composición de dos zonas. La decisión depende del espacio local y del texto.
class AdaptiveColumns extends StatelessWidget {
  const AdaptiveColumns({
    super.key,
    required this.primary,
    required this.secondary,
    this.primaryMin = 360,
    this.secondaryMin = 300,
    this.gap = AppAdaptiveTokens.xl,
  }) : assert(primaryMin > 0 && secondaryMin > 0 && gap >= 0);

  final Widget primary;
  final Widget secondary;
  final double primaryMin;
  final double secondaryMin;
  final double gap;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final largeText = MediaQuery.textScalerOf(context).scale(16) > 24;
      if (!constraints.hasBoundedWidth ||
          constraints.maxWidth < primaryMin + secondaryMin + gap ||
          largeText) {
        return Column(
          crossAxisAlignment: constraints.hasBoundedWidth
              ? CrossAxisAlignment.stretch
              : CrossAxisAlignment.start,
          children: [
            primary,
            SizedBox(height: gap),
            secondary,
          ],
        );
      }
      final available = constraints.maxWidth - gap;
      final secondaryWidth = (available * .4)
          .clamp(secondaryMin, available - primaryMin)
          .toDouble();
      return Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(child: primary),
          SizedBox(width: gap),
          SizedBox(width: secondaryWidth, child: secondary),
        ],
      );
    },
  );
}
