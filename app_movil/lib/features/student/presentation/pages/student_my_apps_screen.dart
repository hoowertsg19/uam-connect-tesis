import 'package:flutter/foundation.dart' show kIsWeb;
import '../widgets/v2_participant_applications.dart';
import '../widgets/v2_participant_shell.dart';
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/motion.dart';
import '../widgets/public_company_link.dart';
import 'package:bolsa_trabajo_uam/core/widgets/fluid_segmented_nav.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_job_application_provider.dart';

final _pendingAttemptsProvider =
    FutureProvider.autoDispose<List<PendingApplicationIntent>>((ref) async {
      await ref.watch(sessionProvider.future);
      return ref.read(studentJobApplicationProvider).pendingAttempts();
    });

enum _AppFilter { todas, enCurso, cerradas }

class StudentMyAppsScreen extends ConsumerStatefulWidget {
  const StudentMyAppsScreen({
    super.key,
    this.useWebV2,
    this.wrapWithShell = true,
  });

  final bool? useWebV2;
  final bool wrapWithShell;

  @override
  ConsumerState<StudentMyAppsScreen> createState() =>
      _StudentMyAppsScreenState();
}

class _StudentMyAppsScreenState extends ConsumerState<StudentMyAppsScreen> {
  _AppFilter _filter = _AppFilter.todas;
  String? _resolving;

  Future<void> _resolve(PendingApplicationIntent item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Resolver intento pendiente'),
        content: const Text(
          'Se comprobará el resultado anterior. Esta acción no envía otra postulación.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Comprobar'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _resolving = item.jobId);
    final result = await ref
        .read(studentJobApplicationProvider)
        .resolvePendingAttempt(item.jobId);
    if (!mounted) return;
    setState(() => _resolving = null);
    ref.invalidate(_pendingAttemptsProvider);
    await ref.read(studentApplicationsProvider.notifier).refresh();
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(result.message)));
  }

  List<StudentApplication> _applyFilter(List<StudentApplication> all) =>
      switch (_filter) {
        _AppFilter.todas => all,
        _AppFilter.enCurso => all.where((a) => a.isActive).toList(),
        _AppFilter.cerradas => all.where((a) => a.isClosed).toList(),
      };

  @override
  Widget build(BuildContext context) {
    final appsAsync = ref.watch(studentApplicationsProvider);
    if (widget.useWebV2 ?? kIsWeb) {
      final pendingAttempts =
          ref.watch(_pendingAttemptsProvider).asData?.value ?? const [];
      final v2Body = V2ParticipantMyAppsView(
        appsAsync: appsAsync,
        filterIndex: _filter.index,
        onFilterChanged: (index) {
          setState(() => _filter = _AppFilter.values[index]);
        },
        onRefresh: () async {
          ref.invalidate(_pendingAttemptsProvider);
          await ref.read(studentApplicationsProvider.notifier).refresh();
        },
        onExplore: () => GoRouter.maybeOf(
          context,
        )?.go('/student-dashboard?tab=vacancies&view=explore'),
        onOpenApplication: (app) => GoRouter.maybeOf(context)?.push(
          '/student-application-detail/${Uri.encodeComponent(app.id)}',
          extra: app,
        ),
        pendingAttempts: pendingAttempts,
        resolvingJobId: _resolving,
        onResolvePending: _resolve,
      );
      if (widget.wrapWithShell) {
        return V2ParticipantRouteFrame(
          selectedSection: 2,
          breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  POSTULACIONES',
          child: v2Body,
        );
      }
      return Material(
        color: const Color(0xFFF6F9F9),
        child: v2Body,
      );
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        flexibleSpace: SectionBackdrop(
          figure: SectionFigure.applications,
          child: const SizedBox.expand(),
        ),
        backgroundColor: AppColors.surface,
        elevation: 0,
        centerTitle: false,
        surfaceTintColor: Colors.transparent,
        title: Text(
          kIsWeb ? 'Mis postulaciones' : 'Mis Apps',
          style: AppTextStyles.pageTitle,
        ),
      ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: appsAsync.when(
          loading: () => const _LoadingAppsState(),
          error: (err, _) => _ErrorAppsState(
            message: err.toString().replaceFirst('Exception: ', ''),
            onRetry: () =>
                ref.read(studentApplicationsProvider.notifier).refresh(),
          ),
          data: (apps) {
            final filtered = _applyFilter(apps);
            final content = RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () =>
                  ref.read(studentApplicationsProvider.notifier).refresh(),
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(
                    child: ref
                        .watch(_pendingAttemptsProvider)
                        .when(
                          loading: () => const SizedBox.shrink(),
                          error: (_, _) => const ListTile(
                            title: Text(
                              'No se pudieron consultar los intentos pendientes.',
                            ),
                          ),
                          data: (items) => Column(
                            children: [
                              for (final item in items)
                                ListTile(
                                  title: const Text(
                                    'Intento de postulación pendiente',
                                  ),
                                  subtitle: Text(
                                    item.intent == null
                                        ? 'No se puede recuperar este intento local. Consulta tus postulaciones.'
                                        : 'Comprueba el resultado antes de enviar otra postulación.',
                                  ),
                                  trailing: item.intent == null
                                      ? null
                                      : TextButton(
                                          onPressed: _resolving == null
                                              ? () => _resolve(item)
                                              : null,
                                          child: const Text('Resolver'),
                                        ),
                                ),
                            ],
                          ),
                        ),
                  ),
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(16.w, 16.h, 16.w, 12.h),
                      child: _SummaryRow(apps: apps),
                    ),
                  ),
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(16.w, 0, 16.w, 16.h),
                      child: _FilterTabs(
                        selected: _filter,
                        all: apps,
                        onSelect: (f) => setState(() => _filter = f),
                      ),
                    ),
                  ),
                  SliverToBoxAdapter(
                    child: AnimatedSwitcher(
                      duration: kIsWeb
                          ? (AppMotion.reduced(context)
                                ? Duration.zero
                                : AppMotion.stateChange)
                          : const Duration(milliseconds: 220),
                      transitionBuilder: (child, animation) => FadeTransition(
                        opacity: animation,
                        child: SlideTransition(
                          position:
                              Tween<Offset>(
                                begin: const Offset(0.03, 0),
                                end: Offset.zero,
                              ).animate(
                                CurvedAnimation(
                                  parent: animation,
                                  curve: Curves.easeOut,
                                ),
                              ),
                          child: child,
                        ),
                      ),
                      child: filtered.isEmpty
                          ? _EmptyAppsState(
                              key: ValueKey('empty_${_filter.name}'),
                              filter: _filter,
                            )
                          : _AppsList(
                              key: ValueKey('list_${_filter.name}'),
                              apps: filtered,
                            ),
                    ),
                  ),
                ],
              ),
            );
            return kIsWeb
                ? AdaptiveContent(maxWidth: 1200, child: content)
                : content;
          },
        ),
      ),
    );
  }
}

// ── Apps List ──────────────────────────────────────────────────────────────────

class _AppsList extends StatelessWidget {
  const _AppsList({super.key, required this.apps});
  final List<StudentApplication> apps;

  Widget _webCard(BuildContext context, StudentApplication app) => Card(
    margin: EdgeInsets.zero,
    child: InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: () => context.push(
        '/student-application-detail/${Uri.encodeComponent(app.id)}',
      ),
      child: _ApplicationCard(app: app),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(16.w, 0, 16.w, 24.h),
      child: kIsWeb
          ? LayoutBuilder(
              builder: (context, constraints) {
                final columns =
                    constraints.maxWidth >= 760 &&
                        MediaQuery.textScalerOf(context).scale(16) <= 24
                    ? 2
                    : 1;
                final width =
                    (constraints.maxWidth - (columns - 1) * 16) / columns;
                return Wrap(
                  spacing: 16,
                  runSpacing: 12,
                  children: [
                    for (final app in apps)
                      SizedBox(width: width, child: _webCard(context, app)),
                  ],
                );
              },
            )
          : Column(
              children: [
                for (int i = 0; i < apps.length; i++) ...[
                  GestureDetector(
                    onTap: () => context.push(
                      '/student-application-detail/${Uri.encodeComponent(apps[i].id)}',
                      extra: apps[i],
                    ),
                    child: _ApplicationCard(app: apps[i]),
                  ),
                  if (i < apps.length - 1) SizedBox(height: 10.h),
                ],
              ],
            ),
    );
  }
}

// ── Summary Row ───────────────────────────────────────────────────────────────

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.apps});
  final List<StudentApplication> apps;

  @override
  Widget build(BuildContext context) {
    final total = apps.length;
    final enCurso = apps.where((a) => a.isActive).length;
    final cerradas = apps.where((a) => a.isClosed).length;

    return Row(
      children: [
        _SummaryCard(
          label: 'Total',
          count: total,
          color: AppColors.primary,
          soft: AppColors.primarySurface,
          icon: Icons.format_list_bulleted_rounded,
        ),
        SizedBox(width: 10.w),
        _SummaryCard(
          label: 'En curso',
          count: enCurso,
          color: AppColors.warning,
          soft: AppColors.warningSoft,
          icon: Icons.schedule_rounded,
        ),
        SizedBox(width: 10.w),
        _SummaryCard(
          label: 'Cerradas',
          count: cerradas,
          color: AppColors.closedAccent,
          soft: AppColors.closedSoft,
          icon: Icons.task_alt_rounded,
        ),
      ],
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.label,
    required this.count,
    required this.color,
    required this.soft,
    required this.icon,
  });

  final String label;
  final int count;
  final Color color;
  final Color soft;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: EdgeInsets.fromLTRB(12.w, 13.h, 10.w, 13.h),
        decoration: BoxDecoration(
          color: soft,
          borderRadius: BorderRadius.circular(14.r),
          border: Border.all(color: color.withValues(alpha: 0.18)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '$count',
                  style: AppTextStyles.poppins(
                    size: 22.sp,
                    weight: FontWeight.w700,
                    color: color,
                    height: 1.0,
                  ),
                ),
                Icon(icon, size: 15.r, color: color.withValues(alpha: 0.55)),
              ],
            ),
            SizedBox(height: 5.h),
            Text(
              label,
              style: AppTextStyles.poppins(
                size: 11.sp,
                weight: FontWeight.w500,
                color: color.withValues(alpha: 0.75),
                height: 1.2,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Filter Tabs ───────────────────────────────────────────────────────────────

class _FilterTabs extends StatelessWidget {
  const _FilterTabs({
    required this.selected,
    required this.all,
    required this.onSelect,
  });
  final _AppFilter selected;
  final List<StudentApplication> all;
  final ValueChanged<_AppFilter> onSelect;

  @override
  Widget build(BuildContext context) {
    final counts = {
      _AppFilter.todas: all.length,
      _AppFilter.enCurso: all.where((a) => a.isActive).length,
      _AppFilter.cerradas: all.where((a) => a.isClosed).length,
    };

    const tabs = [
      (_AppFilter.todas, 'Todas'),
      (_AppFilter.enCurso, 'En curso'),
      (_AppFilter.cerradas, 'Cerradas'),
    ];

    final selectedIndex = tabs.indexWhere((t) => t.$1 == selected).clamp(0, 2);

    return FluidSegmentedNav(
      items: [
        for (final t in tabs)
          FluidNavItem(
            label: t.$2,
            count: (counts[t.$1] ?? 0) > 0 ? counts[t.$1] : null,
          ),
      ],
      selectedIndex: selectedIndex,
      pillColor: AppColors.primary,
      inactiveColor: AppColors.textSecondary,
      borderRadius: 16,
      height: 40,
      backgroundColor: AppColors.surfaceVariant,
      borderColor: AppColors.border,
      onChanged: (index) => onSelect(tabs[index].$1),
    );
  }
}

// ── Application Card ──────────────────────────────────────────────────────────

class _ApplicationCard extends StatelessWidget {
  const _ApplicationCard({required this.app});
  final StudentApplication app;

  String _relativeDate(DateTime date) {
    final diff = DateTime.now().difference(date);
    if (diff.inDays == 0) return 'Hoy';
    if (diff.inDays == 1) return 'Ayer';
    if (diff.inDays < 7) return 'Hace ${diff.inDays} días';
    if (diff.inDays < 30) return 'Hace ${(diff.inDays / 7).floor()} sem.';
    if (diff.inDays < 365) return 'Hace ${(diff.inDays / 30).floor()} mes';
    return 'Hace ${(diff.inDays / 365).floor()} año';
  }

  (Color, Color) get _statusColors => switch (app.status) {
    'PENDING' => (AppColors.primary, AppColors.primarySurface),
    'REVIEWING' => (AppColors.warning, AppColors.warningSoft),
    'WITHDRAWN' => (AppColors.textSecondary, AppColors.surfaceVariant),
    'ACCEPTED' => (AppColors.success, AppColors.successSoft),
    'REJECTED' => (AppColors.error, AppColors.errorSoft),
    _ => (AppColors.textSecondary, AppColors.surfaceVariant),
  };

  @override
  Widget build(BuildContext context) {
    final (accentColor, _) = _statusColors;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16.r),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 12,
            offset: const Offset(0, 2),
          ),
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 3,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16.r),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(width: 3.5.w, color: accentColor),
              Expanded(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(12.w, 14.h, 14.w, 14.h),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      PublicCompanyLink(
                        companyId: app.companyId,
                        name: app.companyName,
                        child: _CompanyAvatar(
                          name: app.companyName,
                          logoUrl: app.companyLogoUrl,
                        ),
                      ),
                      SizedBox(width: 12.w),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              app.jobTitle,
                              style: AppTextStyles.poppins(
                                size: 13.5.sp,
                                weight: FontWeight.w600,
                                color: AppColors.textPrimary,
                                height: 1.3,
                              ),
                            ),
                            SizedBox(height: 2.h),
                            Text(
                              app.companyName,
                              style: AppTextStyles.poppins(
                                size: 11.5.sp,
                                weight: FontWeight.w400,
                                color: AppColors.textSecondary,
                                height: 1.2,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            SizedBox(height: 10.h),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.center,
                              children: [
                                _StatusPill(
                                  status: app.status,
                                  label: app.statusLabel,
                                ),
                                const Spacer(),
                                Icon(
                                  Icons.access_time_rounded,
                                  size: 11.r,
                                  color: AppColors.textDisabled,
                                ),
                                SizedBox(width: 3.w),
                                Text(
                                  _relativeDate(app.createdAt),
                                  style: AppTextStyles.poppins(
                                    size: 10.sp,
                                    color: AppColors.textDisabled,
                                    height: 1.0,
                                  ),
                                ),
                              ],
                            ),
                          ],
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
    );
  }
}

class _CompanyAvatar extends StatelessWidget {
  const _CompanyAvatar({required this.name, required this.logoUrl});
  final String name;
  final String logoUrl;

  @override
  Widget build(BuildContext context) {
    final initial = name.isNotEmpty ? name[0].toUpperCase() : 'E';

    if (logoUrl.isNotEmpty) {
      return Container(
        width: 46.r,
        height: 46.r,
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(12.r),
          border: Border.all(color: AppColors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: Image.network(
          logoUrl,
          width: 46.r,
          height: 46.r,
          fit: BoxFit.contain,
          headers: flutterImageHeaders,
          loadingBuilder: (_, child, progress) =>
              progress == null ? child : _InitialBox(initial: initial),
          errorBuilder: (_, _, _) => _InitialBox(initial: initial),
        ),
      );
    }

    return _InitialBox(initial: initial);
  }
}

class _InitialBox extends StatelessWidget {
  const _InitialBox({required this.initial});
  final String initial;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 46.r,
      height: 46.r,
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(12.r),
      ),
      alignment: Alignment.center,
      child: Text(
        initial,
        style: AppTextStyles.poppins(
          size: 18.sp,
          weight: FontWeight.w700,
          color: Colors.white,
          height: 1,
        ),
      ),
    );
  }
}

// ── Status Pill ───────────────────────────────────────────────────────────────

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.status, required this.label});
  final String status;
  final String label;

  (Color, Color) get _colors => switch (status) {
    'PENDING' => (AppColors.primary, AppColors.primarySurface),
    'REVIEWING' => (AppColors.warning, AppColors.warningSoft),
    'WITHDRAWN' => (AppColors.textSecondary, AppColors.surfaceVariant),
    'ACCEPTED' => (AppColors.success, AppColors.successSoft),
    'REJECTED' => (AppColors.error, AppColors.errorSoft),
    _ => (AppColors.textSecondary, AppColors.surfaceVariant),
  };

  @override
  Widget build(BuildContext context) {
    final (fg, bg) = _colors;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 3.h),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20.r),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6.r,
            height: 6.r,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          SizedBox(width: 5.w),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 10.sp,
              weight: FontWeight.w600,
              color: fg,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Empty State ───────────────────────────────────────────────────────────────

class _EmptyAppsState extends StatelessWidget {
  const _EmptyAppsState({super.key, required this.filter});
  final _AppFilter filter;

  @override
  Widget build(BuildContext context) {
    final (icon, title, subtitle) = switch (filter) {
      _AppFilter.todas => (
        Icons.work_outline_rounded,
        'Aún no tienes postulaciones',
        'Explora vacantes y aplica a\nlas que más te interesen.',
      ),
      _AppFilter.enCurso => (
        Icons.hourglass_empty_rounded,
        'Sin postulaciones en curso',
        'Aquí verás las vacantes que\nestén en revisión o pendientes.',
      ),
      _AppFilter.cerradas => (
        Icons.check_circle_outline_rounded,
        'Sin postulaciones cerradas',
        'Las vacantes aceptadas o\nrechazadas aparecerán aquí.',
      ),
    };

    return SizedBox(
      height: 320.h,
      child: Center(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 40.w),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 76.r,
                height: 76.r,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.15),
                    width: 1.5,
                  ),
                ),
                child: Icon(icon, size: 34.r, color: AppColors.primary),
              ),
              SizedBox(height: 18.h),
              Text(
                title,
                textAlign: TextAlign.center,
                style: AppTextStyles.poppins(
                  size: 15.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                  height: 1.3,
                ),
              ),
              SizedBox(height: 8.h),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  color: AppColors.textSecondary,
                  height: 1.55,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Loading State ─────────────────────────────────────────────────────────────

class _LoadingAppsState extends StatelessWidget {
  const _LoadingAppsState();
  @override
  Widget build(BuildContext context) => const ContentSkeleton();
}

// ── Error State ───────────────────────────────────────────────────────────────

class _ErrorAppsState extends StatelessWidget {
  const _ErrorAppsState({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 40.w),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72.r,
              height: 72.r,
              decoration: const BoxDecoration(
                color: AppColors.errorSoft,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.wifi_off_rounded,
                size: 34.r,
                color: AppColors.error,
              ),
            ),
            SizedBox(height: 16.h),
            Text(
              'No se pudieron cargar\ntus postulaciones',
              textAlign: TextAlign.center,
              style: AppTextStyles.poppins(
                size: 15.sp,
                weight: FontWeight.w600,
                color: AppColors.textPrimary,
                height: 1.3,
              ),
            ),
            SizedBox(height: 6.h),
            Text(
              message,
              textAlign: TextAlign.center,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.textSecondary,
                height: 1.5,
              ),
            ),
            SizedBox(height: 20.h),
            TextButton.icon(
              onPressed: onRetry,
              icon: Icon(
                Icons.refresh_rounded,
                size: 18.r,
                color: AppColors.primary,
              ),
              label: Text(
                'Reintentar',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w600,
                  color: AppColors.primary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
