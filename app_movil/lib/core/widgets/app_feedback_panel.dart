import 'package:flutter/material.dart';

import '../motion.dart';
import 'app_adaptive_controls.dart';
import 'app_empty_state.dart';
import 'content_skeleton.dart';

enum AppFeedbackKind { loading, empty, noResults, denied, error, removed }

/// La operación la decide el consumidor. El componente presenta el estado.
class AppFeedbackPanel extends StatelessWidget {
  const AppFeedbackPanel({
    super.key,
    required this.kind,
    this.actionLabel,
    this.onAction,
    this.actionFocusNode,
    this.actionAutofocus = false,
  });

  final AppFeedbackKind kind;
  final String? actionLabel;
  final VoidCallback? onAction;
  final FocusNode? actionFocusNode;
  final bool actionAutofocus;

  @override
  Widget build(BuildContext context) {
    final (icon, title, description) = switch (kind) {
      AppFeedbackKind.loading => (Icons.hourglass_empty, '', ''),
      AppFeedbackKind.empty => (
        Icons.inbox_outlined,
        'Todavía no hay actividad',
        'Cuando haya novedades, aparecerán en esta sección.',
      ),
      AppFeedbackKind.noResults => (
        Icons.search_off_rounded,
        'No hay coincidencias',
        'Prueba con otros términos o ajusta los filtros.',
      ),
      AppFeedbackKind.denied => (
        Icons.lock_outline,
        'Acceso restringido',
        'Tu cuenta no tiene permiso para consultar este contenido.',
      ),
      AppFeedbackKind.error => (
        Icons.error_outline,
        'No pudimos cargar la vista',
        'Comprueba tu conexión e inténtalo de nuevo.',
      ),
      AppFeedbackKind.removed => (
        Icons.article_outlined,
        'Contenido no disponible',
        'Este recurso ya no está disponible.',
      ),
    };
    final reduced = AppMotion.reduced(context);
    return AnimatedSwitcher(
      duration: reduced ? Duration.zero : AppMotion.stateChange,
      // Se retira la vista anterior de inmediato, incluido su foco y semántica.
      layoutBuilder: (current, _) => current ?? const SizedBox.shrink(),
      child: AppSurface(
        key: ValueKey(kind),
        child: kind == AppFeedbackKind.loading
            ? const ContentSkeleton(
                layout: SkeletonLayout.form,
                scrollable: false,
                padding: EdgeInsets.zero,
                itemCount: 1,
                adaptiveMotion: true,
              )
            : Semantics(
                container: true,
                liveRegion: true,
                child: AppEmptyState(
                  icon: icon,
                  title: title,
                  subtitle: description,
                  ctaLabel: actionLabel,
                  onCta: onAction,
                  actionFocusNode: actionFocusNode,
                  actionAutofocus: actionAutofocus,
                  adaptive: true,
                ),
              ),
      ),
    );
  }
}
