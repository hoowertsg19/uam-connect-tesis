library;

import '../widgets/company_workspace_content.dart';

import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/widgets/action_flip_card.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';

// ── Theme Aliases ─────────────────────────────────────────────────────────────
class _C {
  static const primary = AppColors.primary;
  static const primarySoft = AppColors.primaryLight;
  static const background = AppColors.background;
  static const white = AppColors.surface;
  static const border = AppColors.border;
  static const textMuted = AppColors.textSecondary;
  static const activeAccent = AppColors.activeAccent;
  static const activeSoft = AppColors.activeSoft;
  static const pendingAccent = AppColors.pendingAccent;
  static const pendingSoft = AppColors.pendingSoft;
  static const closedAccent = AppColors.closedAccent;
  static const closedSoft = AppColors.closedSoft;
  static const draftAccent = AppColors.draftAccent;
  static const draftSoft = AppColors.draftSoft;
  static const rejectedAccent = AppColors.rejectedAccent;
  static const rejectedSoft = AppColors.rejectedSoft;
  static const remoteAccent = AppColors.remoteAccent;
  static const remoteSoft = AppColors.remoteSoft;
  static const onsiteAccent = AppColors.onsiteAccent;
  static const onsiteSoft = AppColors.onsiteSoft;
  static const hybridAccent = AppColors.hybridAccent;
  static const hybridSoft = AppColors.hybridSoft;
}

TextStyle _poppins({
  double? size,
  FontWeight weight = FontWeight.w400,
  Color? color,
  double height = 1.35,
}) => AppTextStyles.poppins(
  size: size,
  weight: weight,
  color: color ?? AppColors.textPrimary,
  height: height,
);

// ═════════════════════════════════════════════════════════════════════════════
// ── Stat Filter Tile ──────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════
class _TileConfig {
  final String label;
  final IconData icon;
  final Color accent;
  final Color soft;
  final CompanyJobFilter filter;
  const _TileConfig({
    required this.label,
    required this.icon,
    required this.accent,
    required this.soft,
    required this.filter,
  });
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.config,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final _TileConfig config;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedScale(
        scale: selected ? 1.03 : 1.0,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOutCubic,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
          decoration: BoxDecoration(
            color: selected ? config.accent : AppColors.surface,
            borderRadius: AppDecorations.pill,
            border: Border.all(
              color: selected ? config.accent : AppColors.border,
              width: selected ? 1.5 : 1,
            ),
            boxShadow: selected
                ? [
                    BoxShadow(
                      color: config.accent.withValues(alpha: 0.30),
                      blurRadius: 12,
                      offset: const Offset(0, 4),
                    ),
                  ]
                : [],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                config.icon,
                size: 14.sp,
                color: selected ? AppColors.surface : config.accent,
              ),
              SizedBox(width: 6.w),
              Text(
                config.label,
                style: AppTextStyles.poppins(
                  size: 11.sp,
                  weight: FontWeight.w700,
                  color: selected
                      ? AppColors.surface.withValues(alpha: 0.9)
                      : AppColors.textSecondary,
                ),
              ),
              if (count > 0) ...[
                SizedBox(width: 6.w),
                Container(
                  padding: EdgeInsets.symmetric(horizontal: 6.w, vertical: 2.h),
                  decoration: BoxDecoration(
                    color: selected
                        ? AppColors.surface.withValues(alpha: 0.2)
                        : config.soft,
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: Text(
                    '$count',
                    style: AppTextStyles.poppins(
                      size: 10.sp,
                      weight: FontWeight.w800,
                      color: selected ? AppColors.surface : config.accent,
                      height: 1,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// ── Main Screen ───────────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════
class CompanyVacanciesScreen extends ConsumerStatefulWidget {
  const CompanyVacanciesScreen({super.key, this.showNavigationBar = true});
  final bool showNavigationBar;

  @override
  ConsumerState<CompanyVacanciesScreen> createState() =>
      _CompanyVacanciesScreenState();
}

class _CompanyVacanciesScreenState
    extends ConsumerState<CompanyVacanciesScreen> {
  final int _navIndex = 1;
  final Set<String> _busyJobIds = <String>{};
  final Map<String, FocusNode> _menuFocusNodes = {};
  final ScrollController _scrollCtrl = ScrollController();
  bool _fabExpanded = true;
  bool _swipeHintShown = false;

  // ── Tile configurations ──────────────────────────────────────────────────
  static const _tiles = [
    _TileConfig(
      label: 'ACTIVAS',
      icon: Icons.check_circle_outline_rounded,
      accent: _C.activeAccent,
      soft: _C.activeSoft,
      filter: CompanyJobFilter.active,
    ),
    _TileConfig(
      label: 'PAUSADAS',
      icon: Icons.pause_circle_outline_rounded,
      accent: _C.pendingAccent,
      soft: _C.pendingSoft,
      filter: CompanyJobFilter.paused,
    ),
    _TileConfig(
      label: 'CERRADAS',
      icon: Icons.lock_outline_rounded,
      accent: _C.closedAccent,
      soft: _C.closedSoft,
      filter: CompanyJobFilter.closed,
    ),
    _TileConfig(
      label: 'ARCHIVADAS',
      icon: Icons.inventory_2_outlined,
      accent: _C.draftAccent,
      soft: _C.draftSoft,
      filter: CompanyJobFilter.archived,
    ),
    _TileConfig(
      label: 'PENDIENTES',
      icon: Icons.pending_actions_rounded,
      accent: _C.pendingAccent,
      soft: _C.pendingSoft,
      filter: CompanyJobFilter.pending,
    ),
    _TileConfig(
      label: 'RECHAZADAS',
      icon: Icons.cancel_outlined,
      accent: _C.rejectedAccent,
      soft: _C.rejectedSoft,
      filter: CompanyJobFilter.rejected,
    ),
    _TileConfig(
      label: 'BORRADORES',
      icon: Icons.drafts_outlined,
      accent: _C.draftAccent,
      soft: _C.draftSoft,
      filter: CompanyJobFilter.drafts,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _scrollCtrl.addListener(() {
      final expanded = _scrollCtrl.offset < 80;
      if (expanded != _fabExpanded) {
        setState(() => _fabExpanded = expanded);
      }
    });
  }

  @override
  void dispose() {
    _scrollCtrl.dispose();
    for (final node in _menuFocusNodes.values) {
      node.dispose();
    }
    super.dispose();
  }

  // ── Navigation ──────────────────────────────────────────────────────────────
  void _onNavTap(int index) {
    if (index == _navIndex) return;
    if (index == 0) {
      context.go('/company-dashboard');
      return;
    }
    if (index == 2) {
      context.go('/create-vacancy', extra: {'startFresh': true});
      return;
    }
    if (index == 3) {
      context.go('/company-notifications');
      return;
    }
    if (index == 4) {
      context.go('/company-profile');
    }
  }

  // ── Snackbar ────────────────────────────────────────────────────────────────
  void _showSnack(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          message,
          style: _poppins(size: 13.sp, color: _C.white),
        ),
        backgroundColor: isError ? const Color(0xFFDC2626) : _C.primary,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10.r),
        ),
        margin: EdgeInsets.symmetric(horizontal: 16.w, vertical: 12.h),
      ),
    );
  }

  void _openPreview(CompanyJob job) {
    context.push(
      kIsWeb
          ? '/company-vacancies/${job.id}/preview'
          : '/company-vacancy-preview',
      extra: kIsWeb
          ? null
          : {'payload': job.toPreviewPayload().toJson(), 'readOnly': true},
    );
  }

  // ── Filter ──────────────────────────────────────────────────────────────────
  void _onTileTap(CompanyJobFilter filter) {
    final current = ref.read(companyJobFilterProvider);
    // Tap same tile → deselect (show all)
    ref
        .read(companyJobFilterProvider.notifier)
        .setFilter(current == filter ? CompanyJobFilter.all : filter);
  }

  int _countForFilter(CompanyJobsCount counts, CompanyJobFilter filter) {
    return switch (filter) {
      CompanyJobFilter.active => counts.active,
      CompanyJobFilter.paused => counts.paused,
      CompanyJobFilter.closed => counts.closed,
      CompanyJobFilter.archived => counts.archived,
      CompanyJobFilter.pending => counts.pending,
      CompanyJobFilter.rejected => counts.rejected,
      CompanyJobFilter.drafts => counts.drafts,
      CompanyJobFilter.all => counts.total,
    };
  }

  Widget _buildFilterChips(
    CompanyJobsCount counts,
    CompanyJobFilter currentFilter,
  ) {
    return SizedBox(
      height: 44.h,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: 20.w),
        itemCount: _tiles.length,
        separatorBuilder: (context, index) => SizedBox(width: 8.w),
        itemBuilder: (context, i) {
          final config = _tiles[i];
          return _FilterChip(
            config: config,
            count: _countForFilter(counts, config.filter),
            selected: currentFilter == config.filter,
            onTap: () => _onTileTap(config.filter),
          );
        },
      ),
    );
  }

  // ── Swipe confirm dialog ────────────────────────────────────────────────────
  Future<bool> _confirmSwipeAction(CompanyJob job) async {
    final isDeleteDraft = job.isDraft;
    final isClose = job.isOpen || job.isPaused;
    final title = isDeleteDraft
        ? 'Eliminar borrador'
        : isClose
        ? 'Cerrar vacante'
        : 'Archivar vacante';
    final description = isDeleteDraft
        ? 'Esta acción eliminará el borrador permanentemente (RN-12).'
        : isClose
        ? 'La vacante pasará a estado CERRADA y dejará de recibir postulaciones.'
        : 'La vacante pasará a estado ARCHIVADA conservando su historial y postulaciones (RN-12).';
    final confirmLabel = isDeleteDraft
        ? 'Eliminar'
        : isClose
        ? 'Cerrar'
        : 'Archivar';

    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: _C.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18.r),
        ),
        title: Text(
          title,
          style: _poppins(size: 17.sp, weight: FontWeight.w700),
        ),
        content: Text(
          description,
          style: _poppins(size: 13.sp, color: _C.textMuted, height: 1.5),
        ),
        actions: [
          TextButton(
            autofocus: true,
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(
              'Cancelar',
              style: _poppins(color: _C.textMuted, weight: FontWeight.w600),
            ),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: FilledButton.styleFrom(
              backgroundColor: isDeleteDraft
                  ? const Color(0xFFDC2626)
                  : _C.pendingAccent,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10.r),
              ),
            ),
            child: Text(
              confirmLabel,
              style: _poppins(color: _C.white, weight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
    if (mounted) {
      _menuFocusNodes[job.id]?.requestFocus();
    }
    return result == true;
  }

  Future<void> _runSwipeAction(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    if (job.isClosed || job.isRejected) {
      await _handleArchiveJob(job);
      return;
    }
    final confirmed = await _confirmSwipeAction(job);
    if (!confirmed || !mounted) return;

    setState(() => _busyJobIds.add(job.id));
    try {
      if (job.isDraft) {
        await ref.read(companyJobsProvider.notifier).deleteJob(job);
        _showSnack('Borrador eliminado del listado.');
      } else if (job.isOpen || job.isPaused) {
        await ref.read(companyJobsProvider.notifier).closeJob(job);
        _showSnack('La oferta dejó de recibir nuevas postulaciones.');
      } else if (job.isClosed || job.isRejected) {
        await ref.read(companyJobsProvider.notifier).archiveJob(job);
        _showSnack(
          'La oferta está en Archivadas; sus postulaciones se conservan.',
        );
      }
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  Future<void> _handlePauseJob(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    setState(() => _busyJobIds.add(job.id));
    try {
      await ref.read(companyJobsProvider.notifier).pauseJob(job);
      _showSnack('Vacante pausada temporalmente.');
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  Future<void> _handleResumeJob(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    setState(() => _busyJobIds.add(job.id));
    try {
      await ref.read(companyJobsProvider.notifier).resumeJob(job);
      _showSnack('Vacante reanudada y visible para estudiantes.');
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  Future<void> _handleStartMaterialRevision(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: _C.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18.r),
        ),
        title: Text(
          '¿Editar esta oferta?',
          style: _poppins(size: 16.sp, weight: FontWeight.w700),
        ),
        content: Text(
          'La oferta se pausará mientras editas sus condiciones. Después deberás enviarla nuevamente a revisión. Las postulaciones recibidas conservarán las condiciones originales.',
          style: _poppins(size: 13.sp, color: _C.textMuted, height: 1.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(
              'Cancelar',
              style: _poppins(color: _C.textMuted, weight: FontWeight.w600),
            ),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: FilledButton.styleFrom(backgroundColor: _C.primary),
            child: Text(
              'Continuar y editar',
              style: _poppins(color: _C.white, weight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _busyJobIds.add(job.id));
    try {
      final updatedJob = await ref
          .read(companyJobsProvider.notifier)
          .startMaterialRevision(job);
      if (!mounted) return;
      context.go(
        kIsWeb ? '/company-vacancies/${updatedJob.id}/edit' : '/create-vacancy',
        extra: kIsWeb ? null : {'draft': updatedJob.toDraftMap()},
      );
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  Future<void> _handleSubmitJobForReview(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    setState(() => _busyJobIds.add(job.id));
    try {
      await ref.read(companyJobsProvider.notifier).submitJobForReview(job);
      _showSnack('Vacante enviada a moderación administrativa.');
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  Future<void> _handleArchiveJob(CompanyJob job) async {
    if (_busyJobIds.contains(job.id)) return;
    var reason = '';
    String? reasonError;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          backgroundColor: _C.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18.r),
          ),
          title: Text(
            'Archivar vacante',
            style: _poppins(size: 16.sp, weight: FontWeight.w700),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'La vacante se archivará y conservará sus postulaciones. Esta acción no se puede deshacer.',
                style: _poppins(
                  size: 12.5.sp,
                  color: _C.textMuted,
                  height: 1.45,
                ),
              ),
              SizedBox(height: 12.h),
              TextField(
                onChanged: (value) => reason = value.trim(),
                decoration: InputDecoration(
                  hintText: 'Motivo del archivo',
                  helperText: 'Al menos 5 caracteres',
                  errorText: reasonError,
                  hintStyle: _poppins(size: 12.sp, color: _C.textMuted),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  contentPadding: EdgeInsets.symmetric(
                    horizontal: 12.w,
                    vertical: 10.h,
                  ),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              autofocus: true,
              onPressed: () => Navigator.of(ctx).pop(false),
              child: Text(
                'Cancelar',
                style: _poppins(color: _C.textMuted, weight: FontWeight.w600),
              ),
            ),
            FilledButton(
              onPressed: () {
                if (reason.length < 5) {
                  update(
                    () => reasonError = 'Indica por qué archivas esta oferta.',
                  );
                  return;
                }
                Navigator.of(ctx).pop(true);
              },
              style: FilledButton.styleFrom(backgroundColor: _C.draftAccent),
              child: Text(
                'Archivar',
                style: _poppins(color: _C.white, weight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
    if (!mounted) return;
    _menuFocusNodes[job.id]?.requestFocus();
    if (confirmed != true) return;

    setState(() => _busyJobIds.add(job.id));
    try {
      await ref
          .read(companyJobsProvider.notifier)
          .archiveJob(job, reason: reason);
      _showSnack(
        'La oferta está en Archivadas; sus postulaciones se conservan.',
      );
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyJobIds.remove(job.id));
    }
  }

  (Color, Color, String) _statusStyle(CompanyJob job) {
    if (job.reactivationReviewRequired && (job.isOpen || job.isPaused)) {
      return (_C.pendingSoft, _C.pendingAccent, 'REQUIERE REVISIÓN');
    }
    if (job.isOpen) return (_C.activeSoft, _C.activeAccent, 'ACTIVA');
    if (job.isPaused) return (_C.pendingSoft, _C.pendingAccent, 'PAUSADA');
    if (job.isPendingApproval) {
      return (_C.pendingSoft, _C.pendingAccent, 'PENDIENTE');
    }
    if (job.isRejected) {
      return (_C.rejectedSoft, _C.rejectedAccent, 'RECHAZADA');
    }
    if (job.isClosed) return (_C.closedSoft, _C.closedAccent, 'CERRADA');
    if (job.isArchived) return (_C.draftSoft, _C.draftAccent, 'ARCHIVADA');
    return (_C.draftSoft, _C.draftAccent, 'BORRADOR');
  }

  /// Returns (bgColor, textColor, displayLabel) for the modality badge
  (Color, Color, String) _modalityStyle(String modality) {
    final m = modality.toUpperCase().replaceAll('_', ' ');
    if (m.contains('REMOTE') || m.contains('REMOTO')) {
      return (_C.remoteSoft, _C.remoteAccent, 'Remoto');
    }
    if (m.contains('HYBRID') ||
        m.contains('HIBRIDO') ||
        m.contains('HÍBRIDO')) {
      return (_C.hybridSoft, _C.hybridAccent, 'Híbrido');
    }
    return (_C.onsiteSoft, _C.onsiteAccent, 'Presencial');
  }

  // ── Build: Swipe background ─────────────────────────────────────────────────
  Widget _buildSwipeBackground(CompanyJob job) {
    final isDeleteDraft = job.isDraft;
    final isClose = job.isOpen || job.isPaused;
    final bg = isDeleteDraft
        ? const Color(0xFFDC2626)
        : isClose
        ? _C.pendingAccent
        : _C.draftAccent;
    final icon = isDeleteDraft
        ? Icons.delete_forever_rounded
        : isClose
        ? Icons.lock_rounded
        : Icons.inventory_2_rounded;
    final label = isDeleteDraft
        ? 'Eliminar'
        : isClose
        ? 'Cerrar'
        : 'Archivar';

    return Container(
      alignment: Alignment.centerRight,
      margin: EdgeInsets.only(bottom: 14.h),
      padding: EdgeInsets.symmetric(horizontal: 22.w),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(18.r),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, color: _C.white, size: 24.sp),
          SizedBox(height: 4.h),
          Text(
            label,
            style: _poppins(
              size: 11.sp,
              weight: FontWeight.w700,
              color: _C.white,
            ),
          ),
        ],
      ),
    );
  }

  // ── Build: Metric chip ──────────────────────────────────────────────────────
  List<FlipAction> _jobActions(CompanyJob job) => [
    FlipAction(
      'Ver oferta',
      Icons.visibility_outlined,
      () => _openPreview(job),
    ),
    if (job.isOpen) ...[
      FlipAction(
        'Pausar vacante',
        Icons.pause_circle_outline,
        () => _handlePauseJob(job),
      ),
      FlipAction(
        'Editar oferta',
        Icons.edit_note_rounded,
        () => _handleStartMaterialRevision(job),
      ),
    ],
    if (job.isPaused) ...[
      if (!job.reactivationReviewRequired)
        FlipAction(
          'Reanudar vacante',
          Icons.play_circle_outline,
          () => _handleResumeJob(job),
        ),
      FlipAction(
        'Editar oferta',
        Icons.edit_outlined,
        () => context.go(
          kIsWeb ? '/company-vacancies/${job.id}/edit' : '/create-vacancy',
          extra: kIsWeb ? null : {'draft': job.toDraftMap()},
        ),
      ),
      FlipAction(
        'Enviar a revisión',
        Icons.send_outlined,
        () => _handleSubmitJobForReview(job),
      ),
    ],
    if (kIsWeb && (job.isOpen || job.isPaused || job.isDraft))
      FlipAction(
        job.isDraft ? 'Eliminar borrador' : 'Cerrar vacante',
        job.isDraft ? Icons.delete_outline : Icons.lock_outline,
        () => _runSwipeAction(job),
      ),
    if (job.isOpen || job.isPaused || job.isClosed || job.isRejected)
      FlipAction(
        'Archivar vacante',
        Icons.inventory_2_outlined,
        () => _handleArchiveJob(job),
      ),
  ];
  Widget _jobMenu(CompanyJob job) => Builder(
    builder: (context) => IconButton(
      focusNode: _menuFocusNodes.putIfAbsent(
        job.id,
        () => FocusNode(debugLabel: 'Acciones de vacante'),
      ),
      tooltip: 'Más opciones',
      onPressed: _busyJobIds.contains(job.id)
          ? null
          : () => ActionFlipCard.toggle(context),
      icon: const Icon(Icons.more_horiz_rounded, color: _C.primary),
    ),
  );

  Widget _buildActionButton(CompanyJob job) {
    if (job.isPendingApproval) {
      return Text(
        'Esperando revisión',
        textAlign: TextAlign.center,
        style: _poppins(size: 12.sp, color: _C.textMuted),
      );
    }
    final editing = job.isDraft || job.isRejected;
    final label = job.isDraft
        ? 'Continuar borrador'
        : job.isRejected
        ? 'Corregir y reenviar'
        : 'Ver postulantes';
    void open() {
      if (editing) {
        if (kIsWeb) {
          context.push('/company-vacancies/${job.id}/edit');
          return;
        }
        context.go(
          '/create-vacancy',
          extra: {
            'draft': {
              ...job.toDraftMap(),
              if (job.isRejected) 'fromRejected': true,
            },
          },
        );
      } else {
        context.push(
          kIsWeb
              ? '/company-vacancies/${job.id}/applicants'
              : '/company-applicants',
          extra: kIsWeb ? null : job,
        );
      }
    }

    final style = ButtonStyle(
      textStyle: WidgetStatePropertyAll(
        _poppins(size: 14.sp, weight: FontWeight.w700),
      ),
      padding: WidgetStatePropertyAll(
        EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
      ),
      shape: WidgetStatePropertyAll(
        RoundedRectangleBorder(borderRadius: BorderRadius.circular(12.r)),
      ),
    );
    return editing
        ? OutlinedButton.icon(
            onPressed: _busyJobIds.contains(job.id) ? null : open,
            style: style,
            icon: const Icon(Icons.edit_note_rounded, size: 19),
            label: Text(label, textAlign: TextAlign.center),
          )
        : FilledButton.icon(
            onPressed: _busyJobIds.contains(job.id) ? null : open,
            style: style.copyWith(
              backgroundColor: const WidgetStatePropertyAll(_C.primary),
            ),
            icon: const Icon(Icons.people_alt_rounded, size: 18),
            label: Text(label, textAlign: TextAlign.center),
          );
  }

  Widget _cardBadge(
    String label,
    IconData icon,
    Color foreground,
    Color background,
  ) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
    decoration: BoxDecoration(
      color: background,
      borderRadius: BorderRadius.circular(9),
      border: Border.all(color: foreground.withValues(alpha: 0.10)),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: foreground),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            label,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: _poppins(
              size: 11.sp,
              weight: FontWeight.w600,
              color: foreground,
            ),
          ),
        ),
      ],
    ),
  );

  Widget _buildJobCard(CompanyJob job, {bool showSwipeHint = false}) {
    final (statusBg, statusText, statusLabel) = _statusStyle(job);
    final (modalityBg, modalityText, modalityLabel) = _modalityStyle(
      job.modality,
    );
    final front = Container(
      key: ValueKey('job-card-${job.id}'),
      margin: EdgeInsets.only(bottom: 14.h),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          stops: const [0, 0.55],
          colors: [
            Color.alphaBlend(statusBg.withValues(alpha: 0.35), _C.white),
            _C.white,
          ],
        ),
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: statusText.withValues(alpha: 0.14)),
        boxShadow: [
          BoxShadow(
            color: _C.primary.withValues(alpha: 0.055),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 12.h),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: statusBg,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      statusLabel,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: _poppins(
                        size: 10.sp,
                        weight: FontWeight.w700,
                        color: statusText,
                      ),
                    ),
                  ),
                ),
                _jobMenu(job),
              ],
            ),
            Text(
              job.displayTitle,
              softWrap: true,
              style: _poppins(
                size: 19.sp,
                weight: FontWeight.w700,
                height: 1.2,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 7,
              runSpacing: 7,
              children: [
                _cardBadge(
                  job.opportunityTypeLabel,
                  job.opportunityTypeLabel == 'Pasantía'
                      ? Icons.school_outlined
                      : Icons.work_outline_rounded,
                  _C.primary,
                  _C.primarySoft,
                ),
                _cardBadge(
                  modalityLabel,
                  modalityLabel == 'Remoto'
                      ? Icons.home_work_outlined
                      : modalityLabel == 'Híbrido'
                      ? Icons.bolt_rounded
                      : Icons.business_outlined,
                  modalityText,
                  modalityBg,
                ),
              ],
            ),
            if (!job.isDraft) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 7,
                runSpacing: 7,
                children: [
                  _cardBadge(
                    '${job.applicationStats.total} ${job.applicationStats.total == 1 ? 'postulante' : 'postulantes'}',
                    Icons.people_alt_outlined,
                    _C.textMuted,
                    const Color(0xFFF3F5F8),
                  ),
                  if (job.applicationStats.pending > 0)
                    _cardBadge(
                      '${job.applicationStats.pending} ${job.applicationStats.pending == 1 ? 'nuevo' : 'nuevos'}',
                      Icons.mark_email_unread_outlined,
                      _C.primary,
                      _C.primarySoft,
                    ),
                ],
              ),
            ],
            if (job.isOpen && !job.capacity.isAcceptingApplications) ...[
              const SizedBox(height: 8),
              _cardBadge(
                'Sin cupo para nuevas postulaciones',
                Icons.info_outline_rounded,
                _C.closedAccent,
                _C.closedSoft,
              ),
            ],
            const SizedBox(height: 14),
            _buildActionButton(job),
            if (!kIsWeb && !job.isPendingApproval && !job.isArchived)
              Padding(
                padding: const EdgeInsets.only(top: 9),
                child: Text(
                  job.isDraft
                      ? 'Desliza para eliminar el borrador'
                      : job.isOpen || job.isPaused
                      ? 'Desliza para cerrar la vacante'
                      : 'Desliza para archivar',
                  textAlign: TextAlign.center,
                  style: _poppins(size: 10.sp, color: _C.textMuted),
                ),
              ),
          ],
        ),
      ),
    );
    Widget card = ActionFlipCard(
      key: ValueKey('flip-${job.id}'),
      title: job.displayTitle,
      actions: _jobActions(job),
      child: front,
    );
    if (showSwipeHint && !job.isPendingApproval) {
      card = card
          .animate(delay: 700.ms)
          .slideX(begin: 0, end: -0.035, duration: 180.ms, curve: Curves.easeIn)
          .then()
          .slideX(
            begin: -0.035,
            end: 0,
            duration: 180.ms,
            curve: Curves.easeOut,
          );
    }
    return card;
  }

  // ── Build: Swipeable wrapper ────────────────────────────────────────────────
  Widget _buildSwipeableCard(CompanyJob job, {bool showSwipeHint = false}) {
    final card = _buildJobCard(job, showSwipeHint: showSwipeHint);

    final animated = card
        .animate()
        .fadeIn(duration: 280.ms)
        .slideY(begin: 0.07, end: 0, curve: Curves.easeOutCubic);

    if (job.isPendingApproval || job.isArchived) return animated;

    return Dismissible(
      key: ValueKey('swipe-${job.id}-${job.status}'),
      direction: DismissDirection.endToStart,
      background: _buildSwipeBackground(job),
      confirmDismiss: (_) async {
        await _runSwipeAction(job);
        return false;
      },
      child: AbsorbPointer(
        absorbing: _busyJobIds.contains(job.id),
        child: AnimatedOpacity(
          duration: const Duration(milliseconds: 180),
          opacity: _busyJobIds.contains(job.id) ? 0.6 : 1,
          child: animated,
        ),
      ),
    );
  }

  // ── Build: Rich empty state (FIX #9) ────────────────────────────────────────
  Widget _buildEmptyState(CompanyJobFilter filter) {
    final (icon, title, subtitle) = switch (filter) {
      CompanyJobFilter.active => (
        Icons.work_outline_rounded,
        'Sin vacantes activas',
        'Publica tu primera oportunidad y conecta con el talento de la UAM.',
      ),
      CompanyJobFilter.paused => (
        Icons.pause_circle_outline_rounded,
        'Sin vacantes pausadas',
        'Aquí aparecerán las vacantes en pausa temporal o en revisión material.',
      ),
      CompanyJobFilter.closed => (
        Icons.lock_outline_rounded,
        'Sin vacantes cerradas',
        'Aquí aparecerán las posiciones que hayas cerrado anteriormente.',
      ),
      CompanyJobFilter.archived => (
        Icons.inventory_2_outlined,
        'Sin vacantes archivadas',
        'Aquí se conserva el historial de vacantes archivadas (RN-12).',
      ),
      CompanyJobFilter.pending => (
        Icons.pending_actions_rounded,
        'Sin vacantes en revisión',
        'Las vacantes publicadas pasan por una revisión administrativa breve.',
      ),
      CompanyJobFilter.rejected => (
        Icons.cancel_outlined,
        'Sin vacantes rechazadas',
        'Si administracion rechaza una vacante, la veras aqui para corregirla y reenviarla.',
      ),
      CompanyJobFilter.drafts => (
        Icons.drafts_outlined,
        'Sin borradores guardados',
        'Empieza a crear una vacante y guárdala para continuar después.',
      ),
      CompanyJobFilter.all => (
        Icons.work_off_rounded,
        '¡Aún no tienes vacantes!',
        'Publica tu primera oportunidad y empieza a reclutar talento UAM hoy.',
      ),
    };

    return Container(
          width: double.infinity,
          padding: EdgeInsets.symmetric(vertical: 48.h, horizontal: 28.w),
          decoration: BoxDecoration(
            color: _C.white,
            borderRadius: BorderRadius.circular(20.r),
            border: Border.all(color: _C.border),
          ),
          child: Column(
            children: [
              Container(
                width: 82.w,
                height: 82.w,
                decoration: const BoxDecoration(
                  color: _C.primarySoft,
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 38.sp, color: _C.primary),
              ),
              SizedBox(height: 20.h),
              Text(
                title,
                style: _poppins(
                  size: 18.sp,
                  weight: FontWeight.w700,
                  height: 1.2,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 10.h),
              Text(
                subtitle,
                style: _poppins(
                  size: 13.5.sp,
                  color: _C.textMuted,
                  height: 1.55,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 26.h),
              SizedBox(
                width: 200.w,
                child: FilledButton.icon(
                  onPressed: () => context.go(
                    '/create-vacancy',
                    extra: {'startFresh': true},
                  ),
                  icon: Icon(Icons.add_rounded, size: 18.sp),
                  style: FilledButton.styleFrom(
                    backgroundColor: _C.primary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                    padding: EdgeInsets.symmetric(vertical: 13.h),
                  ),
                  label: Text(
                    'Nueva Vacante',
                    style: _poppins(
                      size: 14.sp,
                      weight: FontWeight.w700,
                      color: _C.white,
                    ),
                  ),
                ),
              ),
            ],
          ),
        )
        .animate()
        .fadeIn(delay: 100.ms, duration: 320.ms)
        .scale(
          begin: const Offset(0.97, 0.97),
          end: const Offset(1, 1),
          curve: Curves.easeOutCubic,
        );
  }

  // ── Build: Jobs area ────────────────────────────────────────────────────────
  Widget _buildJobsArea(
    AsyncValue<List<CompanyJob>> jobsAsync,
    List<CompanyJob> filteredJobs,
    CompanyJobFilter currentFilter,
  ) {
    if (jobsAsync.isLoading) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: 48.h),
        child: Center(
          child: Column(
            children: [
              CircularProgressIndicator(color: _C.primary, strokeWidth: 2.5),
              SizedBox(height: 14.h),
              Text(
                'Cargando vacantes...',
                style: _poppins(size: 13.sp, color: _C.textMuted),
              ),
            ],
          ),
        ),
      );
    }

    if (jobsAsync.hasError) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: 40.h),
        child: Column(
          children: [
            Icon(Icons.cloud_off_rounded, size: 36.sp, color: _C.textMuted),
            SizedBox(height: 10.h),
            Text(
              'No se pudieron cargar las vacantes.',
              style: _poppins(size: 13.sp, color: _C.textMuted),
            ),
          ],
        ),
      );
    }

    if (filteredJobs.isEmpty) {
      return _buildEmptyState(currentFilter);
    }

    return Column(
      children: filteredJobs.asMap().entries.map((entry) {
        final isFirst = entry.key == 0;
        final job = entry.value;
        // Give swipe hint only once, to the first swipeable card
        final giveHint =
            isFirst &&
            !_swipeHintShown &&
            !job.isPendingApproval &&
            !job.isRejected;
        if (giveHint) _swipeHintShown = true;
        return _buildSwipeableCard(job, showSwipeHint: giveHint);
      }).toList(),
    );
  }

  // ── Main build ──────────────────────────────────────────────────────────────
  @override
  Widget build(BuildContext context) {
    final jobsAsync = ref.watch(companyJobsProvider);
    final filteredJobs = ref.watch(filteredCompanyJobsProvider);
    final counts = ref.watch(companyJobsCountProvider);
    final draftCount = ref.watch(draftJobsCountProvider);
    final currentFilter = ref.watch(companyJobFilterProvider);
    final total = counts.total;

    if (kIsWeb) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Mis vacantes'),
          actions: [
            IconButton(
              tooltip: 'Actualizar vacantes',
              onPressed: () => ref.read(companyJobsProvider.notifier).refresh(),
              icon: const Icon(Icons.refresh),
            ),
            TextButton.icon(
              onPressed: () =>
                  context.push('/create-vacancy', extra: {'startFresh': true}),
              icon: const Icon(Icons.add),
              label: const Text('Nueva vacante'),
            ),
          ],
        ),
        body: CompanyWorkspaceContent(
          child: Column(
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 4,
                children: [
                  for (final filter in CompanyJobFilter.values)
                    ChoiceChip(
                      label: Text(filter.label),
                      selected: currentFilter == filter,
                      onSelected: (_) => ref
                          .read(companyJobFilterProvider.notifier)
                          .setFilter(filter),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: () =>
                      ref.read(companyJobsProvider.notifier).refresh(),
                  child: ListView.builder(
                    key: PageStorageKey('company-jobs-${currentFilter.name}'),
                    itemCount:
                        jobsAsync.isLoading ||
                            jobsAsync.hasError ||
                            filteredJobs.isEmpty
                        ? 1
                        : filteredJobs.length,
                    itemBuilder: (context, index) =>
                        jobsAsync.isLoading ||
                            jobsAsync.hasError ||
                            filteredJobs.isEmpty
                        ? _buildJobsArea(jobsAsync, filteredJobs, currentFilter)
                        : KeyedSubtree(
                            key: ValueKey(filteredJobs[index].id),
                            child: _buildJobCard(filteredJobs[index]),
                          ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }
    return NativePageScale(
      builder: (context, _) {
        return Scaffold(
          backgroundColor: _C.background,

          // ── AppBar: FIX #1 — No avatar, subtitle with total count ──────
          appBar: AppBar(
            flexibleSpace: SectionBackdrop(
              figure: SectionFigure.search,
              child: const SizedBox.expand(),
            ),
            automaticallyImplyLeading: false,
            backgroundColor: _C.white,
            elevation: 0,
            scrolledUnderElevation: 0.5,
            shadowColor: _C.border,
            titleSpacing: 18.w,
            toolbarHeight: 62.h,
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Mis Vacantes', style: AppTextStyles.pageTitle),
                SizedBox(height: 3.h),
                Text(
                  total == 0
                      ? 'Sin publicaciones aún'
                      : '$total vacante${total == 1 ? '' : 's'} en total',
                  style: _poppins(size: 12.sp, color: _C.textMuted, height: 1),
                ),
              ],
            ),
          ),

          // ── FAB: FIX #7 — Extended/collapsed based on scroll ──────────
          floatingActionButton: AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            transitionBuilder: (child, anim) =>
                ScaleTransition(scale: anim, child: child),
            child: _fabExpanded
                ? FloatingActionButton.extended(
                    key: const ValueKey('fab_ext'),
                    onPressed: () => context.go(
                      '/create-vacancy',
                      extra: {'startFresh': true},
                    ),
                    backgroundColor: _C.primary,
                    elevation: 3,
                    icon: const Icon(Icons.add_rounded, color: _C.white),
                    label: Text(
                      'Nueva Vacante',
                      style: _poppins(
                        size: 14.sp,
                        weight: FontWeight.w700,
                        color: _C.white,
                      ),
                    ),
                  )
                : FloatingActionButton(
                    key: const ValueKey('fab_col'),
                    onPressed: () => context.go(
                      '/create-vacancy',
                      extra: {'startFresh': true},
                    ),
                    backgroundColor: _C.primary,
                    elevation: 3,
                    child: const Icon(Icons.add_rounded, color: _C.white),
                  ),
          ),

          body: CompanyWorkspaceContent(
            maxWidth: 1200,
            child: SectionBackdrop(
              figure: SectionFigure.subtle,
              child: RefreshIndicator(
                color: _C.primary,
                onRefresh: () =>
                    ref.read(companyJobsProvider.notifier).refresh(),
                child: SingleChildScrollView(
                  controller: _scrollCtrl,
                  physics: const AlwaysScrollableScrollPhysics(),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // ════════════════════════════════════════════════════
                      // ZONE 1 — White: Stat/Filter grid (FIX #2, #3, #4)
                      // ════════════════════════════════════════════════════
                      Container(
                        color: _C.white,
                        padding: EdgeInsets.fromLTRB(0, 14.h, 0, 18.h),
                        child: Column(
                          children: [
                            _buildFilterChips(counts, currentFilter)
                                .animate()
                                .fadeIn(duration: 300.ms)
                                .slideY(begin: 0.08, end: 0),

                            // Filter active indicator + "Ver todas" reset
                            if (currentFilter != CompanyJobFilter.all)
                              Padding(
                                padding: EdgeInsets.only(
                                  top: 14.h,
                                  left: 16.w,
                                  right: 16.w,
                                ),
                                child: Row(
                                  children: [
                                    Icon(
                                      Icons.filter_list_rounded,
                                      size: 14.sp,
                                      color: _C.primary,
                                    ),
                                    SizedBox(width: 6.w),
                                    Text(
                                      'Filtrando: ${currentFilter.label}',
                                      style: _poppins(
                                        size: 12.sp,
                                        weight: FontWeight.w600,
                                        color: _C.primary,
                                      ),
                                    ),
                                    const Spacer(),
                                    GestureDetector(
                                      onTap: () => ref
                                          .read(
                                            companyJobFilterProvider.notifier,
                                          )
                                          .setFilter(CompanyJobFilter.all),
                                      child: Text(
                                        'Ver todas →',
                                        style: _poppins(
                                          size: 12.sp,
                                          weight: FontWeight.w600,
                                          color: _C.textMuted,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ).animate().fadeIn(duration: 200.ms),
                          ],
                        ),
                      ),

                      // Zone separator
                      Container(height: 1, color: _C.border),

                      // ════════════════════════════════════════════════════
                      // ZONE 2 — Gray: Job cards (FIX #10: clear separation)
                      // ════════════════════════════════════════════════════
                      Padding(
                        padding: EdgeInsets.fromLTRB(16.w, 16.h, 16.w, 90.h),
                        child: _buildJobsArea(
                          jobsAsync,
                          filteredJobs,
                          currentFilter,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),

          bottomNavigationBar: widget.showNavigationBar
              ? AnimatedBottomNavBar(
                  currentIndex: _navIndex,
                  onTap: _onNavTap,
                  badgeCount: draftCount,
                )
              : null,
        );
      },
    );
  }
}
