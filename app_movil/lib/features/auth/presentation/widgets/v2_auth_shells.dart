import 'package:flutter/material.dart';

import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/motion.dart';
import '../../../../core/theme/app_adaptive_theme.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import 'v2_brand_assets.dart';

/// Tono visual del panel izquierdo según grupo funcional Figma V2.
enum V2SplitTone {
  /// Panel editorial `#073F4B` (AUTH-04, AUTH-05, AUTH-06).
  darkTeal,

  /// Panel suave `#E7F6F6` (AUTH-07, AUTH-08, AUTH-09, AUTH-10).
  mintTint,
}

/// Estado individual dentro de una secuencia guiada de pasos.
enum V2StepStatus { done, active, upcoming }

/// Paso visible en la barra de progreso lateral o compacta.
class V2AuthStepItem {
  const V2AuthStepItem({
    required this.title,
    this.detail,
    required this.status,
  });

  final String title;
  final String? detail;
  final V2StepStatus status;
}

/// Tipo semántico del banner inline V2.
enum V2BannerKind { info, success, warning, error }

/// Banner inline accesible para feedback HTTP, estado o validación V2.
class V2InlineBanner extends StatelessWidget {
  const V2InlineBanner({
    super.key,
    required this.kind,
    required this.message,
    this.title,
    this.actionLabel,
    this.onAction,
  });

  final V2BannerKind kind;
  final String message;
  final String? title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final (bg, border, ink, icon) = switch (kind) {
      V2BannerKind.error => (
        const Color(0xFFFEF2F2),
        const Color(0xFFFECACA),
        const Color(0xFF991B1B),
        Icons.error_outline_rounded,
      ),
      V2BannerKind.warning => (
        const Color(0xFFFFFBEB),
        const Color(0xFFFDE68A),
        const Color(0xFF92400E),
        Icons.warning_amber_rounded,
      ),
      V2BannerKind.success => (
        const Color(0xFFECFDF5),
        const Color(0xFFA7F3D0),
        const Color(0xFF065F46),
        Icons.check_circle_outline_rounded,
      ),
      V2BannerKind.info => (
        AppAdaptiveTokens.v2Tint,
        const Color(0xFFBAE6E8),
        AppAdaptiveTokens.v2DeepDark,
        Icons.info_outline_rounded,
      ),
    };

    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.only(top: 1),
                  child: Icon(icon, size: 18, color: ink),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (title != null && title!.trim().isNotEmpty) ...[
                        Text(
                          title!,
                          style: AppTextStyles.poppins(
                            size: 13,
                            weight: FontWeight.w600,
                            color: ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                      ],
                      Text(
                        message,
                        style: AppTextStyles.poppins(
                          size: 13,
                          color: ink,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: onAction,
                  child: Text(
                    actionLabel!,
                    style: AppTextStyles.poppins(
                      size: 13,
                      weight: FontWeight.w600,
                      color: ink,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Lista vertical de pasos para el panel lateral V2.
class V2RegistrationSteps extends StatelessWidget {
  const V2RegistrationSteps({
    super.key,
    required this.steps,
    required this.darkSurface,
  });

  final List<V2AuthStepItem> steps;
  final bool darkSurface;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (var i = 0; i < steps.length; i++) ...[
        _V2StepRow(index: i + 1, item: steps[i], darkSurface: darkSurface),
        if (i < steps.length - 1) const SizedBox(height: 12),
      ],
    ],
  );
}

class _V2StepRow extends StatelessWidget {
  const _V2StepRow({
    required this.index,
    required this.item,
    required this.darkSurface,
  });

  final int index;
  final V2AuthStepItem item;
  final bool darkSurface;

  @override
  Widget build(BuildContext context) {
    final active = item.status == V2StepStatus.active;
    final done = item.status == V2StepStatus.done;

    final badgeBg = switch ((item.status, darkSurface)) {
      (V2StepStatus.done, _) => AppAdaptiveTokens.v2Brand,
      (V2StepStatus.active, true) => Colors.white,
      (V2StepStatus.active, false) => AppAdaptiveTokens.v2DeepDark,
      (V2StepStatus.upcoming, true) => Colors.white.withValues(alpha: 0.12),
      (V2StepStatus.upcoming, false) => Colors.white,
    };
    final badgeFg = switch ((item.status, darkSurface)) {
      (V2StepStatus.done, _) => Colors.white,
      (V2StepStatus.active, true) => AppAdaptiveTokens.v2DeepDark,
      (V2StepStatus.active, false) => Colors.white,
      (V2StepStatus.upcoming, true) => const Color(0xFFB6E3E7),
      (V2StepStatus.upcoming, false) => AppAdaptiveTokens.v2Muted,
    };
    final titleColor = switch ((item.status, darkSurface)) {
      (V2StepStatus.upcoming, true) => const Color(0xFFB2DFE3),
      (V2StepStatus.upcoming, false) => AppAdaptiveTokens.v2SecondaryText,
      (_, true) => Colors.white,
      (_, false) => AppAdaptiveTokens.v2Ink,
    };

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 28,
          height: 28,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: badgeBg,
            shape: BoxShape.circle,
            border: !darkSurface && item.status == V2StepStatus.upcoming
                ? Border.all(color: AppAdaptiveTokens.v2SidebarBorder)
                : null,
          ),
          child: done
              ? Icon(Icons.check_rounded, size: 16, color: badgeFg)
              : Text(
                  '$index',
                  style: AppTextStyles.poppins(
                    size: 12,
                    weight: FontWeight.w700,
                    color: badgeFg,
                  ),
                ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.title,
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: active ? FontWeight.w700 : FontWeight.w500,
                  color: titleColor,
                ),
              ),
              if (item.detail != null && item.detail!.trim().isNotEmpty)
                Text(
                  item.detail!,
                  style: AppTextStyles.poppins(
                    size: 12,
                    color: darkSurface
                        ? const Color(0xFF9CD4DA)
                        : AppAdaptiveTokens.v2Muted,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Shell split V2 reutilizable para flujos de registro, onboarding y estado.
class V2SplitAuthShell extends StatelessWidget {
  const V2SplitAuthShell({
    super.key,
    required this.tone,
    required this.railBadge,
    required this.railTitle,
    required this.railDescription,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.body,
    this.activeTrack = V2PublicTrack.neutral,
    this.isCompanyBrand = false,
    this.steps = const <V2AuthStepItem>[],
    this.bullets = const <String>[],
    this.railNote,
    this.banner,
    this.onLogoTap,
    this.onParticipantTap,
    this.onCompanyTap,
    this.onLoginTap,
    this.compactActionLabel,
    this.onCompactActionTap,
    this.maxWidth = 1220,
    this.useAutofillGroup = true,
  });

  final V2SplitTone tone;
  final String railBadge;
  final String railTitle;
  final String railDescription;
  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget body;
  final V2PublicTrack activeTrack;
  final bool isCompanyBrand;
  final List<V2AuthStepItem> steps;
  final List<String> bullets;
  final String? railNote;
  final Widget? banner;
  final VoidCallback? onLogoTap;
  final VoidCallback? onParticipantTap;
  final VoidCallback? onCompanyTap;
  final VoidCallback? onLoginTap;
  final String? compactActionLabel;
  final VoidCallback? onCompactActionTap;
  final double maxWidth;
  final bool useAutofillGroup;

  @override
  Widget build(BuildContext context) {
    final formContent = useAutofillGroup
        ? AutofillGroup(
            onDisposeAction: AutofillContextAction.cancel,
            child: body,
          )
        : body;

    return V2BrandPreloader(
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = AppWidth.fromWidth(constraints.maxWidth);
          final reduced = AppMotion.reduced(context);
          final textLarge = MediaQuery.textScalerOf(context).scale(16) > 24;
          final desktopSplit =
              width.index >= AppWidth.expanded.index && !textLarge;
          final compact = width == AppWidth.compact;
          final railWidth = width == AppWidth.wide ? 390.0 : 340.0;

          return Theme(
            data: AppAdaptiveTheme.data(width, reducedMotion: reduced),
            child: Scaffold(
              backgroundColor: AppAdaptiveTokens.v2Canvas,
              body: Column(
                children: [
                  V2PublicTopbar(
                    activeTrack: activeTrack,
                    onLogoTap: onLogoTap,
                    onParticipantTap: onParticipantTap,
                    onCompanyTap: onCompanyTap,
                    onLoginTap: onLoginTap,
                    compactActionLabel: compactActionLabel,
                    onCompactActionTap: onCompactActionTap,
                  ),
                  Expanded(
                    child: SingleChildScrollView(
                      child: Column(
                        children: [
                          Padding(
                            padding: EdgeInsets.symmetric(
                              horizontal: compact ? 14 : 28,
                              vertical: compact ? 16 : 32,
                            ),
                            child: AdaptiveContent(
                              withGutter: false,
                              alignment: Alignment.center,
                              maxWidth: maxWidth,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(
                                    compact ? 16 : 22,
                                  ),
                                  border: Border.all(
                                    color: AppAdaptiveTokens.v2Line,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withValues(
                                        alpha: 0.04,
                                      ),
                                      blurRadius: 24,
                                      offset: const Offset(0, 10),
                                    ),
                                  ],
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(
                                    compact ? 16 : 22,
                                  ),
                                  child: desktopSplit
                                      ? _DesktopSplitBody(
                                          railWidth: railWidth,
                                          tone: tone,
                                          isCompanyBrand: isCompanyBrand,
                                          railBadge: railBadge,
                                          railTitle: railTitle,
                                          railDescription: railDescription,
                                          steps: steps,
                                          bullets: bullets,
                                          railNote: railNote,
                                          eyebrow: eyebrow,
                                          title: title,
                                          subtitle: subtitle,
                                          banner: banner,
                                          body: formContent,
                                        )
                                      : _CompactStackedBody(
                                          compact: compact,
                                          tone: tone,
                                          isCompanyBrand: isCompanyBrand,
                                          railBadge: railBadge,
                                          railTitle: railTitle,
                                          steps: steps,
                                          eyebrow: eyebrow,
                                          title: title,
                                          subtitle: subtitle,
                                          banner: banner,
                                          body: formContent,
                                        ),
                                ),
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
        },
      ),
    );
  }
}

class _DesktopSplitBody extends StatelessWidget {
  const _DesktopSplitBody({
    required this.railWidth,
    required this.tone,
    required this.isCompanyBrand,
    required this.railBadge,
    required this.railTitle,
    required this.railDescription,
    required this.steps,
    required this.bullets,
    required this.railNote,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.banner,
    required this.body,
  });

  final double railWidth;
  final V2SplitTone tone;
  final bool isCompanyBrand;
  final String railBadge;
  final String railTitle;
  final String railDescription;
  final List<V2AuthStepItem> steps;
  final List<String> bullets;
  final String? railNote;
  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget? banner;
  final Widget body;

  @override
  Widget build(BuildContext context) {
    final dark = tone == V2SplitTone.darkTeal;
    final railBg = dark ? AppAdaptiveTokens.v2DeepDark : AppAdaptiveTokens.v2Tint;
    final railBorder = dark ? null : const Color(0xFFD2ECEF);

    return Stack(
      children: [
        // Fondo continuo para que la columna lateral iguale siempre la altura.
        PositionedDirectional(
          start: 0,
          top: 0,
          bottom: 0,
          width: railWidth,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: railBg,
              border: railBorder == null
                  ? null
                  : Border(right: BorderSide(color: railBorder)),
            ),
          ),
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: railWidth,
              child: _V2RailColumn(
                dark: dark,
                isCompanyBrand: isCompanyBrand,
                badge: railBadge,
                title: railTitle,
                description: railDescription,
                steps: steps,
                bullets: bullets,
                note: railNote,
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(44, 38, 44, 42),
                child: _V2FormHeaderAndBody(
                  eyebrow: eyebrow,
                  title: title,
                  subtitle: subtitle,
                  banner: banner,
                  body: body,
                  compact: false,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _V2RailColumn extends StatelessWidget {
  const _V2RailColumn({
    required this.dark,
    required this.isCompanyBrand,
    required this.badge,
    required this.title,
    required this.description,
    required this.steps,
    required this.bullets,
    required this.note,
  });

  final bool dark;
  final bool isCompanyBrand;
  final String badge;
  final String title;
  final String description;
  final List<V2AuthStepItem> steps;
  final List<String> bullets;
  final String? note;

  @override
  Widget build(BuildContext context) {
    final badgeColor = dark ? const Color(0xFF8FE9EC) : AppAdaptiveTokens.v2ActionContrast;
    final titleColor = dark ? Colors.white : AppAdaptiveTokens.v2HeadingInk;
    final descColor = dark ? const Color(0xFFCCE7EA) : AppAdaptiveTokens.v2SecondaryText;

    return Padding(
      padding: const EdgeInsets.fromLTRB(30, 32, 30, 32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: dark
                  ? Colors.white.withValues(alpha: 0.12)
                  : Colors.white,
              borderRadius: BorderRadius.circular(999),
              border: dark ? null : Border.all(color: const Color(0xFFC2E7EA)),
            ),
            child: Text(
              badge,
              style: AppTextStyles.poppins(
                size: 11,
                weight: FontWeight.w600,
                color: badgeColor,
                letterSpacing: 0.6,
              ),
            ),
          ),
          const SizedBox(height: 18),
          Container(
            padding: EdgeInsets.symmetric(
              horizontal: isCompanyBrand ? 14 : 16,
              vertical: isCompanyBrand ? 10 : 14,
            ),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: dark
                  ? null
                  : Border.all(color: const Color(0xFFCDE9EC)),
            ),
            child: isCompanyBrand
                ? const V2BusinessLogo(width: 156, height: 68)
                : const V2JaguarMark(size: 64),
          ),
          const SizedBox(height: 20),
          Text(
            title,
            style: AppTextStyles.poppins(
              size: 22,
              weight: FontWeight.w700,
              color: titleColor,
              height: 1.22,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            description,
            style: AppTextStyles.poppins(
              size: 13.5,
              color: descColor,
              height: 1.5,
            ),
          ),
          if (steps.isNotEmpty) ...[
            const SizedBox(height: 24),
            V2RegistrationSteps(steps: steps, darkSurface: dark),
          ],
          if (bullets.isNotEmpty) ...[
            const SizedBox(height: 20),
            for (final bullet in bullets) ...[
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Icon(
                      Icons.check_circle_rounded,
                      size: 16,
                      color: dark
                          ? const Color(0xFF7BE3E8)
                          : AppAdaptiveTokens.v2ActionContrast,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      bullet,
                      style: AppTextStyles.poppins(
                        size: 13,
                        color: descColor,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
            ],
          ],
          if (note != null && note!.trim().isNotEmpty) ...[
            const SizedBox(height: 24),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: dark
                    ? Colors.white.withValues(alpha: 0.08)
                    : Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: dark
                      ? Colors.white.withValues(alpha: 0.16)
                      : const Color(0xFFCDE9EC),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.lock_outline_rounded,
                    size: 17,
                    color: badgeColor,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      note!,
                      style: AppTextStyles.poppins(
                        size: 12,
                        color: descColor,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _CompactStackedBody extends StatelessWidget {
  const _CompactStackedBody({
    required this.compact,
    required this.tone,
    required this.isCompanyBrand,
    required this.railBadge,
    required this.railTitle,
    required this.steps,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.banner,
    required this.body,
  });

  final bool compact;
  final V2SplitTone tone;
  final bool isCompanyBrand;
  final String railBadge;
  final String railTitle;
  final List<V2AuthStepItem> steps;
  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget? banner;
  final Widget body;

  @override
  Widget build(BuildContext context) {
    final dark = tone == V2SplitTone.darkTeal;
    final headerBg = dark ? AppAdaptiveTokens.v2DeepDark : AppAdaptiveTokens.v2Tint;
    final badgeFg = dark ? const Color(0xFF8FE9EC) : AppAdaptiveTokens.v2ActionContrast;
    final titleFg = dark ? Colors.white : AppAdaptiveTokens.v2HeadingInk;
    final activeStepIndex = steps.indexWhere(
      (step) => step.status == V2StepStatus.active,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 16 : 24,
            vertical: 14,
          ),
          decoration: BoxDecoration(
            color: headerBg,
            border: dark
                ? null
                : const Border(bottom: BorderSide(color: Color(0xFFD2ECEF))),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: isCompanyBrand ? 96 : 44,
                    height: 44,
                    padding: isCompanyBrand
                        ? const EdgeInsets.symmetric(horizontal: 6, vertical: 3)
                        : const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: isCompanyBrand
                        ? const V2BusinessLogo(
                            width: 84,
                            height: 36,
                            compact: true,
                          )
                        : const V2JaguarMark(size: 32),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          railBadge,
                          style: AppTextStyles.poppins(
                            size: 10.5,
                            weight: FontWeight.w600,
                            color: badgeFg,
                            letterSpacing: 0.7,
                          ),
                        ),
                        Text(
                          railTitle,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: AppTextStyles.poppins(
                            size: 14.5,
                            weight: FontWeight.w700,
                            color: titleFg,
                            height: 1.2,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (steps.isNotEmpty) ...[
                const SizedBox(height: 12),
                _CompactStepStrip(
                  steps: steps,
                  activeIndex: activeStepIndex < 0 ? 0 : activeStepIndex,
                  dark: dark,
                ),
              ],
            ],
          ),
        ),
        Padding(
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 18 : 28,
            vertical: compact ? 22 : 30,
          ),
          child: _V2FormHeaderAndBody(
            eyebrow: eyebrow,
            title: title,
            subtitle: subtitle,
            banner: banner,
            body: body,
            compact: compact,
          ),
        ),
      ],
    );
  }
}

class _CompactStepStrip extends StatelessWidget {
  const _CompactStepStrip({
    required this.steps,
    required this.activeIndex,
    required this.dark,
  });

  final List<V2AuthStepItem> steps;
  final int activeIndex;
  final bool dark;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (var i = 0; i < steps.length; i++) ...[
        Expanded(
          child: Semantics(
            label: '${steps[i].title}: ${steps[i].status.name}',
            child: Container(
              height: 6,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(999),
                color: switch ((steps[i].status, dark)) {
                  (V2StepStatus.done, _) => AppAdaptiveTokens.v2Brand,
                  (V2StepStatus.active, true) => Colors.white,
                  (V2StepStatus.active, false) => AppAdaptiveTokens.v2DeepDark,
                  (V2StepStatus.upcoming, true) => Colors.white.withValues(
                    alpha: 0.24,
                  ),
                  (V2StepStatus.upcoming, false) => const Color(0xFFCAE6E9),
                },
              ),
            ),
          ),
        ),
        if (i < steps.length - 1) const SizedBox(width: 6),
      ],
      const SizedBox(width: 10),
      Text(
        '${activeIndex + 1}/${steps.length}',
        style: AppTextStyles.poppins(
          size: 11.5,
          weight: FontWeight.w600,
          color: dark ? Colors.white : AppAdaptiveTokens.v2HeadingInk,
        ),
      ),
    ],
  );
}

class _V2FormHeaderAndBody extends StatelessWidget {
  const _V2FormHeaderAndBody({
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.banner,
    required this.body,
    required this.compact,
  });

  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget? banner;
  final Widget body;
  final bool compact;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        eyebrow.toUpperCase(),
        style: AppTextStyles.poppins(
          size: 12,
          weight: FontWeight.w700,
          color: AppAdaptiveTokens.v2ActionContrast,
          letterSpacing: 0.9,
        ),
      ),
      const SizedBox(height: 8),
      Semantics(
        header: true,
        child: Text(
          title,
          style: AppTextStyles.poppins(
            size: compact ? 24 : 30,
            weight: FontWeight.w700,
            color: AppAdaptiveTokens.v2HeadingInk,
            height: 1.18,
          ),
        ),
      ),
      const SizedBox(height: 8),
      Text(
        subtitle,
        style: AppTextStyles.poppins(
          size: 14.5,
          color: AppAdaptiveTokens.v2SecondaryText,
          height: 1.48,
        ),
      ),
      if (banner != null) ...[
        const SizedBox(height: 18),
        banner!,
      ],
      const SizedBox(height: 22),
      body,
    ],
  );
}

/// Tarjeta centrada V2 para flujos de seguridad (`AUTH-02` recuperación / `AUTH-03` cambio obligatorio).
class V2SecurityCardLayout extends StatelessWidget {
  const V2SecurityCardLayout({
    super.key,
    required this.icon,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.body,
    this.activeTrack = V2PublicTrack.neutral,
    this.steps = const <V2AuthStepItem>[],
    this.banner,
    this.onLogoTap,
    this.onParticipantTap,
    this.onCompanyTap,
    this.onLoginTap,
    this.compactActionLabel,
    this.onCompactActionTap,
    this.successTone = false,
  });

  final IconData icon;
  final String eyebrow;
  final String title;
  final String subtitle;
  final Widget body;
  final V2PublicTrack activeTrack;
  final List<V2AuthStepItem> steps;
  final Widget? banner;
  final VoidCallback? onLogoTap;
  final VoidCallback? onParticipantTap;
  final VoidCallback? onCompanyTap;
  final VoidCallback? onLoginTap;
  final String? compactActionLabel;
  final VoidCallback? onCompactActionTap;
  final bool successTone;

  @override
  Widget build(BuildContext context) => V2BrandPreloader(
    child: LayoutBuilder(
      builder: (context, constraints) {
        final width = AppWidth.fromWidth(constraints.maxWidth);
        final reduced = AppMotion.reduced(context);
        final compact = width == AppWidth.compact;
        final badgeBg = successTone
            ? const Color(0xFFECFDF5)
            : AppAdaptiveTokens.v2Tint;
        final badgeFg = successTone
            ? const Color(0xFF047857)
            : AppAdaptiveTokens.v2ActionContrast;

        return Theme(
          data: AppAdaptiveTheme.data(width, reducedMotion: reduced),
          child: Scaffold(
            backgroundColor: AppAdaptiveTokens.v2Canvas,
            body: Column(
              children: [
                V2PublicTopbar(
                  activeTrack: activeTrack,
                  onLogoTap: onLogoTap,
                  onParticipantTap: onParticipantTap,
                  onCompanyTap: onCompanyTap,
                  onLoginTap: onLoginTap,
                  compactActionLabel: compactActionLabel,
                  onCompactActionTap: onCompactActionTap,
                ),
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      children: [
                        Padding(
                          padding: EdgeInsets.symmetric(
                            horizontal: compact ? 14 : 28,
                            vertical: compact ? 20 : 40,
                          ),
                          child: AdaptiveContent(
                            withGutter: false,
                            alignment: Alignment.center,
                            maxWidth: 720,
                            child: Container(
                              width: double.infinity,
                              padding: EdgeInsets.symmetric(
                                horizontal: compact ? 20 : 42,
                                vertical: compact ? 24 : 38,
                              ),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(
                                  compact ? 18 : 22,
                                ),
                                border: Border.all(
                                  color: AppAdaptiveTokens.v2Line,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.04),
                                    blurRadius: 24,
                                    offset: const Offset(0, 10),
                                  ),
                                ],
                              ),
                              child: AutofillGroup(
                                onDisposeAction: AutofillContextAction.cancel,
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                    Row(
                                      children: [
                                        Container(
                                          width: 54,
                                          height: 54,
                                          decoration: BoxDecoration(
                                            color: badgeBg,
                                            borderRadius: BorderRadius.circular(
                                              14,
                                            ),
                                          ),
                                          child: Icon(
                                            icon,
                                            size: 28,
                                            color: badgeFg,
                                          ),
                                        ),
                                        const SizedBox(width: 14),
                                        Expanded(
                                          child: Text(
                                            eyebrow.toUpperCase(),
                                            style: AppTextStyles.poppins(
                                              size: 12,
                                              weight: FontWeight.w700,
                                              color: badgeFg,
                                              letterSpacing: 0.9,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    if (steps.isNotEmpty) ...[
                                      const SizedBox(height: 18),
                                      _SecurityStepperBar(steps: steps),
                                    ],
                                    const SizedBox(height: 18),
                                    Semantics(
                                      header: true,
                                      child: Text(
                                        title,
                                        style: AppTextStyles.poppins(
                                          size: compact ? 23 : 28,
                                          weight: FontWeight.w700,
                                          color: AppAdaptiveTokens.v2HeadingInk,
                                          height: 1.2,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      subtitle,
                                      style: AppTextStyles.poppins(
                                        size: 14.5,
                                        color: AppAdaptiveTokens.v2SecondaryText,
                                        height: 1.5,
                                      ),
                                    ),
                                    if (banner != null) ...[
                                      const SizedBox(height: 18),
                                      banner!,
                                    ],
                                    const SizedBox(height: 22),
                                    body,
                                  ],
                                ),
                              ),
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
      },
    ),
  );
}

class _SecurityStepperBar extends StatelessWidget {
  const _SecurityStepperBar({required this.steps});

  final List<V2AuthStepItem> steps;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 10,
    runSpacing: 8,
    children: [
      for (var i = 0; i < steps.length; i++)
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(
            color: switch (steps[i].status) {
              V2StepStatus.done => AppAdaptiveTokens.v2Tint,
              V2StepStatus.active => AppAdaptiveTokens.v2DeepDark,
              V2StepStatus.upcoming => AppAdaptiveTokens.v2Canvas,
            },
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: switch (steps[i].status) {
                V2StepStatus.done => const Color(0xFFB4E5E8),
                V2StepStatus.active => AppAdaptiveTokens.v2DeepDark,
                V2StepStatus.upcoming => AppAdaptiveTokens.v2Line,
              },
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                steps[i].status == V2StepStatus.done
                    ? Icons.check_circle_rounded
                    : Icons.circle,
                size: steps[i].status == V2StepStatus.done ? 14 : 8,
                color: switch (steps[i].status) {
                  V2StepStatus.done => AppAdaptiveTokens.v2ActionContrast,
                  V2StepStatus.active => const Color(0xFF8FE9EC),
                  V2StepStatus.upcoming => AppAdaptiveTokens.v2Muted,
                },
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  '${i + 1}. ${steps[i].title}',
                  softWrap: true,
                  style: AppTextStyles.poppins(
                    size: 12,
                    weight: steps[i].status == V2StepStatus.active
                        ? FontWeight.w600
                        : FontWeight.w500,
                    color: steps[i].status == V2StepStatus.active
                        ? Colors.white
                        : AppAdaptiveTokens.v2Ink,
                  ),
                ),
              ),
            ],
          ),
        ),
    ],
  );
}
