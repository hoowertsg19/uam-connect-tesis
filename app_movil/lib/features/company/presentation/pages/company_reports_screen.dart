import 'package:flutter/material.dart';
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:file_picker/file_picker.dart';
import 'package:go_router/go_router.dart';
import 'package:dio/dio.dart';
import '../../../../core/theme.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/providers/session_provider.dart';
import '../../providers/company_insights_provider.dart';
import '../widgets/company_workspace_content.dart';
import '../widgets/company_report_content.dart';
import '../../../../core/widgets/app_feedback_panel.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';

const _labels = {
  'OPEN': 'Abiertas',
  'DRAFT': 'Borradores',
  'PAUSED': 'Pausadas',
  'CLOSED': 'Cerradas',
  'ARCHIVED': 'Archivadas',
  'PENDING_APPROVAL': 'En revisión institucional',
  'REJECTED': 'Rechazadas',
  'PENDING': 'Pendientes',
  'REVIEWING': 'En revisión',
  'ACCEPTED': 'Seleccionadas',
  'WITHDRAWN': 'Retiradas',
};

class CompanyReportsScreen extends ConsumerStatefulWidget {
  const CompanyReportsScreen({super.key, this.initialPage = 1});
  final int initialPage;
  @override
  ConsumerState<CompanyReportsScreen> createState() =>
      _CompanyReportsScreenState();
}

class _CompanyReportsScreenState extends ConsumerState<CompanyReportsScreen> {
  int _page = 1;
  bool _exporting = false;
  bool _confirmingExport = false;
  String? _exportError;
  int _retrySeconds = 0;
  Timer? _retryTimer;
  final _downloadFocus = FocusNode(debugLabel: 'Descargar reporte');
  final _cancelFocus = FocusNode(debugLabel: 'Cancelar descarga');
  final _confirmFocus = FocusNode(debugLabel: 'Confirmar descarga');
  final _retryFocus = FocusNode(debugLabel: 'Reintentar reporte');
  @override
  void dispose() {
    _retryTimer?.cancel();
    _downloadFocus.dispose();
    _cancelFocus.dispose();
    _confirmFocus.dispose();
    _retryFocus.dispose();
    super.dispose();
  }

  void _restoreDownloadFocus(String owner) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted &&
          ref.read(sessionProvider).asData?.value == owner &&
          _downloadFocus.context != null &&
          _downloadFocus.canRequestFocus) {
        _downloadFocus.requestFocus();
      }
    });
  }

  @override
  void initState() {
    super.initState();
    _page = widget.initialPage;
  }

  @override
  void didUpdateWidget(covariant CompanyReportsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialPage != widget.initialPage) _page = widget.initialPage;
  }

  void _changePage(int page) {
    if (kIsWeb) {
      // La página es estado de esta sección, no otra pantalla apilada.
      // Una ubicación declarativa conserva el historial tras recargar la web.
      context.go(
        Uri(
          path: '/company-reports',
          queryParameters: page > 1 ? {'page': '$page'} : null,
        ).toString(),
      );
    } else {
      setState(() => _page = page);
    }
  }

  Future<void> _export({bool drive = false}) async {
    if (_exporting || _confirmingExport || _retrySeconds > 0) return;
    final owner = ref.read(sessionProvider).asData?.value ?? '';
    if (owner.isEmpty) return;
    if (kIsWeb) {
      _confirmingExport = true;
      setState(() {
        _exportError = null;
      });
      bool? confirmed;
      try {
        confirmed = await showDialog<bool>(
          context: context,
          requestFocus: true,
          builder: (ctx) => AlertDialog(
            scrollable: true,
            title: const Text('Descargar reporte Excel'),
            content: const Text(
              'El archivo incluye todas las vacantes de tu empresa y los conteos de sus postulaciones. Se descargará en este navegador.',
            ),
            actions: [
              AppActionButton(
                label: 'Cancelar',
                secondary: true,
                focusNode: _cancelFocus,
                synchronizeFocus: true,
                autofocus: true,
                onPressed: () => Navigator.pop(ctx, false),
              ),
              AppActionButton(
                label: 'Descargar',
                focusNode: _confirmFocus,
                synchronizeFocus: true,
                onPressed: () => Navigator.pop(ctx, true),
              ),
            ],
          ),
        );
      } finally {
        _confirmingExport = false;
      }
      if (!mounted) return;
      if (confirmed != true ||
          ref.read(sessionProvider).asData?.value != owner) {
        setState(() => _exporting = false);
        _restoreDownloadFocus(owner);
        return;
      }
    }
    if (drive && !kIsWeb) {
      final proceed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Guardar en Google Drive'),
          content: const Text(
            'En el selector de archivos abre Google Drive y elige una carpeta. Drive debe estar instalado y conectado en este teléfono.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Elegir carpeta'),
            ),
          ],
        ),
      );
      if (proceed != true || !mounted) return;
    }
    final token = ref.read(sessionProvider).asData?.value ?? '';
    setState(() => _exporting = true);
    try {
      final bytes = await ref
          .read(companyInsightsRepositoryProvider)
          .exportExcel(token);
      if (!mounted || ref.read(sessionProvider).asData?.value != token) return;
      final path = await FilePicker.saveFile(
        dialogTitle: drive
            ? 'Elige Google Drive y una carpeta'
            : 'Guardar reporte Excel',
        fileName: 'UAM-Connect-reporte.xlsx',
        type: FileType.custom,
        allowedExtensions: ['xlsx'],
        bytes: bytes,
      );
      if (mounted &&
          ref.read(sessionProvider).asData?.value == token &&
          (path != null || kIsWeb)) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              kIsWeb
                  ? 'Se solicitó la descarga del Excel. Revisa las descargas de tu navegador.'
                  : 'El reporte quedó guardado en la ubicación que elegiste.',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted && isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(token);
      }
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        if (kIsWeb) {
          if (error is DioException && error.response?.statusCode == 429) {
            _retryTimer?.cancel();
            _retrySeconds =
                (int.tryParse(
                          error.response?.headers.value('retry-after') ?? '',
                        ) ??
                        30)
                    .clamp(1, 3600);
            _retryTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
              if (!mounted) {
                timer.cancel();
                return;
              }
              setState(() => _retrySeconds--);
              if (_retrySeconds <= 0) timer.cancel();
            });
          }
          setState(
            () => _exportError =
                error is DioException && error.response?.statusCode == 429
                ? 'Hay demasiadas solicitudes de descarga. Espera un momento y vuelve a intentarlo.'
                : 'No pudimos preparar el Excel. Revisa tu conexión y vuelve a descargarlo.',
          );
          return;
        }
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No pudimos preparar el Excel. Revisa tu conexión y vuelve a descargarlo.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _exporting = false);
        if (kIsWeb) _restoreDownloadFocus(owner);
      }
    }
  }

  Widget _breakdown(
    Map<dynamic, dynamic> counts, {
    bool applications = false,
  }) => Column(
    children: [
      for (final e in counts.entries)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  applications && e.key == 'REJECTED'
                      ? 'No seleccionadas'
                      : _labels[e.key] ?? e.key,
                  style: AppTextStyles.body,
                ),
              ),
              Text(
                '${e.value}',
                style: AppTextStyles.title.copyWith(color: AppColors.primary),
              ),
            ],
          ),
        ),
    ],
  );
  Widget _panel(String title, Widget child) => Card(
    elevation: 0,
    color: Colors.white.withValues(alpha: .88),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: AppColors.border),
    ),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: AppTextStyles.title),
          const SizedBox(height: 10),
          child,
        ],
      ),
    ),
  );
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.background,
    appBar: kIsWeb
        ? null
        : AppBar(
            backgroundColor: Colors.transparent,
            title: const FittedBox(
              fit: BoxFit.scaleDown,
              child: Text('Reportes'),
            ),
            leading: BackButton(
              onPressed: () => context.popOrGo('/company-dashboard'),
            ),
          ),
    body: SectionBackdrop(
      figure: SectionFigure.applications,
      child: CompanyWorkspaceContent(
        child: ref
            .watch(companyReportsProvider(_page))
            .when(
              loading: () =>
                  const ContentSkeleton(layout: SkeletonLayout.cards),
              error: (_, _) => kIsWeb
                  ? AppFeedbackPanel(
                      kind: AppFeedbackKind.error,
                      actionLabel: 'Reintentar cargar el reporte',
                      actionFocusNode: _retryFocus,
                      actionAutofocus: true,
                      onAction: () =>
                          ref.invalidate(companyReportsProvider(_page)),
                    )
                  : Center(
                      child: TextButton(
                        onPressed: () =>
                            ref.invalidate(companyReportsProvider(_page)),
                        child: const Text('Reintentar cargar el reporte'),
                      ),
                    ),
              data: (data) {
                if (kIsWeb) {
                  return CompanyReportContent(
                    key: ValueKey('report-page-$_page'),
                    data: data,
                    page: _page,
                    exporting: _exporting,
                    downloadFocusNode: _downloadFocus,
                    retrySeconds: _retrySeconds,
                    exportError: _exportError,
                    onExport: _export,
                    onRefresh: () =>
                        ref.invalidate(companyReportsProvider(_page)),
                    onPage: _changePage,
                    onJob: (id) =>
                        context.push('/company-vacancies/$id/applicants'),
                  );
                }
                final summary = data['summary'] as Map;
                final pagination = data['pagination'] as Map;
                final jobs = data['jobs'] as List;
                final generated = DateTime.tryParse(
                  data['generatedAt'] as String,
                )?.toLocal();
                return RefreshIndicator(
                  onRefresh: () async {
                    ref.invalidate(companyReportsProvider(_page));
                    await ref.read(companyReportsProvider(_page).future);
                  },
                  child: ListView(
                    padding: const EdgeInsets.all(18),
                    children: [
                      Text(
                        'Tu actividad, en números',
                        style: AppTextStyles.heading2,
                      ),
                      const SizedBox(height: 7),
                      Text(
                        generated == null
                            ? 'Resumen de tu empresa'
                            : 'Actualizado el ${generated.day}/${generated.month}/${generated.year} a las ${generated.hour.toString().padLeft(2, '0')}:${generated.minute.toString().padLeft(2, '0')}',
                        style: AppTextStyles.caption,
                      ),
                      const SizedBox(height: 16),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          FilledButton.icon(
                            onPressed: _exporting ? null : () => _export(),
                            icon: const Icon(Icons.download_outlined),
                            label: Text(
                              _exporting
                                  ? 'Preparando Excel…'
                                  : 'Descargar Excel',
                            ),
                          ),
                          OutlinedButton.icon(
                            onPressed: _exporting
                                ? null
                                : () => _export(drive: true),
                            icon: const Icon(Icons.add_to_drive_outlined),
                            label: const Text('Guardar en Drive'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      _panel(
                        'Vacantes por estado',
                        _breakdown(summary['jobsByStatus'] as Map),
                      ),
                      _panel(
                        'Postulaciones',
                        _breakdown(
                          summary['applicationsByStatus'] as Map,
                          applications: true,
                        ),
                      ),
                      const SizedBox(height: 20),
                      Text(
                        'Detalle por vacante',
                        style: AppTextStyles.heading2,
                      ),
                      const SizedBox(height: 10),
                      if (jobs.isEmpty)
                        const Text(
                          'Aún no hay vacantes para incluir en este reporte.',
                        ),
                      for (final row in jobs)
                        Card(
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: ExpansionTile(
                            title: Text(
                              row['title'] as String,
                              style: AppTextStyles.title,
                            ),
                            subtitle: Text(
                              _labels[row['status']] ?? row['status'],
                            ),
                            childrenPadding: const EdgeInsets.fromLTRB(
                              18,
                              0,
                              18,
                              16,
                            ),
                            children: [
                              (row['applicationsByStatus'] as Map).isEmpty
                                  ? const Text(
                                      'Todavía no recibió postulaciones.',
                                    )
                                  : _breakdown(
                                      row['applicationsByStatus'] as Map,
                                      applications: true,
                                    ),
                            ],
                          ),
                        ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          IconButton(
                            tooltip: 'Página anterior',
                            onPressed: _page > 1
                                ? () => setState(() => _page--)
                                : null,
                            icon: const Icon(Icons.chevron_left),
                          ),
                          Flexible(
                            child: Text(
                              'Página $_page de ${((pagination['totalPages'] as num?)?.toInt() ?? 1).clamp(1, 1000000)}',
                              textAlign: TextAlign.center,
                            ),
                          ),
                          IconButton(
                            tooltip: 'Página siguiente',
                            onPressed: _page < (pagination['totalPages'] as int)
                                ? () => setState(() => _page++)
                                : null,
                            icon: const Icon(Icons.chevron_right),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              },
            ),
      ),
    ),
  );
}
