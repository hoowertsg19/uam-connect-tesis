import 'package:flutter/material.dart';
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../../core/widgets/app_metric_card.dart';

const companyReportLabels = {
  'OPEN': 'Abiertas',
  'DRAFT': 'Borradores',
  'PAUSED': 'Pausadas',
  'CLOSED': 'Cerradas',
  'ARCHIVED': 'Archivadas',
  'PENDING_APPROVAL': 'En revisión institucional',
  'REJECTED': 'Rechazadas',
  'PENDING': 'Recibidas',
  'REVIEWING': 'En revisión',
  'ACCEPTED': 'Seleccionadas',
  'WITHDRAWN': 'Retiradas',
};

/// Presenta únicamente los conteos recibidos del reporte transaccional del API.
class CompanyReportContent extends StatelessWidget {
  const CompanyReportContent({
    super.key,
    required this.data,
    required this.page,
    required this.exporting,
    required this.onExport,
    required this.onRefresh,
    required this.onPage,
    required this.onJob,
    this.exportError,
    this.retrySeconds = 0,
    this.downloadFocusNode,
  });
  final Map<String, dynamic> data;
  final int page;
  final bool exporting;
  final int retrySeconds;
  final FocusNode? downloadFocusNode;
  final String? exportError;
  final VoidCallback onExport, onRefresh;
  final ValueChanged<int> onPage;
  final ValueChanged<String> onJob;

  int _total(Map counts) =>
      counts.values.fold(0, (sum, n) => sum + (n as num).toInt());
  Widget _breakdown(
    BuildContext context,
    String title,
    Map counts, {
    bool applications = false,
  }) {
    final total = _total(counts);
    return AppSurface(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 20),
          if (counts.isEmpty)
            const Text('Todavía no hay actividad para mostrar.'),
          for (final e in counts.entries)
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          applications && e.key == 'REJECTED'
                              ? 'No seleccionadas'
                              : companyReportLabels[e.key] ?? '${e.key}',
                        ),
                      ),
                      const SizedBox(width: 12),
                      Text(
                        '${e.value}',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ExcludeSemantics(
                    child: LinearProgressIndicator(
                      value: total == 0 ? 0 : (e.value as num) / total,
                      minHeight: 6,
                      borderRadius: BorderRadius.circular(4),
                      backgroundColor: AppColors.primarySurface,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final summary = data['summary'] as Map,
        pagination = data['pagination'] as Map;
    final jobs = data['jobs'] as List;
    final jobCounts = summary['jobsByStatus'] as Map,
        applicationCounts = summary['applicationsByStatus'] as Map;
    final pages = ((pagination['totalPages'] as num?)?.toInt() ?? 1).clamp(
      1,
      1000000,
    );
    final generated = DateTime.tryParse(
      data['generatedAt'] as String? ?? '',
    )?.toLocal();
    return ListView(
      padding: const EdgeInsets.symmetric(vertical: 24),
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 24,
          runSpacing: 16,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(
                  header: true,
                  container: true,
                  child: Text('Reportes', style: AppTextStyles.pageTitle),
                ),
                const SizedBox(height: 8),
                const Text('Una lectura clara de tus procesos de selección.'),
              ],
            ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Tooltip(
                  message: 'Actualizar reporte',
                  excludeFromSemantics: true,
                  child: IconButton(
                    onPressed: onRefresh,
                    icon: const Icon(
                      Icons.refresh,
                      semanticLabel: 'Actualizar reporte',
                    ),
                  ),
                ),
                AppActionButton(
                  onPressed: exporting || retrySeconds > 0 ? null : onExport,
                  focusNode: downloadFocusNode,
                  synchronizeFocus: downloadFocusNode != null,
                  loading: exporting,
                  loadingLabel: 'Preparando Excel…',
                  icon: exporting
                      ? Icons.hourglass_top
                      : Icons.download_outlined,
                  label: retrySeconds > 0
                      ? 'Reintentar en ${retrySeconds}s'
                      : 'Descargar Excel',
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (generated != null)
          Text(
            'Actualizado: ${generated.day}/${generated.month}/${generated.year} · ${generated.hour.toString().padLeft(2, '0')}:${generated.minute.toString().padLeft(2, '0')}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        if (exportError != null)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Semantics(
              liveRegion: true,
              child: AppSurface(
                child: Text(
                  exportError!,
                  style: const TextStyle(color: Color(0xFFA32121)),
                ),
              ),
            ),
          ),
        const SizedBox(height: 24),
        LayoutBuilder(
          builder: (context, c) {
            final columns =
                c.maxWidth >= 840 &&
                    MediaQuery.textScalerOf(context).scale(16) <= 24
                ? 3
                : c.maxWidth >= 560
                ? 2
                : 1;
            final width = (c.maxWidth - 16 * (columns - 1)) / columns;
            return Wrap(
              spacing: 16,
              runSpacing: 16,
              children: [
                for (final metric in [
                  ('Vacantes', _total(jobCounts), Icons.work_outline),
                  (
                    'Postulaciones',
                    _total(applicationCounts),
                    Icons.people_outline,
                  ),
                  (
                    'En revisión',
                    (applicationCounts['REVIEWING'] as num?)?.toInt() ?? 0,
                    Icons.manage_search,
                  ),
                ])
                  SizedBox(
                    width: width,
                    child: AppMetricCard(
                      adaptive: true,
                      title: metric.$1,
                      value: '${metric.$2}',
                      icon: metric.$3,
                    ),
                  ),
              ],
            );
          },
        ),
        const SizedBox(height: 24),
        AdaptiveColumns(
          primaryMin: 360,
          secondaryMin: 320,
          primary: _breakdown(context, 'Vacantes por estado', jobCounts),
          secondary: _breakdown(
            context,
            'Postulaciones por estado',
            applicationCounts,
            applications: true,
          ),
        ),
        const SizedBox(height: 32),
        Text(
          'Detalle por vacante',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 8),
        const Text(
          'Cada postulación se cuenta una vez según su estado actual.',
        ),
        const SizedBox(height: 16),
        if (jobs.isEmpty)
          const AppSurface(
            child: Text('Aún no hay vacantes para incluir en este reporte.'),
          ),
        for (final raw in jobs)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AppSurface(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 16,
                    runSpacing: 8,
                    children: [
                      Text(
                        '${raw['title']}',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      Text(
                        companyReportLabels[raw['status']] ??
                            'Estado no disponible',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 16,
                    runSpacing: 8,
                    children: [
                      for (final e
                          in (raw['applicationsByStatus'] as Map).entries)
                        Text(
                          '${e.key == 'REJECTED' ? 'No seleccionadas' : companyReportLabels[e.key] ?? e.key}: ${e.value}',
                        ),
                      if ((raw['applicationsByStatus'] as Map).isEmpty)
                        const Text('Todavía no recibió postulaciones.'),
                    ],
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: () => onJob(raw['id'] as String),
                      icon: const Icon(Icons.arrow_forward),
                      label: const Text('Ver candidatos'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            IconButton(
              tooltip: 'Página anterior',
              onPressed: page > 1 ? () => onPage(page - 1) : null,
              icon: const Icon(Icons.chevron_left),
            ),
            Flexible(
              child: Text(
                'Página $page de $pages',
                textAlign: TextAlign.center,
              ),
            ),
            IconButton(
              tooltip: 'Página siguiente',
              onPressed: page < pages ? () => onPage(page + 1) : null,
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
        const SizedBox(height: 16),
        const Text(
          'Una selección en UAM Connect no confirma una contratación formal.',
        ),
      ],
    );
  }
}
