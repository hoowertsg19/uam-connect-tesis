import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_profile_completion.dart';
import 'package:flutter/material.dart';

/// Vista principal V2 del participante (`PAR-01 · Dashboard participante`).
/// Usa únicamente datos reales provistos por Riverpod y responde de 320px a 1440px.
class V2ParticipantDashboardView extends StatelessWidget {
  const V2ParticipantDashboardView({
    super.key,
    required this.firstName,
    required this.savedCount,
    required this.activeApplications,
    required this.recommendedCount,
    required this.jobs,
    required this.activeApplicationItems,
    required this.profile,
    required this.isLoading,
    required this.onRefresh,
    required this.onExploreVacancies,
    required this.onOpenRecommended,
    required this.onOpenSaved,
    required this.onOpenApplications,
    required this.onOpenProfile,
    required this.onOpenJobDetail,
    required this.onOpenApplicationDetail,
    this.onToggleSaved,
    this.errorMessage,
    this.onRetry,
  });

  final String firstName;
  final int savedCount;
  final int activeApplications;
  final int recommendedCount;
  final List<StudentRecommendedJob> jobs;
  final List<StudentApplication> activeApplicationItems;
  final StudentProfileData? profile;
  final bool isLoading;
  final Future<void> Function() onRefresh;
  final VoidCallback onExploreVacancies;
  final VoidCallback onOpenRecommended;
  final VoidCallback onOpenSaved;
  final VoidCallback onOpenApplications;
  final VoidCallback onOpenProfile;
  final ValueChanged<StudentRecommendedJob> onOpenJobDetail;
  final ValueChanged<StudentApplication> onOpenApplicationDetail;
  final ValueChanged<StudentRecommendedJob>? onToggleSaved;
  final String? errorMessage;
  final VoidCallback? onRetry;

  int get _completionPercent =>
      profile == null ? 0 : profileCompletionPercent(profile!);

  int get _inReviewCount =>
      activeApplicationItems.where((app) => app.status == 'REVIEWING').length;

  @override
  Widget build(BuildContext context) {
    final cleanFirst = firstName.trim();
    final hasPersonalName =
        cleanFirst.isNotEmpty && cleanFirst != 'Estudiante';
    final greetingText = hasPersonalName ? 'Hola, $cleanFirst.' : 'Hola.';

    return RefreshIndicator(
      onRefresh: onRefresh,
      color: AppAdaptiveTokens.v2Brand,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = constraints.maxWidth;
          final appWidth = AppWidth.fromWidth(width);
          final isCompact = appWidth == AppWidth.compact;
          final gutter = appWidth.gutter;

          return SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: EdgeInsets.fromLTRB(
              gutter,
              isCompact ? 16 : 24,
              gutter,
              28,
            ),
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(
                  maxWidth: AppAdaptiveTokens.content,
                ),
                child: isCompact
                    ? _MobileDashboardBody(
                        greetingTitle: hasPersonalName
                            ? 'Hola, $cleanFirst'
                            : 'Hola',
                        completionPercent: _completionPercent,
                        activeApplications: activeApplications,
                        inReviewCount: _inReviewCount,
                        savedCount: savedCount,
                        recommendedCount: recommendedCount,
                        jobs: jobs,
                        activeApplicationItems: activeApplicationItems,
                        isLoading: isLoading,
                        errorMessage: errorMessage,
                        onRetry: onRetry,
                        onExploreVacancies: onExploreVacancies,
                        onOpenRecommended: onOpenRecommended,
                        onOpenSaved: onOpenSaved,
                        onOpenApplications: onOpenApplications,
                        onOpenProfile: onOpenProfile,
                        onOpenJobDetail: onOpenJobDetail,
                        onOpenApplicationDetail: onOpenApplicationDetail,
                        onToggleSaved: onToggleSaved,
                      )
                    : _DesktopDashboardBody(
                        greetingTitle: greetingText,
                        completionPercent: _completionPercent,
                        activeApplications: activeApplications,
                        inReviewCount: _inReviewCount,
                        savedCount: savedCount,
                        recommendedCount: recommendedCount,
                        jobs: jobs,
                        activeApplicationItems: activeApplicationItems,
                        isLoading: isLoading,
                        errorMessage: errorMessage,
                        onRetry: onRetry,
                        onExploreVacancies: onExploreVacancies,
                        onOpenRecommended: onOpenRecommended,
                        onOpenSaved: onOpenSaved,
                        onOpenApplications: onOpenApplications,
                        onOpenProfile: onOpenProfile,
                        onOpenJobDetail: onOpenJobDetail,
                        onOpenApplicationDetail: onOpenApplicationDetail,
                      ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _DesktopDashboardBody extends StatelessWidget {
  const _DesktopDashboardBody({
    required this.greetingTitle,
    required this.completionPercent,
    required this.activeApplications,
    required this.inReviewCount,
    required this.savedCount,
    required this.recommendedCount,
    required this.jobs,
    required this.activeApplicationItems,
    required this.isLoading,
    required this.onExploreVacancies,
    required this.onOpenRecommended,
    required this.onOpenSaved,
    required this.onOpenApplications,
    required this.onOpenProfile,
    required this.onOpenJobDetail,
    required this.onOpenApplicationDetail,
    this.errorMessage,
    this.onRetry,
  });

  final String greetingTitle;
  final int completionPercent;
  final int activeApplications;
  final int inReviewCount;
  final int savedCount;
  final int recommendedCount;
  final List<StudentRecommendedJob> jobs;
  final List<StudentApplication> activeApplicationItems;
  final bool isLoading;
  final String? errorMessage;
  final VoidCallback? onRetry;
  final VoidCallback onExploreVacancies;
  final VoidCallback onOpenRecommended;
  final VoidCallback onOpenSaved;
  final VoidCallback onOpenApplications;
  final VoidCallback onOpenProfile;
  final ValueChanged<StudentRecommendedJob> onOpenJobDetail;
  final ValueChanged<StudentApplication> onOpenApplicationDetail;

  @override
  Widget build(BuildContext context) {
    final appSubLink = inReviewCount > 0
        ? '$inReviewCount en revisión · ver historial'
        : activeApplications > 0
        ? 'Ver seguimiento · ver historial'
        : 'Explorar oportunidades →';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _V2EditorialHeroCard(
          greetingTitle: greetingTitle,
          onExploreVacancies: onExploreVacancies,
        ),
        const SizedBox(height: 22),
        LayoutBuilder(
          builder: (context, kpiConstraints) {
            final useGrid = kpiConstraints.maxWidth < 740;
            final cards = [
              _V2KpiCard(
                accentColor: AppAdaptiveTokens.v2Brand,
                label: 'Postulaciones',
                value: activeApplications.toString().padLeft(2, '0'),
                subLabel: appSubLink,
                highlightSubLabel: inReviewCount > 0,
                onTap: onOpenApplications,
              ),
              _V2KpiCard(
                accentColor: const Color(0xFFA7D7D8),
                label: 'Vacantes guardadas',
                value: savedCount.toString().padLeft(2, '0'),
                subLabel: 'Retoma tus favoritos',
                onTap: onOpenSaved,
              ),
              _V2KpiCard(
                accentColor: const Color(0xFFA7D7D8),
                label: 'Recomendadas',
                value: recommendedCount.toString().padLeft(2, '0'),
                subLabel: 'Según tus preferencias',
                onTap: onOpenRecommended,
              ),
            ];

            if (useGrid) {
              return Wrap(
                spacing: 16,
                runSpacing: 16,
                children: [
                  for (final card in cards)
                    SizedBox(
                      width: (kpiConstraints.maxWidth - 16) / 2,
                      child: card,
                    ),
                ],
              );
            }

            return IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: cards[0]),
                  const SizedBox(width: 18),
                  Expanded(child: cards[1]),
                  const SizedBox(width: 18),
                  Expanded(child: cards[2]),
                ],
              ),
            );
          },
        ),
        const SizedBox(height: 26),
        LayoutBuilder(
          builder: (context, bodyConstraints) {
            final sideBySide = bodyConstraints.maxWidth >= 920;
            final leftColumn = _RecommendationsPanel(
              jobs: jobs,
              isLoading: isLoading,
              errorMessage: errorMessage,
              onRetry: onRetry,
              onExploreVacancies: onExploreVacancies,
              onOpenRecommended: onOpenRecommended,
              onOpenProfile: onOpenProfile,
              onOpenJobDetail: onOpenJobDetail,
            );
            final rightColumn = _ProfileAndActivityCard(
              completionPercent: completionPercent,
              activeApplicationItems: activeApplicationItems,
              onOpenProfile: onOpenProfile,
              onOpenApplications: onOpenApplications,
              onOpenApplicationDetail: onOpenApplicationDetail,
              onExploreVacancies: onExploreVacancies,
            );

            if (!sideBySide) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  leftColumn,
                  const SizedBox(height: 20),
                  rightColumn,
                ],
              );
            }

            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(flex: 2, child: leftColumn),
                const SizedBox(width: 24),
                SizedBox(
                  width: (bodyConstraints.maxWidth * 0.32).clamp(310.0, 370.0),
                  child: rightColumn,
                ),
              ],
            );
          },
        ),
        const SizedBox(height: 20),
        const V2ParticipantPrivacyFooter(),
      ],
    );
  }
}

class _V2EditorialHeroCard extends StatelessWidget {
  const _V2EditorialHeroCard({
    required this.greetingTitle,
    required this.onExploreVacancies,
  });

  final String greetingTitle;
  final VoidCallback onExploreVacancies;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final showSeal = constraints.maxWidth >= 720;
        final compactPadding = constraints.maxWidth < 680;
        final double textScale = MediaQuery.textScalerOf(context).scale(1);
        final displayFontSize = textScale > 1.35 ? 32.0 : 42.0;

        return Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2DeepDark,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Stack(
            children: [
              Positioned.fill(
                child: ExcludeSemantics(
                  child: CustomPaint(painter: _HeroBackdropPainter()),
                ),
              ),
              Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: compactPadding ? 22 : 36,
                  vertical: compactPadding ? 24 : 28,
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            'TU ESPACIO  /  TU SIGUIENTE PASO',
                            style: AppTextStyles.poppins(
                              size: 11,
                              weight: FontWeight.w600,
                              color: const Color(0xFF86E7E9),
                              letterSpacing: 0.7,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            greetingTitle,
                            style: AppTextStyles.poppins(
                              size: displayFontSize,
                              weight: FontWeight.w700,
                              color: AppColors.surface,
                              height: 1.12,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'Lo que sabes hacer puede llevarte más lejos.\nDescubre oportunidades que conectan con tu perfil.',
                            style: AppTextStyles.poppins(
                              size: 15,
                              color: const Color(0xFFC3E9E7),
                              height: 1.55,
                            ),
                          ),
                          const SizedBox(height: 20),
                          FilledButton(
                            onPressed: onExploreVacancies,
                            style: FilledButton.styleFrom(
                              backgroundColor: AppAdaptiveTokens.v2Brand,
                              foregroundColor: AppColors.surface,
                              minimumSize: const Size(0, 44),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 20,
                                vertical: 11,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(11),
                              ),
                            ),
                            child: Text(
                              'Explorar vacantes  →',
                              style: AppTextStyles.poppins(
                                size: 13,
                                weight: FontWeight.w600,
                                color: AppColors.surface,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (showSeal) ...[
                      const SizedBox(width: 24),
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Container(
                            width: 176,
                            height: 176,
                            padding: const EdgeInsets.all(18),
                            decoration: BoxDecoration(
                              color: const Color(0xFFE9FBF9),
                              borderRadius: BorderRadius.circular(24),
                            ),
                            child: Image.asset(
                              'assets/logos/logo.png',
                              fit: BoxFit.contain,
                              excludeFromSemantics: true,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              if (showSeal)
                Positioned(
                  right: 222,
                  bottom: 24,
                  child: ExcludeSemantics(
                    child: Text(
                      'UAM',
                      style: AppTextStyles.poppins(
                        size: 13,
                        weight: FontWeight.w700,
                        color: const Color(0xFF83DDE2),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

class _HeroBackdropPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final linePaint = Paint()
      ..color = const Color(0xFFC7F5F6).withValues(alpha: 0.08)
      ..strokeWidth = 1;
    const step = 117.0;
    for (var x = 18.0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), linePaint);
    }

    final haloPaint = Paint()
      ..color = const Color(0xFF0E6472).withValues(alpha: 0.35)
      ..style = PaintingStyle.fill;
    canvas.drawCircle(
      Offset(size.width * 0.88, size.height * 0.25),
      size.height * 0.9,
      haloPaint,
    );
    final innerHalo = Paint()
      ..color = const Color(0xFF147786).withValues(alpha: 0.25)
      ..style = PaintingStyle.fill;
    canvas.drawCircle(
      Offset(size.width * 0.92, size.height * 0.45),
      size.height * 0.62,
      innerHalo,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _V2KpiCard extends StatelessWidget {
  const _V2KpiCard({
    required this.accentColor,
    required this.label,
    required this.value,
    required this.subLabel,
    required this.onTap,
    this.highlightSubLabel = false,
  });

  final Color accentColor;
  final String label;
  final String value;
  final String subLabel;
  final VoidCallback onTap;
  final bool highlightSubLabel;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        hoverColor: AppAdaptiveTokens.hoverSurface,
        child: Container(
          padding: const EdgeInsets.fromLTRB(21, 20, 21, 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFDEE9EA)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 38,
                height: 4,
                decoration: BoxDecoration(
                  color: accentColor,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: 10),
              Text(
                label,
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w500,
                  color: const Color(0xFF627D86),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                value,
                style: AppTextStyles.poppins(
                  size: 34,
                  weight: FontWeight.w700,
                  color: const Color(0xFF153741),
                  height: 1.1,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                subLabel,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 11.5,
                  weight: FontWeight.w500,
                  color: highlightSubLabel
                      ? AppAdaptiveTokens.v2Action
                      : const Color(0xFF627D86),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RecommendationsPanel extends StatelessWidget {
  const _RecommendationsPanel({
    required this.jobs,
    required this.isLoading,
    required this.onExploreVacancies,
    required this.onOpenRecommended,
    required this.onOpenProfile,
    required this.onOpenJobDetail,
    this.errorMessage,
    this.onRetry,
  });

  final List<StudentRecommendedJob> jobs;
  final bool isLoading;
  final String? errorMessage;
  final VoidCallback? onRetry;
  final VoidCallback onExploreVacancies;
  final VoidCallback onOpenRecommended;
  final VoidCallback onOpenProfile;
  final ValueChanged<StudentRecommendedJob> onOpenJobDetail;

  @override
  Widget build(BuildContext context) {
    final visibleJobs = jobs.take(3).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 12,
          runSpacing: 6,
          children: [
            Text(
              'Oportunidades para ti',
              style: AppTextStyles.poppins(
                size: 24,
                weight: FontWeight.w700,
                color: const Color(0xFF153741),
                height: 1.25,
              ),
            ),
            TextButton(
              onPressed: onOpenRecommended,
              style: TextButton.styleFrom(
                foregroundColor: AppAdaptiveTokens.v2Action,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
              ),
              child: Text(
                'Ver todas  →',
                style: AppTextStyles.poppins(
                  size: 12.5,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFDEE9EA)),
          ),
          child: isLoading && visibleJobs.isEmpty
              ? const _RecommendationsSkeleton()
              : errorMessage != null && visibleJobs.isEmpty
              ? _DashboardEmptyOrErrorCard(
                  icon: Icons.cloud_off_rounded,
                  title: 'No pudimos cargar tus recomendaciones',
                  description:
                      'Verifica tu conexión e inténtalo nuevamente para ver oportunidades actualizadas.',
                  primaryLabel: 'Reintentar',
                  onPrimary: onRetry ?? onExploreVacancies,
                )
              : visibleJobs.isEmpty
              ? _DashboardEmptyOrErrorCard(
                  icon: Icons.work_outline_rounded,
                  title: 'Aún no hay recomendaciones personalizadas',
                  description:
                      'Explora todo el catálogo o actualiza tus preferencias de carrera y modalidad.',
                  primaryLabel: 'Explorar catálogo  →',
                  onPrimary: onExploreVacancies,
                  secondaryLabel: 'Completar perfil',
                  onSecondary: onOpenProfile,
                )
              : Column(
                  children: [
                    for (var i = 0; i < visibleJobs.length; i++) ...[
                      if (i > 0)
                        const Divider(
                          height: 1,
                          indent: 21,
                          endIndent: 21,
                          color: Color(0xFFDEE9EA),
                        ),
                      _DesktopOpportunityRow(
                        job: visibleJobs[i],
                        onTap: () => onOpenJobDetail(visibleJobs[i]),
                      ),
                    ],
                  ],
                ),
        ),
      ],
    );
  }
}

class _DesktopOpportunityRow extends StatelessWidget {
  const _DesktopOpportunityRow({
    required this.job,
    required this.onTap,
  });

  final StudentRecommendedJob job;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final subtitleParts = <String>[
      job.companyName,
      if (job.location.trim().isNotEmpty) job.location.trim(),
    ].join(' · ');
    final metaParts = <String>[
      if (job.modality.trim().isNotEmpty) job.modality.trim(),
      job.opportunityTypeLabel,
    ].join(' · ');

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      hoverColor: AppAdaptiveTokens.v2SurfaceSoft,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final narrowRow = constraints.maxWidth < 460;
            final actionButton = FilledButton.tonal(
              onPressed: onTap,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFFE3F4F2),
                foregroundColor: AppAdaptiveTokens.v2Action,
                minimumSize: const Size(0, 40),
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 8,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(9),
                ),
              ),
              child: Text(
                'Ver vacante  →',
                style: AppTextStyles.poppins(
                  size: 11.5,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            );

            final info = Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: BoxDecoration(
                    color: const Color(0xFFE3F5F3),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  alignment: Alignment.center,
                  clipBehavior: Clip.antiAlias,
                  child: job.companyLogoUrl.isNotEmpty
                      ? Image.network(
                          job.companyLogoUrl,
                          width: 46,
                          height: 46,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const Icon(
                            Icons.business_outlined,
                            color: AppAdaptiveTokens.v2Action,
                            size: 22,
                          ),
                        )
                      : const Icon(
                          Icons.business_outlined,
                          color: AppAdaptiveTokens.v2Action,
                          size: 22,
                        ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        job.title,
                        style: AppTextStyles.poppins(
                          size: 14,
                          weight: FontWeight.w600,
                          color: const Color(0xFF153741),
                          height: 1.35,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        subtitleParts,
                        style: AppTextStyles.poppins(
                          size: 12,
                          color: const Color(0xFF627D86),
                          height: 1.35,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        metaParts,
                        style: AppTextStyles.poppins(
                          size: 11,
                          weight: FontWeight.w500,
                          color: const Color(0xFF49747B),
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            );

            if (narrowRow) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  info,
                  const SizedBox(height: 12),
                  actionButton,
                ],
              );
            }

            return Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Expanded(child: info),
                const SizedBox(width: 16),
                actionButton,
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ProfileAndActivityCard extends StatelessWidget {
  const _ProfileAndActivityCard({
    required this.completionPercent,
    required this.activeApplicationItems,
    required this.onOpenProfile,
    required this.onOpenApplications,
    required this.onOpenApplicationDetail,
    required this.onExploreVacancies,
  });

  final int completionPercent;
  final List<StudentApplication> activeApplicationItems;
  final VoidCallback onOpenProfile;
  final VoidCallback onOpenApplications;
  final ValueChanged<StudentApplication> onOpenApplicationDetail;
  final VoidCallback onExploreVacancies;

  @override
  Widget build(BuildContext context) {
    final recent = activeApplicationItems.take(3).toList();
    final progressValue = (completionPercent / 100).clamp(0.0, 1.0);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFDEE9EA)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(21, 18, 21, 20),
            color: AppAdaptiveTokens.v2Tint,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Tu perfil profesional',
                  style: AppTextStyles.poppins(
                    size: 14,
                    weight: FontWeight.w600,
                    color: const Color(0xFF153741),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Text(
                      '$completionPercent %',
                      style: AppTextStyles.poppins(
                        size: 25,
                        weight: FontWeight.w700,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: LinearProgressIndicator(
                          value: progressValue,
                          minHeight: 8,
                          backgroundColor: AppColors.surface,
                          valueColor: const AlwaysStoppedAnimation<Color>(
                            AppAdaptiveTokens.v2Brand,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(21, 14, 21, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                InkWell(
                  onTap: onOpenProfile,
                  borderRadius: BorderRadius.circular(8),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Text(
                      completionPercent >= 100
                          ? 'Ver mi perfil  →'
                          : 'Completar perfil  →',
                      style: AppTextStyles.poppins(
                        size: 12,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const Divider(height: 1, color: Color(0xFFDEE9EA)),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Actividad reciente',
                        style: AppTextStyles.poppins(
                          size: 15,
                          weight: FontWeight.w600,
                          color: const Color(0xFF153741),
                        ),
                      ),
                    ),
                    if (recent.isNotEmpty)
                      InkWell(
                        onTap: onOpenApplications,
                        borderRadius: BorderRadius.circular(6),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 4,
                            vertical: 2,
                          ),
                          child: Text(
                            'Historial',
                            style: AppTextStyles.poppins(
                              size: 11.5,
                              weight: FontWeight.w600,
                              color: AppAdaptiveTokens.v2Action,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                if (recent.isEmpty) ...[
                  Text(
                    'Aún no tienes postulaciones activas.',
                    style: AppTextStyles.poppins(
                      size: 12.5,
                      color: const Color(0xFF627D86),
                    ),
                  ),
                  const SizedBox(height: 8),
                  InkWell(
                    onTap: onExploreVacancies,
                    child: Text(
                      'Explorar vacantes  →',
                      style: AppTextStyles.poppins(
                        size: 12,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                    ),
                  ),
                ] else
                  for (var i = 0; i < recent.length; i++) ...[
                    if (i > 0) const SizedBox(height: 14),
                    _RecentActivityRow(
                      application: recent[i],
                      onTap: () => onOpenApplicationDetail(recent[i]),
                    ),
                  ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RecentActivityRow extends StatelessWidget {
  const _RecentActivityRow({
    required this.application,
    required this.onTap,
  });

  final StudentApplication application;
  final VoidCallback onTap;

  Color _dotColor(String status) => switch (status) {
    'REVIEWING' => const Color(0xFFD97706),
    'ACCEPTED' => AppAdaptiveTokens.successText,
    'REJECTED' => AppAdaptiveTokens.errorText,
    'WITHDRAWN' => AppAdaptiveTokens.v2Muted,
    _ => AppAdaptiveTokens.successText,
  };

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 5),
              child: Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: _dotColor(application.status),
                  shape: BoxShape.circle,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    application.jobTitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 12.5,
                      weight: FontWeight.w600,
                      color: const Color(0xFF153741),
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    application.statusLabel,
                    style: AppTextStyles.poppins(
                      size: 11.5,
                      weight: FontWeight.w500,
                      color: const Color(0xFF627D86),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MobileDashboardBody extends StatelessWidget {
  const _MobileDashboardBody({
    required this.greetingTitle,
    required this.completionPercent,
    required this.activeApplications,
    required this.inReviewCount,
    required this.savedCount,
    required this.recommendedCount,
    required this.jobs,
    required this.activeApplicationItems,
    required this.isLoading,
    required this.onExploreVacancies,
    required this.onOpenRecommended,
    required this.onOpenSaved,
    required this.onOpenApplications,
    required this.onOpenProfile,
    required this.onOpenJobDetail,
    required this.onOpenApplicationDetail,
    this.onToggleSaved,
    this.errorMessage,
    this.onRetry,
  });

  final String greetingTitle;
  final int completionPercent;
  final int activeApplications;
  final int inReviewCount;
  final int savedCount;
  final int recommendedCount;
  final List<StudentRecommendedJob> jobs;
  final List<StudentApplication> activeApplicationItems;
  final bool isLoading;
  final String? errorMessage;
  final VoidCallback? onRetry;
  final VoidCallback onExploreVacancies;
  final VoidCallback onOpenRecommended;
  final VoidCallback onOpenSaved;
  final VoidCallback onOpenApplications;
  final VoidCallback onOpenProfile;
  final ValueChanged<StudentRecommendedJob> onOpenJobDetail;
  final ValueChanged<StudentApplication> onOpenApplicationDetail;
  final ValueChanged<StudentRecommendedJob>? onToggleSaved;

  @override
  Widget build(BuildContext context) {
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final stackMetrics = textScale > 1.3;
    final visibleJobs = jobs.take(2).toList();
    final recentApps = activeApplicationItems.take(2).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'MI ESPACIO UAM',
          style: AppTextStyles.poppins(
            size: 11,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2ActionContrast,
            letterSpacing: 0.7,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          greetingTitle,
          style: AppTextStyles.poppins(
            size: 28,
            weight: FontWeight.w700,
            color: AppAdaptiveTokens.v2HeadingInk,
            height: 1.2,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Tu siguiente oportunidad empieza aquí.',
          style: AppTextStyles.poppins(
            size: 13.5,
            color: AppAdaptiveTokens.v2Muted,
          ),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2Tint,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Tu perfil está al $completionPercent %',
                style: AppTextStyles.poppins(
                  size: 16,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2HeadingInk,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                completionPercent >= 100
                    ? 'Tu perfil ya cuenta con la información clave.'
                    : 'Agrega tus proyectos y habilidades para destacar mejor.',
                style: AppTextStyles.poppins(
                  size: 12.5,
                  color: AppAdaptiveTokens.v2Muted,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: onOpenProfile,
                style: FilledButton.styleFrom(
                  backgroundColor: AppAdaptiveTokens.v2Action,
                  foregroundColor: AppColors.surface,
                  minimumSize: const Size(0, 46),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: Text(
                  completionPercent >= 100 ? 'Ver perfil' : 'Completar perfil',
                  style: AppTextStyles.poppins(
                    size: 13,
                    weight: FontWeight.w600,
                    color: AppColors.surface,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        if (stackMetrics) ...[
          _MobileStatCard(
            label: 'Postulaciones',
            value: activeApplications.toString().padLeft(2, '0'),
            subLabel: inReviewCount > 0
                ? '$inReviewCount en revisión'
                : 'Ver historial',
            onTap: onOpenApplications,
          ),
          const SizedBox(height: 12),
          _MobileStatCard(
            label: 'Guardadas',
            value: savedCount.toString().padLeft(2, '0'),
            subLabel: 'Tus favoritas',
            onTap: onOpenSaved,
          ),
        ] else
          Row(
            children: [
              Expanded(
                child: _MobileStatCard(
                  label: 'Postulaciones',
                  value: activeApplications.toString().padLeft(2, '0'),
                  subLabel: inReviewCount > 0
                      ? '$inReviewCount en revisión'
                      : 'Ver historial',
                  onTap: onOpenApplications,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _MobileStatCard(
                  label: 'Guardadas',
                  value: savedCount.toString().padLeft(2, '0'),
                  subLabel: 'Tus favoritas',
                  onTap: onOpenSaved,
                ),
              ),
            ],
          ),
        const SizedBox(height: 22),
        Text(
          'Para tu siguiente paso',
          style: AppTextStyles.poppins(
            size: 18,
            weight: FontWeight.w700,
            color: AppAdaptiveTokens.v2HeadingInk,
          ),
        ),
        const SizedBox(height: 3),
        Text(
          '$recommendedCount oportunidades recomendadas',
          style: AppTextStyles.poppins(
            size: 12,
            color: AppAdaptiveTokens.v2Muted,
          ),
        ),
        const SizedBox(height: 12),
        if (isLoading && visibleJobs.isEmpty)
          const _RecommendationsSkeleton()
        else if (errorMessage != null && visibleJobs.isEmpty)
          _DashboardEmptyOrErrorCard(
            icon: Icons.cloud_off_rounded,
            title: 'No pudimos cargar tus vacantes',
            description: 'Intenta recargar esta sección.',
            primaryLabel: 'Reintentar',
            onPrimary: onRetry ?? onExploreVacancies,
          )
        else if (visibleJobs.isEmpty)
          _DashboardEmptyOrErrorCard(
            icon: Icons.work_outline_rounded,
            title: 'Sin recomendaciones por ahora',
            description: 'Explora el catálogo completo de vacantes.',
            primaryLabel: 'Explorar vacantes',
            onPrimary: onExploreVacancies,
          )
        else
          for (final job in visibleJobs) ...[
            _MobileJobCard(
              job: job,
              onOpen: () => onOpenJobDetail(job),
              onToggleSaved: onToggleSaved == null
                  ? null
                  : () => onToggleSaved!(job),
            ),
            const SizedBox(height: 12),
          ],
        const SizedBox(height: 4),
        FilledButton(
          onPressed: onExploreVacancies,
          style: FilledButton.styleFrom(
            backgroundColor: AppAdaptiveTokens.v2Action,
            foregroundColor: AppColors.surface,
            minimumSize: const Size(0, 48),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(
            'Explorar vacantes',
            style: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w600,
              color: AppColors.surface,
            ),
          ),
        ),
        const SizedBox(height: 18),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2SurfaceSoft,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Tus postulaciones',
                style: AppTextStyles.poppins(
                  size: 16,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2HeadingInk,
                ),
              ),
              const SizedBox(height: 12),
              if (recentApps.isEmpty)
                Text(
                  'Aún no tienes postulaciones activas.',
                  style: AppTextStyles.poppins(
                    size: 12.5,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                )
              else
                for (var i = 0; i < recentApps.length; i++) ...[
                  if (i > 0) const SizedBox(height: 10),
                  InkWell(
                    onTap: () => onOpenApplicationDetail(recentApps[i]),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          recentApps[i].jobTitle,
                          style: AppTextStyles.poppins(
                            size: 13,
                            weight: FontWeight.w600,
                            color: AppAdaptiveTokens.v2HeadingInk,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          recentApps[i].statusLabel,
                          style: AppTextStyles.poppins(
                            size: 11.5,
                            color: AppAdaptiveTokens.v2Action,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              const SizedBox(height: 12),
              InkWell(
                onTap: onOpenApplications,
                child: Text(
                  'Ver historial  →',
                  style: AppTextStyles.poppins(
                    size: 12.5,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2Action,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const V2ParticipantPrivacyFooter(
          text: 'Tu CV es privado y requiere acceso autorizado.',
        ),
      ],
    );
  }
}

class _MobileStatCard extends StatelessWidget {
  const _MobileStatCard({
    required this.label,
    required this.value,
    required this.subLabel,
    required this.onTap,
  });

  final String label;
  final String value;
  final String subLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  label,
                  maxLines: 1,
                  style: AppTextStyles.poppins(
                    size: 12,
                    weight: FontWeight.w500,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                value,
                style: AppTextStyles.poppins(
                  size: 26,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2HeadingInk,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                subLabel,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 11,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MobileJobCard extends StatelessWidget {
  const _MobileJobCard({
    required this.job,
    required this.onOpen,
    this.onToggleSaved,
  });

  final StudentRecommendedJob job;
  final VoidCallback onOpen;
  final VoidCallback? onToggleSaved;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: AppAdaptiveTokens.v2Tint,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  job.opportunityTypeLabel,
                  style: AppTextStyles.poppins(
                    size: 11,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2ActionContrast,
                  ),
                ),
              ),
              const Spacer(),
              if (onToggleSaved != null)
                IconButton(
                  tooltip: job.saved
                      ? 'Quitar de guardadas'
                      : 'Guardar vacante',
                  onPressed: onToggleSaved,
                  icon: Icon(
                    job.saved
                        ? Icons.bookmark_rounded
                        : Icons.bookmark_border_rounded,
                    color: AppAdaptiveTokens.v2Action,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            job.title,
            style: AppTextStyles.poppins(
              size: 15.5,
              weight: FontWeight.w700,
              color: AppAdaptiveTokens.v2HeadingInk,
              height: 1.3,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '${job.companyName}${job.location.isNotEmpty ? ' · ${job.location}' : ''}',
            style: AppTextStyles.poppins(
              size: 12.5,
              color: AppAdaptiveTokens.v2Muted,
            ),
          ),
          if (job.modality.trim().isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              '${job.modality} · ${job.opportunityTypeLabel}',
              style: AppTextStyles.poppins(
                size: 11.5,
                color: const Color(0xFF49747B),
              ),
            ),
          ],
          const SizedBox(height: 14),
          FilledButton(
            onPressed: onOpen,
            style: FilledButton.styleFrom(
              backgroundColor: AppAdaptiveTokens.v2Action,
              foregroundColor: AppColors.surface,
              minimumSize: const Size(0, 44),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(11),
              ),
            ),
            child: Text(
              'Ver vacante',
              style: AppTextStyles.poppins(
                size: 13,
                weight: FontWeight.w600,
                color: AppColors.surface,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RecommendationsSkeleton extends StatelessWidget {
  const _RecommendationsSkeleton();

  @override
  Widget build(BuildContext context) {
    final reduced = AppMotion.reduced(context);
    return AnimatedOpacity(
      duration: reduced ? Duration.zero : AppMotion.interaction,
      opacity: 0.75,
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: List.generate(3, (index) {
            return Padding(
              padding: EdgeInsets.only(bottom: index == 2 ? 0 : 18),
              child: Row(
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: AppAdaptiveTokens.v2Tint,
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          height: 14,
                          width: 220,
                          decoration: BoxDecoration(
                            color: AppAdaptiveTokens.v2Canvas,
                            borderRadius: BorderRadius.circular(6),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Container(
                          height: 11,
                          width: 150,
                          decoration: BoxDecoration(
                            color: AppAdaptiveTokens.v2Canvas,
                            borderRadius: BorderRadius.circular(6),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }),
        ),
      ),
    );
  }
}

class _DashboardEmptyOrErrorCard extends StatelessWidget {
  const _DashboardEmptyOrErrorCard({
    required this.icon,
    required this.title,
    required this.description,
    required this.primaryLabel,
    required this.onPrimary,
    this.secondaryLabel,
    this.onSecondary,
  });

  final IconData icon;
  final String title;
  final String description;
  final String primaryLabel;
  final VoidCallback onPrimary;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.v2Tint,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: AppAdaptiveTokens.v2Action),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            style: AppTextStyles.poppins(
              size: 16,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            description,
            style: AppTextStyles.poppins(
              size: 13,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              FilledButton(
                onPressed: onPrimary,
                style: FilledButton.styleFrom(
                  backgroundColor: AppAdaptiveTokens.v2Action,
                  foregroundColor: AppColors.surface,
                  minimumSize: const Size(0, 44),
                ),
                child: Text(primaryLabel),
              ),
              if (secondaryLabel != null && onSecondary != null)
                OutlinedButton(
                  onPressed: onSecondary,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(0, 44),
                    side: const BorderSide(
                      color: AppAdaptiveTokens.v2SidebarBorder,
                    ),
                  ),
                  child: Text(secondaryLabel!),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
