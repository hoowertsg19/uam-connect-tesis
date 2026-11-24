library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_preferences_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);

class StudentRecommendationsNotifier
    extends AsyncNotifier<StudentRecommendations> {
  final Set<String> _externalUnsavedJobIds = <String>{};

  @override
  Future<StudentRecommendations> build() async {
    final token = await ref.watch(sessionProvider.future);
    final preferences = ref.watch(studentPreferencesProvider);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetchRecommendations(token, preferences);
  }

  Future<void> refresh() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    final preferences = ref.read(studentPreferencesProvider);
    if (token.isEmpty) {
      state = AsyncError(
        Exception('No autenticado. Inicia sesion nuevamente.'),
        StackTrace.current,
      );
      return;
    }

    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => _fetchRecommendations(token, preferences),
    );
  }

  Future<StudentRecommendations> _fetchRecommendations(
    String token,
    StudentPreferencesState preferences,
  ) async {
    try {
      final response = await _dio.get(
        'participants/jobs/recommended',
        queryParameters: <String, dynamic>{
          'limit': 10,
          if (preferences.selectedSkills.isNotEmpty)
            'skills': preferences.selectedSkills.join(','),
          if (preferences.preferredTracks.isNotEmpty)
            'tracks': preferences.preferredTracks.join(','),
          if (preferences.preferredModalities.isNotEmpty)
            'modalities': preferences.preferredModalities.join(','),
        },
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final responseBody = response.data;
      if (responseBody is! Map<String, dynamic> ||
          responseBody['success'] != true) {
        throw Exception(
          responseBody is Map<String, dynamic>
              ? responseBody['message'] ??
                    'No se pudieron cargar recomendaciones.'
              : 'No se pudieron cargar recomendaciones.',
        );
      }

      final payload = responseBody['data'];
      if (payload is! Map<String, dynamic>) {
        return StudentRecommendations(
          jobs: <StudentRecommendedJob>[],
          activeApplications: <StudentApplication>[],
          recommendedCount: 0,
          savedCount: 0,
          activeApplicationsCount: 0,
          profileFirstName: '',
          profileLastName: '',
          profileMajor: '',
          profileCvUrl: '',
          profilePictureUrl: '',
          profileSkills: <String>[],
          profilePreferredTracks: <String>[],
          profilePreferredModalities: <String>[],
          profilePreferredCity: '',
          profileAvailability: '',
        );
      }

      return StudentRecommendations.fromJson(payload);
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar recomendaciones.',
        ),
      );
    }
  }

  Future<void> toggleSaved(String jobId) async {
    if (jobId.trim().isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    try {
      final result = await ref
          .read(studentSavedJobsProvider.notifier)
          .toggleSaved(jobId);

      StudentRecommendations? current;
      state.when(
        data: (value) => current = value,
        loading: () {},
        error: (_, stackTrace) {},
      );

      final currentData = current;
      if (currentData == null) return;

      final targetIndex = currentData.jobs.indexWhere(
        (job) => job.id == result.jobId,
      );
      if (targetIndex == -1) return;

      final previousSaved = currentData.jobs[targetIndex].saved;
      final savedValue = result.saved;

      final List<StudentRecommendedJob> nextJobs = currentData.jobs
          .map(
            (job) =>
                job.id == result.jobId ? job.copyWith(saved: savedValue) : job,
          )
          .toList();

      final int savedCountDelta = previousSaved == savedValue
          ? 0
          : savedValue
          ? 1
          : -1;
      if (savedValue) {
        _externalUnsavedJobIds.remove(result.jobId);
      } else if (previousSaved) {
        _externalUnsavedJobIds.add(result.jobId);
      }
      final candidateSavedCount = currentData.savedCount + savedCountDelta;
      final int nextSavedCount = candidateSavedCount < 0
          ? 0
          : candidateSavedCount;
      state = AsyncData(
        currentData.copyWith(jobs: nextJobs, savedCount: nextSavedCount),
      );
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo actualizar favoritos.'),
      );
    }
  }

  void applyExternalSavedState({required String jobId, required bool saved}) {
    final normalizedJobId = jobId.trim();
    if (normalizedJobId.isEmpty) return;

    StudentRecommendations? current;
    state.when(
      data: (value) => current = value,
      loading: () {},
      error: (_, stackTrace) {},
    );

    final currentData = current;
    if (currentData == null) return;

    final targetIndex = currentData.jobs.indexWhere(
      (job) => job.id == normalizedJobId,
    );

    int savedCountDelta = 0;
    List<StudentRecommendedJob> nextJobs = currentData.jobs;

    if (targetIndex == -1) {
      if (saved) {
        _externalUnsavedJobIds.remove(normalizedJobId);
      } else if (_externalUnsavedJobIds.add(normalizedJobId) &&
          currentData.savedCount > 0) {
        savedCountDelta = -1;
      }
    } else {
      final previousSaved = currentData.jobs[targetIndex].saved;
      if (previousSaved != saved) {
        savedCountDelta = saved ? 1 : -1;
        nextJobs = currentData.jobs
            .map(
              (job) =>
                  job.id == normalizedJobId ? job.copyWith(saved: saved) : job,
            )
            .toList();
      }

      if (saved) {
        _externalUnsavedJobIds.remove(normalizedJobId);
      } else {
        _externalUnsavedJobIds.add(normalizedJobId);
      }
    }

    final candidateSavedCount = currentData.savedCount + savedCountDelta;
    final int nextSavedCount = candidateSavedCount < 0
        ? 0
        : candidateSavedCount;

    state = AsyncData(
      currentData.copyWith(jobs: nextJobs, savedCount: nextSavedCount),
    );
  }
}

final studentRecommendationsProvider =
    AsyncNotifierProvider<
      StudentRecommendationsNotifier,
      StudentRecommendations
    >(StudentRecommendationsNotifier.new);
