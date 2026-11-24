library;

import '../widgets/student_detail_content.dart';

import '../../../../core/services/push_notifications.dart';

import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';

enum _NotifFilter { all, unread }

// ── Contextual bottom-sheet data ──────────────────────────────────────────────
typedef _NotifCtx = ({
  IconData icon,
  Color iconBg,
  Color iconColor,
  String title,
  String subtitle,
  String buttonLabel,
  bool navigateToDashboard,
});

class StudentNotificationsScreen extends ConsumerStatefulWidget {
  const StudentNotificationsScreen({super.key});

  @override
  ConsumerState<StudentNotificationsScreen> createState() =>
      _StudentNotificationsScreenState();
}

class _StudentNotificationsScreenState
    extends ConsumerState<StudentNotificationsScreen> {
  _NotifFilter _filter = _NotifFilter.all;

  // ── Helpers ────────────────────────────────────────────────────────────────

  List<StudentNotification> _apply(List<StudentNotification> all) {
    if (_filter == _NotifFilter.unread) {
      return all.where((n) => !n.isRead).toList();
    }
    return all;
  }

  IconData _iconFor(StudentNotification n) {
    if (n.type == 'COMPANY_NEW_JOB') return Icons.work_outline_rounded;
    final outcome = n.applicationOutcome;
    if (outcome == 'ACCEPTED') return Icons.celebration_rounded;
    if (outcome == 'REJECTED') return Icons.sentiment_neutral_rounded;
    if (outcome == 'REVIEWING') return Icons.pending_rounded;
    return Icons.notifications_rounded;
  }

  Color _iconBgFor(StudentNotification n) {
    final outcome = n.applicationOutcome;
    if (outcome == 'ACCEPTED') return AppColors.successSoft;
    if (outcome == 'REJECTED') return AppColors.errorSoft;
    if (outcome == 'REVIEWING') return AppColors.infoSoft;
    return AppColors.primarySurface;
  }

  Color _iconColorFor(StudentNotification n) {
    final outcome = n.applicationOutcome;
    if (outcome == 'ACCEPTED') return AppColors.success;
    if (outcome == 'REJECTED') return AppColors.error;
    if (outcome == 'REVIEWING') return AppColors.info;
    return AppColors.primary;
  }

  _NotifCtx _ctxFor(StudentNotification n) {
    final outcome = n.applicationOutcome;
    if (outcome == 'ACCEPTED') {
      return (
        icon: Icons.celebration_rounded,
        iconBg: AppColors.successSoft,
        iconColor: AppColors.success,
        title: '¡Felicidades!',
        subtitle:
            'Tu postulación fue seleccionada. Revisa Mis Apps para ver los detalles.',
        buttonLabel: 'Ver Mis Apps',
        navigateToDashboard: true,
      );
    }
    if (outcome == 'REJECTED') {
      return (
        icon: Icons.sentiment_neutral_rounded,
        iconBg: AppColors.errorSoft,
        iconColor: AppColors.error,
        title: 'Proceso cerrado',
        subtitle:
            'Esta vez no fuiste seleccionado, pero cada postulación fortalece tu camino.',
        buttonLabel: 'Ver Mis Apps',
        navigateToDashboard: true,
      );
    }
    if (outcome == 'REVIEWING') {
      return (
        icon: Icons.pending_rounded,
        iconBg: AppColors.infoSoft,
        iconColor: AppColors.info,
        title: 'Tu perfil está en revisión',
        subtitle:
            'La empresa está revisando tu postulación. Te avisaremos pronto.',
        buttonLabel: 'Ver Mis Apps',
        navigateToDashboard: true,
      );
    }
    return (
      icon: Icons.notifications_rounded,
      iconBg: AppColors.primarySurface,
      iconColor: AppColors.primary,
      title: n.title,
      subtitle: n.body.isNotEmpty ? n.body : n.message,
      buttonLabel: 'Entendido',
      navigateToDashboard: false,
    );
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  void _showSnack(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.error : AppColors.primary,
        behavior: SnackBarBehavior.floating,
        margin: EdgeInsets.only(bottom: 16.h, left: 16.w, right: 16.w),
      ),
    );
  }

  Future<void> _onTap(StudentNotification n) async {
    if (n.type == 'APPLICATION_STATUS') {
      await ref
          .read(pushServiceProvider)
          .open(n.id, router: GoRouter.of(context));
      return;
    }
    if (!n.isRead) {
      try {
        await ref.read(studentNotificationsProvider.notifier).markAsRead(n.id);
      } catch (e) {
        _showSnack(e.toString(), isError: true);
        return;
      }
    }
    if (mounted && n.type == 'COMPANY_NEW_JOB' && n.jobId != null) {
      await context.push(
        '/student-job-detail/${Uri.encodeComponent(n.jobId!)}',
      );
      return;
    }
    if (mounted) _showContextSheet(n);
  }

  Future<void> _onMarkAllRead() async {
    try {
      await ref.read(studentNotificationsProvider.notifier).markAllAsRead();
      _showSnack('Todas las notificaciones marcadas como leídas.');
    } catch (e) {
      _showSnack(e.toString(), isError: true);
    }
  }

  Future<bool?> _onSwipeRight(StudentNotification n) async {
    if (n.isRead) return false;
    try {
      await ref.read(studentNotificationsProvider.notifier).markAsRead(n.id);
      _showSnack('Notificación marcada como leída.');
    } catch (e) {
      _showSnack(e.toString(), isError: true);
    }
    return false; // snap back — card stays in list
  }

  void _onSwipeLeft(StudentNotification n) {
    HapticFeedback.mediumImpact();
    ref
        .read(studentNotificationsProvider.notifier)
        .deleteNotification(n.id)
        .then((_) => _showSnack('Notificación eliminada.'))
        .catchError((Object e) => _showSnack(e.toString(), isError: true));
  }

  void _goBack() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/student-dashboard');
    }
  }

  // ── Deep-link resolver ─────────────────────────────────────────────────────

  /// Resolves [n.applicationId] against the loaded applications list.
  /// Refreshes once if the list is cold or the id is missing, then navigates
  /// to the detail screen. Falls back to the dashboard with a snackbar if
  /// the application still cannot be found.
  Future<void> _resolveAndNavigate(StudentNotification n) async {
    final appId = n.applicationId;
    if (appId == null) {
      if (mounted) context.go('/student-dashboard?tab=apps');
      return;
    }

    StudentApplication? findById(List<StudentApplication>? list) =>
        list?.where((a) => a.id == appId).firstOrNull;

    StudentApplication? found = findById(
      ref.read(studentApplicationsProvider).value,
    );

    if (found == null) {
      await ref.read(studentApplicationsProvider.notifier).refresh();
      if (!mounted) return;
      found = findById(ref.read(studentApplicationsProvider).value);
    }

    if (!mounted) return;

    if (found != null) {
      context.push(
        '/student-application-detail/${Uri.encodeComponent(found.id)}',
        extra: found,
      );
    } else {
      _showSnack('No pudimos abrir esa postulación. Revisa Mis Apps.');
      context.go('/student-dashboard?tab=apps');
    }
  }

  // ── Bottom sheet ───────────────────────────────────────────────────────────

  void _showContextSheet(StudentNotification n) {
    final ctx = _ctxFor(n);
    final isDeepLinkable =
        n.isApplicationStatusNotification && n.applicationId != null;

    final effectiveCtx = isDeepLinkable
        ? (
            icon: ctx.icon,
            iconBg: ctx.iconBg,
            iconColor: ctx.iconColor,
            title: ctx.title,
            subtitle: ctx.subtitle,
            buttonLabel: 'Ver postulación',
            navigateToDashboard: false,
          )
        : ctx;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _NotifContextSheet(
        ctx: effectiveCtx,
        onAction: isDeepLinkable
            ? () async {
                Navigator.of(context).pop();
                await _resolveAndNavigate(n);
              }
            : () async {
                Navigator.of(context).pop();
                if (ctx.navigateToDashboard) {
                  context.go('/student-dashboard?tab=apps');
                }
              },
      ),
    );
  }

  // ── Widget builders ────────────────────────────────────────────────────────

  Widget _buildFilterChip({
    required String label,
    required _NotifFilter filter,
  }) {
    final selected = _filter == filter;
    return StudentDetailAction(
      onTap: () => setState(() => _filter = filter),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 9.h),
        decoration: BoxDecoration(
          color: selected ? AppColors.primary : AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: AppTextStyles.poppins(
            size: 11.sp,
            weight: FontWeight.w600,
            color: selected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildSwipeBg({
    required AlignmentGeometry alignment,
    required Color color,
    required IconData icon,
    required String label,
  }) {
    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(16.r),
      ),
      padding: EdgeInsets.symmetric(horizontal: 20.w),
      alignment: alignment,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: Colors.white, size: 20.sp),
          SizedBox(width: 6.w),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 12.sp,
              weight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCard(StudentNotification n) {
    final unread = !n.isRead;
    return StudentDetailAction(
      onTap: () => _onTap(n),
      child: Container(
        margin: EdgeInsets.only(bottom: 10.h),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(16.r),
          border: unread
              ? Border(
                  left: BorderSide(color: AppColors.primary, width: 3.5.w),
                )
              : null,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Padding(
          padding: EdgeInsets.all(14.r),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42.w,
                height: 42.w,
                decoration: BoxDecoration(
                  color: _iconBgFor(n),
                  shape: BoxShape.circle,
                ),
                child: Icon(_iconFor(n), color: _iconColorFor(n), size: 20.sp),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            n.title,
                            style: AppTextStyles.poppins(
                              size: 13.sp,
                              weight: unread
                                  ? FontWeight.w700
                                  : FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                        SizedBox(width: 8.w),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              n.relativeTime,
                              style: AppTextStyles.poppins(
                                size: 9.sp,
                                weight: FontWeight.w600,
                                color: AppColors.textDisabled,
                              ),
                            ),
                            if (unread) ...[
                              SizedBox(height: 4.h),
                              Container(
                                width: 8.w,
                                height: 8.w,
                                decoration: const BoxDecoration(
                                  color: AppColors.primary,
                                  shape: BoxShape.circle,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                    if (n.body.isNotEmpty) ...[
                      SizedBox(height: 4.h),
                      Text(
                        n.body,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          color: unread
                              ? AppColors.textSecondary
                              : AppColors.textDisabled,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSwipeable(StudentNotification n) {
    return Dismissible(
      key: ValueKey('notif-${n.id}'),
      direction: DismissDirection.horizontal,
      background: _buildSwipeBg(
        alignment: Alignment.centerLeft,
        color: AppColors.primary,
        icon: Icons.done_rounded,
        label: 'Leída',
      ),
      secondaryBackground: _buildSwipeBg(
        alignment: Alignment.centerRight,
        color: AppColors.error,
        icon: Icons.delete_outline_rounded,
        label: 'Eliminar',
      ),
      confirmDismiss: (direction) async {
        if (direction == DismissDirection.startToEnd) {
          return _onSwipeRight(n);
        }
        return true;
      },
      onDismissed: (direction) {
        if (direction == DismissDirection.endToStart) {
          _onSwipeLeft(n);
        }
      },
      child: _buildCard(n),
    );
  }

  Widget _buildEmpty({required bool isFilteredEmpty}) {
    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 32.w),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipOval(
              child: Image.asset(
                'assets/no_noti.png',
                width: 220,
                height: 220,
                fit: BoxFit.cover,
                semanticLabel: 'Jaguar UAM con lupa: sin notificaciones',
              ),
            ),
            SizedBox(height: 16.h),
            Text(
              isFilteredEmpty
                  ? 'Sin notificaciones pendientes'
                  : 'Sin notificaciones',
              style: AppTextStyles.poppins(
                size: 16.sp,
                weight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
              textAlign: TextAlign.center,
            ),
            SizedBox(height: 8.h),
            Text(
              isFilteredEmpty
                  ? 'Estás al día. Te avisaremos cuando haya novedades.'
                  : 'Aquí verás las actualizaciones sobre tus postulaciones.',
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final asyncNotifs = ref.watch(studentNotificationsProvider);
    final unreadCount = ref.watch(unreadStudentNotificationsCountProvider);

    return NativePageScale(
      builder: (context, _) {
        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            flexibleSpace: SectionBackdrop(
              figure: SectionFigure.applications,
              child: const SizedBox.expand(),
            ),
            backgroundColor: AppColors.surface,
            elevation: 0,
            scrolledUnderElevation: 0.5,
            surfaceTintColor: Colors.transparent,
            shadowColor: Colors.black.withValues(alpha: 0.06),
            leading: IconButton(
              onPressed: _goBack,
              icon: Icon(
                Icons.arrow_back_ios_new_rounded,
                color: AppColors.primary,
                size: 20.sp,
              ),
            ),
            title: Text('Notificaciones', style: AppTextStyles.pageTitle),
            actions: [
              TextButton(
                onPressed: unreadCount > 0 ? _onMarkAllRead : null,
                child: Text(
                  'Marcar leídas',
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    weight: FontWeight.w600,
                    color: unreadCount > 0
                        ? AppColors.primary
                        : AppColors.textDisabled,
                  ),
                ),
              ),
              SizedBox(width: 4.w),
            ],
          ),
          body: StudentDetailContent(
            maxWidth: 960,
            child: SectionBackdrop(
              figure: SectionFigure.subtle,
              child: RefreshIndicator(
                color: AppColors.primary,
                onRefresh: () =>
                    ref.read(studentNotificationsProvider.notifier).refresh(),
                child: asyncNotifs.when(
                  loading: () => const ContentSkeleton(
                    layout: SkeletonLayout.notifications,
                  ),
                  error: (error, _) => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: EdgeInsets.all(20.r),
                    children: [
                      SizedBox(height: 40.h),
                      Icon(
                        Icons.wifi_off_rounded,
                        size: 48.sp,
                        color: AppColors.textDisabled,
                      ),
                      SizedBox(height: 16.h),
                      Text(
                        'No se pudieron cargar las notificaciones.',
                        style: AppTextStyles.poppins(
                          size: 15.sp,
                          weight: FontWeight.w700,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        error.toString().replaceFirst('Exception: ', ''),
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          color: AppColors.textSecondary,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      SizedBox(height: 24.h),
                      Center(
                        child: FilledButton.icon(
                          onPressed: () => ref
                              .read(studentNotificationsProvider.notifier)
                              .refresh(),
                          style: FilledButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12.r),
                            ),
                          ),
                          icon: const Icon(Icons.refresh_rounded),
                          label: const Text('Reintentar'),
                        ),
                      ),
                    ],
                  ),
                  data: (all) {
                    final filtered = _apply(all);
                    final isFilteredEmpty =
                        filtered.isEmpty && _filter == _NotifFilter.unread;

                    return ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: EdgeInsets.fromLTRB(16.w, 14.h, 16.w, 32.h),
                      children: [
                        Row(
                          children: [
                            _buildFilterChip(
                              label: 'Todas',
                              filter: _NotifFilter.all,
                            ),
                            SizedBox(width: 8.w),
                            _buildFilterChip(
                              label: 'No leídas',
                              filter: _NotifFilter.unread,
                            ),
                          ],
                        ),
                        SizedBox(height: 14.h),
                        if (unreadCount > 0 && _filter == _NotifFilter.all) ...[
                          Text(
                            '$unreadCount sin leer',
                            style: AppTextStyles.poppins(
                              size: 11.sp,
                              weight: FontWeight.w600,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          SizedBox(height: 10.h),
                        ],
                        if (filtered.isEmpty)
                          Padding(
                            padding: EdgeInsets.only(top: 60.h),
                            child: _buildEmpty(
                              isFilteredEmpty: isFilteredEmpty,
                            ),
                          )
                        else
                          ...filtered.map(_buildSwipeable),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

// ── Contextual bottom sheet ────────────────────────────────────────────────────

class _NotifContextSheet extends StatefulWidget {
  const _NotifContextSheet({required this.ctx, required this.onAction});

  final _NotifCtx ctx;
  final Future<void> Function() onAction;

  @override
  State<_NotifContextSheet> createState() => _NotifContextSheetState();
}

class _NotifContextSheetState extends State<_NotifContextSheet> {
  bool _loading = false;

  Future<void> _handleTap() async {
    if (_loading) return;
    setState(() => _loading = true);
    try {
      await widget.onAction();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return NativePageScale(
      builder: (_, _) {
        return Container(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24.r)),
          ),
          padding: EdgeInsets.fromLTRB(24.w, 20.h, 24.w, 32.h),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 36.w,
                height: 4.h,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              SizedBox(height: 24.h),
              Container(
                width: 64.w,
                height: 64.w,
                decoration: BoxDecoration(
                  color: widget.ctx.iconBg,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  widget.ctx.icon,
                  color: widget.ctx.iconColor,
                  size: 30.sp,
                ),
              ),
              SizedBox(height: 16.h),
              Text(
                widget.ctx.title,
                style: AppTextStyles.poppins(
                  size: 18.sp,
                  weight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 8.h),
              Text(
                widget.ctx.subtitle,
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  color: AppColors.textSecondary,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 28.h),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _loading ? null : _handleTap,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    disabledBackgroundColor: AppColors.primary.withValues(
                      alpha: 0.6,
                    ),
                    padding: EdgeInsets.symmetric(vertical: 14.h),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14.r),
                    ),
                  ),
                  child: _loading
                      ? SizedBox(
                          height: 20.h,
                          width: 20.h,
                          child: const CircularProgressIndicator(
                            color: Colors.white,
                            strokeWidth: 2,
                          ),
                        )
                      : Text(
                          widget.ctx.buttonLabel,
                          style: AppTextStyles.poppins(
                            size: 14.sp,
                            weight: FontWeight.w600,
                            color: Colors.white,
                          ),
                        ),
                ),
              ),
              SizedBox(height: MediaQuery.of(context).padding.bottom),
            ],
          ),
        );
      },
    );
  }
}
