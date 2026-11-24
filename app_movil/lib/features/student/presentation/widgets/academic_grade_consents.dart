import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../providers/student_profile_provider.dart';

String _path(String enrollmentId) =>
    'profile/student/academic-enrollments/${Uri.encodeComponent(enrollmentId)}/grade-consents';

final academicGradeConsentsProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, String>((ref, enrollmentId) async {
      final dio = ref.watch(studentProfileDioProvider);
      final cancel = CancelToken();
      ref.onDispose(cancel.cancel);
      final token = await ref.watch(sessionProvider.future);
      if (!ref.mounted || token.isEmpty) {
        throw StateError('Sesión no disponible');
      }
      try {
        final response = await dio.get(
          _path(enrollmentId),
          options: Options(headers: {'Authorization': 'Bearer $token'}),
          cancelToken: cancel,
        );
        final data = response.data;
        if (data is Map && data['success'] == true && data['data'] is Map) {
          final apps = data['data']['applications'];
          if (apps is List) return apps.cast<Map<String, dynamic>>();
        }
        throw const FormatException('Autorizaciones inválidas.');
      } catch (error) {
        if (ref.mounted) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    }, retry: (_, _) => null);

class AcademicGradeConsents extends ConsumerStatefulWidget {
  const AcademicGradeConsents({super.key, required this.enrollmentId});
  final String enrollmentId;

  @override
  ConsumerState<AcademicGradeConsents> createState() =>
      _AcademicGradeConsentsState();
}

class _AcademicGradeConsentsState extends ConsumerState<AcademicGradeConsents> {
  bool _busy = false;
  String? _error;

  Future<void> _change(
    String enrollmentId,
    String applicationId,
    bool granted,
  ) async {
    final token = ref.read(sessionProvider).asData?.value;
    if (_busy || token == null || token.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(studentProfileDioProvider)
          .put(
            '${_path(enrollmentId)}/${Uri.encodeComponent(applicationId)}',
            data: {'granted': granted},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        ref.invalidate(academicGradeConsentsProvider(widget.enrollmentId));
        if (widget.enrollmentId != enrollmentId) {
          ref.invalidate(academicGradeConsentsProvider(enrollmentId));
        } else {
          ref.invalidate(academicGradeConsentsProvider('all'));
        }
      }
    } catch (error) {
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        if (isUnauthorizedError(error)) {
          await ref.read(sessionProvider.notifier).logoutIfToken(token);
        } else {
          setState(() => _error = 'No se pudo actualizar la autorización.');
        }
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = academicGradeConsentsProvider(widget.enrollmentId);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.enrollmentId != 'all') ...[
          Text(
            'Autorizaciones del promedio',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const Text(
            'Puedes autorizar la consulta de tu promedio verificado vigente para una postulación específica.',
          ),
        ],
        if (_error case final message?)
          Semantics(liveRegion: true, child: Text(message)),
        ref
            .watch(provider)
            .when(
              skipLoadingOnRefresh: false,
              loading: () => const Text('Cargando autorizaciones…'),
              error: (_, _) => TextButton(
                onPressed: () => ref.invalidate(provider),
                child: const Text('Reintentar autorizaciones'),
              ),
              data: (applications) => applications.isEmpty
                  ? const Text(
                      'No hay postulaciones disponibles para esta autorización.',
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final app in applications)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${app['companyName']} · ${app['jobTitle']}',
                                ),
                                if (app['programCode'] case final String code)
                                  Text('Código de carrera $code'),
                                Text(switch (app['status']) {
                                  'GRANTED' => 'Autorizado',
                                  'REVOKED' => 'Revocado',
                                  _ => 'Sin autorización',
                                }),
                                if (app['canGrant'] == true ||
                                    app['status'] == 'GRANTED')
                                  OutlinedButton(
                                    onPressed: _busy
                                        ? null
                                        : () => _change(
                                            app['enrollmentId'] as String,
                                            app['applicationId'] as String,
                                            app['status'] != 'GRANTED',
                                          ),
                                    child: Text(
                                      app['status'] == 'GRANTED'
                                          ? 'Revocar autorización'
                                          : 'Autorizar consulta',
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    ),
            ),
      ],
    );
  }
}
