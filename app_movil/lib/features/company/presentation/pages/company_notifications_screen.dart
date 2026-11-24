library;

import '../../../../core/services/push_notifications.dart';

import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_empty_state.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:flutter/services.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/web_route_policy.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../../core/widgets/app_feedback_panel.dart';
import '../widgets/company_workspace_content.dart';

enum _NotificationFilter { all, unread, priority }

enum _NotificationsAppBarAction { markAllRead, clearAll }

class CompanyNotificationsScreen extends ConsumerStatefulWidget {
  const CompanyNotificationsScreen({super.key, this.showNavigationBar = true});
  final bool showNavigationBar;

  @override
  ConsumerState<CompanyNotificationsScreen> createState() =>
      _CompanyNotificationsScreenState();
}

class _CompanyNotificationsScreenState
    extends ConsumerState<CompanyNotificationsScreen> {
  static const _hideJaguarTipKey = 'company_notifications_hide_jaguar_tip';
  static const _undoDeleteDuration = Duration(seconds: 5);
  static const _clearAllStaggerStep = Duration(milliseconds: 36);
  static const _clearAllSlideDuration = Duration(milliseconds: 220);

  final int _navIndex = 3;
  _NotificationFilter _activeFilter = _NotificationFilter.all;
  bool _showJaguarTip = true;
  bool _clearingAll = false;
  bool _webBusy = false;
  final Set<String> _deletingNotificationIds = <String>{};
  final Map<String, Timer> _pendingDeleteTimers = <String, Timer>{};
  final Set<String> _clearAllAnimatingIds = <String>{};
  Timer? _undoSnackAutoHideTimer;

  @override
  void dispose() {
    _undoSnackAutoHideTimer?.cancel();
    for (final timer in _pendingDeleteTimers.values) {
      timer.cancel();
    }
    _pendingDeleteTimers.clear();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) _loadJaguarTipPreference();
  }

  Future<void> _loadJaguarTipPreference() async {
    final prefs = await SharedPreferences.getInstance();
    final hidden = prefs.getBool(_hideJaguarTipKey) ?? false;
    if (!mounted) return;
    setState(() => _showJaguarTip = !hidden);
  }

  Future<void> _dismissJaguarTip() async {
    setState(() => _showJaguarTip = false);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_hideJaguarTipKey, true);
  }

  bool _isPriority(CompanyNotification notification) {
    final message = notification.message.toLowerCase();
    if (!notification.isRead) {
      return true;
    }

    return message.contains('aceptad') ||
        message.contains('rechazad') ||
        message.contains('nuevo') ||
        message.contains('aplicant') ||
        message.contains('seguimiento') ||
        message.contains('reclutad') ||
        message.contains('respuesta') ||
        message.contains('urgente') ||
        message.contains('importante');
  }

  List<CompanyNotification> _applyFilter(List<CompanyNotification> all) {
    switch (_activeFilter) {
      case _NotificationFilter.unread:
        return all.where((item) => !item.isRead).toList();
      case _NotificationFilter.priority:
        return all.where(_isPriority).toList();
      case _NotificationFilter.all:
        return all;
    }
  }

  String _titleFromMessage(String message) {
    final trimmed = message.trim();
    if (trimmed.isEmpty) {
      return 'Notificacion';
    }

    final byColon = trimmed.split(':').first.trim();
    if (byColon.length >= 6 && byColon.length <= 42) {
      return byColon;
    }

    final byDot = trimmed.split('.').first.trim();
    if (byDot.length >= 6 && byDot.length <= 42) {
      return byDot;
    }

    if (trimmed.length <= 42) {
      return trimmed;
    }

    return '${trimmed.substring(0, 39)}...';
  }

  String _relativeTime(DateTime date) {
    final now = DateTime.now();
    final diff = now.difference(date);

    if (diff.inMinutes < 1) {
      return 'AHORA';
    }
    if (diff.inMinutes < 60) {
      return 'HACE ${diff.inMinutes} MIN';
    }
    if (diff.inHours < 24) {
      return 'HACE ${diff.inHours} HORAS';
    }
    if (diff.inDays == 1) {
      return 'AYER';
    }
    return 'HACE ${diff.inDays} DIAS';
  }

  IconData _iconFor(CompanyNotification item) {
    final message = item.message.toLowerCase();
    if (message.contains('aplicant') || message.contains('postul')) {
      return Icons.person_rounded;
    }
    if (message.contains('aprobad') || message.contains('aceptad')) {
      return Icons.check_circle_rounded;
    }
    if (message.contains('seguimiento') || message.contains('revis')) {
      return Icons.calendar_today_rounded;
    }
    if (message.contains('reclutad') || message.contains('respuesta')) {
      return Icons.support_agent_rounded;
    }
    return Icons.notifications_rounded;
  }

  Color _iconBgFor(CompanyNotification item) {
    final message = item.message.toLowerCase();
    if (message.contains('aplicant') || message.contains('postul')) {
      return const Color(0xFFBFEAF2);
    }
    if (message.contains('aprobad') || message.contains('aceptad')) {
      return const Color(0xFFDDE3E6);
    }
    if (message.contains('seguimiento') || message.contains('revis')) {
      return const Color(0xFFFFE3BF);
    }
    if (message.contains('reclutad') || message.contains('respuesta')) {
      return const Color(0xFFD7D9FB);
    }
    return const Color(0xFFCDECEF);
  }

  bool _isRejectedVacancyMessage(String message) {
    final lower = message.toLowerCase();
    return lower.contains('vacante') && lower.contains('rechazad');
  }

  bool _isApprovedVacancyMessage(String message) {
    final lower = message.toLowerCase();
    return lower.contains('vacante') &&
        (lower.contains('aprobad') ||
            lower.contains('aceptad') ||
            lower.contains('publicad'));
  }

  void _openReviewOutcomeScreen({
    required bool approved,
    required String message,
  }) {
    if (!mounted) return;
    context.push(
      '/company-review-outcome',
      extra: {'approved': approved, 'message': message},
    );
  }

  void _showSnack(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? Colors.red.shade700 : AppColors.primary,
      ),
    );
  }

  Future<void> _onNotificationTap(CompanyNotification item) async {
    if (item.type == 'COMPANY_IDENTITY_CHANGE') {
      final token = ref.read(sessionProvider).asData?.value;
      try {
        if (!item.isRead) {
          await ref
              .read(companyNotificationsProvider.notifier)
              .markAsRead(item.id);
        }
        if (mounted && ref.read(sessionProvider).asData?.value == token) {
          context.go('/company-profile');
        }
      } catch (_) {
        if (mounted && ref.read(sessionProvider).asData?.value == token) {
          _showSnack(
            'No se pudo abrir el aviso. Intenta nuevamente.',
            isError: true,
          );
        }
      }
      return;
    }
    if (['NEW_APPLICANT', 'VACANCY_STATUS'].contains(item.type)) {
      await ref
          .read(pushServiceProvider)
          .open(item.id, router: GoRouter.of(context));
      return;
    }
    final isRejected = _isRejectedVacancyMessage(item.message);
    final isApproved = _isApprovedVacancyMessage(item.message);

    try {
      if (!item.isRead) {
        await ref
            .read(companyNotificationsProvider.notifier)
            .markAsRead(item.id);
      }

      if (isRejected || isApproved) {
        _openReviewOutcomeScreen(
          approved: isApproved && !isRejected,
          message: item.message,
        );
      }
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    }
  }

  Future<void> _onMarkAllRead() async {
    try {
      await ref.read(companyNotificationsProvider.notifier).markAllAsRead();
      _showSnack('Todas las notificaciones marcadas como leidas.');
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    }
  }

  void _scheduleUndoSnackAutoHide() {
    _undoSnackAutoHideTimer?.cancel();
    _undoSnackAutoHideTimer = Timer(_undoDeleteDuration, () {
      if (!mounted) return;
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
    });
  }

  Future<void> _animateClearAllCards(
    List<CompanyNotification> visibleNotifications,
  ) async {
    if (visibleNotifications.isEmpty) return;

    final ids = visibleNotifications.map((item) => item.id).toList();
    setState(() => _clearAllAnimatingIds.clear());

    for (final id in ids) {
      if (!mounted) return;
      setState(() => _clearAllAnimatingIds.add(id));
      await Future<void>.delayed(_clearAllStaggerStep);
    }

    await Future<void>.delayed(_clearAllSlideDuration);
  }

  Future<void> _deleteNotification(CompanyNotification item) async {
    if (_deletingNotificationIds.contains(item.id)) return;

    setState(() => _deletingNotificationIds.add(item.id));
    try {
      final notifier = ref.read(companyNotificationsProvider.notifier);
      final pending = notifier.removeNotificationLocally(item.id);
      if (pending == null) {
        return;
      }

      final messenger = ScaffoldMessenger.of(context);
      messenger.clearSnackBars();
      _undoSnackAutoHideTimer?.cancel();

      _pendingDeleteTimers[item.id]?.cancel();
      _pendingDeleteTimers[item.id] = Timer(_undoDeleteDuration, () async {
        _pendingDeleteTimers.remove(item.id);
        try {
          await notifier.commitDeleteNotification(pending);
        } catch (error) {
          if (!mounted) return;
          notifier.restoreNotificationLocally(pending);
          _showSnack(error.toString(), isError: true);
        }
      });

      messenger.showSnackBar(
        SnackBar(
          content: const Text('Notificacion eliminada'),
          duration: _undoDeleteDuration,
          behavior: SnackBarBehavior.floating,
          margin: EdgeInsets.only(bottom: 80.h, left: 16.w, right: 16.w),
          backgroundColor: AppColors.textPrimary,
          action: SnackBarAction(
            label: 'DESHACER',
            textColor: AppColors.primary,
            onPressed: () {
              final timer = _pendingDeleteTimers.remove(item.id);
              timer?.cancel();
              _undoSnackAutoHideTimer?.cancel();
              notifier.restoreNotificationLocally(pending);
              ScaffoldMessenger.of(context).hideCurrentSnackBar();
            },
          ),
        ),
      );
      _scheduleUndoSnackAutoHide();
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) {
        setState(() => _deletingNotificationIds.remove(item.id));
      }
    }
  }

  Future<bool> _confirmClearAllNotifications() async {
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16.r),
          ),
          title: Text(
            'Limpiar todas las notificaciones',
            style: AppTextStyles.poppins(size: 16.sp, weight: FontWeight.w700),
          ),
          content: Text(
            'Se eliminaran todas las notificaciones de tu lista.',
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: AppColors.textSecondary,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: Text(
                'Cancelar',
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626),
              ),
              child: Text(
                'Limpiar todo',
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  color: AppColors.surface,
                ),
              ),
            ),
          ],
        );
      },
    );

    return result == true;
  }

  Future<void> _onClearAllNotifications() async {
    if (_clearingAll) return;

    _undoSnackAutoHideTimer?.cancel();
    for (final timer in _pendingDeleteTimers.values) {
      timer.cancel();
    }
    _pendingDeleteTimers.clear();
    ScaffoldMessenger.of(context).clearSnackBars();

    final confirmed = await _confirmClearAllNotifications();
    if (!confirmed) return;

    setState(() => _clearingAll = true);
    try {
      final visibleNotifications = ref
          .read(companyNotificationsProvider)
          .when(
            loading: () => const <CompanyNotification>[],
            error: (_, _) => const <CompanyNotification>[],
            data: (items) => _applyFilter(items),
          );

      await _animateClearAllCards(visibleNotifications);

      await ref
          .read(companyNotificationsProvider.notifier)
          .clearAllNotifications();
      _showSnack('Notificaciones limpiadas.');
    } catch (error) {
      _showSnack(error.toString(), isError: true);
    } finally {
      if (mounted) {
        setState(() {
          _clearingAll = false;
          _clearAllAnimatingIds.clear();
        });
      }
    }
  }

  void _onNavTap(int index) {
    if (index == _navIndex) return;

    if (index == 0) {
      context.go('/company-dashboard');
      return;
    }
    if (index == 1) {
      context.go('/company-vacancies');
      return;
    }
    if (index == 2) {
      context.go('/create-vacancy', extra: {'startFresh': true});
      return;
    }
    if (index == 4) {
      context.go('/company-profile');
    }
  }

  Widget _buildFilterChip({
    required String label,
    required _NotificationFilter filter,
  }) {
    final selected = _activeFilter == filter;

    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: () => setState(() => _activeFilter = filter),
      child: AnimatedContainer(
        duration: 180.ms,
        padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 10.h),
        decoration: BoxDecoration(
          color: selected ? AppColors.primary : const Color(0xFFE1E6E9),
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: AppTextStyles.poppins(
            size: 11.sp,
            weight: FontWeight.w600,
            color: selected ? AppColors.surface : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }

  Widget _buildNotificationCard(
    CompanyNotification item, {
    bool deleting = false,
    bool clearingAll = false,
  }) {
    return AnimatedSlide(
      duration: _clearAllSlideDuration,
      curve: Curves.easeInOutCubic,
      offset: clearingAll ? const Offset(-1.05, 0) : Offset.zero,
      child: AnimatedOpacity(
        duration: const Duration(milliseconds: 170),
        opacity: deleting ? 0.55 : (clearingAll ? 0 : 1),
        child: AbsorbPointer(
          absorbing: deleting || clearingAll,
          child: InkWell(
            onTap: () => _onNotificationTap(item),
            borderRadius: BorderRadius.circular(18.r),
            child: Container(
              margin: EdgeInsets.only(bottom: 12.h),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18.r),
                border: item.isRead
                    ? null
                    : Border(
                        left: BorderSide(color: AppColors.primary, width: 4.w),
                      ),
              ),
              child: Padding(
                padding: EdgeInsets.fromLTRB(14.w, 14.h, 14.w, 14.h),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    CircleAvatar(
                      radius: 22.r,
                      backgroundColor: _iconBgFor(item),
                      child: Icon(
                        _iconFor(item),
                        color: const Color(0xFF34606A),
                        size: 21.sp,
                      ),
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
                                  _titleFromMessage(item.message),
                                  style: AppTextStyles.poppins(
                                    size: 16.sp,
                                    weight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              SizedBox(width: 8.w),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Text(
                                    _relativeTime(item.createdAt),
                                    style: AppTextStyles.poppins(
                                      size: 9.sp,
                                      weight: FontWeight.w600,
                                      color: const Color(0xFF9CA3AF),
                                    ),
                                  ),
                                  if (!item.isRead) ...[
                                    SizedBox(height: 3.h),
                                    Container(
                                      width: 9.w,
                                      height: 9.w,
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
                          SizedBox(height: 6.h),
                          Text(
                            item.message,
                            style: AppTextStyles.poppins(
                              size: 12.sp,
                              color: const Color(0xFF374151),
                            ),
                          ),
                        ],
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

  Widget _buildDeleteBackground() {
    return Container(
      margin: EdgeInsets.only(bottom: 12.h),
      padding: EdgeInsets.symmetric(horizontal: 18.w),
      decoration: BoxDecoration(
        color: const Color(0xFFDC2626),
        borderRadius: BorderRadius.circular(18.r),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Icon(
            Icons.delete_outline_rounded,
            color: AppColors.surface,
            size: 20.sp,
          ),
          SizedBox(width: 8.w),
          Text(
            'Eliminar',
            style: AppTextStyles.poppins(
              size: 12.sp,
              weight: FontWeight.w700,
              color: AppColors.surface,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSwipeableNotificationCard(CompanyNotification item) {
    final deleting = _deletingNotificationIds.contains(item.id);
    final clearingAll = _clearAllAnimatingIds.contains(item.id);
    final card = _buildNotificationCard(
      item,
      deleting: deleting,
      clearingAll: clearingAll,
    );
    if (deleting) return card;
    if (clearingAll || _clearingAll) return card;

    return Dismissible(
      key: ValueKey('notification-${item.id}'),
      direction: DismissDirection.endToStart,
      background: _buildDeleteBackground(),
      confirmDismiss: (_) async => true,
      onDismissed: (_) {
        HapticFeedback.mediumImpact();
        _deleteNotification(item);
      },
      child: card,
    );
  }

  Widget _buildEmptyState() {
    return AppEmptyState(
      icon: Icons.notifications_off_rounded,
      imageAsset: 'assets/no_noti.png',
      title: 'No hay notificaciones',
      subtitle: 'Te avisaremos cuando haya algo nuevo para ti.',
    );
  }

  Widget _buildJaguarCard() {
    return Container(
      margin: EdgeInsets.only(top: 6.h),
      decoration: BoxDecoration(
        gradient: AppDecorations.primaryGradient,
        borderRadius: BorderRadius.circular(24.r),
        boxShadow: AppDecorations.glowShadow,
      ),
      clipBehavior: Clip.antiAlias,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              flex: 7,
              child: Padding(
                padding: EdgeInsets.fromLTRB(16.w, 14.h, 10.w, 12.h),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Consejo Jaguar',
                            style: AppTextStyles.heading2.copyWith(
                              color: Colors.white,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: _dismissJaguarTip,
                          visualDensity: VisualDensity.compact,
                          tooltip: 'Cerrar',
                          icon: Icon(
                            Icons.close_rounded,
                            color: Colors.white,
                            size: 18.sp,
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 6.h),
                    Text(
                      'Empieza por las postulaciones pendientes. Abre cada perfil, revisa su CV y actualiza el estado para que el candidato conozca su avance.',
                      style: AppTextStyles.body.copyWith(
                        color: Colors.white.withValues(alpha: 0.95),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              flex: 3,
              child: SizedBox.expand(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Image.asset(
                      'assets/jaguarcinbusiness.png',
                      fit: BoxFit.cover,
                    ),
                    Container(color: AppColors.primary.withValues(alpha: 0.15)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    ).animate().slideY(begin: -0.3).fadeIn(duration: 400.ms);
  }

  Future<void> _runWebAction(Future<void> Function() action) async {
    if (_webBusy) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _webBusy = true);
    try {
      await action();
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _showSnack(
          'No se pudo actualizar el buzón. Inténtalo de nuevo.',
          isError: true,
        );
      }
    } finally {
      if (mounted) setState(() => _webBusy = false);
    }
  }

  Future<void> _clearWebInbox() => _runWebAction(() async {
    final owner = ref.read(sessionProvider).asData?.value;
    if (await _confirmClearAllNotifications() &&
        mounted &&
        ref.read(sessionProvider).asData?.value == owner) {
      await ref
          .read(companyNotificationsProvider.notifier)
          .clearAllNotifications();
    }
  });

  Widget _webInbox(AsyncValue<List<CompanyNotification>> state) {
    final notifier = ref.read(companyNotificationsProvider.notifier);
    final all = state.asData?.value ?? const <CompanyNotification>[];
    final filtered = _applyFilter(all);
    const filters = {
      _NotificationFilter.all: 'Todas',
      _NotificationFilter.unread: 'Sin leer',
      _NotificationFilter.priority: 'Prioritarias',
    };
    return Scaffold(
      body: CompanyWorkspaceContent(
        maxWidth: 900,
        child: ListView(
          padding: const EdgeInsets.symmetric(vertical: 24),
          children: [
            Text('Notificaciones', style: AppTextStyles.pageTitle),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final entry in filters.entries)
                  ChoiceChip(
                    label: Text(entry.value),
                    selected: _activeFilter == entry.key,
                    onSelected: (_) =>
                        setState(() => _activeFilter = entry.key),
                  ),
                IconButton(
                  tooltip: 'Actualizar avisos',
                  onPressed: _webBusy
                      ? null
                      : () => _runWebAction(notifier.refresh),
                  icon: const Icon(Icons.refresh),
                ),
                if (all.any((item) => !item.isRead))
                  TextButton(
                    onPressed: _webBusy
                        ? null
                        : () => _runWebAction(notifier.markAllAsRead),
                    child: const Text('Marcar todas como leídas'),
                  ),
                if (all.isNotEmpty)
                  TextButton(
                    onPressed: _webBusy ? null : _clearWebInbox,
                    child: const Text('Limpiar avisos'),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            if (state.isLoading)
              const Center(
                child: CircularProgressIndicator(
                  semanticsLabel: 'Cargando avisos',
                ),
              )
            else if (state.hasError)
              AppFeedbackPanel(
                kind: AppFeedbackKind.error,
                actionLabel: 'Reintentar',
                onAction: () => _runWebAction(notifier.refresh),
              )
            else if (filtered.isEmpty)
              AppFeedbackPanel(
                kind: all.isEmpty
                    ? AppFeedbackKind.empty
                    : AppFeedbackKind.noResults,
              )
            else
              for (final item in filtered)
                Padding(
                  key: ValueKey(item.id),
                  padding: const EdgeInsets.only(bottom: 12),
                  child: AppSurface(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item.isRead ? 'Leída' : 'Sin leer',
                          style: Theme.of(context).textTheme.labelMedium,
                        ),
                        Text(item.message),
                        Wrap(
                          spacing: 8,
                          children: [
                            TextButton(
                              onPressed: _webBusy || !isRouteId(item.id)
                                  ? null
                                  : () => _runWebAction(
                                      () => context.push<void>(
                                        '/company-notifications/${item.id}',
                                      ),
                                    ),
                              child: const Text('Abrir aviso'),
                            ),
                            IconButton(
                              tooltip: 'Eliminar aviso',
                              onPressed: _webBusy
                                  ? null
                                  : () => _runWebAction(
                                      () =>
                                          notifier.deleteNotification(item.id),
                                    ),
                              icon: const Icon(Icons.delete_outline),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final notificationsAsync = ref.watch(companyNotificationsProvider);
    if (kIsWeb) return _webInbox(notificationsAsync);
    final unreadCount = ref.watch(unreadCompanyNotificationsCountProvider);
    final draftCount = ref.watch(draftJobsCountProvider);
    final hasNotifications = notificationsAsync.when(
      loading: () => false,
      error: (_, _) => false,
      data: (items) => items.isNotEmpty,
    );

    return NativePageScale(
      builder: (context, child) {
        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            flexibleSpace: SectionBackdrop(
              figure: SectionFigure.applications,
              child: const SizedBox.expand(),
            ),
            automaticallyImplyLeading: false,
            backgroundColor: AppColors.background,
            elevation: 0,
            scrolledUnderElevation: 0,
            titleSpacing: 8.w,
            title: Row(
              children: [
                IconButton(
                  onPressed: () => context.go('/company-dashboard'),
                  icon: Icon(
                    Icons.arrow_back_rounded,
                    color: AppColors.primary,
                    size: 22.sp,
                  ),
                ),
                Expanded(
                  child: Text(
                    'Notificaciones',
                    softWrap: true,
                    style: AppTextStyles.pageTitle,
                  ),
                ),
              ],
            ),
            actions: [
              PopupMenuButton<_NotificationsAppBarAction>(
                tooltip: 'Mas acciones',
                onSelected: (action) {
                  if (action == _NotificationsAppBarAction.markAllRead) {
                    _onMarkAllRead();
                    return;
                  }
                  _onClearAllNotifications();
                },
                itemBuilder: (context) => [
                  PopupMenuItem<_NotificationsAppBarAction>(
                    value: _NotificationsAppBarAction.markAllRead,
                    enabled: unreadCount > 0,
                    child: Row(
                      children: [
                        Icon(
                          Icons.done_all_rounded,
                          size: 18.sp,
                          color: AppColors.primary,
                        ),
                        SizedBox(width: 10.w),
                        Text(
                          'Marcar leidas',
                          style: AppTextStyles.poppins(size: 12.sp),
                        ),
                      ],
                    ),
                  ),
                  PopupMenuItem<_NotificationsAppBarAction>(
                    value: _NotificationsAppBarAction.clearAll,
                    enabled: hasNotifications && !_clearingAll,
                    child: Row(
                      children: [
                        Icon(
                          Icons.delete_sweep_outlined,
                          size: 18.sp,
                          color: const Color(0xFFDC2626),
                        ),
                        SizedBox(width: 10.w),
                        Text(
                          _clearingAll ? 'Limpiando...' : 'Limpiar todo',
                          style: AppTextStyles.poppins(
                            size: 12.sp,
                            color: const Color(0xFFDC2626),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                icon: Icon(
                  Icons.more_vert_rounded,
                  color: AppColors.primary,
                  size: 22.sp,
                ),
              ),
              SizedBox(width: 4.w),
            ],
          ),
          body: SectionBackdrop(
            figure: SectionFigure.subtle,
            child: RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () =>
                  ref.read(companyNotificationsProvider.notifier).refresh(),
              child: notificationsAsync.when(
                loading: () => ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: [
                    SizedBox(height: 16.h),
                    Center(
                      child: CircularProgressIndicator(
                        color: AppColors.primary,
                        strokeWidth: 2.4,
                      ),
                    ),
                  ],
                ),
                error: (error, _) => ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: EdgeInsets.all(18.r),
                  children: [
                    SizedBox(height: 20.h),
                    Text(
                      'No pudimos cargar tus notificaciones.',
                      style: AppTextStyles.poppins(
                        size: 16.sp,
                        weight: FontWeight.w700,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      error.toString(),
                      style: AppTextStyles.poppins(
                        size: 12.sp,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    SizedBox(height: 16.h),
                    FilledButton.icon(
                      onPressed: () => ref
                          .read(companyNotificationsProvider.notifier)
                          .refresh(),
                      icon: const Icon(Icons.refresh_rounded),
                      label: const Text('Reintentar'),
                    ),
                  ],
                ),
                data: (allNotifications) {
                  final filtered = _applyFilter(allNotifications);

                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: EdgeInsets.fromLTRB(14.w, 12.h, 14.w, 90.h),
                    children: [
                      SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          children: [
                            _buildFilterChip(
                              label: 'Todas',
                              filter: _NotificationFilter.all,
                            ),
                            SizedBox(width: 8.w),
                            _buildFilterChip(
                              label: 'No leidas',
                              filter: _NotificationFilter.unread,
                            ),
                            SizedBox(width: 8.w),
                            _buildFilterChip(
                              label: 'Prioritarias',
                              filter: _NotificationFilter.priority,
                            ),
                          ],
                        ),
                      ),
                      SizedBox(height: 12.h),
                      if (allNotifications.isNotEmpty)
                        Padding(
                          padding: EdgeInsets.only(bottom: 10.h),
                          child: Row(
                            children: [
                              if (unreadCount > 0)
                                Text(
                                  '$unreadCount sin leer',
                                  style: AppTextStyles.poppins(
                                    size: 11.sp,
                                    weight: FontWeight.w600,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      if (filtered.isEmpty)
                        _buildEmptyState()
                      else
                        ...filtered.map(_buildSwipeableNotificationCard),
                      AnimatedSize(
                        duration: const Duration(milliseconds: 300),
                        curve: Curves.easeInOut,
                        child: (filtered.isNotEmpty && _showJaguarTip)
                            ? _buildJaguarCard()
                            : const SizedBox.shrink(),
                      ),
                    ],
                  );
                },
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
