import 'package:flutter/material.dart';

import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/motion.dart';
import '../../../../core/theme/app_adaptive_theme.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import 'v2_auth_shells.dart';
import 'v2_brand_assets.dart';

/// Destacado informativo utilizado en portadas y recorridos V2.
class V2FeatureHighlight {
  const V2FeatureHighlight({
    required this.icon,
    required this.title,
    required this.description,
  });

  final IconData icon;
  final String title;
  final String description;
}

/// Diapositiva web estructurada para onboarding de participante o empresa.
class V2OnboardingSlideItem {
  const V2OnboardingSlideItem({
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.highlightTitle,
    required this.highlightSubtitle,
    required this.icon,
    this.tags = const <String>[],
  });

  final String eyebrow;
  final String title;
  final String subtitle;
  final String highlightTitle;
  final String highlightSubtitle;
  final IconData icon;
  final List<String> tags;
}

/// Portada pública V2 (`PUB-01`) con sección institucional "Sobre nosotros".
class V2PublicLandingView extends StatefulWidget {
  const V2PublicLandingView({
    super.key,
    required this.onEnterRoleSelection,
    required this.onSelectParticipant,
    required this.onSelectCompany,
  });

  final VoidCallback onEnterRoleSelection;
  final VoidCallback onSelectParticipant;
  final VoidCallback onSelectCompany;

  @override
  State<V2PublicLandingView> createState() => _V2PublicLandingViewState();
}

class _V2PublicLandingViewState extends State<V2PublicLandingView> {
  final ScrollController _scrollController = ScrollController();
  final GlobalKey _aboutKey = GlobalKey();

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollTo(GlobalKey? key, bool reduced) {
    final duration = reduced ? Duration.zero : const Duration(milliseconds: 420);
    if (key?.currentContext != null) {
      Scrollable.ensureVisible(
        key!.currentContext!,
        duration: duration,
        curve: Curves.easeOutCubic,
        alignment: 0.08,
      );
      return;
    }
    if (!_scrollController.hasClients) return;
    if (reduced) {
      _scrollController.jumpTo(0);
    } else {
      _scrollController.animateTo(
        0,
        duration: duration,
        curve: Curves.easeOutCubic,
      );
    }
  }

  @override
  Widget build(BuildContext context) => V2BrandPreloader(
    child: LayoutBuilder(
      builder: (context, constraints) {
        final width = AppWidth.fromWidth(constraints.maxWidth);
        final reduced = AppMotion.reduced(context);
        final compact = width == AppWidth.compact;
        final twoCol = width.index >= AppWidth.expanded.index &&
            MediaQuery.textScalerOf(context).scale(16) <= 24;

        return Theme(
          data: AppAdaptiveTheme.data(width, reducedMotion: reduced),
          child: Scaffold(
            backgroundColor: AppAdaptiveTokens.v2Canvas,
            body: Column(
              children: [
                V2PublicTopbar(
                  activeTrack: V2PublicTrack.neutral,
                  onLogoTap: () => _scrollTo(null, reduced),
                  onParticipantTap: widget.onSelectParticipant,
                  onCompanyTap: widget.onSelectCompany,
                  onLoginTap: widget.onEnterRoleSelection,
                ),
                Expanded(
                  child: SingleChildScrollView(
                    controller: _scrollController,
                    child: Column(
                      children: [
                        _LandingHeroBand(
                          compact: compact,
                          twoCol: twoCol,
                          onEnterRoleSelection: widget.onEnterRoleSelection,
                          onSelectParticipant: widget.onSelectParticipant,
                          onSelectCompany: widget.onSelectCompany,
                          onScrollAbout: () => _scrollTo(_aboutKey, reduced),
                        ),
                        _LandingAboutBand(
                          key: _aboutKey,
                          compact: compact,
                          twoCol: twoCol,
                          onEnterRoleSelection: widget.onEnterRoleSelection,
                          onScrollTop: () => _scrollTo(null, reduced),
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

class _LandingHeroBand extends StatelessWidget {
  const _LandingHeroBand({
    required this.compact,
    required this.twoCol,
    required this.onEnterRoleSelection,
    required this.onSelectParticipant,
    required this.onSelectCompany,
    required this.onScrollAbout,
  });

  final bool compact;
  final bool twoCol;
  final VoidCallback onEnterRoleSelection;
  final VoidCallback onSelectParticipant;
  final VoidCallback onSelectCompany;
  final VoidCallback onScrollAbout;

  @override
  Widget build(BuildContext context) {
    final intro = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2Tint,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: const Color(0xFFB5E6E9)),
          ),
          child: Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 10,
            runSpacing: 6,
            children: [
              const V2UamWordmark(height: 18),
              Text(
                'BOLSA DE TRABAJO INSTITUCIONAL',
                style: AppTextStyles.poppins(
                  size: 11,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2ActionContrast,
                  letterSpacing: 0.7,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        Semantics(
          header: true,
          child: Text(
            'Conectando el talento jaguar con las mejores oportunidades.',
            style: AppTextStyles.poppins(
              size: compact ? 28 : 40,
              weight: FontWeight.w700,
              color: AppAdaptiveTokens.v2HeadingInk,
              height: 1.14,
            ),
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'Plataforma oficial de la Universidad Americana (UAM) que vincula a estudiantes y egresados con organizaciones verificadas mediante procesos transparentes.',
          style: AppTextStyles.poppins(
            size: 15.5,
            color: AppAdaptiveTokens.v2SecondaryText,
            height: 1.55,
          ),
        ),
        const SizedBox(height: 24),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            AppActionButton(
              label: 'Ingresar',
              icon: Icons.arrow_forward_rounded,
              onPressed: onEnterRoleSelection,
            ),
            AppActionButton(
              label: 'Sobre nosotros',
              secondary: true,
              icon: Icons.keyboard_arrow_down_rounded,
              onPressed: onScrollAbout,
            ),
          ],
        ),
      ],
    );

    final showcase = _LandingRoleCard(
      onSelectParticipant: onSelectParticipant,
      onSelectCompany: onSelectCompany,
    );

    return ColoredBox(
      color: Colors.white,
      child: Padding(
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 16 : 32,
          vertical: compact ? 28 : 48,
        ),
        child: AdaptiveContent(
          withGutter: false,
          maxWidth: 1180,
          child: twoCol
              ? Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(flex: 6, child: intro),
                    const SizedBox(width: 44),
                    Expanded(flex: 5, child: showcase),
                  ],
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [intro, const SizedBox(height: 28), showcase],
                ),
        ),
      ),
    );
  }
}

class _LandingRoleCard extends StatelessWidget {
  const _LandingRoleCard({
    required this.onSelectParticipant,
    required this.onSelectCompany,
  });

  final VoidCallback onSelectParticipant;
  final VoidCallback onSelectCompany;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(24),
    decoration: BoxDecoration(
      color: AppAdaptiveTokens.v2DeepDark,
      borderRadius: BorderRadius.circular(22),
      boxShadow: [
        BoxShadow(
          color: AppAdaptiveTokens.v2DeepDark.withValues(alpha: 0.16),
          blurRadius: 28,
          offset: const Offset(0, 14),
        ),
      ],
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
              ),
              child: const V2JaguarMark(size: 52),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'UAM CONNECT WEB',
                    style: AppTextStyles.poppins(
                      size: 11,
                      weight: FontWeight.w700,
                      color: const Color(0xFF8FE9EC),
                      letterSpacing: 0.8,
                    ),
                  ),
                  Text(
                    'Elige tu portal directo',
                    style: AppTextStyles.poppins(
                      size: 18,
                      weight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        _QuickTrackTile(
          icon: Icons.school_outlined,
          title: 'Talento UAM',
          subtitle: 'Estudiantes activos y egresados buscando crecer.',
          onTap: onSelectParticipant,
        ),
        const SizedBox(height: 12),
        _QuickTrackTile(
          icon: Icons.business_center_outlined,
          title: 'Portal de empresas',
          subtitle: 'Organizaciones aliadas que publican y evalúan talento.',
          onTap: onSelectCompany,
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            const Icon(
              Icons.lock_outline_rounded,
              size: 16,
              color: Color(0xFF8FE9EC),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Tu sesión web es privada e independiente en cada pestaña.',
                style: AppTextStyles.poppins(
                  size: 12,
                  color: const Color(0xFFD5EFF2),
                ),
              ),
            ),
          ],
        ),
      ],
    ),
  );
}

class _QuickTrackTile extends StatelessWidget {
  const _QuickTrackTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    borderRadius: BorderRadius.circular(14),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 68),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: AppAdaptiveTokens.v2Tint,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, color: AppAdaptiveTokens.v2ActionContrast),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: AppTextStyles.poppins(
                        size: 14.5,
                        weight: FontWeight.w700,
                        color: AppAdaptiveTokens.v2HeadingInk,
                      ),
                    ),
                    Text(
                      subtitle,
                      style: AppTextStyles.poppins(
                        size: 12.5,
                        color: AppAdaptiveTokens.v2SecondaryText,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: AppAdaptiveTokens.v2ActionContrast,
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _LandingAboutBand extends StatelessWidget {
  const _LandingAboutBand({
    super.key,
    required this.compact,
    required this.twoCol,
    required this.onEnterRoleSelection,
    required this.onScrollTop,
  });

  final bool compact;
  final bool twoCol;
  final VoidCallback onEnterRoleSelection;
  final VoidCallback onScrollTop;

  static const _pillars = <V2FeatureHighlight>[
    V2FeatureHighlight(
      icon: Icons.verified_user_outlined,
      title: 'Vinculación institucional',
      description:
          'Cada empresa atraviesa revisión institucional para resguardar la calidad de las vacantes.',
    ),
    V2FeatureHighlight(
      icon: Icons.work_outline_rounded,
      title: 'Acceso oportuno a vacantes',
      description:
          'Conecta perfil académico, habilidades clave y seguimiento claro de cada postulación.',
    ),
    V2FeatureHighlight(
      icon: Icons.handshake_outlined,
      title: 'Colaboración UAM–Empresa',
      description:
          'Fortalece el ecosistema laboral entre la universidad y el sector productivo.',
    ),
  ];

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(
      horizontal: compact ? 16 : 32,
      vertical: compact ? 28 : 44,
    ),
    child: AdaptiveContent(
      withGutter: false,
      maxWidth: 1180,
      child: Container(
        padding: EdgeInsets.all(compact ? 22 : 36),
        decoration: BoxDecoration(
          color: AppAdaptiveTokens.v2Tint,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: const Color(0xFFCDE9EC)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 16,
              runSpacing: 12,
              children: [
                const V2OfficialLogo(width: 144, height: 68),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'SOBRE NOSOTROS',
                      style: AppTextStyles.poppins(
                        size: 11.5,
                        weight: FontWeight.w700,
                        color: AppAdaptiveTokens.v2ActionContrast,
                        letterSpacing: 0.8,
                      ),
                    ),
                    Text(
                      'Bolsa de Trabajo UAM',
                      style: AppTextStyles.poppins(
                        size: compact ? 22 : 26,
                        weight: FontWeight.w700,
                        color: AppAdaptiveTokens.v2HeadingInk,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              'En respuesta a la necesidad de una plataforma centralizada para la gestión de oportunidades laborales, la Universidad Americana (UAM) ha desarrollado la Bolsa de Trabajo UAM. Este sistema facilita la conexión entre empresas, estudiantes y egresados, mejorando el acceso a vacantes, incrementando la empleabilidad de la comunidad universitaria y fortaleciendo un ecosistema laboral más inclusivo y eficiente.',
              style: AppTextStyles.poppins(
                size: 14.5,
                color: AppAdaptiveTokens.v2Ink,
                height: 1.6,
              ),
            ),
            const SizedBox(height: 24),
            if (twoCol)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var i = 0; i < _pillars.length; i++) ...[
                    Expanded(child: _PillarCard(item: _pillars[i])),
                    if (i < _pillars.length - 1) const SizedBox(width: 14),
                  ],
                ],
              )
            else
              Column(
                children: [
                  for (var i = 0; i < _pillars.length; i++) ...[
                    _PillarCard(item: _pillars[i]),
                    if (i < _pillars.length - 1) const SizedBox(height: 12),
                  ],
                ],
              ),
            const SizedBox(height: 22),
            Wrap(
              spacing: 12,
              runSpacing: 10,
              children: [
                AppActionButton(
                  label: 'Comenzar ahora',
                  icon: Icons.login_rounded,
                  onPressed: onEnterRoleSelection,
                ),
                AppActionButton(
                  label: 'Volver a inicio',
                  secondary: true,
                  icon: Icons.keyboard_arrow_up_rounded,
                  onPressed: onScrollTop,
                ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

class _PillarCard extends StatelessWidget {
  const _PillarCard({required this.item});

  final V2FeatureHighlight item;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0xFFD2ECEF)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(item.icon, size: 22, color: AppAdaptiveTokens.v2ActionContrast),
        const SizedBox(height: 10),
        Text(
          item.title,
          style: AppTextStyles.poppins(
            size: 14,
            weight: FontWeight.w700,
            color: AppAdaptiveTokens.v2HeadingInk,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          item.description,
          style: AppTextStyles.poppins(
            size: 13,
            color: AppAdaptiveTokens.v2SecondaryText,
            height: 1.45,
          ),
        ),
      ],
    ),
  );
}

/// Portada de bienvenida de track (`AUTH-07` Estudiante / `AUTH-10` Empresa).
class V2WelcomePortalView extends StatelessWidget {
  const V2WelcomePortalView({
    super.key,
    required this.track,
    required this.isCompanyBrand,
    required this.railBadge,
    required this.railTitle,
    required this.railDescription,
    required this.railBullets,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.highlights,
    required this.primaryLabel,
    required this.onPrimaryTap,
    required this.secondaryLabel,
    required this.onSecondaryTap,
    required this.onBack,
    this.onLogoTap,
    this.onParticipantTap,
    this.onCompanyTap,
    this.onLoginTap,
  });

  final V2PublicTrack track;
  final bool isCompanyBrand;
  final String railBadge;
  final String railTitle;
  final String railDescription;
  final List<String> railBullets;
  final String eyebrow;
  final String title;
  final String subtitle;
  final List<V2FeatureHighlight> highlights;
  final String primaryLabel;
  final VoidCallback onPrimaryTap;
  final String secondaryLabel;
  final VoidCallback onSecondaryTap;
  final VoidCallback onBack;
  final VoidCallback? onLogoTap;
  final VoidCallback? onParticipantTap;
  final VoidCallback? onCompanyTap;
  final VoidCallback? onLoginTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.mintTint,
    activeTrack: track,
    isCompanyBrand: isCompanyBrand,
    railBadge: railBadge,
    railTitle: railTitle,
    railDescription: railDescription,
    bullets: railBullets,
    eyebrow: eyebrow,
    title: title,
    subtitle: subtitle,
    useAutofillGroup: false,
    onLogoTap: onLogoTap,
    onParticipantTap: onParticipantTap,
    onCompanyTap: onCompanyTap,
    onLoginTap: onLoginTap,
    compactActionLabel: 'Cambiar perfil',
    onCompactActionTap: onBack,
    body: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < highlights.length; i++) ...[
          _HighlightRow(item: highlights[i]),
          if (i < highlights.length - 1) const SizedBox(height: 12),
        ],
        const SizedBox(height: 24),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            AppActionButton(
              label: primaryLabel,
              icon: Icons.arrow_forward_rounded,
              onPressed: onPrimaryTap,
            ),
            AppActionButton(
              label: secondaryLabel,
              secondary: true,
              icon: Icons.login_rounded,
              onPressed: onSecondaryTap,
            ),
          ],
        ),
        const SizedBox(height: 14),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: onBack,
            icon: const Icon(Icons.arrow_back_rounded, size: 18),
            label: const Text('Volver a selección de perfil'),
          ),
        ),
      ],
    ),
  );
}

class _HighlightRow extends StatelessWidget {
  const _HighlightRow({required this.item});

  final V2FeatureHighlight item;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: AppAdaptiveTokens.v2Canvas,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: AppAdaptiveTokens.v2Line),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2Tint,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(item.icon, size: 20, color: AppAdaptiveTokens.v2ActionContrast),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.title,
                style: AppTextStyles.poppins(
                  size: 14,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2HeadingInk,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                item.description,
                style: AppTextStyles.poppins(
                  size: 13,
                  color: AppAdaptiveTokens.v2SecondaryText,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

/// Recorrido guiado V2 reutilizable para onboarding estudiante (`AUTH-07`) y empresa (`AUTH-10`).
class V2OnboardingStepView extends StatelessWidget {
  const V2OnboardingStepView({
    super.key,
    required this.track,
    required this.isCompanyBrand,
    required this.railBadge,
    required this.railTitle,
    required this.railDescription,
    required this.slides,
    required this.currentIndex,
    required this.onSelectSlide,
    required this.onNext,
    required this.onPrevious,
    required this.onSkip,
    required this.finishLabel,
    this.continueLabel = 'Continuar',
    this.skipLabel = 'Saltar',
    this.onLogoTap,
  });

  final V2PublicTrack track;
  final bool isCompanyBrand;
  final String railBadge;
  final String railTitle;
  final String railDescription;
  final List<V2OnboardingSlideItem> slides;
  final int currentIndex;
  final ValueChanged<int> onSelectSlide;
  final VoidCallback onNext;
  final VoidCallback? onPrevious;
  final VoidCallback onSkip;
  final String continueLabel;
  final String finishLabel;
  final String skipLabel;
  final VoidCallback? onLogoTap;

  @override
  Widget build(BuildContext context) {
    final safeIndex = currentIndex.clamp(0, slides.length - 1);
    final current = slides[safeIndex];
    final isLast = safeIndex == slides.length - 1;
    final steps = [
      for (var i = 0; i < slides.length; i++)
        V2AuthStepItem(
          title: slides[i].highlightTitle,
          status: i < safeIndex
              ? V2StepStatus.done
              : i == safeIndex
              ? V2StepStatus.active
              : V2StepStatus.upcoming,
        ),
    ];

    return V2SplitAuthShell(
      tone: V2SplitTone.mintTint,
      activeTrack: track,
      isCompanyBrand: isCompanyBrand,
      railBadge: railBadge,
      railTitle: railTitle,
      railDescription: railDescription,
      steps: steps,
      eyebrow: '${current.eyebrow} · ${safeIndex + 1}/${slides.length}',
      title: current.title,
      subtitle: current.subtitle.isEmpty
          ? 'Paso ${safeIndex + 1} del recorrido inicial.'
          : current.subtitle,
      useAutofillGroup: false,
      onLogoTap: onLogoTap,
      compactActionLabel: skipLabel,
      onCompactActionTap: onSkip,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (var i = 0; i < slides.length; i++)
                OutlinedButton(
                  onPressed: () => onSelectSlide(i),
                  style: OutlinedButton.styleFrom(
                    backgroundColor: i == safeIndex
                        ? AppAdaptiveTokens.v2DeepDark
                        : Colors.white,
                    foregroundColor: i == safeIndex
                        ? Colors.white
                        : AppAdaptiveTokens.v2Ink,
                    side: BorderSide(
                      color: i == safeIndex
                          ? AppAdaptiveTokens.v2DeepDark
                          : AppAdaptiveTokens.v2Line,
                    ),
                    minimumSize: const Size(0, 40),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                  ),
                  child: Text('${i + 1}. ${slides[i].highlightTitle}'),
                ),
            ],
          ),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.v2Tint,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFCDE9EC)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        current.icon,
                        color: AppAdaptiveTokens.v2ActionContrast,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Text(
                        current.highlightTitle,
                        style: AppTextStyles.poppins(
                          size: 16,
                          weight: FontWeight.w700,
                          color: AppAdaptiveTokens.v2HeadingInk,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  current.highlightSubtitle,
                  style: AppTextStyles.poppins(
                    size: 13.5,
                    color: AppAdaptiveTokens.v2Ink,
                    height: 1.45,
                  ),
                ),
                if (current.tags.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final tag in current.tags)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: const Color(0xFFBFE4E8)),
                          ),
                          child: Text(
                            tag,
                            style: AppTextStyles.poppins(
                              size: 12,
                              weight: FontWeight.w600,
                              color: AppAdaptiveTokens.v2ActionContrast,
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 24),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  if (onPrevious != null && safeIndex > 0)
                    AppActionButton(
                      label: 'Anterior',
                      secondary: true,
                      icon: Icons.arrow_back_rounded,
                      onPressed: onPrevious,
                    ),
                  AppActionButton(
                    label: isLast ? finishLabel : continueLabel,
                    icon: Icons.arrow_forward_rounded,
                    onPressed: onNext,
                  ),
                ],
              ),
              TextButton(
                onPressed: onSkip,
                child: Text(skipLabel),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Vista web V2 para selección de skills y modalidad (`AUTH-07` `/student-skills`).
class V2StudentSkillsView extends StatelessWidget {
  const V2StudentSkillsView({
    super.key,
    required this.major,
    required this.groups,
    required this.selectedGroup,
    required this.onSelectGroup,
    required this.visibleSkills,
    required this.selectedSkills,
    required this.onToggleSkill,
    required this.modalities,
    required this.selectedModalities,
    required this.onToggleModality,
    required this.searchController,
    required this.onSearchChanged,
    required this.onAddCustomSkill,
    required this.onSave,
    required this.onBack,
    this.saving = false,
    this.errorMessage,
  });

  final String major;
  final List<String> groups;
  final String selectedGroup;
  final ValueChanged<String> onSelectGroup;
  final List<String> visibleSkills;
  final List<String> selectedSkills;
  final ValueChanged<String> onToggleSkill;
  final List<String> modalities;
  final List<String> selectedModalities;
  final ValueChanged<String> onToggleModality;
  final TextEditingController searchController;
  final ValueChanged<String> onSearchChanged;
  final VoidCallback onAddCustomSkill;
  final VoidCallback onSave;
  final VoidCallback onBack;
  final bool saving;
  final String? errorMessage;

  @override
  Widget build(BuildContext context) {
    final canContinue = selectedSkills.length >= 3;
    final remaining = (3 - selectedSkills.length).clamp(0, 3);
    final hasError = errorMessage != null && errorMessage!.trim().isNotEmpty;

    return V2SplitAuthShell(
      tone: V2SplitTone.mintTint,
      activeTrack: V2PublicTrack.participant,
      railBadge: 'PERSONALIZA TU PERFIL',
      railTitle: 'Elige tus habilidades clave',
      railDescription:
          'Carrera detectada: $major. Selecciona al menos 3 competencias y tus modalidades preferidas.',
      bullets: const [
        'Mínimo 3 skills clave para iniciar.',
        'Puedes combinar áreas y agregar habilidades propias.',
        'La modalidad orienta tus recomendaciones iniciales.',
      ],
      railNote:
          'Seleccionadas actualmente: ${selectedSkills.length} skills · ${selectedModalities.length} modalidades.',
      eyebrow: 'AUTENTICACIÓN / CONFIGURACIÓN INICIAL',
      title: 'Personaliza tus skills',
      subtitle:
          'Te recomendaremos vacantes con mejor afinidad según tu perfil académico, intereses y modalidad ideal.',
      useAutofillGroup: false,
      compactActionLabel: '${selectedSkills.length} skills',
      onCompactActionTap: null,
      banner: hasError
          ? V2InlineBanner(
              kind: V2BannerKind.error,
              message: errorMessage!,
            )
          : !canContinue
          ? V2InlineBanner(
              kind: V2BannerKind.info,
              message:
                  'Elige $remaining skill${remaining == 1 ? '' : 's'} más para habilitar tu panel personalizado.',
            )
          : const V2InlineBanner(
              kind: V2BannerKind.success,
              message:
                  'Listo para guardar. Puedes ajustar tus habilidades después desde Mi Perfil.',
            ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final group in groups)
                ChoiceChip(
                  label: Text(group),
                  selected: group == selectedGroup,
                  onSelected: (_) => onSelectGroup(group),
                ),
              OutlinedButton.icon(
                onPressed: onAddCustomSkill,
                icon: const Icon(Icons.add_rounded, size: 18),
                label: const Text('Agregar skill'),
              ),
            ],
          ),
          const SizedBox(height: 16),
          TextField(
            controller: searchController,
            onChanged: onSearchChanged,
            decoration: InputDecoration(
              labelText: 'Buscar habilidad en $selectedGroup',
              hintText: 'Ej. SQL, React, Liderazgo',
              prefixIcon: const Icon(Icons.search_rounded),
            ),
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final skill in visibleSkills)
                FilterChip(
                  label: Text(skill),
                  selected: selectedSkills.contains(skill),
                  onSelected: (_) => onToggleSkill(skill),
                ),
            ],
          ),
          if (selectedSkills.isNotEmpty) ...[
            const SizedBox(height: 18),
            Text(
              'Seleccionadas (${selectedSkills.length})',
              style: AppTextStyles.poppins(
                size: 13.5,
                weight: FontWeight.w700,
                color: AppAdaptiveTokens.v2HeadingInk,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final skill in selectedSkills)
                  InputChip(
                    label: Text(skill),
                    onDeleted: () => onToggleSkill(skill),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 22),
          Text(
            'Modalidad ideal',
            style: AppTextStyles.poppins(
              size: 14,
              weight: FontWeight.w700,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final modality in modalities)
                FilterChip(
                  label: Text(modality),
                  selected: selectedModalities.contains(modality),
                  onSelected: (_) => onToggleModality(modality),
                ),
            ],
          ),
          const SizedBox(height: 26),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              AppActionButton(
                label: 'Guardar y entrar al portal',
                loading: saving,
                icon: Icons.check_rounded,
                onPressed: canContinue && !saving ? onSave : null,
              ),
              AppActionButton(
                label: 'Volver',
                secondary: true,
                onPressed: saving ? null : onBack,
              ),
            ],
          ),
        ],
      ),
    );
  }
}
