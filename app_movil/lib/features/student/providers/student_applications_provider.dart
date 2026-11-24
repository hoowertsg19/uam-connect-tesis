library;

import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';

import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);
final studentApplicationsDioProvider = Provider<Dio>((ref) => _dio);

class StudentApplicationsNotifier
    extends AsyncNotifier<List<StudentApplication>> {
  void _ensureSession(String token) {
    if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
      throw Exception('La sesión cambió durante la operación.');
    }
  }

  Dio get _client => ref.read(studentApplicationsDioProvider);
  @override
  Future<List<StudentApplication>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }
    return _fetch(token);
  }

  Future<void> refresh() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) {
      state = AsyncError(
        Exception('No autenticado. Inicia sesion nuevamente.'),
        StackTrace.current,
      );
      return;
    }
    state = const AsyncLoading();
    final next = await AsyncValue.guard(() => _fetch(token));
    if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
      state = next;
    }
  }

  Future<List<StudentApplication>> _fetch(String token) async {
    try {
      final response = await _client.get(
        'participants/applications',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudieron cargar las postulaciones.'
              : 'No se pudieron cargar las postulaciones.',
        );
      }

      final raw = body['data'];
      if (raw is! List) return <StudentApplication>[];

      return raw
          .whereType<Map<String, dynamic>>()
          .map(StudentApplication.fromJson)
          .toList();
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudieron cargar las postulaciones.',
        ),
      );
    }
  }

  Future<StudentApplication> replaceApplicationCv({
    required String applicationId,
    String fileName = 'curriculum.pdf',
    String? cvDocumentId,
    int? size,
    String? path,
    Uint8List? bytes,
    Stream<List<int>>? readStream,
  }) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    final cvFile = readStream != null && size != null
        ? MultipartFile.fromStream(
            () => readStream,
            size,
            filename: fileName,
            contentType: MediaType.parse(
              cvMimeForName(fileName) ?? 'application/octet-stream',
            ),
          )
        : bytes != null
        ? MultipartFile.fromBytes(
            bytes,
            filename: fileName,
            contentType: MediaType.parse(
              cvMimeForName(fileName) ?? 'application/octet-stream',
            ),
          )
        : path != null
        ? await MultipartFile.fromFile(
            path,
            filename: fileName,
            contentType: MediaType.parse(
              cvMimeForName(fileName) ?? 'application/octet-stream',
            ),
          )
        : null;

    if (cvFile == null && cvDocumentId == null) {
      throw Exception('No se pudo leer el archivo seleccionado.');
    }

    try {
      final response = await _client.patch(
        'participants/applications/$applicationId/cv',
        data: cvDocumentId == null
            ? FormData.fromMap({'cv': cvFile})
            : {'cvDocumentId': cvDocumentId},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudo reemplazar el CV.'
              : 'No se pudo reemplazar el CV.',
        );
      }

      final raw = body['data'];
      if (raw is! Map<String, dynamic>) {
        throw Exception('No se pudo leer la postulacion actualizada.');
      }

      _ensureSession(token);
      final updated = StudentApplication.fromJson(raw);
      final current = state.value;
      if (current != null) {
        state = AsyncData([
          for (final app in current)
            if (app.id == updated.id) updated else app,
        ]);
      }
      return updated;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo reemplazar el CV.'),
      );
    }
  }

  Future<StudentApplication> withdrawApplication(String applicationId) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    try {
      final response = await _client.patch(
        'participants/applications/$applicationId/withdraw',
        data: const {'confirmPermanentWithdrawal': true},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final body = response.data;
      if (body is! Map<String, dynamic> || body['success'] != true) {
        throw Exception(
          body is Map<String, dynamic>
              ? body['message'] ?? 'No se pudo retirar la postulación.'
              : 'No se pudo retirar la postulación.',
        );
      }

      final raw = body['data'];
      if (raw is! Map<String, dynamic>) {
        throw Exception('No se pudo leer la postulación actualizada.');
      }

      _ensureSession(token);
      final updated = StudentApplication.fromJson(raw);
      final current = state.value;
      if (current != null) {
        state = AsyncData([
          for (final app in current)
            if (app.id == updated.id) updated else app,
        ]);
      }
      ref.invalidate(studentRecommendationsProvider);
      return updated;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo retirar el proceso.'),
      );
    }
  }
}

final studentApplicationsProvider =
    AsyncNotifierProvider<
      StudentApplicationsNotifier,
      List<StudentApplication>
    >(StudentApplicationsNotifier.new);
