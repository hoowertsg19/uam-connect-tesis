import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/motion.dart';
import '../../../../core/theme/app_adaptive_theme.dart';

/// Superficie de lectura para los detalles que se abren fuera del shell.
class StudentDetailContent extends StatelessWidget {
  const StudentDetailContent({
    super.key,
    required this.child,
    this.maxWidth = 1120,
  });

  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    if (!kIsWeb) return child;
    return LayoutBuilder(
      builder: (context, constraints) => Theme(
        data: AppAdaptiveTheme.data(
          AppWidth.fromWidth(constraints.maxWidth),
          reducedMotion: AppMotion.reduced(context),
        ),
        child: AdaptiveContent(maxWidth: maxWidth, child: child),
      ),
    );
  }
}

/// Conserva los gestos nativos y ofrece foco y activacion Material en web.
class StudentDetailAction extends StatelessWidget {
  const StudentDetailAction({
    super.key,
    required this.onTap,
    required this.child,
  });

  final VoidCallback? onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (!kIsWeb) return GestureDetector(onTap: onTap, child: child);
    return TextButton(
      onPressed: onTap,
      style: ButtonStyle(
        padding: const WidgetStatePropertyAll(EdgeInsets.zero),
        alignment: Alignment.centerLeft,
        side: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.focused)
              ? BorderSide(
                  color: Theme.of(context).colorScheme.primary,
                  width: 2,
                )
              : BorderSide.none,
        ),
        shape: WidgetStatePropertyAll(
          RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        ),
      ),
      child: child,
    );
  }
}
