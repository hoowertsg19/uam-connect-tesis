import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/application_history_section.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'internship_panel.dart';

({
  String label,
  String title,
  String description,
  Color bg,
  Color fg,
  Color border,
  int stepIndex,
})
_v2ApplicationTone(String status) => switch (status) {
  'PENDING' => (
    label: 'Recibida',
    title: 'Postulación recibida',
    description:
        'Tu postulación fue enviada. Mientras no entre en revisión puedes reemplazar tu CV o retirarla.',
    bg: const Color(0xFFE7F6F7),
    fg: AppAdaptiveTokens.v2Action,
    border: const Color(0xFFBDE3E7),
    stepIndex: 0,
  ),
  'REVIEWING' => (
    label: 'En revisión',
    title: 'En revisión por la empresa',
    description:
        'La empresa está revisando tu perfil. Te notificaremos en cuanto exista una actualización.',
    bg: const Color(0xFFEDF6FF),
    fg: const Color(0xFF0F5696),
    border: const Color(0xFFC8E0F8),
    stepIndex: 1,
  ),
  'ACCEPTED' => (
    label: 'Seleccionada',
    title: '¡Perfil seleccionado!',
    description:
        'Fuiste seleccionado/a para continuar con esta oportunidad. Revisa tu correo para los próximos pasos.',
    bg: const Color(0xFFE9F5EE),
    fg: AppAdaptiveTokens.successText,
    border: const Color(0xFFB9DEC8),
    stepIndex: 2,
  ),
  'REJECTED' => (
    label: 'No seleccionada',
    title: 'Proceso cerrado',
    description:
        'No fuiste seleccionado/a en esta ocasión, pero cada postulación fortalece tu experiencia profesional.',
    bg: const Color(0xFFF3F5F7),
    fg: const Color(0xFF4C5F6A),
    border: const Color(0xFFD5DEE3),
    stepIndex: 2,
  ),
  'WITHDRAWN' => (
    label: 'Retirada',
    title: 'Postulación retirada',
    description:
        'Retiraste voluntariamente esta candidatura de forma definitiva (RN-07).',
    bg: const Color(0xFFE9F5EE),
    fg: const Color(0xFF17694A),
    border: const Color(0xFFB9DEC8),
    stepIndex: 2,
  ),
  _ => (
    label: 'En curso',
    title: 'En seguimiento',
    description: 'Tu postulación está registrada en la plataforma.',
    bg: const Color(0xFFE7F6F7),
    fg: AppAdaptiveTokens.v2Action,
    border: const Color(0xFFBDE3E7),
    stepIndex: 0,
  ),
};

String _v2FormatDate(DateTime dt) {
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return '${dt.day} ${months[dt.month - 1]} ${dt.year}';
}

String _v2RelativeDate(DateTime date) {
  final diff = DateTime.now().difference(date);
  if (diff.inDays <= 0) return 'Hoy';
  if (diff.inDays == 1) return 'Ayer';
  if (diff.inDays < 7) return 'Hace ${diff.inDays} días';
  if (diff.inDays < 30) return 'Hace ${(diff.inDays / 7).floor()} sem.';
  if (diff.inDays < 365) return 'Hace ${(diff.inDays / 30).floor()} mes';
  return 'Hace ${(diff.inDays / 365).floor()} año';
}

/// Diálogo V2 de confirmación de retiro (`PAR-08` Figma `86:1401`).
Future<bool?> showV2WithdrawConfirmDialog(BuildContext context) {
  return showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      backgroundColor: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: AppAdaptiveTokens.v2Line),
      ),
      title: Text(
        '¿Retirar esta postulación?',
        style: AppTextStyles.poppins(
          size: 20,
          weight: FontWeight.w600,
          color: AppAdaptiveTokens.v2Ink,
          height: 1.25,
        ),
      ),
      content: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: Text(
          'El retiro voluntario es definitivo y permanente para esta oportunidad (RN-07). La empresa ya no verá esta candidatura como activa.',
          style: AppTextStyles.poppins(
            size: 13.5,
            color: AppAdaptiveTokens.v2Muted,
            height: 1.5,
          ),
        ),
      ),
      actions: [
        OutlinedButton(
          style: v2SecondaryButtonStyle(),
          onPressed: () => Navigator.of(dialog).pop(false),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xFFB42318),
            foregroundColor: Colors.white,
            minimumSize: const Size(0, 44),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
            ),
            textStyle: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w600,
              color: Colors.white,
            ),
          ),
          onPressed: () => Navigator.of(dialog).pop(true),
          child: const Text('Confirmar retiro'),
        ),
      ],
    ),
  );
}

/// Diálogo V2 informativo antes de reemplazar CV autorizado (`PAR-08` Figma `86:1410`).
Future<bool?> showV2ReplaceCvConfirmDialog(
  BuildContext context, {
  String? fileName,
}) {
  return showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      backgroundColor: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: AppAdaptiveTokens.v2Line),
      ),
      title: Text(
        'Reemplazar CV autorizado',
        style: AppTextStyles.poppins(
          size: 20,
          weight: FontWeight.w600,
          color: AppAdaptiveTokens.v2Ink,
          height: 1.25,
        ),
      ),
      content: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: AppAdaptiveTokens.v2Canvas,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppAdaptiveTokens.v2Line),
              ),
              child: Text(
                'Archivo privado · Sin URL pública',
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              fileName != null && fileName.trim().isNotEmpty
                  ? 'Se asociará "$fileName" a esta postulación. El historial conservará los documentos anteriores mientras no pase a revisión.'
                  : 'El nuevo documento sustituirá al CV actual mientras la postulación siga pendiente de revisión.',
              style: AppTextStyles.poppins(
                size: 13.5,
                color: AppAdaptiveTokens.v2Muted,
                height: 1.5,
              ),
            ),
          ],
        ),
      ),
      actions: [
        OutlinedButton(
          style: v2SecondaryButtonStyle(),
          onPressed: () => Navigator.of(dialog).pop(false),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          style: v2PrimaryButtonStyle(),
          onPressed: () => Navigator.of(dialog).pop(true),
          child: const Text('Reemplazar CV'),
        ),
      ],
    ),
  );
}

/// Presentación Web V2 de `PAR-07` (`Mis postulaciones`).
class V2ParticipantMyAppsView extends StatelessWidget {
  const V2ParticipantMyAppsView({
    super.key,
    required this.appsAsync,
    required this.filterIndex,
    required this.onFilterChanged,
    required this.onRefresh,
    required this.onExplore,
    required this.onOpenApplication,
    this.pendingAttempts = const [],
    this.resolvingJobId,
    this.onResolvePending,
  });

  final AsyncValue<List<StudentApplication>> appsAsync;
  final int filterIndex;
  final ValueChanged<int> onFilterChanged;
  final Future<void> Function() onRefresh;
  final VoidCallback onExplore;
  final ValueChanged<StudentApplication> onOpenApplication;
  final List<PendingApplicationIntent> pendingAttempts;
  final String? resolvingJobId;
  final ValueChanged<PendingApplicationIntent>? onResolvePending;

  List<StudentApplication> _filterApps(List<StudentApplication> all) =>
      switch (filterIndex) {
        1 => all.where((a) => a.isActive).toList(),
        2 => all.where((a) => a.isClosed).toList(),
        _ => all,
      };

  @override
  Widget build(BuildContext context) {
    final textScale = MediaQuery.textScalerOf(context).scale(14);
    final appsList = appsAsync.asData?.value ?? const <StudentApplication>[];
    final activeCount = appsList.where((a) => a.isActive).length;
    final closedCount = appsList.where((a) => a.isClosed).length;

    return RefreshIndicator(
      onRefresh: onRefresh,
      color: AppAdaptiveTokens.v2Action,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = constraints.maxWidth;
          final appWidth = AppWidth.fromWidth(width);
          final compact = appWidth == AppWidth.compact;
          final gutter = appWidth.gutter;
          final useTable = width >= 760 && textScale <= 20;

          return SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: EdgeInsets.fromLTRB(gutter, compact ? 16 : 24, gutter, 28),
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(
                  maxWidth: AppAdaptiveTokens.content,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const V2ParticipantDarkBanner(
                      eyebrow: 'TU ESPACIO  /  POSTULACIONES',
                      title: 'Cada paso de tu camino profesional importa.',
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'POSTULACIONES / MI ACTIVIDAD',
                      style: AppTextStyles.poppins(
                        size: 11.5,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Action,
                        letterSpacing: 0.7,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Tu camino, paso a paso',
                      style: AppTextStyles.poppins(
                        size: compact ? 24 : 30,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Ink,
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Consulta tus postulaciones y el estado informado para cada oportunidad.',
                      style: AppTextStyles.poppins(
                        size: 14,
                        color: AppAdaptiveTokens.v2Muted,
                        height: 1.45,
                      ),
                    ),
                    if (pendingAttempts.isNotEmpty) ...[
                      const SizedBox(height: 18),
                      _PendingAttemptsCard(
                        pendingAttempts: pendingAttempts,
                        resolvingJobId: resolvingJobId,
                        onResolvePending: onResolvePending,
                      ),
                    ],
                    const SizedBox(height: 20),
                    Wrap(
                      spacing: 12,
                      runSpacing: 10,
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        _V2AppsFilterStrip(
                          filterIndex: filterIndex,
                          totalCount: appsList.length,
                          activeCount: activeCount,
                          closedCount: closedCount,
                          onFilterChanged: onFilterChanged,
                        ),
                        OutlinedButton(
                          style: v2SecondaryButtonStyle(),
                          onPressed: () => onRefresh(),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.refresh_rounded, size: 18),
                              SizedBox(width: 8),
                              Flexible(child: Text('Actualizar')),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    appsAsync.when(
                      loading: () => Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppAdaptiveTokens.v2Line),
                        ),
                        child: const ContentSkeleton(
                          layout: SkeletonLayout.cards,
                          scrollable: false,
                          padding: EdgeInsets.zero,
                        ),
                      ),
                      error: (err, _) => _V2AppsErrorCard(
                        message: err.toString().replaceFirst('Exception: ', ''),
                        onRetry: () => onRefresh(),
                      ),
                      data: (apps) {
                        final filtered = _filterApps(apps);
                        if (filtered.isEmpty) {
                          return _V2AppsEmptyCard(
                            filterIndex: filterIndex,
                            onExplore: onExplore,
                          );
                        }
                        return _V2AppsTableCard(
                          apps: filtered,
                          useTable: useTable,
                          onOpenApplication: onOpenApplication,
                        );
                      },
                    ),
                    const SizedBox(height: 20),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: OutlinedButton(
                        style: v2SecondaryButtonStyle(),
                        onPressed: onExplore,
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.search_rounded, size: 18),
                            SizedBox(width: 8),
                            Flexible(child: Text('Explorar más oportunidades')),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 24),
                    const V2ParticipantPrivacyFooter(),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _PendingAttemptsCard extends StatelessWidget {
  const _PendingAttemptsCard({
    required this.pendingAttempts,
    required this.resolvingJobId,
    required this.onResolvePending,
  });

  final List<PendingApplicationIntent> pendingAttempts;
  final String? resolvingJobId;
  final ValueChanged<PendingApplicationIntent>? onResolvePending;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF8E6),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFF3D082)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.pending_actions_rounded,
                size: 20,
                color: Color(0xFF915C00),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Tienes ${pendingAttempts.length} intento(s) de postulación pendiente(s) de confirmación.',
                  style: AppTextStyles.poppins(
                    size: 13.5,
                    weight: FontWeight.w600,
                    color: const Color(0xFF704700),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          for (final item in pendingAttempts)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Wrap(
                spacing: 12,
                runSpacing: 8,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    'Vacante #${item.jobId}',
                    style: AppTextStyles.poppins(
                      size: 13,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                  OutlinedButton(
                    style: v2SecondaryButtonStyle(),
                    onPressed:
                        onResolvePending == null || resolvingJobId == item.jobId
                        ? null
                        : () => onResolvePending!(item),
                    child: Text(
                      resolvingJobId == item.jobId
                          ? 'Comprobando...'
                          : 'Resolver',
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

class _V2AppsFilterStrip extends StatelessWidget {
  const _V2AppsFilterStrip({
    required this.filterIndex,
    required this.totalCount,
    required this.activeCount,
    required this.closedCount,
    required this.onFilterChanged,
  });

  final int filterIndex;
  final int totalCount;
  final int activeCount;
  final int closedCount;
  final ValueChanged<int> onFilterChanged;

  @override
  Widget build(BuildContext context) {
    final items = [
      (0, 'Todas ($totalCount)'),
      (1, 'En curso ($activeCount)'),
      (2, 'Cerradas ($closedCount)'),
    ];
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final (index, label) in items)
          InkWell(
            onTap: () => onFilterChanged(index),
            borderRadius: BorderRadius.circular(10),
            child: Container(
              constraints: const BoxConstraints(minHeight: 44),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: filterIndex == index
                    ? AppAdaptiveTokens.v2Tint
                    : AppColors.surface,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: filterIndex == index
                      ? AppAdaptiveTokens.v2Action
                      : AppAdaptiveTokens.v2Line,
                ),
              ),
              child: Text(
                label,
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: filterIndex == index
                      ? FontWeight.w600
                      : FontWeight.w500,
                  color: filterIndex == index
                      ? AppAdaptiveTokens.v2Action
                      : AppAdaptiveTokens.v2Ink,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _V2AppsTableCard extends StatelessWidget {
  const _V2AppsTableCard({
    required this.apps,
    required this.useTable,
    required this.onOpenApplication,
  });

  final List<StudentApplication> apps;
  final bool useTable;
  final ValueChanged<StudentApplication> onOpenApplication;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          if (useTable)
            Container(
              color: AppAdaptiveTokens.v2Canvas,
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
              child: Row(
                children: [
                  Expanded(flex: 4, child: _headerLabel('OPORTUNIDAD')),
                  Expanded(flex: 3, child: _headerLabel('EMPRESA')),
                  Expanded(flex: 2, child: _headerLabel('ESTADO')),
                  Expanded(flex: 2, child: _headerLabel('ACTUALIZACIÓN')),
                  const SizedBox(width: 24),
                ],
              ),
            ),
          for (var i = 0; i < apps.length; i++) ...[
            if (useTable || i > 0)
              const Divider(height: 1, color: Color(0xFFEDF2F4)),
            InkWell(
              onTap: () => onOpenApplication(apps[i]),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: useTable ? 20 : 16,
                  vertical: 16,
                ),
                child: useTable
                    ? _V2DesktopAppRow(app: apps[i])
                    : _V2MobileAppCard(app: apps[i]),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _headerLabel(String text) => Text(
    text,
    style: AppTextStyles.poppins(
      size: 11,
      weight: FontWeight.w600,
      color: AppAdaptiveTokens.v2Muted,
      letterSpacing: 0.6,
    ),
  );
}

class _V2DesktopAppRow extends StatelessWidget {
  const _V2DesktopAppRow({required this.app});
  final StudentApplication app;

  @override
  Widget build(BuildContext context) {
    final location = app.jobLocation.trim();
    return Row(
      children: [
        Expanded(
          flex: 4,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                app.jobTitle,
                style: AppTextStyles.poppins(
                  size: 14,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                  height: 1.35,
                ),
              ),
              if (location.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  location,
                  style: AppTextStyles.poppins(
                    size: 12,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          flex: 3,
          child: Text(
            app.companyName,
            style: AppTextStyles.poppins(
              size: 13.5,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          flex: 2,
          child: Align(
            alignment: Alignment.centerLeft,
            child: _V2StatusPill(status: app.status),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          flex: 2,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _v2RelativeDate(app.updatedAt),
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
              Text(
                _v2FormatDate(app.updatedAt),
                style: AppTextStyles.poppins(
                  size: 11.5,
                  color: AppAdaptiveTokens.v2Muted,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        const Icon(
          Icons.chevron_right_rounded,
          size: 20,
          color: AppAdaptiveTokens.v2Muted,
        ),
      ],
    );
  }
}

class _V2MobileAppCard extends StatelessWidget {
  const _V2MobileAppCard({required this.app});
  final StudentApplication app;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    app.jobTitle,
                    style: AppTextStyles.poppins(
                      size: 15,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2Ink,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    app.companyName,
                    style: AppTextStyles.poppins(
                      size: 13,
                      color: AppAdaptiveTokens.v2Muted,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const Icon(
              Icons.chevron_right_rounded,
              size: 20,
              color: AppAdaptiveTokens.v2Muted,
            ),
          ],
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 10,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            _V2StatusPill(status: app.status),
            Text(
              'Actualizada ${_v2RelativeDate(app.updatedAt).toLowerCase()}',
              style: AppTextStyles.poppins(
                size: 12,
                color: AppAdaptiveTokens.v2Muted,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _V2StatusPill extends StatelessWidget {
  const _V2StatusPill({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final tone = _v2ApplicationTone(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: tone.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: tone.border),
      ),
      child: Text(
        tone.label,
        style: AppTextStyles.poppins(
          size: 12,
          weight: FontWeight.w600,
          color: tone.fg,
        ),
      ),
    );
  }
}

class _V2AppsEmptyCard extends StatelessWidget {
  const _V2AppsEmptyCard({required this.filterIndex, required this.onExplore});

  final int filterIndex;
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    final (title, subtitle) = switch (filterIndex) {
      1 => (
        'Sin postulaciones en curso',
        'Aquí verás las oportunidades pendientes o en revisión.',
      ),
      2 => (
        'Sin postulaciones cerradas',
        'Las postulaciones seleccionadas, cerradas o retiradas aparecerán aquí.',
      ),
      _ => (
        'Aún no tienes postulaciones',
        'Explora oportunidades y postúlate a las que coincidan con tu perfil.',
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 36),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(
              color: AppAdaptiveTokens.v2Tint,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.work_outline_rounded,
              size: 28,
              color: AppAdaptiveTokens.v2Action,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 17,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 13.5,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            style: v2PrimaryButtonStyle(),
            onPressed: onExplore,
            child: const Text('Explorar vacantes'),
          ),
        ],
      ),
    );
  }
}

class _V2AppsErrorCard extends StatelessWidget {
  const _V2AppsErrorCard({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        children: [
          const Icon(
            Icons.wifi_off_rounded,
            size: 32,
            color: AppAdaptiveTokens.errorText,
          ),
          const SizedBox(height: 12),
          Text(
            'No se pudieron cargar tus postulaciones',
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 16,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 13,
              color: AppAdaptiveTokens.v2Muted,
            ),
          ),
          const SizedBox(height: 16),
          FilledButton(
            style: v2PrimaryButtonStyle(),
            onPressed: onRetry,
            child: const Text('Reintentar'),
          ),
        ],
      ),
    );
  }
}

/// Presentación Web V2 de `PAR-08` (`Detalle de postulación`).
class V2ParticipantApplicationDetailView extends StatelessWidget {
  const V2ParticipantApplicationDetailView({
    super.key,
    required this.app,
    required this.replacingCv,
    required this.withdrawing,
    required this.onOpenCv,
    required this.onReplaceCv,
    this.onUseProfileCv,
    required this.onWithdraw,
    required this.onBackToHistory,
    required this.onExplore,
    this.onOpenJob,
    this.useShell = true,
  });

  final StudentApplication app;
  final bool replacingCv;
  final bool withdrawing;
  final VoidCallback onOpenCv;
  final VoidCallback onReplaceCv;
  final VoidCallback? onUseProfileCv;
  final VoidCallback onWithdraw;
  final VoidCallback onBackToHistory;
  final VoidCallback onExplore;
  final VoidCallback? onOpenJob;
  final bool useShell;

  @override
  Widget build(BuildContext context) {
    final textScale = MediaQuery.textScalerOf(context).scale(14);
    final width = MediaQuery.sizeOf(context).width;
    final appWidth = AppWidth.fromWidth(width);
    final compact = appWidth == AppWidth.compact;
    final gutter = appWidth.gutter;
    final twoColumns = width >= 960 && textScale <= 20;

    final subtitleParts = <String>[
      app.jobTitle,
      app.companyName,
      if (app.jobLocation.trim().isNotEmpty) app.jobLocation.trim(),
    ];

    final mainContent = SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(gutter, compact ? 16 : 24, gutter, 32),
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            maxWidth: AppAdaptiveTokens.content,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const V2ParticipantDarkBanner(
                eyebrow: 'TU ESPACIO  /  POSTULACIONES',
                title: 'Cada paso de tu camino profesional importa.',
              ),
              const SizedBox(height: 24),
              Text(
                'POSTULACIONES / MI ACTIVIDAD',
                style: AppTextStyles.poppins(
                  size: 11.5,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Action,
                  letterSpacing: 0.7,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Tu postulación',
                style: AppTextStyles.poppins(
                  size: compact ? 24 : 30,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                  height: 1.2,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                subtitleParts.join(' · '),
                style: AppTextStyles.poppins(
                  size: 14,
                  color: AppAdaptiveTokens.v2Muted,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 22),
              if (twoColumns)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: _V2DetailProgressCard(
                        app: app,
                        compact: compact,
                        onOpenJob: onOpenJob,
                        onExplore: onExplore,
                      ),
                    ),
                    const SizedBox(width: 24),
                    SizedBox(
                      width: 344,
                      child: _V2PrivateCvCard(
                        app: app,
                        replacingCv: replacingCv,
                        withdrawing: withdrawing,
                        onOpenCv: onOpenCv,
                        onReplaceCv: onReplaceCv,
                        onUseProfileCv: onUseProfileCv,
                        onWithdraw: onWithdraw,
                        onBackToHistory: onBackToHistory,
                      ),
                    ),
                  ],
                )
              else ...[
                _V2DetailProgressCard(
                  app: app,
                  compact: compact,
                  onOpenJob: onOpenJob,
                  onExplore: onExplore,
                ),
                const SizedBox(height: 18),
                _V2PrivateCvCard(
                  app: app,
                  replacingCv: replacingCv,
                  withdrawing: withdrawing,
                  onOpenCv: onOpenCv,
                  onReplaceCv: onReplaceCv,
                  onUseProfileCv: onUseProfileCv,
                  onWithdraw: onWithdraw,
                  onBackToHistory: onBackToHistory,
                ),
              ],
              const SizedBox(height: 20),
              Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton(
                  style: v2SecondaryButtonStyle(),
                  onPressed: onBackToHistory,
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.arrow_back_rounded, size: 18),
                      SizedBox(width: 8),
                      Flexible(child: Text('Volver al historial')),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),
              const V2ParticipantPrivacyFooter(),
            ],
          ),
        ),
      ),
    );

    if (!useShell) {
      return Material(color: AppAdaptiveTokens.v2Canvas, child: mainContent);
    }

    return V2ParticipantRouteFrame(
      selectedSection: 2,
      breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  POSTULACIONES',
      child: mainContent,
    );
  }
}

class _V2DetailProgressCard extends StatelessWidget {
  const _V2DetailProgressCard({
    required this.app,
    required this.compact,
    required this.onOpenJob,
    required this.onExplore,
  });

  final StudentApplication app;
  final bool compact;
  final VoidCallback? onOpenJob;
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    final tone = _v2ApplicationTone(app.status);
    final isPending = app.status == 'PENDING';
    final thirdLabel = switch (app.status) {
      'ACCEPTED' => 'Seleccionada',
      'REJECTED' => 'Cerrada',
      'WITHDRAWN' => 'Retirada',
      _ => 'Resultado',
    };

    return Container(
      padding: EdgeInsets.all(compact ? 18 : 28),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              _V2StatusPill(status: app.status),
              Text(
                'Postulado el ${_v2FormatDate(app.createdAt)}',
                style: AppTextStyles.poppins(
                  size: 12.5,
                  color: AppAdaptiveTokens.v2Muted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            tone.title,
            style: AppTextStyles.poppins(
              size: 22,
              weight: FontWeight.w600,
              color: tone.fg,
              height: 1.25,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            tone.description,
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 20),
          _V2StepTracker(
            activeStep: tone.stepIndex,
            thirdLabel: thirdLabel,
            status: app.status,
          ),
          if (!isPending) ...[
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: AppAdaptiveTokens.v2Canvas,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppAdaptiveTokens.v2Line),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icon(
                      Icons.lock_outline_rounded,
                      size: 16,
                      color: AppAdaptiveTokens.v2Muted,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      app.status == 'WITHDRAWN'
                          ? 'El retiro voluntario es definitivo y permanente para esta oportunidad (RN-07).'
                          : 'El reemplazo de CV y el retiro están bloqueados en esta etapa (CA-06).',
                      style: AppTextStyles.poppins(
                        size: 12.5,
                        color: AppAdaptiveTokens.v2Muted,
                        height: 1.45,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 22),
          if (app.internshipEnabled) InternshipPanel(applicationId: app.id),
          ApplicationHistorySection(applicationId: app.id),
          const SizedBox(height: 18),
          Wrap(
            spacing: 12,
            runSpacing: 10,
            children: [
              if (onOpenJob != null)
                OutlinedButton(
                  style: v2SecondaryButtonStyle(),
                  onPressed: onOpenJob,
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.open_in_new_rounded, size: 17),
                      SizedBox(width: 8),
                      Flexible(child: Text('Ver vacante')),
                    ],
                  ),
                ),
              if (app.status == 'REJECTED' || app.status == 'WITHDRAWN')
                FilledButton(
                  style: v2PrimaryButtonStyle(),
                  onPressed: onExplore,
                  child: const Text('Explorar oportunidades'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _V2StepTracker extends StatelessWidget {
  const _V2StepTracker({
    required this.activeStep,
    required this.thirdLabel,
    required this.status,
  });

  final int activeStep;
  final String thirdLabel;
  final String status;

  @override
  Widget build(BuildContext context) {
    final labels = ['Recibida', 'En revisión', thirdLabel];
    final reduced = AppMotion.reduced(context);
    final thirdColor = switch (status) {
      'ACCEPTED' => AppAdaptiveTokens.successText,
      'REJECTED' => AppColors.closedAccent,
      'WITHDRAWN' => const Color(0xFF17694A),
      _ => AppAdaptiveTokens.v2Action,
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFB),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        children: [
          Row(
            children: [
              _dot(0, true, thirdColor, reduced),
              Expanded(child: _bar(activeStep >= 1)),
              _dot(1, activeStep >= 1, thirdColor, reduced),
              Expanded(child: _bar(activeStep >= 2)),
              _dot(2, activeStep >= 2, thirdColor, reduced),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              for (var i = 0; i < 3; i++)
                Expanded(
                  child: Text(
                    labels[i],
                    textAlign: i == 0
                        ? TextAlign.left
                        : i == 2
                        ? TextAlign.right
                        : TextAlign.center,
                    style: AppTextStyles.poppins(
                      size: 12,
                      weight: activeStep == i
                          ? FontWeight.w600
                          : FontWeight.w400,
                      color: activeStep >= i
                          ? AppAdaptiveTokens.v2Ink
                          : AppAdaptiveTokens.v2Muted,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _bar(bool active) => Container(
    height: 3,
    color: active ? AppAdaptiveTokens.v2Action : AppAdaptiveTokens.v2Line,
  );

  Widget _dot(int index, bool reached, Color thirdColor, bool reduced) {
    final color = index == 2 && reached
        ? thirdColor
        : (reached ? AppAdaptiveTokens.v2Action : AppAdaptiveTokens.v2Line);
    return AnimatedContainer(
      duration: reduced ? Duration.zero : const Duration(milliseconds: 200),
      width: 24,
      height: 24,
      decoration: BoxDecoration(
        color: reached ? color : AppColors.surface,
        shape: BoxShape.circle,
        border: Border.all(color: color, width: 2),
      ),
      child: reached
          ? const Icon(Icons.check_rounded, size: 14, color: Colors.white)
          : null,
    );
  }
}

class _V2PrivateCvCard extends StatelessWidget {
  const _V2PrivateCvCard({
    required this.app,
    required this.replacingCv,
    required this.withdrawing,
    required this.onOpenCv,
    required this.onReplaceCv,
    this.onUseProfileCv,
    required this.onWithdraw,
    required this.onBackToHistory,
  });

  final StudentApplication app;
  final bool replacingCv;
  final bool withdrawing;
  final VoidCallback onOpenCv;
  final VoidCallback onReplaceCv;
  final VoidCallback? onUseProfileCv;
  final VoidCallback onWithdraw;
  final VoidCallback onBackToHistory;

  @override
  Widget build(BuildContext context) {
    final isPending = app.status == 'PENDING';
    final isWithdrawn = app.status == 'WITHDRAWN';
    final fileName = app.cvFilename.trim().isNotEmpty
        ? app.cvFilename.trim()
        : 'CV autorizado';

    return Container(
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
            'CV privado',
            style: AppTextStyles.poppins(
              size: 18,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Documento asociado a esta postulación. Su descarga y reemplazo dependen de la autorización vigente.',
            style: AppTextStyles.poppins(
              size: 13,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.v2Canvas,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppAdaptiveTokens.v2Line),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.description_outlined,
                  size: 20,
                  color: AppAdaptiveTokens.v2Action,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    fileName,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 13,
                      weight: FontWeight.w500,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          OutlinedButton(
            style: v2SecondaryButtonStyle(),
            onPressed: onOpenCv,
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.download_outlined, size: 18),
                SizedBox(width: 8),
                Flexible(child: Text('Descargar CV')),
              ],
            ),
          ),
          if (isPending) ...[
            const SizedBox(height: 10),
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: (replacingCv || withdrawing) ? null : onReplaceCv,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (replacingCv)
                    const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  else
                    const Icon(Icons.upload_file_outlined, size: 18),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      replacingCv ? 'Reemplazando CV...' : 'Reemplazar CV',
                    ),
                  ),
                ],
              ),
            ),
            if (onUseProfileCv != null) ...[
              const SizedBox(height: 10),
              OutlinedButton(
                style: v2SecondaryButtonStyle(),
                onPressed: (replacingCv || withdrawing) ? null : onUseProfileCv,
                child: const Text('Usar el CV actual de mi perfil'),
              ),
            ],
            const SizedBox(height: 10),
            OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: const Color(0xFFB42318),
                side: const BorderSide(color: Color(0xFFF1B5B0)),
                backgroundColor: const Color(0xFFFFFBFB),
                minimumSize: const Size(0, 44),
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 12,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
                textStyle: AppTextStyles.poppins(
                  size: 13.5,
                  weight: FontWeight.w600,
                  color: const Color(0xFFB42318),
                ),
              ),
              onPressed: (withdrawing || replacingCv) ? null : onWithdraw,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (withdrawing)
                    const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  else
                    const Icon(Icons.undo_rounded, size: 18),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      withdrawing
                          ? 'Retirando postulación...'
                          : 'Retirar postulación',
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (isWithdrawn) ...[
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: const Color(0xFFE9F5EE),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFB9DEC8)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Postulación retirada',
                    style: AppTextStyles.poppins(
                      size: 15,
                      weight: FontWeight.w600,
                      color: const Color(0xFF17694A),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'La empresa ya no verá esta candidatura como una postulación activa.',
                    style: AppTextStyles.poppins(
                      size: 13,
                      color: const Color(0xFF385A4B),
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    style: v2SecondaryButtonStyle(),
                    onPressed: onBackToHistory,
                    child: const Text('Volver al historial'),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
