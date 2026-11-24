import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../layout/adaptive_content.dart';
import '../layout/app_breakpoints.dart';
import '../motion.dart';
import '../navigation_back.dart';
import '../theme/app_adaptive_theme.dart';
import '../theme/app_adaptive_tokens.dart';
import 'app_adaptive_controls.dart';
import 'app_feedback_panel.dart';

/// Mensajes públicos que nunca muestran URLs ni respuestas de la API.
class RouteFeedback extends StatelessWidget {
  const RouteFeedback({
    super.key,
    required this.kind,
    required this.fallback,
    this.onRetry,
  });

  factory RouteFeedback.failure(
    Object error, {
    required String fallback,
    VoidCallback? onRetry,
  }) {
    final status = error is DioException ? error.response?.statusCode : null;
    return RouteFeedback(
      kind: switch (status) {
        401 || 403 => AppFeedbackKind.denied,
        404 || 410 => AppFeedbackKind.removed,
        _ => AppFeedbackKind.error,
      },
      fallback: fallback,
      onRetry: onRetry,
    );
  }

  final AppFeedbackKind kind;
  final String fallback;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final width = AppWidth.fromWidth(MediaQuery.sizeOf(context).width);
    final compact = width == AppWidth.compact;
    final theme = AppAdaptiveTheme.data(
      width,
      reducedMotion: AppMotion.reduced(context),
    );
    final panel = Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        AppFeedbackPanel(
          kind: kind,
          actionLabel: kind == AppFeedbackKind.error && onRetry != null
              ? 'Reintentar'
              : null,
          onAction: onRetry,
        ),
        const SizedBox(height: AppAdaptiveTokens.lg),
        AppActionButton(
          label: 'Volver',
          secondary: true,
          onPressed: () => context.popOrGo(fallback),
        ),
      ],
    );

    if (kIsWeb) {
      return Theme(
        data: theme,
        child: Scaffold(
          backgroundColor: AppAdaptiveTokens.v2Canvas,
          body: Column(
            children: [
              V2PublicTopbar(
                onLogoTap: () => context.go('/welcome'),
                compactActionLabel: 'Volver',
                onCompactActionTap: () => context.popOrGo(fallback),
              ),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    children: [
                      Padding(
                        padding: EdgeInsets.symmetric(
                          horizontal: compact ? 14 : 28,
                          vertical: compact ? 24 : 44,
                        ),
                        child: AdaptiveContent(
                          withGutter: false,
                          alignment: Alignment.center,
                          maxWidth: 640,
                          child: Container(
                            width: double.infinity,
                            padding: EdgeInsets.symmetric(
                              horizontal: compact ? 20 : 38,
                              vertical: compact ? 24 : 36,
                            ),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: AppAdaptiveTokens.v2Line),
                            ),
                            child: panel,
                          ),
                        ),
                      ),
                      const V2InstitutionalFooter(),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Theme(
      data: theme,
      child: Scaffold(
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(vertical: AppAdaptiveTokens.xxl),
            child: AdaptiveContent(
              maxWidth: AppAdaptiveTokens.fields,
              child: panel,
            ),
          ),
        ),
      ),
    );
  }
}
