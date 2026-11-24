import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart'
    show catalogDate, catalogSalary;
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/public_company_link.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Estado compartido opcional de selección rápida para comparar desde detalle o catálogo V2.
final v2CompareSlotProvider = NotifierProvider<V2CompareSlotNotifier, List<String>>(
  V2CompareSlotNotifier.new,
);

class V2CompareSlotNotifier extends Notifier<List<String>> {
  @override
  List<String> build() => const [];

  void setSlots(List<String> ids) {
    final clean = ids.where((e) => e.trim().isNotEmpty).take(2).toList();
    state = clean;
  }

  /// Registra [jobId] como primera vacante o pareja pendiente. Devuelve la lista resultante.
  List<String> toggleOrSelect(String jobId) {
    final trimmed = jobId.trim();
    if (trimmed.isEmpty) return state;
    if (state.contains(trimmed)) {
      state = state.where((id) => id != trimmed).toList(growable: false);
      return state;
    }
    if (state.length >= 2) {
      state = [state.last, trimmed];
      return state;
    }
    state = [...state, trimmed];
    return state;
  }
}

/// Presentación Web V2 de `PAR-05` (`Compara tus oportunidades` y estado `Selecciona otra oportunidad`).
class V2ParticipantJobCompareView extends ConsumerStatefulWidget {
  const V2ParticipantJobCompareView({
    super.key,
    required this.jobs,
    required this.previous,
    this.useShell = true,
  });

  final List<StudentRecommendedJob?> jobs;
  final List<StudentRecommendedJob> previous;
  final bool useShell;

  @override
  ConsumerState<V2ParticipantJobCompareView> createState() =>
      _V2ParticipantJobCompareViewState();
}

class _V2ParticipantJobCompareViewState
    extends ConsumerState<V2ParticipantJobCompareView> {
  int? _removedIndex;
  bool _savingKept = false;
  bool? _savedOverride;

  void _openJob(StudentRecommendedJob? job) {
    if (job == null) return;
    final router = GoRouter.maybeOf(context);
    if (router != null) {
      router.push(
        '/student-job-detail/${Uri.encodeComponent(job.id)}',
        extra: job,
      );
    }
  }

  void _goCatalog() {
    if (GoRouter.maybeOf(context) != null) {
      context.popOrGo('/student-dashboard?tab=vacancies&view=explore');
    }
  }

  Future<void> _toggleSave(StudentRecommendedJob job) async {
    if (_savingKept) return;
    setState(() => _savingKept = true);
    try {
      final res = await ref
          .read(studentSavedJobsProvider.notifier)
          .toggleSaved(job.id);
      if (!mounted) return;
      ref.invalidate(studentRecommendationsProvider);
      setState(() => _savedOverride = res.saved);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.saved
                ? 'Vacante guardada para después.'
                : 'Vacante retirada de tus guardadas.',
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
              fallback: 'No pudimos actualizar tus vacantes guardadas.',
            ),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _savingKept = false);
    }
  }

  String _cellValue(
    String field,
    StudentRecommendedJob? job,
    StudentRecommendedJob old,
  ) {
    if (job == null) {
      return field == 'Estado' ? 'Ya no está disponible' : 'No disponible';
    }
    final value = switch (field) {
      'Empresa' => job.companyName,
      'Ubicación' => job.location,
      'Modalidad' => job.modality,
      'Tipo' => job.opportunityTypeLabel,
      'Estado' =>
        job.isAcceptingApplications
            ? 'Recibe postulaciones'
            : 'No recibe postulaciones',
      'Horario' => job.scheduleDisplay,
      'Remuneración' => catalogSalary(job),
      'Requisitos' => job.requirements,
      'Cierre' => catalogDate(job.applicationDeadline),
      _ => '',
    };
    return value.trim().isEmpty ? 'No especificado' : value;
  }

  @override
  Widget build(BuildContext context) {
    final validPair = widget.jobs.length == 2 && widget.previous.length == 2;
    final reduced = AppMotion.reduced(context);

    Widget content;
    if (!validPair) {
      content = _SingleOrEmptyPrompt(
        remainingJob: widget.jobs.isNotEmpty
            ? (widget.jobs.first ??
                  (widget.previous.isNotEmpty ? widget.previous.first : null))
            : null,
        saving: _savingKept,
        savedOverride: _savedOverride,
        onOpenJob: _openJob,
        onToggleSave: _toggleSave,
        onGoCatalog: _goCatalog,
      );
    } else if (_removedIndex != null) {
      final keptIndex = _removedIndex == 1 ? 0 : 1;
      final kept = widget.jobs[keptIndex] ?? widget.previous[keptIndex];
      content = _SingleOrEmptyPrompt(
        remainingJob: kept,
        saving: _savingKept,
        savedOverride: _savedOverride,
        onOpenJob: _openJob,
        onToggleSave: _toggleSave,
        onGoCatalog: _goCatalog,
      );
    } else {
      content = _CompareMatrix(
        jobs: widget.jobs,
        previous: widget.previous,
        valueResolver: _cellValue,
        onOpenJob: _openJob,
        onRemoveSecond: () {
          final firstId = widget.jobs[0]?.id ?? widget.previous[0].id;
          ref.read(v2CompareSlotProvider.notifier).setSlots([firstId]);
          setState(() => _removedIndex = 1);
        },
        onGoCatalog: _goCatalog,
      );
    }

    final pageBody = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const V2ParticipantMintBanner(
          eyebrow: 'EXPLORA  /  OPORTUNIDADES',
          title: 'Encuentra oportunidades que conectan contigo.',
        ),
        const SizedBox(height: 24),
        AnimatedSwitcher(
          duration: reduced ? Duration.zero : const Duration(milliseconds: 220),
          child: KeyedSubtree(
            key: ValueKey('${validPair}_$_removedIndex'),
            child: content,
          ),
        ),
      ],
    );

    if (!widget.useShell) {
      return Padding(
        padding: const EdgeInsets.all(20),
        child: pageBody,
      );
    }

    return V2ParticipantRouteFrame(
      selectedSection: 1,
      breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  VACANTES',
      child: pageBody,
    );
  }
}

class _CompareMatrix extends StatelessWidget {
  const _CompareMatrix({
    required this.jobs,
    required this.previous,
    required this.valueResolver,
    required this.onOpenJob,
    required this.onRemoveSecond,
    required this.onGoCatalog,
  });

  final List<StudentRecommendedJob?> jobs;
  final List<StudentRecommendedJob> previous;
  final String Function(
    String field,
    StudentRecommendedJob? job,
    StudentRecommendedJob old,
  )
  valueResolver;
  final ValueChanged<StudentRecommendedJob?> onOpenJob;
  final VoidCallback onRemoveSecond;
  final VoidCallback onGoCatalog;

  static const _fields = <String>[
    'Empresa',
    'Ubicación',
    'Modalidad',
    'Tipo',
    'Estado',
    'Horario',
    'Remuneración',
    'Requisitos',
    'Cierre',
  ];

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final compact = AppWidth.fromWidth(width) == AppWidth.compact;
    final textScale = MediaQuery.textScalerOf(context).scale(14);
    final useStacked = width < 840 || textScale > 20;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'VACANTES / COMPARA TUS OPORTUNIDADES',
          style: AppTextStyles.poppins(
            size: 12,
            weight: FontWeight.w500,
            color: AppAdaptiveTokens.v2Action,
            letterSpacing: 0.4,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          'Compara tus oportunidades',
          style: AppTextStyles.poppins(
            size: compact ? 24 : 32,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2Ink,
            height: 1.25,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Dos vacantes seleccionadas. Revisa sus diferencias antes de decidir.',
          style: AppTextStyles.poppins(
            size: 14,
            color: AppAdaptiveTokens.v2Muted,
            height: 1.5,
          ),
        ),
        const SizedBox(height: 22),
        Container(
          padding: EdgeInsets.all(compact ? 14 : 24),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppAdaptiveTokens.v2Line),
          ),
          child: useStacked
              ? _StackedCompareList(
                  jobs: jobs,
                  previous: previous,
                  fields: _fields,
                  valueResolver: valueResolver,
                  onOpenJob: onOpenJob,
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            flex: 2,
                            child: Text(
                              'Oportunidad',
                              style: AppTextStyles.poppins(
                                size: 17,
                                weight: FontWeight.w600,
                                color: AppAdaptiveTokens.v2Muted,
                              ),
                            ),
                          ),
                          const SizedBox(width: 20),
                          for (var i = 0; i < 2; i++) ...[
                            if (i == 1) const SizedBox(width: 20),
                            Expanded(
                              flex: 4,
                              child: Semantics(
                                button: jobs[i] != null,
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(8),
                                  onTap: jobs[i] == null
                                      ? null
                                      : () => onOpenJob(jobs[i]),
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 2,
                                    ),
                                    child: Text(
                                      jobs[i]?.title ?? previous[i].title,
                                      style: AppTextStyles.poppins(
                                        size: 17,
                                        weight: FontWeight.w600,
                                        color: AppAdaptiveTokens.v2Ink,
                                        height: 1.35,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    for (var idx = 0; idx < _fields.length; idx++)
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: idx.isEven
                              ? AppAdaptiveTokens.v2Canvas
                              : AppColors.surface,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              flex: 2,
                              child: Text(
                                _fields[idx],
                                style: AppTextStyles.poppins(
                                  size: 14,
                                  color: AppAdaptiveTokens.v2Muted,
                                  height: 1.5,
                                ),
                              ),
                            ),
                            const SizedBox(width: 20),
                            for (var j = 0; j < 2; j++) ...[
                              if (j == 1) const SizedBox(width: 20),
                              Expanded(
                                flex: 4,
                                child: _fields[idx] == 'Empresa' &&
                                        jobs[j] != null
                                    ? PublicCompanyLink(
                                        companyId: jobs[j]!.companyId,
                                        name: jobs[j]!.companyName,
                                        child: Text(
                                          jobs[j]!.companyName,
                                          style: AppTextStyles.poppins(
                                            size: 14,
                                            weight: FontWeight.w500,
                                            color: AppAdaptiveTokens.v2Action,
                                            height: 1.5,
                                          ),
                                        ),
                                      )
                                    : SelectableText(
                                        valueResolver(
                                          _fields[idx],
                                          jobs[j],
                                          previous[j],
                                        ),
                                        style: AppTextStyles.poppins(
                                          size: 14,
                                          color: AppAdaptiveTokens.v2Ink,
                                          height: 1.5,
                                        ),
                                      ),
                              ),
                            ],
                          ],
                        ),
                      ),
                  ],
                ),
        ),
        const SizedBox(height: 22),
        Wrap(
          spacing: 16,
          runSpacing: 12,
          children: [
            FilledButton(
              style: v2PrimaryButtonStyle(),
              onPressed: jobs[0] == null ? null : () => onOpenJob(jobs[0]),
              child: const Text('Ver primera vacante'),
            ),
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: onRemoveSecond,
              child: const Text('Quitar segunda vacante'),
            ),
            if (jobs[1] != null)
              OutlinedButton(
                style: v2SecondaryButtonStyle(),
                onPressed: () => onOpenJob(jobs[1]),
                child: const Text('Ver segunda vacante'),
              ),
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: onGoCatalog,
              child: const Text('Volver al catálogo'),
            ),
          ],
        ),
      ],
    );
  }
}

class _StackedCompareList extends StatelessWidget {
  const _StackedCompareList({
    required this.jobs,
    required this.previous,
    required this.fields,
    required this.valueResolver,
    required this.onOpenJob,
  });

  final List<StudentRecommendedJob?> jobs;
  final List<StudentRecommendedJob> previous;
  final List<String> fields;
  final String Function(
    String field,
    StudentRecommendedJob? job,
    StudentRecommendedJob old,
  )
  valueResolver;
  final ValueChanged<StudentRecommendedJob?> onOpenJob;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < 2; i++) ...[
          if (i == 1) const SizedBox(height: 10),
          Container(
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
                  'OPCIÓN ${i + 1}',
                  style: AppTextStyles.poppins(
                    size: 11,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2ActionContrast,
                    letterSpacing: 0.5,
                  ),
                ),
                const SizedBox(height: 4),
                InkWell(
                  onTap: jobs[i] == null ? null : () => onOpenJob(jobs[i]),
                  child: Text(
                    jobs[i]?.title ?? previous[i].title,
                    style: AppTextStyles.poppins(
                      size: 16,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 14),
        for (var idx = 0; idx < fields.length; idx++)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: idx.isEven ? AppAdaptiveTokens.v2Canvas : AppColors.surface,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                color: AppAdaptiveTokens.v2Line.withValues(alpha: 0.6),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  fields[idx],
                  style: AppTextStyles.poppins(
                    size: 12.5,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
                const SizedBox(height: 6),
                for (var j = 0; j < 2; j++)
                  Padding(
                    padding: EdgeInsets.only(top: j == 0 ? 0 : 6),
                    child: Text(
                      'Opción ${j + 1}: ${valueResolver(fields[idx], jobs[j], previous[j])}',
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        color: AppAdaptiveTokens.v2Ink,
                        height: 1.45,
                      ),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _SingleOrEmptyPrompt extends StatelessWidget {
  const _SingleOrEmptyPrompt({
    required this.remainingJob,
    required this.saving,
    required this.savedOverride,
    required this.onOpenJob,
    required this.onToggleSave,
    required this.onGoCatalog,
  });

  final StudentRecommendedJob? remainingJob;
  final bool saving;
  final bool? savedOverride;
  final ValueChanged<StudentRecommendedJob?> onOpenJob;
  final ValueChanged<StudentRecommendedJob> onToggleSave;
  final VoidCallback onGoCatalog;

  @override
  Widget build(BuildContext context) {
    final compact =
        AppWidth.fromWidth(MediaQuery.sizeOf(context).width) == AppWidth.compact;
    final job = remainingJob;
    final isSaved = savedOverride ?? job?.saved ?? false;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'VACANTES / SELECCIONA OTRA OPORTUNIDAD',
          style: AppTextStyles.poppins(
            size: 12,
            weight: FontWeight.w500,
            color: AppAdaptiveTokens.v2Action,
            letterSpacing: 0.4,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          'Selecciona otra oportunidad',
          style: AppTextStyles.poppins(
            size: compact ? 24 : 32,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2Ink,
            height: 1.25,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          job != null
              ? 'Quitaste una vacante. Agrega otra desde el catálogo para completar tu comparación.'
              : 'Selecciona dos vacantes desde el catálogo para revisarlas lado a lado.',
          style: AppTextStyles.poppins(
            size: 14,
            color: AppAdaptiveTokens.v2Muted,
            height: 1.5,
          ),
        ),
        if (job != null) ...[
          const SizedBox(height: 20),
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(compact ? 16 : 22),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppAdaptiveTokens.v2Line),
            ),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final stackActions = constraints.maxWidth < 600;
                final details = Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: AppAdaptiveTokens.v2Tint,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.apartment_rounded,
                        color: AppAdaptiveTokens.v2ActionContrast,
                        size: 24,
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
                              size: 18,
                              weight: FontWeight.w600,
                              color: AppAdaptiveTokens.v2Ink,
                              height: 1.35,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${job.companyName}${job.location.isNotEmpty ? ' · ${job.location}' : ''}',
                            style: AppTextStyles.poppins(
                              size: 14,
                              color: AppAdaptiveTokens.v2Muted,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${job.modality.isEmpty ? 'Modalidad por confirmar' : job.modality} · ${job.opportunityTypeLabel}',
                            style: AppTextStyles.poppins(
                              size: 12,
                              color: AppAdaptiveTokens.v2Muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                );
                final actions = Column(
                  crossAxisAlignment: stackActions
                      ? CrossAxisAlignment.stretch
                      : CrossAxisAlignment.end,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    FilledButton(
                      style: v2PrimaryButtonStyle(),
                      onPressed: () => onOpenJob(job),
                      child: const Text('Ver vacante'),
                    ),
                    const SizedBox(height: 6),
                    TextButton(
                      onPressed: saving ? null : () => onToggleSave(job),
                      child: Text(
                        saving
                            ? 'Actualizando…'
                            : (isSaved ? 'Guardada' : 'Guardar para después'),
                        style: AppTextStyles.poppins(
                          size: 12.5,
                          color: AppAdaptiveTokens.v2Action,
                          weight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                );
                if (stackActions) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [details, const SizedBox(height: 16), actions],
                  );
                }
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(child: details),
                    const SizedBox(width: 20),
                    actions,
                  ],
                );
              },
            ),
          ),
        ],
        const SizedBox(height: 22),
        FilledButton(
          style: v2PrimaryButtonStyle(),
          onPressed: onGoCatalog,
          child: const Text('Agregar otra vacante'),
        ),
      ],
    );
  }
}
