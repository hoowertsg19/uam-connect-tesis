library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';

enum CompanyJobFilter {
  all,
  active,
  paused,
  closed,
  archived,
  pending,
  rejected,
  drafts,
}

extension CompanyJobFilterX on CompanyJobFilter {
  String get label {
    switch (this) {
      case CompanyJobFilter.all:
        return 'Todas';
      case CompanyJobFilter.active:
        return 'Activas';
      case CompanyJobFilter.paused:
        return 'Pausadas';
      case CompanyJobFilter.closed:
        return 'Cerradas';
      case CompanyJobFilter.archived:
        return 'Archivadas';
      case CompanyJobFilter.pending:
        return 'Pendientes';
      case CompanyJobFilter.rejected:
        return 'Rechazadas';
      case CompanyJobFilter.drafts:
        return 'Borradores';
    }
  }
}

class CompanyJobsCount {
  const CompanyJobsCount({
    required this.total,
    required this.active,
    required this.paused,
    required this.closed,
    required this.archived,
    required this.pending,
    required this.rejected,
    required this.drafts,
  });

  final int total;
  final int active;
  final int paused;
  final int closed;
  final int archived;
  final int pending;
  final int rejected;
  final int drafts;
}

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);

final companyJobsHttpProvider = Provider<Dio>((ref) => _dio);

class CompanyJobsNotifier extends AsyncNotifier<List<CompanyJob>> {
  int _refreshGeneration = 0;

  bool _sameSession(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;

  void _ensureSession(String token) {
    if (!_sameSession(token)) {
      throw StateError('La sesión cambió durante la operación.');
    }
  }

  @override
  Future<List<CompanyJob>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetchJobs(token);
  }

  Future<List<CompanyJob>> _fetchJobs(String token) async {
    try {
      final response = await ref
          .read(companyJobsHttpProvider)
          .get(
            'company/jobs',
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ?? 'No se pudieron cargar las vacantes.',
        );
      }

      final payload = response.data['data'];
      if (payload is! List) {
        return const [];
      }

      return payload
          .whereType<Map<String, dynamic>>()
          .map(CompanyJob.fromJson)
          .toList();
    } catch (error) {
      if (_sameSession(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar las vacantes.',
        ),
      );
    }
  }

  String _readTokenSync() {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');

    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    return token;
  }

  String _extractErrorMessage(Object error) {
    return authAwareMessage(
      error,
      fallback: 'No se pudo completar la operacion.',
    );
  }

  Future<void> refresh() async {
    final token = _readTokenSync();

    final generation = ++_refreshGeneration;
    state = const AsyncLoading();
    final result = await AsyncValue.guard(() => _fetchJobs(token));
    if (_sameSession(token) && generation == _refreshGeneration) state = result;
  }

  Future<void> updateJobStatus(
    String jobId,
    String status, {
    String? reason,
  }) async {
    final token = _readTokenSync();

    try {
      final response = await ref
          .read(companyJobsHttpProvider)
          .patch(
            'company/jobs/$jobId/status',
            data: {
              'status': status,
              if (reason != null && reason.trim().isNotEmpty)
                'reason': reason.trim(),
            },
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo actualizar el estado de la vacante en este momento.',
        );
      }

      _ensureSession(token);
      await refresh();
    } catch (error) {
      if (_sameSession(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(_extractErrorMessage(error));
    }
  }

  Future<void> pauseJob(CompanyJob job) async {
    if (!job.isOpen) {
      throw Exception('Solo puedes pausar vacantes activas.');
    }
    await updateJobStatus(job.id, 'PAUSED');
  }

  Future<void> resumeJob(CompanyJob job) async {
    if (!job.isPaused) {
      throw Exception('Solo puedes reanudar vacantes pausadas.');
    }
    await updateJobStatus(job.id, 'OPEN');
  }

  Future<void> closeJob(CompanyJob job, {String? reason}) async {
    if (!(job.isOpen || job.isPaused)) {
      throw Exception('Solo puedes cerrar vacantes activas o pausadas.');
    }
    await updateJobStatus(job.id, 'CLOSED', reason: reason);
  }

  Future<void> archiveJob(CompanyJob job, {String? reason}) async {
    if (!(job.isOpen || job.isPaused || job.isClosed || job.isRejected)) {
      throw Exception(
        'Solo puedes archivar vacantes activas, pausadas, cerradas o rechazadas.',
      );
    }
    await updateJobStatus(job.id, 'ARCHIVED', reason: reason);
  }

  Future<CompanyJob> startMaterialRevision(CompanyJob job) async {
    if (!job.isOpen) {
      throw Exception(
        'La revision material solo aplica para vacantes publicadas.',
      );
    }

    final token = _readTokenSync();

    try {
      final response = await ref
          .read(companyJobsHttpProvider)
          .post(
            'company/jobs/${job.id}/revise',
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo iniciar la revision material.',
        );
      }

      final payload = response.data['data'];
      final updatedJob = payload is Map<String, dynamic>
          ? CompanyJob.fromJson(payload)
          : job;

      _ensureSession(token);
      await refresh();
      return updatedJob;
    } catch (error) {
      if (_sameSession(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(_extractErrorMessage(error));
    }
  }

  Future<void> submitJobForReview(CompanyJob job) async {
    final token = _readTokenSync();

    try {
      final response = await ref
          .read(companyJobsHttpProvider)
          .post(
            'company/jobs/${job.id}/publish',
            data: job.toPreviewPayload().toJson(),
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo enviar la vacante a moderacion.',
        );
      }

      _ensureSession(token);
      await refresh();
    } catch (error) {
      if (_sameSession(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(_extractErrorMessage(error));
    }
  }

  Future<void> deleteJob(CompanyJob job) async {
    if (!job.isDraft) {
      throw Exception(
        'Solo se permite eliminar borradores (RN-12). Para vacantes publicadas o cerradas, utiliza Archivar.',
      );
    }

    final token = _readTokenSync();

    try {
      final response = await ref
          .read(companyJobsHttpProvider)
          .delete(
            'company/jobs/${job.id}',
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      if (response.data is! Map<String, dynamic> ||
          response.data['success'] != true) {
        throw Exception(
          response.data['message'] ??
              'No se pudo eliminar la vacante en este momento.',
        );
      }

      _ensureSession(token);
      await refresh();
    } catch (error) {
      if (_sameSession(token)) await logoutOnUnauthorized(ref, error);
      throw Exception(_extractErrorMessage(error));
    }
  }
}

final companyJobsProvider =
    AsyncNotifierProvider<CompanyJobsNotifier, List<CompanyJob>>(
      CompanyJobsNotifier.new,
    );

class CompanyJobFilterNotifier extends Notifier<CompanyJobFilter> {
  @override
  CompanyJobFilter build() => CompanyJobFilter.all;

  void setFilter(CompanyJobFilter filter) {
    state = filter;
  }
}

final companyJobFilterProvider =
    NotifierProvider<CompanyJobFilterNotifier, CompanyJobFilter>(
      CompanyJobFilterNotifier.new,
    );

final companyJobsCountProvider = Provider<CompanyJobsCount>((ref) {
  final jobsAsync = ref.watch(companyJobsProvider);

  return jobsAsync.when(
    loading: () => const CompanyJobsCount(
      total: 0,
      active: 0,
      paused: 0,
      closed: 0,
      archived: 0,
      pending: 0,
      rejected: 0,
      drafts: 0,
    ),
    error: (_, _) => const CompanyJobsCount(
      total: 0,
      active: 0,
      paused: 0,
      closed: 0,
      archived: 0,
      pending: 0,
      rejected: 0,
      drafts: 0,
    ),
    data: (jobs) {
      final active = jobs.where((job) => job.isOpen).length;
      final paused = jobs.where((job) => job.isPaused).length;
      final closed = jobs.where((job) => job.isClosed).length;
      final archived = jobs.where((job) => job.isArchived).length;
      final pending = jobs.where((job) => job.isPendingApproval).length;
      final rejected = jobs.where((job) => job.isRejected).length;
      final drafts = jobs.where((job) => job.isDraft).length;

      return CompanyJobsCount(
        total: jobs.length,
        active: active,
        paused: paused,
        closed: closed,
        archived: archived,
        pending: pending,
        rejected: rejected,
        drafts: drafts,
      );
    },
  );
});

final filteredCompanyJobsProvider = Provider<List<CompanyJob>>((ref) {
  final jobsAsync = ref.watch(companyJobsProvider);
  final filter = ref.watch(companyJobFilterProvider);

  return jobsAsync.when(
    loading: () => const [],
    error: (_, _) => const [],
    data: (jobs) {
      switch (filter) {
        case CompanyJobFilter.all:
          return jobs;
        case CompanyJobFilter.active:
          return jobs.where((job) => job.isOpen).toList();
        case CompanyJobFilter.paused:
          return jobs.where((job) => job.isPaused).toList();
        case CompanyJobFilter.closed:
          return jobs.where((job) => job.isClosed).toList();
        case CompanyJobFilter.archived:
          return jobs.where((job) => job.isArchived).toList();
        case CompanyJobFilter.pending:
          return jobs.where((job) => job.isPendingApproval).toList();
        case CompanyJobFilter.rejected:
          return jobs.where((job) => job.isRejected).toList();
        case CompanyJobFilter.drafts:
          return jobs.where((job) => job.isDraft).toList();
      }
    },
  );
});

final draftJobsCountProvider = Provider<int>((ref) {
  final counts = ref.watch(companyJobsCountProvider);
  return counts.drafts;
});
