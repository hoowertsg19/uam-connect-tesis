library;

import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';

import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'dart:convert';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_submission_coordinator.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';

final _applicationDio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);

final _submissions = ApplicationSubmissionCoordinator(
  _applicationDio,
  ApplicationIntentStore.secure(),
);

String _sessionUserId(String token) {
  final payload = jsonDecode(
    utf8.decode(base64Url.decode(base64Url.normalize(token.split('.')[1]))),
  );
  final id = (payload as Map)['userId'] as String?;
  if (id == null || id.isEmpty) {
    throw Exception('Tu sesión expiró. Inicia sesión nuevamente.');
  }
  return id;
}

class JobApplicationResult {
  final bool success;
  final String message;
  final bool alreadyApplied;
  final bool versionChanged;
  final bool pendingAttempt;

  const JobApplicationResult({
    required this.success,
    required this.message,
    required this.alreadyApplied,
    this.versionChanged = false,
    this.pendingAttempt = false,
  });
}

class StudentJobApplicationService {
  const StudentJobApplicationService(this._ref);

  final Ref _ref;

  String _token() => _ref
      .read(sessionProvider)
      .when(data: (t) => t, loading: () => '', error: (_, _) => '');

  bool _isCurrent(String token) => _ref.mounted && _token() == token;

  void _ensureCurrent(String token) {
    if (!_isCurrent(token)) {
      throw StateError('La sesión cambió durante la operación.');
    }
  }

  Future<bool> canApply() async {
    final token = _token();
    if (token.isEmpty) return false;
    final session = await verifyStoredSession(_applicationDio, token);
    _ensureCurrent(token);
    return session['canApply'] == true;
  }

  Future<String?> _resolveJobVersionId(String jobId, String? provided) async {
    final trimmed = provided?.trim();
    if (trimmed != null && trimmed.isNotEmpty) return trimmed;

    final recs = _ref.read(studentRecommendationsProvider).value;
    if (recs != null) {
      for (final j in recs.jobs) {
        if (j.id == jobId &&
            j.jobVersionId != null &&
            j.jobVersionId!.isNotEmpty) {
          return j.jobVersionId;
        }
      }
    }

    final latest = await fetchLatestJob(jobId);
    return latest?.jobVersionId;
  }

  /// Consulta la versión publicada actual de la oportunidad.
  Future<StudentRecommendedJob?> fetchLatestJob(String jobId) async {
    final token = _token();
    if (token.isEmpty) return null;
    try {
      return await _ref.read(jobCatalogProvider.notifier).fetchDetail(jobId);
    } catch (_) {}
    return null;
  }

  /// Applies using the CV already stored in the student's profile.
  Future<JobApplicationResult> applyToJob(
    String jobId, {
    String? jobVersionId,
    String? idempotencyId,
    String? reviewedCvDocumentId,
    String? internshipEnrollmentId,
  }) async {
    final token = _token();
    if (token.isEmpty) {
      return const JobApplicationResult(
        success: false,
        message: 'Tu sesión expiró. Inicia sesión nuevamente.',
        alreadyApplied: false,
      );
    }
    try {
      final resolvedVersionId = await _resolveJobVersionId(jobId, jobVersionId);
      if (resolvedVersionId == null || resolvedVersionId.isEmpty) {
        throw Exception('No se pudo verificar la versión de la oportunidad.');
      }
      _ensureCurrent(token);
      final documentId =
          reviewedCvDocumentId ??
          (await _ref.read(studentProfileProvider.future)).currentCvDocumentId;
      _ensureCurrent(token);
      if (documentId == null || documentId.isEmpty) {
        throw Exception('Selecciona o sube nuevamente tu CV para postular.');
      }
      _ensureCurrent(token);
      final responseBody = await _submissions.submit(
        userId: _sessionUserId(token),
        token: token,
        jobId: jobId,
        jobVersionId: resolvedVersionId,
        payload: (intent) async {
          _ensureCurrent(token);
          return {
            'idempotencyId': intent.id,
            'jobVersionId': intent.jobVersionId,
            'cvDocumentId': documentId,
            'internshipEnrollmentId': ?internshipEnrollmentId,
          };
        },
      );
      _ensureCurrent(token);
      final message =
          _extractMessage(responseBody) ??
          'La empresa recibió tu postulación. Sigue el proceso desde Mis Apps.';
      _refreshApplicationViews();
      return JobApplicationResult(
        success: true,
        message: message,
        alreadyApplied: false,
      );
    } catch (error) {
      return _handleError(error, token);
    }
  }

  /// Applies uploading a new CV file (multipart field: "cv").
  Future<JobApplicationResult> applyToJobWithCvFile(
    String jobId,
    SelectedCv cvFile, {
    String? jobVersionId,
    String? idempotencyId,
    String? internshipEnrollmentId,
  }) async {
    final token = _token();
    if (token.isEmpty) {
      return const JobApplicationResult(
        success: false,
        message: 'Tu sesión expiró. Inicia sesión nuevamente.',
        alreadyApplied: false,
      );
    }
    try {
      final resolvedVersionId = await _resolveJobVersionId(jobId, jobVersionId);
      if (resolvedVersionId == null || resolvedVersionId.isEmpty) {
        throw Exception('No se pudo verificar la versión de la oportunidad.');
      }
      _ensureCurrent(token);
      final responseBody = await _submissions.submit(
        userId: _sessionUserId(token),
        token: token,
        jobId: jobId,
        jobVersionId: resolvedVersionId,
        payload: (intent) async {
          _ensureCurrent(token);
          final bytes = cvFile.bytes;
          final fileName = cvFile.name;
          return FormData.fromMap({
            'idempotencyId': intent.id,
            'jobVersionId': intent.jobVersionId,
            'internshipEnrollmentId': ?internshipEnrollmentId,
            'cv': MultipartFile.fromBytes(
              bytes,
              filename: fileName.isNotEmpty ? fileName : 'cv.pdf',
              contentType: MediaType.parse(
                cvMimeForName(fileName) ?? 'application/octet-stream',
              ),
            ),
          });
        },
      );
      _ensureCurrent(token);
      _refreshApplicationViews();
      final message =
          _extractMessage(responseBody) ??
          'La empresa recibió tu postulación. Sigue el proceso desde Mis Apps.';
      return JobApplicationResult(
        success: true,
        message: message,
        alreadyApplied: false,
      );
    } catch (error) {
      return _handleError(error, token);
    }
  }

  Future<bool> hasPendingAttempt(String jobId) async {
    final token = _token();
    if (token.isEmpty) return false;
    return await _submissions.store.existing(_sessionUserId(token), jobId) !=
        null;
  }

  Future<List<PendingApplicationIntent>> pendingAttempts() async {
    final token = _token();
    if (token.isEmpty) return const [];
    return _submissions.store.listForUser(_sessionUserId(token));
  }

  Future<JobApplicationResult> resolvePendingAttempt(String jobId) async {
    final token = _token();
    if (token.isEmpty) {
      return const JobApplicationResult(
        success: false,
        message: 'Inicia sesión nuevamente.',
        alreadyApplied: false,
      );
    }
    try {
      await _submissions.resolvePending(
        userId: _sessionUserId(token),
        token: token,
        jobId: jobId,
      );
      _ensureCurrent(token);
      _refreshApplicationViews();
      return const JobApplicationResult(
        success: true,
        message: 'Postulación confirmada.',
        alreadyApplied: false,
      );
    } catch (error) {
      final result = await _handleError(error, token);
      return JobApplicationResult(
        success: result.success,
        message: result.message,
        alreadyApplied: result.alreadyApplied,
        versionChanged: result.versionChanged,
        pendingAttempt: error is! ApplicationAttemptFailed,
      );
    }
  }

  String? _extractMessage(dynamic body) {
    if (body is Map<String, dynamic>) {
      final msg = body['message'];
      if (msg is String && msg.trim().isNotEmpty) return msg.trim();
    }
    return null;
  }

  void _refreshApplicationViews() {
    _ref.invalidate(studentRecommendationsProvider);
    _ref.invalidate(studentApplicationsProvider);
  }

  Future<JobApplicationResult> _handleError(Object error, String token) async {
    if (!_isCurrent(token)) {
      return const JobApplicationResult(
        success: false,
        message: 'La sesión cambió durante la operación.',
        alreadyApplied: false,
      );
    }
    await logoutOnUnauthorized(_ref, error);
    if (error is ApplicationAttemptPending ||
        error is ApplicationAttemptFailed) {
      return JobApplicationResult(
        success: false,
        message: error.toString(),
        pendingAttempt: error is ApplicationAttemptPending,
        alreadyApplied: false,
        versionChanged:
            error is ApplicationAttemptFailed &&
            (error.code == 'JOB_VERSION_CHANGED' ||
                error.code?.startsWith('INTERNSHIP_') == true ||
                error.code == 'CURRICULAR_INTERNSHIP_COMPLETED'),
      );
    }

    if (error is DioException && error.response?.statusCode == 409) {
      final data = error.response?.data;
      String? code;
      String? serverMsg;
      if (data is Map<String, dynamic>) {
        serverMsg = data['message'] as String?;
        final inner = data['data'];
        if (inner is Map<String, dynamic>) {
          code = inner['code'] as String?;
        }
        code ??= data['code'] as String?;
      }
      final isVersionChanged =
          code == 'JOB_VERSION_CHANGED' ||
          code?.startsWith('INTERNSHIP_') == true ||
          code == 'CURRICULAR_INTERNSHIP_COMPLETED' ||
          (serverMsg != null &&
              serverMsg.toLowerCase().contains('nueva versión'));
      if (isVersionChanged) {
        _refreshApplicationViews();
        return JobApplicationResult(
          success: false,
          message:
              serverMsg ??
              'La empresa publicó una nueva versión de esta oportunidad. Revisa los cambios actualizados antes de confirmar tu postulación.',
          alreadyApplied: false,
          versionChanged: true,
        );
      }
    }

    final message = authAwareMessage(
      error,
      fallback: 'No se pudo enviar la postulación. Intenta nuevamente.',
    );
    final alreadyApplied = message.toLowerCase().contains('postulado');
    return JobApplicationResult(
      success: false,
      message: message,
      alreadyApplied: alreadyApplied,
    );
  }
}

final studentJobApplicationProvider = Provider<StudentJobApplicationService>(
  (ref) => StudentJobApplicationService(ref),
);
