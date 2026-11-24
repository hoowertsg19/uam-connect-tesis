/// lib/features/company/providers/create_vacancy_provider.dart
/// Provider para publicar vacantes y mejorar descripcion con IA.

library;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 25),
  ),
);

class CreateVacancyState {
  const CreateVacancyState({
    this.isEnhancing = false,
    this.isExtractingRequirements = false,
    this.isFormattingDescription = false,
    this.isReviewingQuality = false,
    this.isSavingDraft = false,
    this.isSubmitting = false,
    this.errorMessage,
    this.successMessage,
  });

  final bool isEnhancing;
  final bool isExtractingRequirements;
  final bool isFormattingDescription;
  final bool isReviewingQuality;
  final bool isSavingDraft;
  final bool isSubmitting;
  final String? errorMessage;
  final String? successMessage;

  CreateVacancyState copyWith({
    bool? isEnhancing,
    bool? isExtractingRequirements,
    bool? isFormattingDescription,
    bool? isReviewingQuality,
    bool? isSavingDraft,
    bool? isSubmitting,
    String? errorMessage,
    String? successMessage,
    bool clearError = false,
    bool clearSuccess = false,
  }) {
    return CreateVacancyState(
      isEnhancing: isEnhancing ?? this.isEnhancing,
      isExtractingRequirements:
          isExtractingRequirements ?? this.isExtractingRequirements,
      isFormattingDescription:
          isFormattingDescription ?? this.isFormattingDescription,
      isReviewingQuality: isReviewingQuality ?? this.isReviewingQuality,
      isSavingDraft: isSavingDraft ?? this.isSavingDraft,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      successMessage: clearSuccess
          ? null
          : (successMessage ?? this.successMessage),
    );
  }
}

class VacancyQualityFinding {
  const VacancyQualityFinding({
    required this.kind,
    required this.field,
    required this.message,
  });

  final String kind;
  final String field;
  final String message;

  bool get isContradiction => kind.toUpperCase() == 'CONTRADICTION';

  factory VacancyQualityFinding.fromJson(Map<String, dynamic> json) {
    return VacancyQualityFinding(
      kind: (json['kind'] as String? ?? 'OMISSION').trim().toUpperCase(),
      field: (json['field'] as String? ?? '').trim(),
      message: (json['message'] as String? ?? '').trim(),
    );
  }
}

class VacancyQualityReviewResult {
  const VacancyQualityReviewResult({
    required this.source,
    required this.summary,
    required this.findings,
    required this.observations,
    required this.contradictions,
    required this.missingFields,
    required this.disclaimer,
  });

  final String source;
  final String summary;
  final List<VacancyQualityFinding> findings;
  final List<String> observations;
  final List<String> contradictions;
  final List<String> missingFields;
  final String disclaimer;

  bool get hasIssues =>
      findings.isNotEmpty ||
      contradictions.isNotEmpty ||
      missingFields.isNotEmpty;

  bool get isAi => source.toLowerCase() == 'ai';

  bool get hasAnyIssues =>
      findings.isNotEmpty ||
      observations.isNotEmpty ||
      contradictions.isNotEmpty ||
      missingFields.isNotEmpty;

  factory VacancyQualityReviewResult.fromJson(Map<String, dynamic> json) {
    List<String> readStrList(dynamic v) {
      if (v is List) {
        return v
            .whereType<String>()
            .map((e) => e.trim())
            .where((e) => e.isNotEmpty)
            .toList();
      }
      return const [];
    }

    final findingsRaw = json['findings'];
    final parsedFindings = findingsRaw is List
        ? findingsRaw
              .whereType<Map<String, dynamic>>()
              .map(VacancyQualityFinding.fromJson)
              .where((f) => f.message.isNotEmpty)
              .toList()
        : const <VacancyQualityFinding>[];

    final observations = readStrList(json['observations']);
    final contradictions = [
      ...readStrList(json['contradictions']),
      ...parsedFindings.where((f) => f.isContradiction).map((f) => f.message),
    ];
    final missingFields = [
      ...readStrList(json['missingFields']),
      ...parsedFindings.where((f) => !f.isContradiction).map((f) => f.message),
    ];

    return VacancyQualityReviewResult(
      source: (json['source'] as String? ?? 'rules').trim(),
      summary: (json['summary'] as String? ?? '').trim(),
      findings: parsedFindings,
      observations: observations,
      contradictions: contradictions,
      missingFields: missingFields,
      disclaimer:
          (json['disclaimer'] as String? ??
                  'Esta revisión es orientativa y no bloquea el envío a moderación (RN-15).')
              .trim(),
    );
  }
}

class VacancyEnhancementResult {
  const VacancyEnhancementResult({
    required this.enhancedDescription,
    required this.suggestedTags,
  });

  final String enhancedDescription;
  final List<String> suggestedTags;
}

class DraftSaveResult {
  const DraftSaveResult({required this.jobId, required this.titleWasEmpty});

  final String jobId;
  final bool titleWasEmpty;
}

final createVacancyHttpProvider = Provider<Dio>((ref) => _dio);

class CreateVacancyNotifier extends Notifier<CreateVacancyState> {
  @override
  CreateVacancyState build() {
    ref.watch(sessionProvider);
    return const CreateVacancyState();
  }

  bool _sameSession(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;
  void _ensureSession(String token) {
    if (!_sameSession(token)) {
      throw StateError('La sesión cambió durante la operación.');
    }
  }

  String _tokenOrEmpty() {
    return ref
        .read(sessionProvider)
        .when(
          data: (token) => token,
          loading: () => '',
          error: (_, stackTrace) => '',
        );
  }

  String _extractApiError(Object error) {
    return authAwareMessage(
      error,
      fallback: 'Error de conexion con el servidor.',
    );
  }

  String _extractAiError(Object error) {
    if (error is DioException) {
      final status = error.response?.statusCode;
      if (error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.sendTimeout ||
          status == 429 ||
          status == 502 ||
          status == 503 ||
          status == 504) {
        return 'El asistente de IA no está disponible temporalmente. Puedes continuar redactando y publicando la vacante manualmente.';
      }
      if (error.type == DioExceptionType.connectionError) {
        return 'No se pudo conectar con el asistente de IA. Puedes continuar redactando y publicando la vacante manualmente.';
      }
    }
    return _extractApiError(error);
  }

  List<String> _parseSuggestedTags(dynamic value) {
    if (value is List) {
      return value
          .whereType<String>()
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList();
    }

    if (value is String) {
      return value
          .split(',')
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList();
    }

    return const [];
  }

  VacancyEnhancementResult _parseEnhancementResponse(dynamic body) {
    String enhanced = '';
    List<String> suggestedTags = const [];

    if (body is Map<String, dynamic>) {
      final nested = body['data'];

      if (body['enhancedDescription'] is String) {
        enhanced = (body['enhancedDescription'] as String).trim();
      } else if (body['enhancedText'] is String) {
        enhanced = (body['enhancedText'] as String).trim();
      }

      if (body['suggestedTags'] != null) {
        suggestedTags = _parseSuggestedTags(body['suggestedTags']);
      }

      if (nested is Map<String, dynamic>) {
        if (enhanced.isEmpty && nested['enhancedDescription'] is String) {
          enhanced = (nested['enhancedDescription'] as String).trim();
        } else if (enhanced.isEmpty && nested['enhancedText'] is String) {
          enhanced = (nested['enhancedText'] as String).trim();
        }

        if (suggestedTags.isEmpty && nested['suggestedTags'] != null) {
          suggestedTags = _parseSuggestedTags(nested['suggestedTags']);
        }
      }
    }

    return VacancyEnhancementResult(
      enhancedDescription: enhanced,
      suggestedTags: suggestedTags,
    );
  }

  Future<VacancyEnhancementResult> enhanceDescription(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) {
      throw Exception(
        'Escribe una descripcion antes de usar Jaguar AI Assist.',
      );
    }

    state = state.copyWith(
      isEnhancing: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      final token = _tokenOrEmpty();
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'vacancies/enhance-description',
            data: {'text': trimmed},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      final enhancement = _parseEnhancementResponse(response.data);

      if (enhancement.enhancedDescription.isEmpty) {
        throw Exception('La IA no devolvio una descripcion valida.');
      }

      state = state.copyWith(
        isEnhancing: false,
        successMessage: 'Descripcion mejorada con Jaguar AI Assist.',
      );
      return enhancement;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      state = state.copyWith(
        isEnhancing: false,
        errorMessage: _extractAiError(error),
      );
      rethrow;
    }
  }

  List<String> _parseSuggestedTagsResponse(dynamic body) {
    if (body is! Map<String, dynamic>) {
      return const [];
    }

    if (body['suggestedTags'] != null) {
      final directTags = _parseSuggestedTags(body['suggestedTags']);
      if (directTags.isNotEmpty) {
        return directTags;
      }
    }

    final nested = body['data'];
    if (nested is Map<String, dynamic> && nested['suggestedTags'] != null) {
      return _parseSuggestedTags(nested['suggestedTags']);
    }

    return const [];
  }

  Future<List<String>> extractRequirementsFromDescription(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) {
      throw Exception(
        'Escribe una descripcion antes de generar requisitos con IA.',
      );
    }

    state = state.copyWith(
      isExtractingRequirements: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      final token = _tokenOrEmpty();
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'vacancies/extract-requirements',
            data: {'text': trimmed},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      final suggestedTags = _parseSuggestedTagsResponse(response.data);
      if (suggestedTags.isEmpty) {
        throw Exception(
          'La IA no encontro requisitos claros en la descripcion.',
        );
      }

      state = state.copyWith(
        isExtractingRequirements: false,
        successMessage: 'Requisitos extraidos con Jaguar AI Assist.',
      );

      return suggestedTags;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      state = state.copyWith(
        isExtractingRequirements: false,
        errorMessage: _extractAiError(error),
      );
      rethrow;
    }
  }

  String _parseFormattedDescriptionResponse(dynamic body) {
    if (body is! Map<String, dynamic>) {
      return '';
    }

    if (body['formattedDescription'] is String) {
      return (body['formattedDescription'] as String).trim();
    }

    if (body['enhancedDescription'] is String) {
      return (body['enhancedDescription'] as String).trim();
    }

    final nested = body['data'];
    if (nested is Map<String, dynamic>) {
      if (nested['formattedDescription'] is String) {
        return (nested['formattedDescription'] as String).trim();
      }
      if (nested['enhancedDescription'] is String) {
        return (nested['enhancedDescription'] as String).trim();
      }
    }

    return '';
  }

  Future<String> formatDescriptionPresentation(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) {
      throw Exception('Escribe una descripcion antes de mejorar su formato.');
    }

    state = state.copyWith(
      isFormattingDescription: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      final token = _tokenOrEmpty();
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'vacancies/format-description',
            data: {'text': trimmed},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      final formattedDescription = _parseFormattedDescriptionResponse(
        response.data,
      );
      if (formattedDescription.isEmpty) {
        throw Exception('La IA no devolvio una descripcion formateada valida.');
      }

      state = state.copyWith(
        isFormattingDescription: false,
        successMessage: 'Descripcion formateada con Jaguar AI Assist.',
      );

      return formattedDescription;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      state = state.copyWith(
        isFormattingDescription: false,
        errorMessage: _extractAiError(error),
      );
      rethrow;
    }
  }

  Future<void> publishVacancy(CreateVacancyPayload payload) async {
    final token = _tokenOrEmpty();
    state = state.copyWith(
      isSubmitting: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'company/jobs',
            data: payload.toJson(),
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      String successMessage =
          'Tu oferta está en revisión institucional antes de publicarse.';
      _ensureSession(token);
      final body = response.data;
      if (body is Map<String, dynamic> && body['message'] is String) {
        successMessage = body['message'] as String;
      }

      state = state.copyWith(
        isSubmitting: false,
        successMessage: successMessage,
      );
    } catch (error) {
      if (_sameSession(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_sameSession(token)) {
          state = state.copyWith(
            isSubmitting: false,
            errorMessage: _extractApiError(error),
          );
        }
      }
      rethrow;
    }
  }

  Future<DraftSaveResult> saveDraft({
    required Map<String, dynamic> payload,
    String? jobId,
    bool silent = false,
  }) async {
    final token = _tokenOrEmpty();
    state = silent
        ? state.copyWith(isSavingDraft: true)
        : state.copyWith(
            isSavingDraft: true,
            clearError: true,
            clearSuccess: true,
          );

    try {
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final requestBody = <String, dynamic>{...payload};
      if (jobId != null && jobId.trim().isNotEmpty) {
        requestBody['jobId'] = jobId.trim();
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'company/jobs/drafts',
            data: requestBody,
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      String resolvedJobId = '';
      bool titleWasEmpty = false;

      _ensureSession(token);
      final body = response.data;
      if (body is Map<String, dynamic>) {
        final data = body['data'];
        if (data is Map<String, dynamic>) {
          if (data['jobId'] is String) {
            resolvedJobId = (data['jobId'] as String).trim();
          }
          if (data['titleWasEmpty'] == true) {
            titleWasEmpty = true;
          }
        }
      }

      if (resolvedJobId.isEmpty) {
        throw Exception(
          'El servidor no devolvio el identificador del borrador.',
        );
      }

      state = silent
          ? state.copyWith(isSavingDraft: false)
          : state.copyWith(
              isSavingDraft: false,
              successMessage: titleWasEmpty
                  ? 'Borrador guardado. Falta agregar titulo para publicar.'
                  : 'Tu borrador está guardado. Puedes retomarlo desde Vacantes.',
            );

      return DraftSaveResult(
        jobId: resolvedJobId,
        titleWasEmpty: titleWasEmpty,
      );
    } catch (error) {
      if (_sameSession(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_sameSession(token)) {
          state = silent
              ? state.copyWith(isSavingDraft: false)
              : state.copyWith(
                  isSavingDraft: false,
                  errorMessage: _extractApiError(error),
                );
        }
      }
      rethrow;
    }
  }

  Future<void> publishDraft({
    required String jobId,
    required CreateVacancyPayload payload,
  }) async {
    final token = _tokenOrEmpty();
    final trimmedId = jobId.trim();
    if (trimmedId.isEmpty) {
      throw Exception('No se encontro el borrador a publicar.');
    }

    state = state.copyWith(
      isSubmitting: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'company/jobs/$trimmedId/publish',
            data: payload.toJson(),
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      String successMessage =
          'Tu oferta está en revisión institucional antes de publicarse.';
      _ensureSession(token);
      final body = response.data;
      if (body is Map<String, dynamic> && body['message'] is String) {
        successMessage = body['message'] as String;
      }

      state = state.copyWith(
        isSubmitting: false,
        successMessage: successMessage,
      );
    } catch (error) {
      if (_sameSession(token)) {
        await logoutOnUnauthorized(ref, error);
        if (_sameSession(token)) {
          state = state.copyWith(
            isSubmitting: false,
            errorMessage: _extractApiError(error),
          );
        }
      }
      rethrow;
    }
  }

  Future<VacancyQualityReviewResult> reviewVacancyQuality(
    Map<String, dynamic> payload,
  ) async {
    state = state.copyWith(
      isReviewingQuality: true,
      clearError: true,
      clearSuccess: true,
    );

    try {
      final token = _tokenOrEmpty();
      if (token.isEmpty) {
        throw Exception('No autenticado. Inicia sesion nuevamente.');
      }

      final response = await ref
          .read(createVacancyHttpProvider)
          .post(
            'company/jobs/quality-review',
            data: payload,
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );

      final body = response.data;
      final data =
          body is Map<String, dynamic> && body['data'] is Map<String, dynamic>
          ? body['data'] as Map<String, dynamic>
          : (body is Map<String, dynamic> ? body : <String, dynamic>{});

      final result = VacancyQualityReviewResult.fromJson(data);

      state = state.copyWith(isReviewingQuality: false);
      return result;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      state = state.copyWith(
        isReviewingQuality: false,
        errorMessage: _extractAiError(error),
      );
      rethrow;
    }
  }
}

final createVacancyProvider =
    NotifierProvider<CreateVacancyNotifier, CreateVacancyState>(
      CreateVacancyNotifier.new,
    );
