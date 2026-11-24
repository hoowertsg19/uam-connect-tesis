import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:flutter/material.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';

/// Presentación Web V2 de `PAR-04` (`Detalle de vacante`).
/// Preserva la ficha técnica completa, perfil público de empresa, Coach IA, guardado,
/// comparación y flujo completo de postulación sin modificar la experiencia Android.
class V2ParticipantJobDetailView extends StatelessWidget {
  const V2ParticipantJobDetailView({
    super.key,
    required this.job,
    required this.requirements,
    required this.formattedDeadline,
    required this.saved,
    required this.saving,
    required this.compareSelectedCount,
    required this.isCurrentCompareCandidate,
    required this.applyAction,
    required this.coachSection,
    required this.onToggleSave,
    required this.onCompare,
    required this.onOpenCompany,
    required this.onBackToCatalog,
    this.previewMode = false,
    this.useShell = true,
  });

  final StudentRecommendedJob job;
  final List<String> requirements;
  final String? formattedDeadline;
  final bool saved;
  final bool saving;
  final int compareSelectedCount;
  final bool isCurrentCompareCandidate;
  final Widget applyAction;
  final Widget coachSection;
  final VoidCallback onToggleSave;
  final VoidCallback onCompare;
  final VoidCallback? onOpenCompany;
  final VoidCallback onBackToCatalog;
  final bool previewMode;
  final bool useShell;

  MarkdownStyleSheet get _mdStyle => MarkdownStyleSheet(
    p: AppTextStyles.poppins(
      size: 14,
      color: AppAdaptiveTokens.v2Muted,
      height: 1.55,
    ),
    strong: AppTextStyles.poppins(
      size: 14,
      weight: FontWeight.w600,
      color: AppAdaptiveTokens.v2Ink,
    ),
    em: AppTextStyles.poppins(size: 14, color: AppAdaptiveTokens.v2Muted),
    h1: AppTextStyles.poppins(
      size: 18,
      weight: FontWeight.w600,
      color: AppAdaptiveTokens.v2Ink,
    ),
    h2: AppTextStyles.poppins(
      size: 16,
      weight: FontWeight.w600,
      color: AppAdaptiveTokens.v2Ink,
    ),
    h3: AppTextStyles.poppins(
      size: 14.5,
      weight: FontWeight.w600,
      color: AppAdaptiveTokens.v2Ink,
    ),
    listBullet: AppTextStyles.poppins(
      size: 14,
      color: AppAdaptiveTokens.v2Muted,
    ),
    blockSpacing: 10,
  );

  @override
  Widget build(BuildContext context) {
    final compact =
        AppWidth.fromWidth(MediaQuery.sizeOf(context).width) == AppWidth.compact;
    final textScale = MediaQuery.textScalerOf(context).scale(14);
    final stackTwoCol = MediaQuery.sizeOf(context).width < 960 || textScale > 20;

    final subtitleParts = <String>[
      job.companyName,
      if (job.location.isNotEmpty) job.location,
      'Versión v${job.versionNumber}',
      '${job.availableSlots} de ${job.slotsAvailable} ${job.slotsAvailable == 1 ? 'cupo' : 'cupos'}',
    ];

    final topMeta = <String>[
      job.modality.isEmpty ? 'Modalidad por confirmar' : job.modality,
      job.opportunityTypeLabel,
      if (formattedDeadline != null) 'Cierre $formattedDeadline',
    ].join(' · ');

    final leftCard = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: EdgeInsets.all(compact ? 20 : 32),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppAdaptiveTokens.v2Line),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                topMeta,
                style: AppTextStyles.poppins(
                  size: 14,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
              if (job.matchReasons.isNotEmpty) ...[
                const SizedBox(height: 16),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppAdaptiveTokens.v2Tint,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppAdaptiveTokens.v2Line),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '¿Por qué conecta contigo?',
                        style: AppTextStyles.poppins(
                          size: 13.5,
                          weight: FontWeight.w600,
                          color: AppAdaptiveTokens.v2ActionContrast,
                        ),
                      ),
                      const SizedBox(height: 6),
                      for (final reason in job.matchReasons)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Padding(
                                padding: EdgeInsets.only(top: 3),
                                child: Icon(
                                  Icons.check_circle_outline_rounded,
                                  size: 15,
                                  color: AppAdaptiveTokens.v2ActionContrast,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  reason,
                                  style: AppTextStyles.poppins(
                                    size: 13,
                                    color: AppAdaptiveTokens.v2Ink,
                                    height: 1.4,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 18),
              Text(
                'Sobre la oportunidad',
                style: AppTextStyles.poppins(
                  size: compact ? 20 : 24,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
              const SizedBox(height: 10),
              if (job.description.trim().isEmpty)
                Text(
                  'Descripción por confirmar.',
                  style: AppTextStyles.poppins(
                    size: 14,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                )
              else
                MarkdownBody(
                  data: job.description,
                  styleSheet: _mdStyle,
                  softLineBreak: true,
                ),
              const SizedBox(height: 22),
              Text(
                'Requisitos',
                style: AppTextStyles.poppins(
                  size: 18,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
              const SizedBox(height: 10),
              if (requirements.isEmpty)
                Text(
                  'No hay requisitos cargados todavía.',
                  style: AppTextStyles.poppins(
                    size: 14,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                )
              else
                for (final req in requirements)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Padding(
                          padding: EdgeInsets.only(top: 3),
                          child: Icon(
                            Icons.check_circle_rounded,
                            size: 16,
                            color: AppAdaptiveTokens.v2Action,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            req,
                            style: AppTextStyles.poppins(
                              size: 14,
                              color: AppAdaptiveTokens.v2Muted,
                              height: 1.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
              if (job.matchedSkills.isNotEmpty ||
                  job.missingSkills.isNotEmpty) ...[
                const SizedBox(height: 18),
                if (job.matchedSkills.isNotEmpty) ...[
                  Text(
                    'Tienes estas habilidades',
                    style: AppTextStyles.poppins(
                      size: 14,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final skill in job.matchedSkills)
                        _SkillPill(
                          label: skill,
                          bg: AppColors.successSoft,
                          fg: AppColors.success,
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                ],
                if (job.missingSkills.isNotEmpty) ...[
                  Text(
                    'Habilidades a desarrollar',
                    style: AppTextStyles.poppins(
                      size: 14,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final skill in job.missingSkills)
                        _SkillPill(
                          label: skill,
                          bg: AppAdaptiveTokens.v2Canvas,
                          fg: AppAdaptiveTokens.v2Muted,
                        ),
                    ],
                  ),
                ],
              ],
              if (job.targetCareers.isNotEmpty) ...[
                const SizedBox(height: 18),
                Text(
                  'Carreras objetivo',
                  style: AppTextStyles.poppins(
                    size: 14,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2Ink,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final career in job.targetCareers)
                      _SkillPill(
                        label: career,
                        bg: AppAdaptiveTokens.v2Tint,
                        fg: AppAdaptiveTokens.v2ActionContrast,
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 22),
              Text(
                'Información de la oportunidad',
                style: AppTextStyles.poppins(
                  size: 18,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
              const SizedBox(height: 10),
              _InfoSummaryRow(
                label: 'Ubicación y modalidad',
                value:
                    '${job.location.isEmpty ? 'Ubicación por confirmar' : job.location} · Modalidad ${job.modality.isEmpty ? 'por confirmar' : job.modality.toLowerCase()} · Tipo de oportunidad: ${job.opportunityTypeLabel.toLowerCase()}.',
              ),
              _InfoSummaryRow(
                label: 'Horario y dedicación',
                value: job.scheduleDisplay,
              ),
              _InfoSummaryRow(
                label: 'Remuneración o estipendio',
                value: job.compensationDisplay,
              ),
              _InfoSummaryRow(
                label: 'Otros beneficios y condiciones',
                value: job.benefitsDisplay,
              ),
              _InfoSummaryRow(
                label: 'Datos de contacto',
                value: job.contactDisplay,
              ),
              if (formattedDeadline != null)
                _InfoSummaryRow(
                  label: 'Fecha límite de postulación',
                  value: formattedDeadline!,
                ),
              if (!previewMode && onOpenCompany != null) ...[
                const SizedBox(height: 18),
                OutlinedButton(
                  style: v2SecondaryButtonStyle(),
                  onPressed: onOpenCompany,
                  child: const Text('Ver perfil público de empresa'),
                ),
              ],
            ],
          ),
        ),
        if (!previewMode) ...[
          const SizedBox(height: 20),
          coachSection,
        ],
      ],
    );

    final actionSidebar = Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Da tu siguiente paso',
            style: AppTextStyles.poppins(
              size: 18,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Revisa tu perfil y el CV que compartirás antes de confirmar.',
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.5,
            ),
          ),
          if (!previewMode) ...[
            const SizedBox(height: 18),
            applyAction,
            const SizedBox(height: 12),
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: saving ? null : onToggleSave,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    saved
                        ? Icons.bookmark_rounded
                        : Icons.bookmark_border_rounded,
                    size: 18,
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      saving
                          ? 'Actualizando…'
                          : (saved
                                ? 'Guardada en tu lista'
                                : 'Guardar vacante'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: onCompare,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.compare_arrows_rounded, size: 18),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      isCurrentCompareCandidate
                          ? 'Seleccionada para comparar ($compareSelectedCount/2)'
                          : (compareSelectedCount == 1
                                ? 'Comparar con la seleccionada'
                                : 'Comparar vacantes'),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 16),
          Text(
            'CV privado: solo acceso autorizado para esta candidatura.',
            style: AppTextStyles.poppins(
              size: 12,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.45,
            ),
          ),
        ],
      ),
    );

    final body = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!previewMode) ...[
          const V2ParticipantMintBanner(
            eyebrow: 'EXPLORA  /  OPORTUNIDADES',
            title: 'Encuentra oportunidades que conectan contigo.',
          ),
          const SizedBox(height: 24),
        ],
        Text(
          'VACANTES / ${job.title.toUpperCase()}',
          style: AppTextStyles.poppins(
            size: 12,
            weight: FontWeight.w500,
            color: AppAdaptiveTokens.v2Action,
            letterSpacing: 0.4,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          job.title,
          style: AppTextStyles.poppins(
            size: compact ? 24 : 32,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2Ink,
            height: 1.25,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          subtitleParts.join(' · '),
          style: AppTextStyles.poppins(
            size: 14,
            color: AppAdaptiveTokens.v2Muted,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 22),
        if (stackTwoCol) ...[
          actionSidebar,
          const SizedBox(height: 20),
          leftCard,
        ] else
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: leftCard),
              const SizedBox(width: 24),
              SizedBox(width: 344, child: actionSidebar),
            ],
          ),
        if (!previewMode) ...[
          const SizedBox(height: 22),
          Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: onBackToCatalog,
              child: const Text('Volver al catálogo'),
            ),
          ),
        ],
      ],
    );

    if (!useShell || previewMode) {
      return Padding(
        padding: const EdgeInsets.all(18),
        child: body,
      );
    }

    return V2ParticipantRouteFrame(
      selectedSection: 1,
      breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  VACANTES',
      child: body,
    );
  }
}

class _SkillPill extends StatelessWidget {
  const _SkillPill({required this.label, required this.bg, required this.fg});

  final String label;
  final Color bg;
  final Color fg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: fg.withValues(alpha: 0.2)),
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 12.5,
          weight: FontWeight.w500,
          color: fg,
        ),
      ),
    );
  }
}

class _InfoSummaryRow extends StatelessWidget {
  const _InfoSummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 13,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: AppTextStyles.poppins(
              size: 13.5,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }
}
