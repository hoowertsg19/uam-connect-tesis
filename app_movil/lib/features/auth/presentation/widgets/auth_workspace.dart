import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/motion.dart';
import '../../../../core/theme/app_adaptive_theme.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import 'v2_brand_assets.dart';

enum AuthTrack {
  welcome(
    'Acceso UAM',
    'Conecta con tu próximo paso.',
    'El portal de oportunidades de la Universidad Americana.',
  ),
  participant(
    'Portal de participantes',
    'Tu próximo capítulo empieza contigo.',
    'Conecta tus conocimientos con nuevas oportunidades. Tu perfil y tus postulaciones, siempre a mano.',
  ),
  company(
    'Portal de empresas',
    'El próximo talento de tu equipo está aquí.',
    'Publica oportunidades, revisa candidatos y acompaña el crecimiento del talento UAM.',
  ),
  recovery(
    'Acceso seguro',
    'Recupera tu acceso.',
    'Completa la verificación para continuar con tu cuenta.',
  );

  const AuthTrack(this.label, this.title, this.description);
  final String label;
  final String title;
  final String description;
}

/// Mantiene acotado el Scaffold existente, incluido su propio desplazamiento.
Widget webAuthWorkspace(AuthTrack track, Widget child) => kIsWeb
    ? AuthWorkspace(
        track: track,
        child: AutofillGroup(
          onDisposeAction: AutofillContextAction.cancel,
          child: child,
        ),
      )
    : child;

class AuthWorkspace extends StatelessWidget {
  const AuthWorkspace({
    super.key,
    required this.track,
    required this.child,
    this.formWidth = 600,
  });

  final AuthTrack track;
  final Widget child;
  final double formWidth;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = AppWidth.fromWidth(constraints.maxWidth);
      final compact = width == AppWidth.compact;
      final textLarge = MediaQuery.textScalerOf(context).scale(16) > 24;
      final showBrand = width.index >= AppWidth.expanded.index && !textLarge;
      final gutter = compact ? 0.0 : width.gutter;
      final brandWidth = width == AppWidth.wide ? 400.0 : 320.0;
      final inset = compact ? 0.0 : AppAdaptiveTokens.xl;
      final radius = BorderRadius.circular(
        compact ? 0 : AppAdaptiveTokens.heroRadius,
      );
      return V2BrandPreloader(
        child: Theme(
          data: AppAdaptiveTheme.data(
            width,
            reducedMotion: AppMotion.reduced(context),
          ),
          child: Material(
          color: AppAdaptiveTokens.v2Canvas,
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: gutter, vertical: inset),
            child: AdaptiveContent(
              withGutter: false,
              alignment: Alignment.center,
              maxWidth: formWidth + (showBrand ? brandWidth : 0),
              child: ClipRRect(
                borderRadius: radius,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (showBrand)
                      SizedBox(
                        width: brandWidth,
                        child: V2AuthIdentityPanel(track: track),
                      ),
                    Expanded(
                      key: const ValueKey('auth-form'),
                      child: LayoutBuilder(
                        builder: (context, panel) => MediaQuery(
                          data: MediaQuery.of(context).copyWith(
                            size: Size(panel.maxWidth, panel.maxHeight),
                          ),
                          child: child,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        ),
      );
    },
  );
}

/// Tarjeta editorial de identidad V2 (`83:432` Participante y `83:456` Empresa).
class V2AuthIdentityPanel extends StatelessWidget {
  const V2AuthIdentityPanel({
    super.key,
    required this.track,
    this.compactBanner = false,
  });

  final AuthTrack track;
  final bool compactBanner;

  @override
  Widget build(BuildContext context) {
    final isCompany = track == AuthTrack.company;
    if (compactBanner) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: AppAdaptiveTokens.v2DeepDark,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            Container(
              width: isCompany ? 104 : 44,
              height: 44,
              padding: isCompany
                  ? const EdgeInsets.symmetric(horizontal: 8, vertical: 4)
                  : const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: AppAdaptiveTokens.v2SurfaceSoft,
                borderRadius: BorderRadius.circular(10),
              ),
              child: isCompany
                  ? const V2BusinessLogo(
                      width: 88,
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
                    track.label.toUpperCase(),
                    style: AppTextStyles.poppins(
                      size: 10,
                      weight: FontWeight.w600,
                      color: const Color(0xFF8FE9EC),
                      letterSpacing: 0.9,
                    ),
                  ),
                  Text(
                    track.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 14,
                      weight: FontWeight.w600,
                      color: Colors.white,
                      height: 1.25,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2DeepDark,
        borderRadius: BorderRadius.circular(24),
      ),
      padding: const EdgeInsets.all(AppAdaptiveTokens.xxl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: isCompany ? 284 : 208,
            height: isCompany ? 144 : 208,
            padding: isCompany
                ? const EdgeInsets.symmetric(horizontal: 20, vertical: 16)
                : const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.v2SurfaceSoft,
              borderRadius: BorderRadius.circular(isCompany ? 20 : 22),
            ),
            child: Center(
              child: isCompany
                  ? const V2BusinessLogo(width: 244, height: 112)
                  : const V2JaguarMark(size: 164),
            ),
          ),
          const SizedBox(height: AppAdaptiveTokens.xl),
          Text(
            track.title,
            style: AppTextStyles.poppins(
              size: 30,
              weight: FontWeight.w600,
              color: Colors.white,
              height: 1.18,
            ),
          ),
          const SizedBox(height: AppAdaptiveTokens.md),
          Text(
            track.description,
            style: AppTextStyles.poppins(
              size: 14,
              color: const Color(0xFFCBE9EA),
              height: 1.5,
            ),
          ),
          const SizedBox(height: AppAdaptiveTokens.xl),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.lock_outline_rounded,
                  size: 18,
                  color: AppAdaptiveTokens.v2Action,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Tu sesión web es privada e independiente en cada pestaña.',
                    style: AppTextStyles.poppins(
                      size: 12,
                      color: AppAdaptiveTokens.v2Ink,
                      height: 1.35,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Vista Web V2 de Selección de Rol (`AUTH-01` · `83:357` 1440px y `107:1912` 320px).
class WebRoleSelectionView extends StatelessWidget {
  const WebRoleSelectionView({
    super.key,
    required this.onSelectParticipant,
    required this.onSelectCompany,
    required this.onBack,
  });

  final VoidCallback onSelectParticipant;
  final VoidCallback onSelectCompany;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = AppWidth.fromWidth(constraints.maxWidth);
      final reduced = AppMotion.reduced(context);
      final textLarge = MediaQuery.textScalerOf(context).scale(16) > 24;
      final split = width.index >= AppWidth.expanded.index && !textLarge;

      return V2BrandPreloader(
        child: Theme(
          data: AppAdaptiveTheme.data(width, reducedMotion: reduced),
          child: Scaffold(
            backgroundColor: Colors.white,
            body: SafeArea(
              child: split
                  ? _buildDesktopSplit(
                      context,
                      constraints.maxWidth,
                      constraints.maxHeight,
                    )
                  : _buildCompactStack(context, width),
            ),
          ),
        ),
      );
    },
  );

  Widget _buildDesktopSplit(
    BuildContext context,
    double totalWidth,
    double minHeight,
  ) {
    final leftWidth = (totalWidth * 0.41).clamp(380.0, 588.0);
    final dense = totalWidth < 1160;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          width: leftWidth,
          child: _RoleEditorialPanel(dense: dense, minHeight: minHeight),
        ),
        Expanded(
          child: ColoredBox(
            color: const Color(0xFFFBFDFD),
            child: SingleChildScrollView(
              padding: EdgeInsets.symmetric(
                horizontal: dense ? 36 : 56,
                vertical: 36,
              ),
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minHeight: math.max(0, minHeight - 72),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _RoleBreadcrumbHeader(onBack: onBack),
                        SizedBox(height: dense ? 32 : 44),
                        Semantics(
                          header: true,
                          child: Text(
                            '¿Cómo quieres ingresar?',
                            style: AppTextStyles.poppins(
                              size: dense ? 32 : 38,
                              weight: FontWeight.w700,
                              color: AppAdaptiveTokens.v2HeadingInk,
                              height: 1.12,
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 560),
                          child: Text(
                            'Elige cómo participar en la comunidad UAM. Cada espacio tiene herramientas diseñadas para tus objetivos.',
                            style: AppTextStyles.poppins(
                              size: 14,
                              color: AppAdaptiveTokens.v2SecondaryText,
                              height: 1.5,
                            ),
                          ),
                        ),
                        const SizedBox(height: 32),
                        _V2RoleOptionCard(
                          number: '01',
                          title: 'Soy participante',
                          subtitle: 'Estudiantes y egresados de la UAM',
                          bullets: const [
                            'Explora vacantes y postúlate',
                            'Haz seguimiento a tus oportunidades',
                          ],
                          ctaLabel: 'ENTRAR COMO PARTICIPANTE',
                          background: AppAdaptiveTokens.v2ParticipantCardBg,
                          hoverBackground: const Color(0xFFE1F5F3),
                          borderColor:
                              AppAdaptiveTokens.v2ParticipantCardBorder,
                          accentBarColor: AppAdaptiveTokens.v2Brand,
                          badgeBg: const Color(0xFFD5F0EE),
                          badgeTextColor: const Color(0xFF006A78),
                          ctaColor: AppAdaptiveTokens.v2ActionContrast,
                          circleButtonColor: const Color(0xFF008A98),
                          onPressed: onSelectParticipant,
                        ),
                        const SizedBox(height: 18),
                        _V2RoleOptionCard(
                          number: '02',
                          title: 'Soy empresa',
                          subtitle: 'Organizaciones que buscan talento UAM',
                          bullets: const [
                            'Publica y administra vacantes',
                            'Revisa candidaturas y reportes',
                          ],
                          ctaLabel: 'ENTRAR COMO EMPRESA',
                          background: AppColors.surface,
                          hoverBackground: AppAdaptiveTokens.v2Canvas,
                          borderColor: AppAdaptiveTokens.v2CompanyCardBorder,
                          accentBarColor: AppAdaptiveTokens.v2CompanyAccentBar,
                          badgeBg: const Color(0xFFECF4F5),
                          badgeTextColor: const Color(0xFF365A66),
                          ctaColor: AppAdaptiveTokens.v2DeepDark,
                          circleButtonColor: AppAdaptiveTokens.v2DeepDark,
                          onPressed: onSelectCompany,
                        ),
                      ],
                    ),
                    const Padding(
                      padding: EdgeInsets.only(top: 32),
                      child: _RolePrivacyFootnote(),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCompactStack(BuildContext context, AppWidth width) {
    final compact = width == AppWidth.compact;
    final horizontal = compact ? 16.0 : 28.0;
    return Column(
      children: [
        V2PublicTopbar(
          compactActionLabel: 'Volver',
          onCompactActionTap: onBack,
          onLogoTap: onBack,
          onParticipantTap: onSelectParticipant,
          onCompanyTap: onSelectCompany,
          onLoginTap: onSelectParticipant,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(horizontal, 20, horizontal, 28),
            child: AdaptiveContent(
              maxWidth: 640,
              withGutter: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (!compact) ...[
                    _RoleCompactEditorialStrip(),
                    const SizedBox(height: 24),
                  ],
                  Text(
                    'ACCESO  /  ELIGE TU ESPACIO',
                    style: AppTextStyles.poppins(
                      size: 11,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2ActionContrast,
                      letterSpacing: 0.9,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Semantics(
                    header: true,
                    child: Text(
                      '¿Cómo quieres ingresar?',
                      style: AppTextStyles.poppins(
                        size: compact ? 26 : 32,
                        weight: FontWeight.w700,
                        color: AppAdaptiveTokens.v2HeadingInk,
                        height: 1.15,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Elige cómo participar en la comunidad UAM. Cada espacio tiene herramientas diseñadas para tus objetivos.',
                    style: AppTextStyles.poppins(
                      size: 13.5,
                      color: AppAdaptiveTokens.v2SecondaryText,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 20),
                  _V2RoleOptionCard(
                    number: '01',
                    title: 'Soy participante',
                    subtitle: 'Estudiantes y egresados de la UAM',
                    bullets: const [
                      'Explora vacantes y postúlate',
                      'Haz seguimiento a tus oportunidades',
                    ],
                    ctaLabel: 'ENTRAR COMO PARTICIPANTE',
                    background: AppAdaptiveTokens.v2ParticipantCardBg,
                    hoverBackground: const Color(0xFFE1F5F3),
                    borderColor: AppAdaptiveTokens.v2ParticipantCardBorder,
                    accentBarColor: AppAdaptiveTokens.v2Brand,
                    badgeBg: const Color(0xFFD5F0EE),
                    badgeTextColor: const Color(0xFF006A78),
                    ctaColor: AppAdaptiveTokens.v2ActionContrast,
                    circleButtonColor: const Color(0xFF008A98),
                    compact: compact,
                    onPressed: onSelectParticipant,
                  ),
                  const SizedBox(height: 16),
                  _V2RoleOptionCard(
                    number: '02',
                    title: 'Soy empresa',
                    subtitle: 'Organizaciones que buscan talento UAM',
                    bullets: const [
                      'Publica y administra vacantes',
                      'Revisa candidaturas y reportes',
                    ],
                    ctaLabel: 'ENTRAR COMO EMPRESA',
                    background: AppColors.surface,
                    hoverBackground: AppAdaptiveTokens.v2Canvas,
                    borderColor: AppAdaptiveTokens.v2CompanyCardBorder,
                    accentBarColor: AppAdaptiveTokens.v2CompanyAccentBar,
                    badgeBg: const Color(0xFFECF4F5),
                    badgeTextColor: const Color(0xFF365A66),
                    ctaColor: AppAdaptiveTokens.v2DeepDark,
                    circleButtonColor: AppAdaptiveTokens.v2DeepDark,
                    compact: compact,
                    onPressed: onSelectCompany,
                  ),
                  const SizedBox(height: 24),
                  const _RolePrivacyFootnote(),
                ],
              ),
            ),
          ),
        ),
        if (!compact) const V2InstitutionalFooter(),
      ],
    );
  }
}

class _RoleEditorialPanel extends StatelessWidget {
  const _RoleEditorialPanel({required this.dense, required this.minHeight});

  final bool dense;
  final double minHeight;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: AppAdaptiveTokens.v2DeepDark,
    child: Stack(
      children: [
        Positioned.fill(
          child: CustomPaint(painter: _EditorialGridPainter()),
        ),
        SingleChildScrollView(
          padding: EdgeInsets.symmetric(
            horizontal: dense ? 28 : 42,
            vertical: 34,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: math.max(0, minHeight - 68)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 20,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: V2OfficialLogo(
                        width: dense ? 140 : 168,
                        height: dense ? 68 : 82,
                        fit: BoxFit.cover,
                      ),
                    ),
                    SizedBox(height: dense ? 24 : 34),
                    Text(
                      'UNIVERSIDAD AMERICANA  /  NICARAGUA',
                      style: AppTextStyles.poppins(
                        size: 11.5,
                        weight: FontWeight.w600,
                        color: const Color(0xFF8FE9EC),
                        letterSpacing: 1.0,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'Talento que\nconecta con\nel futuro.',
                      style: AppTextStyles.poppins(
                        size: dense ? 38 : 48,
                        weight: FontWeight.w700,
                        color: Colors.white,
                        height: 1.04,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      width: 112,
                      height: 5,
                      decoration: BoxDecoration(
                        color: AppAdaptiveTokens.v2HighlightCyan,
                        borderRadius: BorderRadius.circular(2.5),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(
                      'Un mismo espacio para descubrir oportunidades, desarrollar tu perfil y conectar empresas con talento UAM.',
                      style: AppTextStyles.poppins(
                        size: 14.5,
                        color: const Color(0xFFC2E1E4),
                        height: 1.48,
                      ),
                    ),
                    SizedBox(height: dense ? 24 : 32),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(24),
                      child: Container(
                        color: const Color(0xFFE9F8F7),
                        child: Column(
                          children: [
                            const SizedBox(
                              width: double.infinity,
                              height: 5,
                              child: ColoredBox(
                                color: AppAdaptiveTokens.v2Brand,
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(
                                22,
                                18,
                                16,
                                18,
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'IDENTIDAD UAM',
                                          style: AppTextStyles.poppins(
                                            size: 10,
                                            weight: FontWeight.w600,
                                            color: AppAdaptiveTokens
                                                .v2ActionContrast,
                                            letterSpacing: 0.9,
                                          ),
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          'Conecta. Crece.\nAvanza.',
                                          style: AppTextStyles.poppins(
                                            size: dense ? 18 : 22,
                                            weight: FontWeight.w700,
                                            color: AppAdaptiveTokens.v2DeepDark,
                                            height: 1.15,
                                          ),
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          'Talento universitario,\nposibilidades reales.',
                                          style: AppTextStyles.poppins(
                                            size: 12,
                                            weight: FontWeight.w500,
                                            color: const Color(0xFF355C67),
                                            height: 1.35,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  V2JaguarMark(size: dense ? 102 : 128),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 24),
                  child: Text(
                    'UAM Connect   •   Plataforma de oportunidades',
                    style: AppTextStyles.poppins(
                      size: 11,
                      weight: FontWeight.w500,
                      color: const Color(0xFF8CC7CC),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

class _RoleCompactEditorialStrip extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: AppAdaptiveTokens.v2DeepDark,
      borderRadius: BorderRadius.circular(20),
    ),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'UNIVERSIDAD AMERICANA  /  NICARAGUA',
                style: AppTextStyles.poppins(
                  size: 10.5,
                  weight: FontWeight.w600,
                  color: const Color(0xFF8FE9EC),
                  letterSpacing: 0.9,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Talento que conecta con el futuro.',
                style: AppTextStyles.poppins(
                  size: 20,
                  weight: FontWeight.w700,
                  color: Colors.white,
                  height: 1.18,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Un mismo espacio para descubrir oportunidades y conectar empresas con talento UAM.',
                style: AppTextStyles.poppins(
                  size: 12.5,
                  color: const Color(0xFFC2E1E4),
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 16),
        Container(
          width: 82,
          height: 82,
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2SurfaceSoft,
            borderRadius: BorderRadius.circular(16),
          ),
          child: const V2JaguarMark(size: 62),
        ),
      ],
    ),
  );
}

class _RoleBreadcrumbHeader extends StatelessWidget {
  const _RoleBreadcrumbHeader({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Wrap(
    alignment: WrapAlignment.spaceBetween,
    crossAxisAlignment: WrapCrossAlignment.center,
    spacing: 12,
    runSpacing: 8,
    children: [
      Text(
        'ACCESO  /  ELIGE TU ESPACIO',
        style: AppTextStyles.poppins(
          size: 11,
          weight: FontWeight.w600,
          color: AppAdaptiveTokens.v2ActionContrast,
          letterSpacing: 0.9,
        ),
      ),
      Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'UAM Connect  /  Acceso',
            style: AppTextStyles.poppins(
              size: 11,
              weight: FontWeight.w500,
              color: AppAdaptiveTokens.v2SecondaryText,
            ),
          ),
          const SizedBox(width: 10),
          TextButton.icon(
            onPressed: onBack,
            icon: const Icon(Icons.arrow_back_rounded, size: 16),
            label: const Text('Volver'),
          ),
        ],
      ),
    ],
  );
}

class _V2RoleOptionCard extends StatefulWidget {
  const _V2RoleOptionCard({
    required this.number,
    required this.title,
    required this.subtitle,
    required this.bullets,
    required this.ctaLabel,
    required this.background,
    required this.hoverBackground,
    required this.borderColor,
    required this.accentBarColor,
    required this.badgeBg,
    required this.badgeTextColor,
    required this.ctaColor,
    required this.circleButtonColor,
    required this.onPressed,
    this.compact = false,
  });

  final String number;
  final String title;
  final String subtitle;
  final List<String> bullets;
  final String ctaLabel;
  final Color background;
  final Color hoverBackground;
  final Color borderColor;
  final Color accentBarColor;
  final Color badgeBg;
  final Color badgeTextColor;
  final Color ctaColor;
  final Color circleButtonColor;
  final VoidCallback onPressed;
  final bool compact;

  @override
  State<_V2RoleOptionCard> createState() => _V2RoleOptionCardState();
}

class _V2RoleOptionCardState extends State<_V2RoleOptionCard> {
  bool _hovered = false;
  bool _focused = false;

  @override
  Widget build(BuildContext context) {
    final duration = AppMotion.reduced(context)
        ? Duration.zero
        : AppAdaptiveTokens.v2InteractionDuration;

    return Semantics(
      button: true,
      label: '${widget.title}. ${widget.subtitle}',
      child: FocusableActionDetector(
        mouseCursor: SystemMouseCursors.click,
        shortcuts: {
          const SingleActivator(LogicalKeyboardKey.enter):
              const ActivateIntent(),
          const SingleActivator(LogicalKeyboardKey.space):
              const ActivateIntent(),
        },
        actions: {
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) {
              widget.onPressed();
              return null;
            },
          ),
        },
        onShowHoverHighlight: (value) => setState(() => _hovered = value),
        onShowFocusHighlight: (value) => setState(() => _focused = value),
        child: ExcludeSemantics(
          child: GestureDetector(
            onTap: widget.onPressed,
            child: AnimatedContainer(
              duration: duration,
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: _hovered ? widget.hoverBackground : widget.background,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(
                  color: _focused
                      ? AppAdaptiveTokens.v2Action
                      : widget.borderColor,
                  width: _focused ? 2 : 1.4,
                ),
              ),
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(width: 5, color: widget.accentBarColor),
                    Expanded(
                      child: Padding(
                        padding: EdgeInsets.all(widget.compact ? 18 : 24),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: widget.badgeBg,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      widget.number,
                                      style: AppTextStyles.poppins(
                                        size: 11,
                                        weight: FontWeight.w600,
                                        color: widget.badgeTextColor,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    widget.title,
                                    style: AppTextStyles.poppins(
                                      size: widget.compact ? 19 : 22,
                                      weight: FontWeight.w600,
                                      color: AppAdaptiveTokens.v2HeadingInk,
                                      height: 1.2,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    widget.subtitle,
                                    style: AppTextStyles.poppins(
                                      size: 13,
                                      color: AppAdaptiveTokens.v2SecondaryText,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  for (final item in widget.bullets)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 4),
                                      child: Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Icon(
                                            Icons.check_rounded,
                                            size: 15,
                                            color: widget.ctaColor,
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Text(
                                              item,
                                              style: AppTextStyles.poppins(
                                                size: 12,
                                                weight: FontWeight.w500,
                                                color: const Color(0xFF436570),
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  const SizedBox(height: 10),
                                  Text(
                                    widget.ctaLabel,
                                    style: AppTextStyles.poppins(
                                      size: 10.5,
                                      weight: FontWeight.w600,
                                      color: widget.ctaColor,
                                      letterSpacing: 0.7,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 12),
                            Container(
                              width: widget.compact ? 44 : 54,
                              height: widget.compact ? 44 : 54,
                              decoration: BoxDecoration(
                                color: widget.circleButtonColor,
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.arrow_forward_rounded,
                                color: Colors.white,
                                size: 22,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RolePrivacyFootnote extends StatelessWidget {
  const _RolePrivacyFootnote();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const Divider(height: 1, color: Color(0xFFDFECEB)),
      const SizedBox(height: 14),
      Text(
        'Tus datos y documentos se muestran únicamente con los permisos de tu cuenta.',
        style: AppTextStyles.poppins(
          size: 12,
          color: const Color(0xFF68808A),
        ),
      ),
    ],
  );
}

class _EditorialGridPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final gridPaint = Paint()
      ..color = const Color(0x14C4F8F3)
      ..strokeWidth = 1;
    const step = 48.0;
    for (var x = step; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
    }
    for (var y = step; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }
    final accentPaint = Paint()
      ..color = const Color(0x382AC6CD)
      ..strokeWidth = 1.5;
    canvas.drawLine(
      Offset(size.width - 28, 32),
      Offset(size.width - 28, size.height - 32),
      accentPaint,
    );
  }

  @override
  bool shouldRepaint(_EditorialGridPainter oldDelegate) => false;
}
