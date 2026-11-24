import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../student/providers/academic_enrollments_provider.dart';
import '../../providers/company_applicants_provider.dart';

final _authorizedGrades = FutureProvider.autoDispose
    .family<List<String>, (String, String)>((ref, target) async {
      final dio = ref.watch(companyApplicantsHttpProvider);
      final cancel = CancelToken();
      ref.onDispose(cancel.cancel);
      final token = await ref.watch(sessionProvider.future);
      if (!ref.mounted || token.isEmpty) {
        throw StateError('Sesión no disponible');
      }
      final (jobId, applicationId) = target;
      try {
        final reply = await dio.post(
          'company/jobs/${Uri.encodeComponent(jobId)}/academic-grades/query',
          data: {
            'applicationIds': [applicationId],
          },
          options: Options(headers: {'Authorization': 'Bearer $token'}),
          cancelToken: cancel,
        );
        final envelope = reply.data;
        if (envelope is! Map ||
            envelope['success'] != true ||
            envelope['data'] is! Map ||
            envelope['data']['rows'] is! List) {
          throw const FormatException('Respuesta de promedios inválida.');
        }
        return [
          for (final row in envelope['data']['rows'] as List)
            if (row is Map &&
                row['applicationId'] == applicationId &&
                academicGradeLabel(row) != null)
              '${row['programName']} · ${academicGradeLabel(row)}',
        ];
      } catch (error) {
        if (ref.mounted) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    }, retry: (_, _) => null);

class AuthorizedGrades extends ConsumerStatefulWidget {
  const AuthorizedGrades({
    super.key,
    required this.jobId,
    required this.applicationId,
  });
  final String jobId;
  final String applicationId;

  @override
  ConsumerState<AuthorizedGrades> createState() => _AuthorizedGradesState();
}

class _AuthorizedGradesState extends ConsumerState<AuthorizedGrades> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final query = _authorizedGrades((widget.jobId, widget.applicationId));
    final result = _open ? ref.watch(query) : null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Rendimiento académico',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        OutlinedButton(
          onPressed: result?.isLoading == true
              ? null
              : () {
                  if (_open) {
                    ref.invalidate(query);
                  } else {
                    setState(() => _open = true);
                  }
                },
          child: Text(
            _open
                ? 'Actualizar promedios autorizados'
                : 'Consultar promedios autorizados',
          ),
        ),
        if (result != null)
          Semantics(
            liveRegion: true,
            child: result.when(
              skipLoadingOnRefresh: false,
              loading: () => const Text('Consultando…'),
              error: (_, _) => const Text(
                'No se pudo completar la consulta. Intenta nuevamente.',
              ),
              data: (rows) => rows.isEmpty
                  ? const Text(
                      'No hay promedios disponibles para esta consulta.',
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [for (final row in rows) Text(row)],
                    ),
            ),
          ),
      ],
    );
  }
}
