import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/theme/app_adaptive_theme.dart';
import '../../../../core/motion.dart';

/// Límites de lectura del workspace; mantiene intacto el contenido nativo.
class CompanyWorkspaceContent extends StatelessWidget {
  const CompanyWorkspaceContent({
    super.key,
    required this.child,
    this.maxWidth = 1200,
    this.summary,
  });
  final Widget child;
  final double maxWidth;
  final Widget? summary;
  @override
  Widget build(BuildContext context) {
    if (!kIsWeb) return child;
    return LayoutBuilder(
      builder: (context, constraints) => Theme(
        data: AppAdaptiveTheme.data(
          AppWidth.fromWidth(constraints.maxWidth),
          reducedMotion: AppMotion.reduced(context),
        ),
        child: AdaptiveContent(
          maxWidth: maxWidth,
          child: LayoutBuilder(
            builder: (context, constraints) {
              if (summary == null ||
                  constraints.maxWidth < 1000 ||
                  MediaQuery.textScalerOf(context).scale(16) > 24) {
                return child;
              }
              return Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: child),
                  const SizedBox(width: 24),
                  SizedBox(
                    width: 280,
                    child: SingleChildScrollView(child: summary),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}
