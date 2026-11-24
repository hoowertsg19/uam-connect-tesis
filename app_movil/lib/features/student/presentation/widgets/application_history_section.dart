import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_history.dart';

final applicationHistoryProvider = FutureProvider.autoDispose
    .family<ApplicationHistory, String>((ref, route) async {
      final token = await ref.watch(sessionProvider.future);
      if (token.isEmpty) {
        throw Exception('Inicia sesión para consultar el historial.');
      }
      final dio = ApiConfig.createDio(
        BaseOptions(
          baseUrl: ApiConfig.baseUrl,
          connectTimeout: const Duration(seconds: 12),
          receiveTimeout: const Duration(seconds: 20),
        ),
      );
      try {
        final response = await dio.get(
          '$route/history',
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
        return ApplicationHistory.fromJson(
          Map<String, dynamic>.from(response.data['data'] as Map),
        );
      } catch (error) {
        if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
          await logoutOnUnauthorized(ref, error);
        }
        throw Exception(
          authAwareMessage(error, fallback: 'No se pudo cargar el historial.'),
        );
      } finally {
        dio.close();
      }
    });
String _status(String? value) => switch (value) {
  'PENDING' => 'Recibida',
  'REVIEWING' => 'En revisión',
  'ACCEPTED' => 'Seleccionada',
  'REJECTED' => 'No seleccionada',
  'WITHDRAWN' => 'Retirada',
  _ => value ?? '',
};
String _event(String value) => switch (value) {
  'EV_APP_01' ||
  'CREATED' ||
  'APPLICATION_CREATED' ||
  'SUBMITTED' => 'Postulación enviada',
  'EV_APP_04' || 'CV_REPLACED' || 'CV_CHANGED' => 'CV reemplazado',
  'EV_APP_02' || 'STATUS_CHANGED' || 'STATUS_UPDATED' => 'Cambio de estado',
  'EV_APP_03' || 'WITHDRAWN' || 'APPLICATION_WITHDRAWN' => 'Retiro permanente',
  _ => 'Actualización de la postulación',
};
String _date(DateTime? value) {
  if (value == null) return 'Sin fecha';
  final date = value.toLocal();
  String two(int n) => '$n'.padLeft(2, '0');
  return '${two(date.day)}/${two(date.month)}/${date.year} ${two(date.hour)}:${two(date.minute)}';
}

class ApplicationHistorySection extends ConsumerWidget {
  final String applicationId;
  final bool company;
  const ApplicationHistorySection({
    super.key,
    required this.applicationId,
    this.company = false,
  });
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final route =
        '${company ? 'company' : 'participants'}/applications/$applicationId';
    final provider = applicationHistoryProvider(route);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Historial de postulación',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            ref
                .watch(provider)
                .when(
                  loading: () => const ContentSkeleton(
                    layout: SkeletonLayout.history,
                    scrollable: false,
                    padding: EdgeInsets.zero,
                  ),
                  error: (_, _) => Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'No se pudo consultar el historial. Tu acceso debe estar autorizado.',
                      ),
                      TextButton(
                        onPressed: () => ref.invalidate(provider),
                        child: const Text('Reintentar'),
                      ),
                    ],
                  ),
                  data: (history) {
                    final version = history.jobVersion;
                    final snapshot = version['snapshot'] is Map
                        ? version['snapshot'] as Map
                        : version;
                    final number =
                        version['version'] ?? version['versionNumber'];
                    final events = [...history.events]
                      ..sort(
                        (a, b) => (a.createdAt ?? DateTime(2000)).compareTo(
                          b.createdAt ?? DateTime(2000),
                        ),
                      );
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          title: Text(
                            'Versión aplicada${number == null ? '' : ': $number'}',
                          ),
                          subtitle: Text(
                            version['id']?.toString() ?? 'Sin referencia',
                          ),
                          children: [
                            for (final entry in {
                              'title': 'Título',
                              'description': 'Descripción',
                              'requirements': 'Requisitos',
                              'location': 'Ubicación',
                              'modality': 'Modalidad',
                              'salary': 'Remuneración',
                              'schedule': 'Horario',
                              'conditions': 'Condiciones',
                              'deadline': 'Plazo',
                            }.entries)
                              if (snapshot[entry.key] != null)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: Align(
                                    alignment: Alignment.centerLeft,
                                    child: Text(
                                      '${entry.value}: ${snapshot[entry.key]}',
                                    ),
                                  ),
                                ),
                          ],
                        ),
                        if (events.isEmpty)
                          const Text('Sin eventos disponibles.'),
                        for (final event in events)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  _event(event.eventType),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Text(
                                  '${event.actorName} · ${_date(event.createdAt)}',
                                ),
                                if (event.toStatus != null)
                                  Text(
                                    '${_status(event.fromStatus)} → ${_status(event.toStatus)}',
                                  ),
                                if (event.reason?.isNotEmpty == true)
                                  Text('Motivo: ${event.reason}'),
                                if (event.previousCvDocumentId != null)
                                  Text(
                                    'CV anterior: ${history.documents.where((d) => d.id == event.previousCvDocumentId).map((d) => d.originalName).firstOrNull ?? 'Documento anterior'}',
                                  ),
                                if (event.newCvDocumentId != null)
                                  Text(
                                    'CV nuevo: ${history.documents.where((d) => d.id == event.newCvDocumentId).map((d) => d.originalName).firstOrNull ?? 'Documento actualizado'}',
                                  ),
                              ],
                            ),
                          ),
                        if (history.documents.isNotEmpty) ...[
                          const Divider(),
                          const Text(
                            'CV de esta postulación',
                            style: TextStyle(fontWeight: FontWeight.w600),
                          ),
                          for (final document in history.documents)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: const Icon(
                                Icons.picture_as_pdf_outlined,
                              ),
                              title: Text(document.originalName),
                              subtitle: Text(
                                '${document.byteSize} bytes',
                                maxLines: 1,
                              ),
                              trailing: IconButton(
                                tooltip: 'Abrir CV autorizado',
                                icon: const Icon(Icons.open_in_new),
                                onPressed: () async {
                                  final url =
                                      '${ApiConfig.baseUrl}$route/documents/${document.id}';
                                  final result = await openCvUrl(
                                    url,
                                    filename: document.originalName,
                                  );
                                  if (!context.mounted || result.opened) return;
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        result.message ??
                                            'No se pudo abrir el documento.',
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ),
                        ],
                      ],
                    );
                  },
                ),
          ],
        ),
      ),
    );
  }
}
