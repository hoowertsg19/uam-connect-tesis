import 'package:flutter/material.dart';

import '../layout/app_breakpoints.dart';
import '../theme/app_adaptive_tokens.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Campo con etiqueta persistente, incluso con el texto aumentado.
class AppFormField extends StatelessWidget {
  const AppFormField({
    super.key,
    required this.label,
    this.hint,
    this.help,
    this.controller,
    this.focusNode,
    this.validator,
    this.enabled = true,
    this.keyboardType,
    this.autofillHints,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
    this.obscureText = false,
    this.suffixIcon,
  });

  final String label;
  final String? hint;
  final String? help;
  final TextEditingController? controller;
  final FocusNode? focusNode;
  final FormFieldValidator<String>? validator;
  final bool enabled;
  final TextInputType? keyboardType;
  final Iterable<String>? autofillHints;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final bool obscureText;
  final Widget? suffixIcon;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(
            label,
            style: textTheme.labelLarge?.copyWith(
              color: AppAdaptiveTokens.v2Ink,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        const SizedBox(height: AppAdaptiveTokens.sm),
        Semantics(
          label: label,
          child: TextFormField(
            controller: controller,
            focusNode: focusNode,
            validator: validator,
            enabled: enabled,
            keyboardType: keyboardType,
            autofillHints: autofillHints,
            textInputAction: textInputAction,
            onChanged: onChanged,
            onFieldSubmitted: onSubmitted,
            obscureText: obscureText,
            autocorrect: keyboardType != TextInputType.visiblePassword,
            enableSuggestions: keyboardType != TextInputType.visiblePassword,
            style: textTheme.bodyMedium?.copyWith(
              fontSize: 14,
              color: AppAdaptiveTokens.v2Ink,
            ),
            decoration: InputDecoration(
              hintText: hint,
              hintStyle: textTheme.bodyMedium?.copyWith(
                fontSize: 14,
                color: AppAdaptiveTokens.v2Muted,
              ),
              helperText: help,
              fillColor: enabled ? AppColors.surface : AppAdaptiveTokens.v2Canvas,
              suffixIcon: suffixIcon,
            ),
          ),
        ),
      ],
    );
  }
}

/// Conserva el nombre de la acción y anuncia su estado de carga.
class AppActionButton extends StatelessWidget {
  const AppActionButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
    this.secondary = false,
    this.focusNode,
    this.synchronizeFocus = false,
    this.autofocus = false,
    this.icon,
    this.loadingLabel,
  }) : assert(!synchronizeFocus || focusNode != null);

  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final bool secondary;
  final FocusNode? focusNode;
  final bool synchronizeFocus, autofocus;
  final IconData? icon;
  final String? loadingLabel;

  @override
  Widget build(BuildContext context) {
    final displayLabel = loading ? loadingLabel ?? '$label · en curso' : label;
    final child = Text(displayLabel, textAlign: TextAlign.center);
    final action = loading ? null : onPressed;
    final button = secondary
        ? icon == null
              ? OutlinedButton(
                  onPressed: action,
                  focusNode: focusNode,
                  autofocus: autofocus,
                  child: child,
                )
              : OutlinedButton.icon(
                  onPressed: action,
                  focusNode: focusNode,
                  autofocus: autofocus,
                  icon: Icon(icon),
                  label: child,
                )
        : icon == null
        ? FilledButton(
            onPressed: action,
            focusNode: focusNode,
            autofocus: autofocus,
            child: child,
          )
        : FilledButton.icon(
            onPressed: action,
            focusNode: focusNode,
            autofocus: autofocus,
            icon: Icon(icon),
            label: child,
          );
    if (!synchronizeFocus) return Semantics(liveRegion: loading, child: button);
    final focus = focusNode!;
    // Mismo contrato de foco usado por la navegación de S03: un único
    // destino para el foco del navegador, el foco Flutter y la activación.
    return ListenableBuilder(
      listenable: focus,
      builder: (context, child) => Semantics(
        container: true,
        label: displayLabel,
        button: true,
        enabled: action != null,
        focusable: action != null,
        focused: action != null && focus.hasPrimaryFocus,
        liveRegion: loading,
        onFocus: action == null ? null : focus.requestFocus,
        onTap: action,
        child: child,
      ),
      child: ExcludeSemantics(child: button),
    );
  }
}

/// Contenedor pasivo. Los controles dentro conservan foco y gestos Material.
class AppSurface extends StatelessWidget {
  const AppSurface({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(AppAdaptiveTokens.xl),
    this.raised = false,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final bool raised;

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.surface,
    elevation: raised ? AppAdaptiveTokens.raised : 0,
    shadowColor: const Color(0x220C3440),
    surfaceTintColor: Colors.transparent,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(AppAdaptiveTokens.panelRadius),
      side: const BorderSide(color: AppColors.border),
    ),
    child: Padding(padding: padding, child: child),
  );
}

enum V2PublicTrack { participant, company, neutral }

/// Barra superior pública V2 (`12:178` y `12:1003`) con logotipo oficial sin fondo añadido.
class V2PublicTopbar extends StatelessWidget {
  const V2PublicTopbar({
    super.key,
    this.activeTrack = V2PublicTrack.neutral,
    this.onLogoTap,
    this.onParticipantTap,
    this.onCompanyTap,
    this.onLoginTap,
    this.compactActionLabel,
    this.onCompactActionTap,
    this.showCompactAccentBar = true,
  });

  final V2PublicTrack activeTrack;
  final VoidCallback? onLogoTap;
  final VoidCallback? onParticipantTap;
  final VoidCallback? onCompanyTap;
  final VoidCallback? onLoginTap;
  final String? compactActionLabel;
  final VoidCallback? onCompactActionTap;
  final bool showCompactAccentBar;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = AppWidth.fromWidth(constraints.maxWidth);
      final compact = width == AppWidth.compact;
      final horizontal = compact ? 16.0 : 32.0;

      final logo = Image.asset(
        'assets/logos/logo_secundario.png',
        width: compact ? 92 : 112,
        height: compact ? 44 : 56,
        fit: BoxFit.cover,
        filterQuality: FilterQuality.medium,
        gaplessPlayback: true,
        excludeFromSemantics: true,
      );

      final brand = onLogoTap == null
          ? logo
          : Semantics(
              button: true,
              label: 'Ir al inicio de UAM Connect',
              child: InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: onLogoTap,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 4,
                  ),
                  child: logo,
                ),
              ),
            );

      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              color: AppColors.surface,
              border: Border(
                bottom: BorderSide(color: AppAdaptiveTokens.v2Line),
              ),
            ),
            padding: EdgeInsets.symmetric(
              horizontal: horizontal,
              vertical: compact ? 12 : 14,
            ),
            child: compact
                ? SizedBox(
                    width: double.infinity,
                    child: Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: AppAdaptiveTokens.sm,
                      runSpacing: AppAdaptiveTokens.xs,
                      children: [
                        brand,
                        if (compactActionLabel != null &&
                            onCompactActionTap != null)
                          TextButton(
                            onPressed: onCompactActionTap,
                            child: Text(compactActionLabel!),
                          ),
                      ],
                    ),
                  )
                : Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: AppAdaptiveTokens.lg,
                    runSpacing: AppAdaptiveTokens.sm,
                    children: [
                      brand,
                      Wrap(
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: AppAdaptiveTokens.sm,
                        runSpacing: AppAdaptiveTokens.xs,
                        children: [
                          TextButton(
                            onPressed: onParticipantTap,
                            style: TextButton.styleFrom(
                              foregroundColor:
                                  activeTrack == V2PublicTrack.participant
                                  ? AppAdaptiveTokens.v2ActionContrast
                                  : AppAdaptiveTokens.v2Muted,
                              backgroundColor:
                                  activeTrack == V2PublicTrack.participant
                                  ? AppAdaptiveTokens.v2SidebarActive
                                  : Colors.transparent,
                            ),
                            child: Text(
                              'Talento UAM',
                              style: AppTextStyles.poppins(
                                size: 13,
                                weight: activeTrack == V2PublicTrack.participant
                                    ? FontWeight.w600
                                    : FontWeight.w500,
                                color: activeTrack == V2PublicTrack.participant
                                    ? AppAdaptiveTokens.v2ActionContrast
                                    : AppAdaptiveTokens.v2Muted,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: onCompanyTap,
                            style: TextButton.styleFrom(
                              foregroundColor:
                                  activeTrack == V2PublicTrack.company
                                  ? AppAdaptiveTokens.v2ActionContrast
                                  : AppAdaptiveTokens.v2Muted,
                              backgroundColor:
                                  activeTrack == V2PublicTrack.company
                                  ? AppAdaptiveTokens.v2SidebarActive
                                  : Colors.transparent,
                            ),
                            child: Text(
                              'Para empresas',
                              style: AppTextStyles.poppins(
                                size: 13,
                                weight: activeTrack == V2PublicTrack.company
                                    ? FontWeight.w600
                                    : FontWeight.w500,
                                color: activeTrack == V2PublicTrack.company
                                    ? AppAdaptiveTokens.v2ActionContrast
                                    : AppAdaptiveTokens.v2Muted,
                              ),
                            ),
                          ),
                          if (onLoginTap != null)
                            FilledButton(
                              onPressed: onLoginTap,
                              style: FilledButton.styleFrom(
                                backgroundColor: AppAdaptiveTokens.v2Action,
                                foregroundColor: Colors.white,
                                minimumSize: const Size(0, 40),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 18,
                                  vertical: 10,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                              child: Text(
                                'Iniciar sesión',
                                style: AppTextStyles.poppins(
                                  size: 13,
                                  weight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
          ),
          if (compact && showCompactAccentBar)
            const SizedBox(
              width: double.infinity,
              height: 3,
              child: ColoredBox(color: AppAdaptiveTokens.v2Brand),
            ),
        ],
      );
    },
  );
}

/// Pie institucional V2 con barra inferior turquesa de marca.
class V2InstitutionalFooter extends StatelessWidget {
  const V2InstitutionalFooter({super.key});

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final compact = constraints.maxWidth < 600;
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              color: AppColors.surface,
              border: Border(
                top: BorderSide(color: AppAdaptiveTokens.v2Line),
              ),
            ),
            padding: EdgeInsets.symmetric(
              horizontal: compact ? 16 : 32,
              vertical: 16,
            ),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: AppAdaptiveTokens.lg,
              runSpacing: AppAdaptiveTokens.xs,
              children: [
                Text(
                  'Universidad Americana · UAM Connect',
                  style: AppTextStyles.poppins(
                    size: 12,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
                Text(
                  'Talento que conecta con el futuro.',
                  style: AppTextStyles.poppins(
                    size: 12,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(
            width: double.infinity,
            height: 4,
            child: ColoredBox(color: AppAdaptiveTokens.v2Brand),
          ),
        ],
      );
    },
  );
}
