import 'package:go_router/go_router.dart';
import '../widgets/v2_participant_job_compare.dart';
import '../widgets/v2_participant_job_detail.dart';
import '../widgets/v2_participant_shell.dart';
import '../widgets/web_application_review.dart';
import '../widgets/student_detail_content.dart';
import '../widgets/internship_panel.dart';
import '../../data/internship_model.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/motion.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../widgets/public_company_link.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart' as v2_styles;
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:lottie/lottie.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_coach_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/application_coach_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_job_application_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';

class StudentJobDetailScreen extends ConsumerStatefulWidget {
  const StudentJobDetailScreen({
    super.key,
    required this.job,
    this.previewMode = false,
    this.useWebV2,
  });

  final StudentRecommendedJob job;
  final bool previewMode;
  final bool? useWebV2;

  @override
  ConsumerState<StudentJobDetailScreen> createState() =>
      _StudentJobDetailScreenState();
}

class _StudentJobDetailScreenState
    extends ConsumerState<StudentJobDetailScreen> {
  late StudentRecommendedJob _job;
  bool _savingJob = false;
  bool? _savedOverride;

  bool get _useWebV2 => (widget.useWebV2 ?? kIsWeb) && !widget.previewMode;

  @override
  void initState() {
    super.initState();
    _job = widget.job;
  }

  List<String> get _requirements {
    return _job.requirements
        .split(RegExp(r'[,\n]'))
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }

  bool get _hasSalary => _job.offersSalary;

  static Color _modalityBg(String raw) {
    switch (raw.toUpperCase()) {
      case 'REMOTE':
        return AppColors.successSoft;
      case 'HYBRID':
        return const Color(0xFFEDE9FE);
      case 'ON_SITE':
        return AppColors.warningSoft;
      default:
        return AppColors.primarySurface;
    }
  }

  static Color _modalityFg(String raw) {
    switch (raw.toUpperCase()) {
      case 'REMOTE':
        return AppColors.success;
      case 'HYBRID':
        return const Color(0xFF7C3AED);
      case 'ON_SITE':
        return AppColors.warning;
      default:
        return AppColors.primaryDark;
    }
  }

  String _formatDeadline(DateTime dt) {
    final local = dt.toLocal();
    final d = local.day.toString().padLeft(2, '0');
    final m = local.month.toString().padLeft(2, '0');
    final y = local.year;
    return '$d/$m/$y';
  }

  Future<void> _handleVersionConflict(String message) async {
    final latest = await ref
        .read(studentJobApplicationProvider)
        .fetchLatestJob(_job.id);
    if (mounted && latest != null) {
      setState(() => _job = latest);
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18.r),
        ),
        title: Row(
          children: [
            Icon(
              Icons.sync_problem_rounded,
              color: AppColors.warning,
              size: 22.sp,
            ),
            SizedBox(width: 8.w),
            Expanded(
              child: Text(
                'Nueva versión publicada',
                style: AppTextStyles.poppins(
                  size: 16.sp,
                  weight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
        content: Text(
          message,
          style: AppTextStyles.poppins(
            size: 13.sp,
            color: AppColors.textSecondary,
            height: 1.45,
          ),
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(),
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.primary,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10.r),
              ),
            ),
            child: Text(
              'Revisar versión actualizada',
              style: AppTextStyles.poppins(
                size: 12.5.sp,
                weight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
          ),
        ],
      ),
    );
  }

  MarkdownStyleSheet get _mdStyle => MarkdownStyleSheet(
    p: AppTextStyles.poppins(
      size: 12.sp,
      color: AppColors.textSecondary,
      height: 1.55,
    ),
    strong: AppTextStyles.poppins(
      size: 12.sp,
      weight: FontWeight.w700,
      color: AppColors.textPrimary,
    ),
    em: AppTextStyles.poppins(size: 12.sp, color: AppColors.textSecondary),
    h1: AppTextStyles.poppins(size: 15.sp, weight: FontWeight.w700),
    h2: AppTextStyles.poppins(size: 13.sp, weight: FontWeight.w700),
    h3: AppTextStyles.poppins(size: 12.sp, weight: FontWeight.w600),
    listBullet: AppTextStyles.poppins(
      size: 12.sp,
      color: AppColors.textSecondary,
    ),
    blockSpacing: 6.h,
  );

  Future<void> _toggleSavedV2() async {
    if (_savingJob) return;
    setState(() => _savingJob = true);
    try {
      final res = await ref
          .read(studentSavedJobsProvider.notifier)
          .toggleSaved(_job.id);
      if (!mounted) return;
      ref.invalidate(studentRecommendationsProvider);
      setState(() => _savedOverride = res.saved);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.saved
                ? 'Vacante guardada en tu lista.'
                : 'Vacante retirada de guardadas.',
          ),
        ),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            authAwareMessage(
              error,
              fallback: 'No pudimos actualizar tu lista de guardadas.',
            ),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _savingJob = false);
    }
  }

  void _handleCompareV2() {
    final slots = ref
        .read(v2CompareSlotProvider.notifier)
        .toggleOrSelect(_job.id);
    if (slots.length == 2) {
      final router = GoRouter.maybeOf(context);
      router?.push(
        '/student-job-compare?ids=${slots.map(Uri.encodeComponent).join(',')}',
      );
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          slots.isEmpty
              ? 'Vacante retirada de la selección para comparar.'
              : 'Vacante lista para comparar (1/2). Selecciona otra desde el catálogo.',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final job = _job;
    if (_useWebV2) {
      final compareSlots = ref.watch(v2CompareSlotProvider);
      final isSaved = _savedOverride ?? job.saved;
      return V2ParticipantJobDetailView(
        job: job,
        requirements: _requirements,
        formattedDeadline: job.applicationDeadline != null
            ? _formatDeadline(job.applicationDeadline!)
            : null,
        saved: isSaved,
        saving: _savingJob,
        compareSelectedCount: compareSlots.length,
        isCurrentCompareCandidate: compareSlots.contains(job.id),
        applyAction: _ApplyButton(
          jobId: job.id,
          jobTitle: job.title,
          jobVersionId: job.jobVersionId,
          initialHasApplied: job.hasApplied,
          internship: job.internship,
          isAcceptingApplications: job.isAcceptingApplications,
          closedReason: job.capacityStatus == 'FILLED'
              ? 'Cupos llenos'
              : 'Límite de postulaciones alcanzado',
          onVersionChanged: _handleVersionConflict,
          useWebV2: true,
        ),
        coachSection: _ApplicationCoachCard(
          jobId: job.id,
          jobVersionId: job.jobVersionId,
        ),
        onToggleSave: _toggleSavedV2,
        onCompare: _handleCompareV2,
        onOpenCompany: job.companyId.isEmpty
            ? null
            : () => GoRouter.maybeOf(
                context,
              )?.push('/student-company/${Uri.encodeComponent(job.companyId)}'),
        onBackToCatalog: () {
          if (GoRouter.maybeOf(context) != null) {
            context.popOrGo('/student-dashboard?tab=vacancies&view=explore');
          }
        },
        previewMode: widget.previewMode,
      );
    }
    final modalityBg = _modalityBg(job.rawModality);
    final modalityFg = _modalityFg(job.rawModality);
    final reqs = _requirements;
    final hasSkills =
        job.matchedSkills.isNotEmpty || job.missingSkills.isNotEmpty;

    final conditions = <Widget>[
      // ── Razones cualitativas (sin score numérico RN-15) ────
      if (job.matchReasons.isNotEmpty) ...<Widget>[
        _divider(),
        _MatchSection(reasons: job.matchReasons),
      ],
      _divider(),
      _sectionHeader('Condiciones y contacto'),
      SizedBox(height: 10.h),
      _detailInfoBlock(
        icon: Icons.work_outline_rounded,
        label: 'Modalidad',
        value: job.modality.isEmpty ? 'Modalidad no informada' : job.modality,
      ),
      _detailInfoBlock(
        icon: Icons.schedule_rounded,
        label: 'Horario y dedicación',
        value: job.scheduleDisplay,
      ),
      _detailInfoBlock(
        icon: Icons.payments_rounded,
        label: 'Remuneración o estipendio',
        value: job.compensationDisplay,
      ),
      _detailInfoBlock(
        icon: Icons.card_giftcard_rounded,
        label: 'Otros beneficios y condiciones',
        value: job.benefitsDisplay,
      ),
      _detailInfoBlock(
        icon: Icons.contact_mail_rounded,
        label: 'Datos de contacto',
        value: job.contactDisplay,
      ),
      if (job.applicationDeadline != null)
        _detailInfoBlock(
          icon: Icons.event_available_rounded,
          label: 'Fecha límite de postulación',
          value: _formatDeadline(job.applicationDeadline!),
        ),
      SizedBox(height: 14.h),
      if (!widget.previewMode)
        _ApplicationCoachCard(jobId: job.id, jobVersionId: job.jobVersionId),
    ];
    final reading = <Widget>[
      // ── Descripción ────────────────────────────────────────
      _divider(),
      _sectionHeader('Sobre la oportunidad'),
      SizedBox(height: 10.h),
      if (job.description.trim().isEmpty)
        _emptyHint('Descripción por confirmar.')
      else
        MarkdownBody(
          data: job.description,
          styleSheet: _mdStyle,
          softLineBreak: true,
        ),

      // ── Requisitos ─────────────────────────────────────────
      _divider(),
      _sectionHeader('Requisitos del perfil'),
      SizedBox(height: 10.h),
      if (reqs.isEmpty)
        _emptyHint('No hay requisitos cargados todavía.')
      else
        Column(
          children: reqs
              .map(
                (req) => Padding(
                  padding: EdgeInsets.only(bottom: 10.h),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Icon(
                        Icons.check_circle_rounded,
                        color: AppColors.primary,
                        size: 17.sp,
                      ),
                      SizedBox(width: 8.w),
                      Expanded(
                        child: Text(
                          req,
                          style: AppTextStyles.poppins(
                            size: 12.sp,
                            height: 1.4,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              )
              .toList(),
        ),

      // ── Carreras objetivo ──────────────────────────────────
      if (job.targetCareers.isNotEmpty) ...<Widget>[
        _divider(),
        _sectionHeader('Carreras objetivo'),
        SizedBox(height: 10.h),
        Wrap(
          spacing: 8.w,
          runSpacing: 8.h,
          children: job.targetCareers.map(_careerChip).toList(),
        ),
      ],

      // ── Habilidades ────────────────────────────────────────
      if (hasSkills) ...<Widget>[
        _divider(),
        if (job.matchedSkills.isNotEmpty) ...<Widget>[
          _SkillsRow(
            label: 'Tienes estas habilidades',
            skills: job.matchedSkills,
            bgColor: AppColors.successSoft,
            textColor: AppColors.success,
            icon: Icons.check_circle_outline_rounded,
          ),
          if (job.missingSkills.isNotEmpty) SizedBox(height: 14.h),
        ],
        if (job.missingSkills.isNotEmpty)
          _SkillsRow(
            label: 'Habilidades a desarrollar',
            skills: job.missingSkills,
            bgColor: AppColors.surfaceVariant,
            textColor: AppColors.textSecondary,
            icon: Icons.add_circle_outline_rounded,
          ),
      ],
    ];
    final application = <Widget>[
      // ── Botón Postularme ───────────────────────────────────
      _divider(),
      if (!widget.previewMode)
        _ApplyButton(
          jobId: job.id,
          jobTitle: job.title,
          jobVersionId: job.jobVersionId,
          initialHasApplied: job.hasApplied,
          internship: job.internship,
          isAcceptingApplications: job.isAcceptingApplications,
          closedReason: job.capacityStatus == 'FILLED'
              ? 'Cupos llenos'
              : 'Límite de postulaciones alcanzado',
          onVersionChanged: _handleVersionConflict,
        ),
    ];
    final screen = Scaffold(
      backgroundColor: AppColors.background,
      appBar: widget.previewMode
          ? null
          : AppBar(
              backgroundColor: AppColors.background,
              elevation: 0,
              scrolledUnderElevation: 0,
              leading: IconButton(
                onPressed: () => context.popOrGo('/student-dashboard'),
                icon: Icon(
                  Icons.arrow_back_ios_new_rounded,
                  color: AppColors.primaryDark,
                  size: 20.sp,
                ),
              ),
              title: Text(
                'Detalle de ${job.opportunityTypeLabel.toLowerCase()}',
                style: AppTextStyles.poppins(
                  size: 15.sp,
                  weight: FontWeight.w700,
                ),
              ),
            ),
      body: StudentDetailContent(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(18.w, 10.h, 18.w, 32.h),
          child: Container(
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(24.r),
              border: Border.all(color: AppColors.border),
              boxShadow: AppDecorations.cardShadow,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // ── Header ─────────────────────────────────────────────────
                PublicCompanyLink(
                  companyId: job.companyId,
                  name: job.companyName,
                  enabled: !widget.previewMode,
                  child: _Header(job: job),
                ),

                // ── Body ───────────────────────────────────────────────────
                Padding(
                  padding: EdgeInsets.fromLTRB(18.w, 18.h, 18.w, 22.h),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      // Título
                      Text(
                        job.title,
                        style: AppTextStyles.poppins(
                          size: 21.sp,
                          weight: FontWeight.w800,
                          height: 1.2,
                        ),
                      ),
                      SizedBox(height: 14.h),

                      // Píldoras de información
                      Wrap(
                        spacing: 8.w,
                        runSpacing: 8.h,
                        children: <Widget>[
                          _pill(
                            job.opportunityTypeLabel == 'Pasantía'
                                ? Icons.school_rounded
                                : Icons.business_center_rounded,
                            job.opportunityTypeLabel,
                            AppColors.primarySurface,
                            AppColors.primaryDark,
                          ),
                          _pill(
                            Icons.verified_outlined,
                            'Versión v${job.versionNumber}',
                            AppColors.primarySurface,
                            AppColors.primaryDark,
                          ),
                          if (job.location.isNotEmpty)
                            _pill(
                              Icons.location_on_rounded,
                              job.location,
                              AppColors.primarySurface,
                              AppColors.primaryDark,
                            ),
                          if (job.modality.isNotEmpty)
                            _pill(
                              Icons.work_outline_rounded,
                              job.modality,
                              modalityBg,
                              modalityFg,
                            ),
                          _pill(
                            Icons.groups_rounded,
                            '${job.availableSlots} de ${job.slotsAvailable} cupo${job.slotsAvailable == 1 ? '' : 's'}',
                            AppColors.primarySurface,
                            AppColors.primaryDark,
                          ),
                          if (job.applicationDeadline != null)
                            _pill(
                              Icons.event_rounded,
                              'Cierra: ${_formatDeadline(job.applicationDeadline!)}',
                              AppColors.warningSoft,
                              AppColors.warning,
                            ),
                          _pill(
                            _hasSalary
                                ? Icons.payments_rounded
                                : Icons.apartment_rounded,
                            _hasSalary
                                ? job.compensationDisplay
                                : (job.sector.isEmpty
                                      ? 'Sector por confirmar'
                                      : job.sector),
                            AppColors.primarySurface,
                            AppColors.primaryDark,
                          ),
                        ],
                      ),

                      if (kIsWeb && !widget.previewMode)
                        AdaptiveColumns(
                          primaryMin: 400,
                          secondaryMin: 300,
                          primary: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: reading,
                          ),
                          secondary: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [...conditions, ...application],
                          ),
                        )
                      else ...[
                        ...conditions,
                        ...reading,
                        ...application,
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    return screen;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  Widget _detailInfoBlock({
    required IconData icon,
    required String label,
    required String value,
  }) {
    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(12.r),
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(14.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: EdgeInsets.all(7.r),
            decoration: BoxDecoration(
              color: AppColors.primarySurface,
              borderRadius: BorderRadius.circular(10.r),
            ),
            child: Icon(icon, size: 16.sp, color: AppColors.primaryDark),
          ),
          SizedBox(width: 10.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: AppTextStyles.poppins(
                    size: 11.sp,
                    weight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                SizedBox(height: 3.h),
                Text(
                  value,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    color: AppColors.textSecondary,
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

  Widget _pill(IconData icon, String label, Color bg, Color fg) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 6.h),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon, size: 12.sp, color: fg),
          SizedBox(width: 5.w),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 11.sp,
              weight: FontWeight.w600,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }

  Widget _careerChip(String label) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 6.h),
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        borderRadius: BorderRadius.circular(999.r),
        border: Border.all(color: AppColors.primaryLight),
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 11.sp,
          weight: FontWeight.w600,
          color: AppColors.primaryDark,
        ),
      ),
    );
  }

  Widget _sectionHeader(String text) => Text(
    text,
    style: AppTextStyles.poppins(size: 14.sp, weight: FontWeight.w700),
  );

  Widget _emptyHint(String text) => Text(
    text,
    style: AppTextStyles.poppins(size: 12.sp, color: AppColors.textSecondary),
  );

  Widget _divider() => Padding(
    padding: EdgeInsets.symmetric(vertical: 16.h),
    child: Divider(color: AppColors.border, thickness: 1, height: 1),
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// _ApplicationCoachCard — Matriz Requisito / Evidencia (RN-15)
// ═══════════════════════════════════════════════════════════════════════════
class _ApplicationCoachCard extends ConsumerWidget {
  const _ApplicationCoachCard({
    required this.jobId,
    required this.jobVersionId,
  });

  final String jobId;
  final String? jobVersionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final coachAsync = ref.watch(applicationCoachProvider(jobId));
    final phase = coachAsync.isLoading
        ? 'loading'
        : coachAsync.hasError
        ? 'error'
        : coachAsync.value == null
        ? 'intro'
        : 'guide';
    return AnimatedSize(
      duration: MediaQuery.disableAnimationsOf(context)
          ? Duration.zero
          : const Duration(milliseconds: 420),
      curve: Curves.easeInOutCubic,
      child: AnimatedSwitcher(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 360),
        transitionBuilder: (child, animation) => FadeTransition(
          opacity: animation,
          child: ScaleTransition(
            scale: Tween(begin: .97, end: 1.0).animate(animation),
            child: child,
          ),
        ),
        child: KeyedSubtree(
          key: ValueKey(phase),
          child: coachAsync.when(
            loading: () => const _CoachLoadingCard(),
            error: (_, _) => _CoachErrorCard(
              onRetry: () =>
                  ref.read(applicationCoachProvider(jobId).notifier).refresh(),
            ),
            data: (coach) => CoachVersionView(
              coach: coach,
              jobId: jobId,
              jobVersionId: jobVersionId,
              onRefresh: () =>
                  ref.read(applicationCoachProvider(jobId).notifier).refresh(),
            ),
          ),
        ),
      ),
    );
  }
}

/// La matriz sólo se muestra cuando corresponde al detalle abierto.
class CoachVersionView extends StatelessWidget {
  const CoachVersionView({
    super.key,
    required this.coach,
    required this.jobId,
    required this.jobVersionId,
    required this.onRefresh,
  });
  final ApplicationCoach? coach;
  final String jobId;
  final String? jobVersionId;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final value = coach;
    if (value != null && value.jobVersionId != jobVersionId) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text(
            'La oferta cambió. Cierra este detalle y vuelve a abrir la vacante para consultar su orientación actualizada.',
          ),
        ),
      );
    }
    if (value != null) {
      return CoachOverview(coach: value, jobId: jobId, onRefresh: onRefresh);
    }
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [AppColors.primarySurface, Colors.white],
        ),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.primary.withValues(alpha: .18)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(
                Icons.explore_rounded,
                color: AppColors.primary,
                size: 32,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text('Antes de postular', style: AppTextStyles.heading2),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            'Descubre qué requisitos ya respalda tu perfil y qué podrías preparar antes de enviar tu CV.',
            style: AppTextStyles.body,
          ),
          const SizedBox(height: 7),
          Text(
            'Guía personal · sólo tú puedes verla',
            style: AppTextStyles.caption,
          ),
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: onRefresh,
            icon: const Icon(Icons.auto_awesome_outlined, size: 18),
            label: const Text('Consultar orientación'),
          ),
        ],
      ),
    );
  }
}

class _CoachLoadingCard extends StatelessWidget {
  const _CoachLoadingCard();
  @override
  Widget build(BuildContext context) => const ContentSkeleton(
    layout: SkeletonLayout.history,
    scrollable: false,
    padding: EdgeInsets.zero,
  );
}

class _CoachErrorCard extends StatelessWidget {
  const _CoachErrorCard({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(15.r),
      decoration: _coachDecoration(),
      child: Row(
        children: [
          Icon(
            Icons.auto_awesome_outlined,
            color: AppColors.primary,
            size: 21.sp,
          ),
          SizedBox(width: 10.w),
          Expanded(
            child: Text(
              'No se pudo generar la matriz de preparación.',
              style: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.textSecondary,
              ),
            ),
          ),
          TextButton(onPressed: onRetry, child: const Text('Reintentar')),
        ],
      ),
    );
  }
}

class CoachOverview extends StatelessWidget {
  const CoachOverview({
    super.key,
    required this.coach,
    required this.onRefresh,
    this.jobId,
  });
  final ApplicationCoach coach;
  final String? jobId;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.all(15.r),
    decoration: _coachDecoration(),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(Icons.auto_awesome_rounded, color: AppColors.primary),
            SizedBox(width: 8.w),
            Expanded(
              child: Text(
                'Prepara tu postulación',
                style: AppTextStyles.poppins(
                  size: 14.sp,
                  weight: FontWeight.w800,
                ),
              ),
            ),
            _CoachSourceBadge(label: coach.isAi ? 'IA' : 'Guía'),
            IconButton(
              onPressed: onRefresh,
              tooltip: 'Actualizar orientación',
              icon: const Icon(Icons.refresh_rounded),
            ),
          ],
        ),
        Text(
          'Orientación privada para tu postulación',
          style: AppTextStyles.poppins(
            size: 10.5.sp,
            color: AppColors.primaryDark,
          ),
        ),
        SizedBox(height: 10.h),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: [
            _CoachCountBadge(
              label: 'Con evidencia: ${coach.availableCount}',
              color: AppColors.success,
              bg: AppColors.successSoft,
            ),
            _CoachCountBadge(
              label: 'Por completar: ${coach.gapCount}',
              color: AppColors.warning,
              bg: AppColors.warningSoft,
            ),
          ],
        ),
        TextButton(
          onPressed: () => _openCoachPanel(context, coach, jobId: jobId),
          child: const Text('Ver orientación'),
        ),
      ],
    ),
  );
}

void _openCoachPanel(
  BuildContext context,
  ApplicationCoach coach, {
  String? jobId,
}) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) {
      var filter = 0;
      final panel = StatefulBuilder(
        builder: (context, setModalState) {
          final rows = coach.rows
              .where(
                (row) =>
                    filter == 0 || (filter == 1 ? row.isAvailable : row.hasGap),
              )
              .toList();
          return FractionallySizedBox(
            heightFactor: 0.9,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Orientación para tu postulación',
                          style: AppTextStyles.poppins(
                            size: 16.sp,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Cerrar orientación',
                        onPressed: () => Navigator.pop(context),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  Text(
                    'Esta orientación es privada y no limita tu derecho a postular.',
                    style: AppTextStyles.poppins(size: 11.sp),
                  ),
                  if (coach.disclaimer.isNotEmpty)
                    Text(
                      coach.disclaimer,
                      style: AppTextStyles.poppins(
                        size: 10.sp,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    children: [
                      for (final item in [
                        (0, 'Todos'),
                        (1, 'Con evidencia'),
                        (2, 'Por completar'),
                      ])
                        ChoiceChip(
                          label: Text(item.$2),
                          selected: filter == item.$1,
                          onSelected: (_) =>
                              setModalState(() => filter = item.$1),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Expanded(
                    child: rows.isEmpty
                        ? const Center(
                            child: Text('No hay requisitos en esta categoría.'),
                          )
                        : ListView.builder(
                            itemCount: rows.length,
                            itemBuilder: (context, index) {
                              final row = rows[index];
                              return Card(
                                child: ExpansionTile(
                                  key: ValueKey('${filter}_$index'),
                                  leading: Icon(
                                    row.isAvailable
                                        ? Icons.check_circle_outline
                                        : Icons.help_outline,
                                    color: row.isAvailable
                                        ? AppColors.success
                                        : AppColors.warning,
                                  ),
                                  title: Text(
                                    row.requirement,
                                    style: AppTextStyles.poppins(
                                      size: 12.sp,
                                      weight: FontWeight.w700,
                                    ),
                                  ),
                                  subtitle: Text(
                                    row.statusLabel,
                                    style: AppTextStyles.poppins(size: 10.sp),
                                  ),
                                  childrenPadding: const EdgeInsets.fromLTRB(
                                    16,
                                    0,
                                    16,
                                    14,
                                  ),
                                  children: [
                                    if (row.evidence.isNotEmpty)
                                      Align(
                                        alignment: Alignment.centerLeft,
                                        child: Text(row.evidence),
                                      ),
                                    if (row.preparationAction.isNotEmpty)
                                      Align(
                                        alignment: Alignment.centerLeft,
                                        child: Text(row.preparationAction),
                                      ),
                                  ],
                                ),
                              );
                            },
                          ),
                  ),
                ],
              ),
            ),
          );
        },
      );
      if (jobId == null) return panel;
      var closeScheduled = false;
      return Consumer(
        builder: (context, ref, _) {
          void closePanel() {
            if (closeScheduled) return;
            closeScheduled = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (context.mounted &&
                  ModalRoute.of(context)?.isCurrent == true) {
                Navigator.of(context).pop();
              }
            });
          }

          ref.listen(sessionProvider, (previous, next) {
            if (previous != null &&
                previous.asData?.value != next.asData?.value) {
              closePanel();
            }
          });
          ref.listen(studentProfileProvider, (previous, next) {
            if (previous != null &&
                previous.asData?.value != next.asData?.value) {
              closePanel();
            }
          });
          return panel;
        },
      );
    },
  );
}

class _CoachCountBadge extends StatelessWidget {
  const _CoachCountBadge({
    required this.label,
    required this.color,
    required this.bg,
  });

  final String label;
  final Color color;
  final Color bg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 10.5.sp,
          weight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}

class _CoachSourceBadge extends StatelessWidget {
  const _CoachSourceBadge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 9.5.sp,
          weight: FontWeight.w800,
          color: AppColors.primaryDark,
        ),
      ),
    );
  }
}

BoxDecoration _coachDecoration() {
  return BoxDecoration(
    color: AppColors.primarySurface,
    borderRadius: BorderRadius.circular(20.r),
    border: Border.all(color: AppColors.primaryLight),
  );
}

class _Header extends StatelessWidget {
  const _Header({required this.job});
  final StudentRecommendedJob job;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.fromLTRB(22, 22, 22, 24),
    decoration: BoxDecoration(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      gradient: AppDecorations.primaryGradient,
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: .16),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                job.opportunityTypeLabel,
                style: AppTextStyles.caption.copyWith(color: Colors.white),
              ),
            ),
          ],
        ),
        const SizedBox(height: 24),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CircleAvatar(
              radius: 30,
              backgroundColor: Colors.white,
              foregroundImage: job.companyLogoUrl.isEmpty
                  ? null
                  : NetworkImage(
                      job.companyLogoUrl,
                      headers: flutterImageHeaders,
                    ),
              child: Text(
                job.companyInitials,
                style: AppTextStyles.title.copyWith(color: AppColors.primary),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    job.companyName,
                    style: AppTextStyles.heading2.copyWith(color: Colors.white),
                  ),
                  if (job.companySector.isNotEmpty) ...[
                    const SizedBox(height: 7),
                    Text(
                      job.companySector,
                      style: AppTextStyles.caption.copyWith(
                        color: Colors.white.withValues(alpha: .85),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ],
    ),
  );
}

class _MatchSection extends StatelessWidget {
  const _MatchSection({required this.reasons});

  final List<String> reasons;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Icon(Icons.insights_rounded, size: 15.sp, color: AppColors.primary),
            SizedBox(width: 6.w),
            Text(
              'Puntos en común con tu perfil',
              style: AppTextStyles.poppins(
                size: 13.sp,
                weight: FontWeight.w700,
              ),
            ),
          ],
        ),
        if (reasons.isNotEmpty) ...<Widget>[
          SizedBox(height: 10.h),
          Wrap(
            spacing: 6.w,
            runSpacing: 6.h,
            children: reasons
                .take(5)
                .map(
                  (r) => Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 9.w,
                      vertical: 5.h,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                    child: Text(
                      r,
                      style: AppTextStyles.poppins(
                        size: 10.sp,
                        weight: FontWeight.w600,
                        color: AppColors.primaryDark,
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
        ],
      ],
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _SkillsRow — fila de chips de habilidades (coincidentes o faltantes)
// ═══════════════════════════════════════════════════════════════════════════
class _SkillsRow extends StatelessWidget {
  const _SkillsRow({
    required this.label,
    required this.skills,
    required this.bgColor,
    required this.textColor,
    required this.icon,
  });

  final String label;
  final List<String> skills;
  final Color bgColor;
  final Color textColor;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Icon(icon, size: 14.sp, color: textColor),
            SizedBox(width: 6.w),
            Text(
              label,
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w600,
                color: textColor,
              ),
            ),
          ],
        ),
        SizedBox(height: 8.h),
        Wrap(
          spacing: 6.w,
          runSpacing: 6.h,
          children: skills
              .map(
                (s) => Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 10.w,
                    vertical: 5.h,
                  ),
                  decoration: BoxDecoration(
                    color: bgColor,
                    borderRadius: BorderRadius.circular(999.r),
                  ),
                  child: Text(
                    s,
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      weight: FontWeight.w500,
                      color: textColor,
                    ),
                  ),
                ),
              )
              .toList(),
        ),
      ],
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _ApplyButton — CTA principal con flujo de postulación
// ═══════════════════════════════════════════════════════════════════════════
class _ApplyButton extends ConsumerStatefulWidget {
  const _ApplyButton({
    required this.jobId,
    required this.jobTitle,
    required this.jobVersionId,
    required this.initialHasApplied,
    required this.isAcceptingApplications,
    required this.closedReason,
    required this.onVersionChanged,
    this.useWebV2 = false,
    this.internship,
  });

  final String jobId;
  final String jobTitle;
  final String? jobVersionId;
  final bool initialHasApplied;
  final bool isAcceptingApplications;
  final String closedReason;
  final Future<void> Function(String message) onVersionChanged;
  final bool useWebV2;
  final InternshipApplyOptions? internship;

  @override
  ConsumerState<_ApplyButton> createState() => _ApplyButtonState();
}

class _ApplyButtonState extends ConsumerState<_ApplyButton> {
  bool _isApplying = false;
  bool _reviewing = false;
  JobApplicationResult? _webResult;
  bool _hasPendingAttempt = false;
  late bool _hasApplied;

  @override
  void initState() {
    super.initState();
    _hasApplied = widget.initialHasApplied;
  }

  bool get _isWebFlow => widget.useWebV2 || kIsWeb;

  Future<void> _onTap() async {
    if (_reviewing ||
        _isApplying ||
        _hasApplied ||
        !widget.isAcceptingApplications ||
        widget.internship?.eligible == false) {
      return;
    }
    if (_isWebFlow) {
      await _reviewOnWeb();
      return;
    }

    try {
      if (await ref
          .read(studentJobApplicationProvider)
          .hasPendingAttempt(widget.jobId)) {
        if (!mounted) return;
        setState(() => _hasPendingAttempt = true);
        await _resolvePending();
        return;
      }
    } catch (_) {
      if (!mounted) return;
      _showFeedback(
        const JobApplicationResult(
          success: false,
          message:
              'No se pudo comprobar el intento guardado. Intenta nuevamente.',
          alreadyApplied: false,
        ),
      );
      return;
    }
    if (!mounted) return;
    final enrollmentId = await _chooseInternshipEnrollment();
    if (!mounted || (widget.internship != null && enrollmentId == null)) return;
    final hasCv =
        ref
            .read(studentProfileProvider)
            .whenOrNull(data: (p) => p.cvUrl?.isNotEmpty == true) ??
        false;

    if (!mounted) return;

    if (hasCv) {
      final confirmed = await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
        ),
        builder: (_) => const _ConfirmApplicationSheet(),
      );
      if (confirmed == true && mounted) {
        await _submit(internshipEnrollmentId: enrollmentId);
      }
    } else {
      final file = await showModalBottomSheet<SelectedCv?>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
        ),
        builder: (_) => const _UploadCvSheet(),
      );
      if (file != null && mounted) {
        await _submitWithFile(file, internshipEnrollmentId: enrollmentId);
      }
    }
  }

  Future<void> _reviewOnWeb() async {
    final token = ref.read(sessionProvider).asData?.value;
    final service = ref.read(studentJobApplicationProvider);
    bool current() =>
        mounted && ref.read(sessionProvider).asData?.value == token;
    setState(() {
      _reviewing = true;
      _webResult = null;
    });
    try {
      if (await service.hasPendingAttempt(widget.jobId)) {
        if (!current()) return;
        setState(() => _hasPendingAttempt = true);
        await _resolvePending();
        return;
      }
      if (!await service.canApply()) {
        if (current()) {
          _showFeedback(
            const JobApplicationResult(
              success: false,
              message:
                  'Tu cuenta aún no está habilitada para enviar postulaciones.',
              alreadyApplied: false,
            ),
          );
        }
        return;
      }
      if (!current()) return;
      final enrollmentId = await _chooseInternshipEnrollment();
      if (!current() || (widget.internship != null && enrollmentId == null)) {
        return;
      }
      final profile = await ref.read(studentProfileProvider.future);
      if (!mounted || !current()) return;
      final review = await showDialog<ApplicationCvReview>(
        context: context,
        builder: (_) => WebApplicationReview(
          profileDocumentId: profile.currentCvDocumentId,
          jobTitle: widget.jobTitle,
        ),
      );
      if (review == null || !current()) return;
      final file = review.file;
      if (file == null) {
        await _submit(
          reviewedCvDocumentId: review.documentId,
          internshipEnrollmentId: enrollmentId,
        );
      } else {
        await _submitWithFile(file, internshipEnrollmentId: enrollmentId);
      }
    } catch (_) {
      if (current()) {
        _showFeedback(
          const JobApplicationResult(
            success: false,
            message:
                'No pudimos verificar tu sesión o elegibilidad. Intenta nuevamente.',
            alreadyApplied: false,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _reviewing = false);
    }
  }

  Future<String?> _chooseInternshipEnrollment() async {
    final options = widget.internship;
    if (options == null) return null;
    final token = ref.read(sessionProvider).asData?.value;
    final available = options.enrollments
        .where((row) => !row.completed)
        .toList();
    final result = available.length == 1
        ? available.single.id
        : await chooseInternshipEnrollment(context, options.enrollments);
    return mounted && ref.read(sessionProvider).asData?.value == token
        ? result
        : null;
  }

  Future<void> _submit({
    String? reviewedCvDocumentId,
    String? internshipEnrollmentId,
  }) async {
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _isApplying = true);
    final result = await ref
        .read(studentJobApplicationProvider)
        .applyToJob(
          widget.jobId,
          jobVersionId: widget.jobVersionId,
          reviewedCvDocumentId: reviewedCvDocumentId,
          internshipEnrollmentId: internshipEnrollmentId,
        );
    if (!mounted) return;
    if (ref.read(sessionProvider).asData?.value != owner) {
      setState(() => _isApplying = false);
      return;
    }
    setState(() {
      _isApplying = false;
      _hasPendingAttempt = result.pendingAttempt;
      if (result.success || result.alreadyApplied) _hasApplied = true;
    });
    if (result.success) {
      if (_isWebFlow) {
        _showFeedback(result);
        return;
      }
      HapticFeedback.lightImpact();
      await Future.delayed(const Duration(milliseconds: 120));
      if (!mounted) return;
      HapticFeedback.mediumImpact();
      await Future.delayed(const Duration(milliseconds: 80));
      if (!mounted) return;
      HapticFeedback.lightImpact();
      if (mounted) await _showSuccessScreen();
    } else if (result.versionChanged) {
      await widget.onVersionChanged(result.message);
    } else {
      _showFeedback(result);
    }
  }

  Future<void> _submitWithFile(
    SelectedCv file, {
    String? internshipEnrollmentId,
  }) async {
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _isApplying = true);
    final result = await ref
        .read(studentJobApplicationProvider)
        .applyToJobWithCvFile(
          widget.jobId,
          file,
          jobVersionId: widget.jobVersionId,
          internshipEnrollmentId: internshipEnrollmentId,
        );
    if (!mounted) return;
    if (ref.read(sessionProvider).asData?.value != owner) {
      setState(() => _isApplying = false);
      return;
    }
    setState(() {
      _isApplying = false;
      _hasPendingAttempt = result.pendingAttempt;
      if (result.success || result.alreadyApplied) _hasApplied = true;
    });
    if (result.success) {
      if (_isWebFlow) {
        _showFeedback(result);
        return;
      }
      HapticFeedback.lightImpact();
      await Future.delayed(const Duration(milliseconds: 120));
      if (!mounted) return;
      HapticFeedback.mediumImpact();
      await Future.delayed(const Duration(milliseconds: 80));
      if (!mounted) return;
      HapticFeedback.lightImpact();
      if (mounted) await _showSuccessScreen();
    } else if (result.versionChanged) {
      await widget.onVersionChanged(result.message);
    } else {
      _showFeedback(result);
    }
  }

  Future<void> _resolvePending() async {
    if (_isApplying) return;
    final ownerBeforeDialog = ref.read(sessionProvider).asData?.value;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Resolver intento pendiente'),
        content: const Text(
          'Comprobaremos si tu postulación se completó. Si no existe, cancelaremos este intento para que puedas revisar la oportunidad y confirmar otro envío. Esta acción no envía otra postulación.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Volver'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Resolver intento'),
          ),
        ],
      ),
    );
    if (confirmed != true ||
        !mounted ||
        ref.read(sessionProvider).asData?.value != ownerBeforeDialog) {
      return;
    }
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _isApplying = true);
    final result = await ref
        .read(studentJobApplicationProvider)
        .resolvePendingAttempt(widget.jobId);
    if (!mounted) return;
    if (ref.read(sessionProvider).asData?.value != owner) {
      setState(() => _isApplying = false);
      return;
    }
    setState(() {
      _isApplying = false;
      _hasPendingAttempt = result.pendingAttempt;
      if (result.success) _hasApplied = true;
    });
    if (result.success) {
      if (_isWebFlow) {
        _showFeedback(result);
      } else {
        await _showSuccessScreen();
      }
    } else if (result.versionChanged) {
      await widget.onVersionChanged(result.message);
    } else {
      _showFeedback(result);
    }
  }

  Future<void> _showSuccessScreen() async {
    await Navigator.of(context).push(
      PageRouteBuilder<void>(
        opaque: true,
        pageBuilder: (_, _, _) => const _ApplicationSuccessPage(),
        transitionsBuilder: (context, animation, secondary, child) =>
            AppPageTransition(
              animation: animation,
              secondary: secondary,
              kind: MotionKind.success,
              child: child,
            ),
        transitionDuration: const Duration(milliseconds: 520),
      ),
    );
  }

  void _showFeedback(JobApplicationResult result) {
    if (_isWebFlow) {
      setState(() => _webResult = result);
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          result.message,
          style: AppTextStyles.poppins(size: 13.sp, color: Colors.white),
        ),
        backgroundColor: result.success ? AppColors.success : Colors.redAccent,
        behavior: SnackBarBehavior.floating,
        margin: EdgeInsets.fromLTRB(16.w, 0, 16.w, 16.h),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12.r),
        ),
        duration: const Duration(seconds: 4),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final options = widget.internship;
    if (!_hasApplied && !_hasPendingAttempt && options?.eligible == false) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(options?.message ?? 'La pasantía requiere revisión.'),
          if (options?.applicationId case final String id)
            TextButton(
              onPressed: () => GoRouter.maybeOf(
                context,
              )?.push('/student-application-detail/${Uri.encodeComponent(id)}'),
              child: const Text('Ver seguimiento de pasantía'),
            ),
        ],
      );
    }
    if (_isWebFlow) {
      final result = _webResult;
      final busy = _reviewing || _isApplying;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_hasApplied) ...[
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: const Color(0xFFE9F5EE),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppAdaptiveTokens.v2Line),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      'Postulación enviada',
                      style: v2_styles.AppTextStyles.poppins(
                        size: 18,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Ink,
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    result?.message ??
                        'Puedes seguir su avance desde tu historial de postulaciones.',
                    style: v2_styles.AppTextStyles.poppins(
                      size: 13.5,
                      color: AppAdaptiveTokens.v2Muted,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 14),
                  FilledButton(
                    style: v2PrimaryButtonStyle(),
                    onPressed: () => GoRouter.maybeOf(
                      context,
                    )?.go('/student-dashboard?tab=apps'),
                    child: const Text('Ver mis postulaciones'),
                  ),
                ],
              ),
            ),
          ] else ...[
            if (result != null) ...[
              Semantics(
                liveRegion: true,
                child: Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.error.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: AppColors.error.withValues(alpha: 0.25),
                    ),
                  ),
                  child: Text(
                    result.message,
                    style: v2_styles.AppTextStyles.poppins(
                      size: 13,
                      color: AppColors.error,
                      weight: FontWeight.w500,
                      height: 1.4,
                    ),
                  ),
                ),
              ),
            ],
            if (_hasPendingAttempt || widget.isAcceptingApplications)
              FilledButton(
                style: v2PrimaryButtonStyle(),
                onPressed: busy
                    ? null
                    : (_hasPendingAttempt ? _resolvePending : _onTap),
                child: Text(
                  _isApplying
                      ? 'Procesando postulación…'
                      : _reviewing
                      ? 'Comprobando elegibilidad…'
                      : _hasPendingAttempt
                      ? 'Resolver intento pendiente'
                      : 'Postularme',
                ),
              )
            else
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppAdaptiveTokens.v2Canvas,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppAdaptiveTokens.v2Line),
                ),
                child: Text(
                  widget.closedReason,
                  style: v2_styles.AppTextStyles.poppins(
                    size: 13,
                    weight: FontWeight.w500,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ),
          ],
        ],
      );
    }

    if (_hasApplied) {
      return Container(
        width: double.infinity,
        height: 50.h,
        decoration: BoxDecoration(
          color: AppColors.successSoft,
          borderRadius: BorderRadius.circular(14.r),
          border: Border.all(color: AppColors.success.withValues(alpha: 0.35)),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Icon(
              Icons.check_circle_rounded,
              color: AppColors.success,
              size: 18.sp,
            ),
            SizedBox(width: 8.w),
            Text(
              'Ya postulado',
              style: AppTextStyles.poppins(
                size: 14.sp,
                weight: FontWeight.w700,
                color: AppColors.success,
              ),
            ),
          ],
        ),
      );
    }

    if (_hasPendingAttempt) {
      return OutlinedButton.icon(
        onPressed: _isApplying ? null : _resolvePending,
        icon: const Icon(Icons.sync),
        label: Text(
          _isApplying ? 'Comprobando...' : 'Resolver intento pendiente',
        ),
      );
    }

    if (!widget.isAcceptingApplications) {
      return Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(vertical: 14.h, horizontal: 16.w),
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(14.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.lock_clock_rounded,
              color: AppColors.textSecondary,
              size: 18.sp,
            ),
            SizedBox(width: 8.w),
            Text(
              widget.closedReason,
              style: AppTextStyles.poppins(
                size: 14.sp,
                weight: FontWeight.w700,
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ),
      );
    }

    return GestureDetector(
      onTap: _isApplying ? null : _onTap,
      child: Container(
        width: double.infinity,
        height: 50.h,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: <Color>[
              _isApplying
                  ? AppColors.primaryDark.withValues(alpha: 0.6)
                  : AppColors.primaryDark,
              _isApplying
                  ? AppColors.primary.withValues(alpha: 0.6)
                  : AppColors.primary,
            ],
            begin: Alignment.centerLeft,
            end: Alignment.centerRight,
          ),
          borderRadius: BorderRadius.circular(14.r),
        ),
        child: _isApplying
            ? Center(
                child: SizedBox(
                  width: 22.w,
                  height: 22.w,
                  child: const CircularProgressIndicator(
                    color: Colors.white,
                    strokeWidth: 2.5,
                  ),
                ),
              )
            : Center(
                child: Text(
                  'Postularme',
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _ConfirmApplicationSheet — bottom sheet de confirmación
// ═══════════════════════════════════════════════════════════════════════════
class _ConfirmApplicationSheet extends StatelessWidget {
  const _ConfirmApplicationSheet();

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(24.w, 28.h, 24.w, 20.h),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Container(
                  padding: EdgeInsets.all(8.w),
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: Icon(
                    Icons.send_rounded,
                    color: AppColors.primary,
                    size: 20.sp,
                  ),
                ),
                SizedBox(width: 12.w),
                Text(
                  'Confirmar postulación',
                  style: AppTextStyles.poppins(
                    size: 16.sp,
                    weight: FontWeight.w700,
                  ),
                ),
              ],
            ),
            SizedBox(height: 16.h),
            Text(
              'Tu CV y perfil serán enviados a la empresa. El equipo de selección revisará tu candidatura y te contactará si eres seleccionado.',
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
                height: 1.55,
              ),
            ),
            SizedBox(height: 28.h),
            GestureDetector(
              onTap: () => Navigator.pop(context, true),
              child: Container(
                width: double.infinity,
                height: 50.h,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: <Color>[Color(0xFF0A6E7A), Color(0xFF0099A8)],
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                  ),
                  borderRadius: BorderRadius.circular(14.r),
                ),
                alignment: Alignment.center,
                child: Text(
                  'Enviar postulación',
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
            ),
            SizedBox(height: 10.h),
            SizedBox(
              width: double.infinity,
              height: 44.h,
              child: TextButton(
                onPressed: () => Navigator.pop(context, false),
                child: Text(
                  'Cancelar',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _UploadCvSheet — bottom sheet para adjuntar un CV
// ═══════════════════════════════════════════════════════════════════════════
class _UploadCvSheet extends StatefulWidget {
  const _UploadCvSheet();

  @override
  State<_UploadCvSheet> createState() => _UploadCvSheetState();
}

class _UploadCvSheetState extends State<_UploadCvSheet> {
  bool _picking = false;

  Future<void> _pickFile() async {
    setState(() => _picking = true);
    try {
      final file = await pickCv();
      if (!mounted) return;
      if (file != null) {
        Navigator.pop(context, file);
        return;
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              error.toString().replaceFirst('FormatException: ', ''),
            ),
          ),
        );
      }
    }
    if (mounted) setState(() => _picking = false);
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(24.w, 28.h, 24.w, 20.h),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Container(
                  padding: EdgeInsets.all(8.w),
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: Icon(
                    Icons.upload_file_rounded,
                    color: AppColors.primary,
                    size: 20.sp,
                  ),
                ),
                SizedBox(width: 12.w),
                Text(
                  'Sube tu CV para postular',
                  style: AppTextStyles.poppins(
                    size: 16.sp,
                    weight: FontWeight.w700,
                  ),
                ),
              ],
            ),
            SizedBox(height: 16.h),
            Text(
              'Para postularte a esta vacante necesitas adjuntar un CV en PDF, DOCX, JPG, JPEG o PNG de hasta 5 MB. Será enviado directamente a la empresa.',
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
                height: 1.55,
              ),
            ),
            SizedBox(height: 28.h),
            GestureDetector(
              onTap: _picking ? null : _pickFile,
              child: Container(
                width: double.infinity,
                height: 50.h,
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: <Color>[
                      _picking
                          ? const Color(0xFF0A6E7A).withValues(alpha: 0.6)
                          : const Color(0xFF0A6E7A),
                      _picking
                          ? const Color(0xFF0099A8).withValues(alpha: 0.6)
                          : const Color(0xFF0099A8),
                    ],
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                  ),
                  borderRadius: BorderRadius.circular(14.r),
                ),
                child: _picking
                    ? Center(
                        child: SizedBox(
                          width: 22.w,
                          height: 22.w,
                          child: const CircularProgressIndicator(
                            color: Colors.white,
                            strokeWidth: 2.5,
                          ),
                        ),
                      )
                    : Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: <Widget>[
                          Icon(
                            Icons.description_outlined,
                            color: Colors.white,
                            size: 18.sp,
                          ),
                          SizedBox(width: 8.w),
                          Text(
                            'Seleccionar CV',
                            style: AppTextStyles.poppins(
                              size: 14.sp,
                              weight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
              ),
            ),
            SizedBox(height: 10.h),
            SizedBox(
              width: double.infinity,
              height: 44.h,
              child: TextButton(
                onPressed: () => Navigator.pop(context),
                child: Text(
                  'Cancelar',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _ApplicationSuccessPage — pantalla completa tras postulación exitosa.
// Fase 1: Lottie centrada en pantalla completa.
// Fase 2: Contenido con mascota y datos, entra con slide+fade.
// ═══════════════════════════════════════════════════════════════════════════
class _ApplicationSuccessPage extends StatefulWidget {
  const _ApplicationSuccessPage();

  @override
  State<_ApplicationSuccessPage> createState() =>
      _ApplicationSuccessPageState();
}

class _ApplicationSuccessPageState extends State<_ApplicationSuccessPage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _lottieCtrl;
  bool _showContent = false;

  @override
  void initState() {
    super.initState();
    _lottieCtrl = AnimationController(vsync: this);
  }

  @override
  void dispose() {
    _lottieCtrl.dispose();
    super.dispose();
  }

  void _onLottieLoaded(LottieComposition composition) {
    _lottieCtrl
      ..duration = composition.duration
      ..forward().whenComplete(() {
        if (mounted) setState(() => _showContent = true);
      });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: <Color>[Color(0xFFE0F7FA), Colors.white],
            stops: <double>[0.0, 0.4],
          ),
        ),
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 500),
          switchInCurve: Curves.easeOutCubic,
          switchOutCurve: Curves.easeIn,
          transitionBuilder: (Widget child, Animation<double> animation) {
            final slide =
                Tween<Offset>(
                  begin: const Offset(0, 0.08),
                  end: Offset.zero,
                ).animate(
                  CurvedAnimation(
                    parent: animation,
                    curve: Curves.easeOutCubic,
                  ),
                );
            return SlideTransition(
              position: slide,
              child: FadeTransition(opacity: animation, child: child),
            );
          },
          child: _showContent
              ? const _SuccessContent(key: ValueKey<String>('success-content'))
              : _LottiePhase(
                  key: const ValueKey<String>('lottie-phase'),
                  controller: _lottieCtrl,
                  onLoaded: _onLottieLoaded,
                ),
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _LottiePhase — primera fase: animación en fondo degradado radial
// ═══════════════════════════════════════════════════════════════════════════
class _LottiePhase extends StatelessWidget {
  const _LottiePhase({
    super.key,
    required this.controller,
    required this.onLoaded,
  });

  final AnimationController controller;
  final void Function(LottieComposition) onLoaded;

  @override
  Widget build(BuildContext context) {
    return SizedBox.expand(
      child: Container(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment.center,
            radius: 1.2,
            colors: <Color>[Color(0xFFE0F7FA), Colors.white],
            stops: <double>[0.0, 1.0],
          ),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Lottie.asset(
              'assets/lottie/application_success.json',
              controller: controller,
              onLoaded: onLoaded,
              width: 280.w,
              height: 280.w,
              fit: BoxFit.contain,
            ),
            SizedBox(height: 28.h),
            Text(
              '¡Postulación enviada!',
              style: AppTextStyles.poppins(
                size: 20.sp,
                weight: FontWeight.w800,
                color: const Color(0xFF0A6E7A),
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              'Preparando tu confirmación…',
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _SuccessContent — segunda fase: mascota + animaciones escalonadas por elemento
// ═══════════════════════════════════════════════════════════════════════════
class _SuccessContent extends StatefulWidget {
  const _SuccessContent({super.key});

  @override
  State<_SuccessContent> createState() => _SuccessContentState();
}

class _SuccessContentState extends State<_SuccessContent>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 800),
    );
    // Espera a que el AnimatedSwitcher esté a mitad de su transición
    Future.delayed(const Duration(milliseconds: 200), () {
      if (mounted) _ctrl.forward();
    });
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Animation<double> _fadeAt(double start, double end) => CurvedAnimation(
    parent: _ctrl,
    curve: Interval(start, end, curve: Curves.easeOut),
  );

  Animation<Offset> _slideAt(double start, double end) =>
      Tween<Offset>(begin: const Offset(0, 0.06), end: Offset.zero).animate(
        CurvedAnimation(
          parent: _ctrl,
          curve: Interval(start, end, curve: Curves.easeOutCubic),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          // Botón cerrar — esquina superior derecha
          Align(
            alignment: Alignment.topRight,
            child: Padding(
              padding: EdgeInsets.fromLTRB(0, 12.h, 16.w, 0),
              child: GestureDetector(
                onTap: () => Navigator.of(context).pop(),
                child: Container(
                  width: 36.w,
                  height: 36.w,
                  decoration: BoxDecoration(
                    color: AppColors.surfaceVariant,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.close_rounded,
                    size: 18.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          ),

          // Mascota — sin bounding box rígido, respira a 82% del ancho
          Expanded(
            child: FadeTransition(
              opacity: _fadeAt(0.0, 0.35),
              child: SlideTransition(
                position: _slideAt(0.0, 0.35),
                child: Align(
                  alignment: Alignment.center,
                  child: FractionallySizedBox(
                    widthFactor: 0.82,
                    child: Image.asset(
                      'assets/images/success_application.png',
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
              ),
            ),
          ),

          // Contenido textual — anclado abajo
          SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(24.w, 16.h, 24.w, 32.h),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // Píldora de estado
                FadeTransition(
                  opacity: _fadeAt(0.1, 0.38),
                  child: SlideTransition(
                    position: _slideAt(0.1, 0.38),
                    child: Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 12.w,
                        vertical: 6.h,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primarySurface,
                        borderRadius: BorderRadius.circular(999.r),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Container(
                            width: 6.w,
                            height: 6.w,
                            decoration: const BoxDecoration(
                              color: AppColors.primary,
                              shape: BoxShape.circle,
                            ),
                          ),
                          SizedBox(width: 6.w),
                          Text(
                            'Pendiente de revisión',
                            style: AppTextStyles.poppins(
                              size: 11.sp,
                              weight: FontWeight.w700,
                              color: AppColors.primaryDark,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 14.h),

                // Título
                FadeTransition(
                  opacity: _fadeAt(0.22, 0.52),
                  child: SlideTransition(
                    position: _slideAt(0.22, 0.52),
                    child: Text(
                      '¡Felicidades\npor postularte!',
                      style: AppTextStyles.poppins(
                        size: 28.sp,
                        weight: FontWeight.w800,
                        height: 1.1,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 10.h),

                // Descripción
                FadeTransition(
                  opacity: _fadeAt(0.36, 0.62),
                  child: SlideTransition(
                    position: _slideAt(0.36, 0.62),
                    child: Text(
                      'Tu postulación fue enviada correctamente. La empresa revisará tu perfil y CV pronto.',
                      style: AppTextStyles.poppins(
                        size: 14.sp,
                        color: AppColors.textSecondary,
                        height: 1.55,
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 22.h),

                // Timeline del proceso de postulación
                FadeTransition(
                  opacity: _fadeAt(0.5, 0.78),
                  child: SlideTransition(
                    position: _slideAt(0.5, 0.78),
                    child: const _ApplicationTimeline(),
                  ),
                ),
                SizedBox(height: 20.h),

                // CTA principal
                FadeTransition(
                  opacity: _fadeAt(0.65, 0.95),
                  child: SlideTransition(
                    position: _slideAt(0.65, 0.95),
                    child: GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: Container(
                        width: double.infinity,
                        height: 50.h,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: <Color>[
                              Color(0xFF0A6E7A),
                              Color(0xFF0099A8),
                            ],
                            begin: Alignment.centerLeft,
                            end: Alignment.centerRight,
                          ),
                          borderRadius: BorderRadius.circular(14.r),
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          'Volver a vacantes',
                          style: AppTextStyles.poppins(
                            size: 14.sp,
                            weight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ),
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

// ═══════════════════════════════════════════════════════════════════════════
// _ApplicationTimeline — tres pasos visuales del proceso de postulación
// ═══════════════════════════════════════════════════════════════════════════
class _ApplicationTimeline extends StatelessWidget {
  const _ApplicationTimeline();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: <Widget>[
          _TimelineStep(
            icon: Icons.check_circle_rounded,
            iconColor: AppColors.success,
            iconBg: AppColors.successSoft,
            label: 'Postulación enviada',
            sublabel: 'Tu CV fue enviado correctamente',
            isCompleted: true,
          ),
          _TimelineStep(
            icon: Icons.manage_search_rounded,
            iconColor: AppColors.primary,
            iconBg: AppColors.primarySurface,
            label: 'En revisión',
            sublabel: 'La empresa revisará tu perfil',
            isCurrent: true,
          ),
          _TimelineStep(
            icon: Icons.celebration_rounded,
            iconColor: AppColors.textSecondary,
            iconBg: AppColors.surfaceVariant,
            label: 'Resultado',
            sublabel: 'Recibirás una respuesta pronto',
            isLast: true,
          ),
        ],
      ),
    );
  }
}

class _TimelineStep extends StatelessWidget {
  const _TimelineStep({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.label,
    required this.sublabel,
    this.isCompleted = false,
    this.isCurrent = false,
    this.isLast = false,
  });

  final IconData icon;
  final Color iconColor;
  final Color iconBg;
  final String label;
  final String sublabel;
  final bool isCompleted;
  final bool isCurrent;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        // Columna izquierda: icono + línea conectora
        Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              width: 36.w,
              height: 36.w,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(10.r),
              ),
              child: Icon(icon, size: 18.sp, color: iconColor),
            ),
            if (!isLast)
              Container(
                width: 2,
                height: 24.h,
                margin: EdgeInsets.symmetric(vertical: 3.h),
                decoration: BoxDecoration(
                  color: isCompleted
                      ? AppColors.success.withValues(alpha: 0.3)
                      : AppColors.border,
                  borderRadius: BorderRadius.circular(1),
                ),
              ),
          ],
        ),
        SizedBox(width: 12.w),
        // Texto
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: isLast ? 0 : 16.h, top: 6.h),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  label,
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: isCurrent ? FontWeight.w700 : FontWeight.w600,
                    color: isCurrent
                        ? AppColors.primaryDark
                        : isCompleted
                        ? AppColors.success
                        : AppColors.textSecondary,
                  ),
                ),
                SizedBox(height: 2.h),
                Text(
                  sublabel,
                  style: AppTextStyles.poppins(
                    size: 11.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// _Initials — fallback cuando no hay logo de empresa
// ═══════════════════════════════════════════════════════════════════════════
