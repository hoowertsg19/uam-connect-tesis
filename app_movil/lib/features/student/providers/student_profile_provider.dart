library;

import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';

import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';

final _studentProfileDio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 24),
  ),
);
final studentProfileDioProvider = Provider<Dio>((ref) => _studentProfileDio);

class StudentProfileNotifier extends AsyncNotifier<StudentProfileData> {
  void _ensureSession(String token) {
    if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
      throw Exception('La sesión cambió durante la operación.');
    }
  }

  Dio get _dio => ref.read(studentProfileDioProvider);
  @override
  Future<StudentProfileData> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) throw Exception('No autenticado.');
    return _fetchProfile(token);
  }

  Future<void> refresh() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) return;
    final next = await AsyncValue.guard(() => _fetchProfile(token));
    if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
      state = next;
    }
  }

  Future<StudentProfileData> _fetchProfile(String token) async {
    try {
      final response = await _dio.get(
        'profile/student',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final body = response.data;
      if (body is Map<String, dynamic> && body['success'] == true) {
        final data = body['data'];
        if (data is Map<String, dynamic>) {
          return StudentProfileData.fromJson(data);
        }
      }
      throw Exception(
        body is Map<String, dynamic>
            ? body['message'] ?? 'No se pudo cargar tu perfil.'
            : 'No se pudo cargar tu perfil.',
      );
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo cargar tu perfil.'),
      );
    }
  }

  Future<StudentProfileData> updateProfile({
    List<String>? skills,
    List<StudentLanguageSelection>? languages,
    List<String>? preferredTracks,
    List<String>? preferredModalities,
    String? preferredCity,
    String? availability,
    String? experience,
  }) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    final payload = <String, dynamic>{};
    if (skills != null) {
      payload['skills'] = skills;
    }
    if (languages != null) {
      payload['languages'] = languages.map((item) => item.toJson()).toList();
    }
    if (preferredTracks != null) {
      payload['preferredTracks'] = preferredTracks;
    }
    if (preferredModalities != null) {
      payload['preferredModalities'] = preferredModalities;
    }
    if (preferredCity != null) {
      payload['preferredCity'] = preferredCity;
    }
    if (availability != null) {
      payload['availability'] = availability;
    }
    if (experience != null) {
      payload['experience'] = experience;
    }

    final response = await _dio.put(
      'profile/student',
      data: payload,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    _ensureSession(token);
    final profile = _readProfileResponse(response.data);
    state = AsyncData(profile);
    return profile;
  }

  Future<String> uploadProfilePicture(XFile imageFile) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    final length = await imageFile.length();
    _ensureSession(token);
    if (length == 0 || length > 2 * 1024 * 1024) {
      throw const FormatException('Elige una imagen válida de hasta 2 MiB.');
    }
    final formData = FormData.fromMap({
      'image': MultipartFile.fromStream(
        imageFile.openRead,
        length,
        filename: imageFile.name.isNotEmpty
            ? imageFile.name
            : 'student_${DateTime.now().millisecondsSinceEpoch}.jpg',
        contentType: MediaType('image', 'jpeg'),
      ),
    });

    final response = await _dio.post(
      'profile/student/picture',
      data: formData,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    _ensureSession(token);
    final body = response.data;
    if (body is! Map<String, dynamic> || body['success'] != true) {
      throw Exception('No se pudo subir la foto.');
    }
    final rawUrl = body['data'] is Map<String, dynamic>
        ? body['data']['profilePictureUrl'] as String? ?? ''
        : '';
    final url = normalizeNetworkImageUrl(rawUrl);
    if (url.isEmpty) throw Exception('No se pudo subir la foto.');

    final current = state.value;
    if (current != null) {
      state = AsyncData(current.copyWith(profilePictureUrl: () => url));
    }
    return url;
  }

  Future<StudentProfileData> uploadCv({
    required String fileName,
    int? size,
    String? path,
    Uint8List? bytes,
    Stream<List<int>>? readStream,
  }) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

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

    if (cvFile == null) {
      throw Exception('No se pudo leer el archivo seleccionado.');
    }

    final formData = FormData.fromMap({'cv': cvFile});

    final response = await _dio.post(
      'profile/student/cv',
      data: formData,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    _ensureSession(token);
    final profile = _readProfileResponse(response.data);
    state = AsyncData(profile);
    return profile;
  }

  Future<StudentProfileData> deleteCv() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    try {
      final response = await _dio.delete(
        'profile/student/cv',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      _ensureSession(token);
      final profile = _readProfileResponse(response.data);
      state = AsyncData(profile);
      return profile;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(error, fallback: 'No se pudo eliminar tu CV.'),
      );
    }
  }

  Future<StudentExperienceProject> createExperienceProject(
    StudentExperienceProject input,
  ) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    try {
      final response = await _dio.post(
        'profile/student/experience-projects',
        data: input.toCreateJson(),
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      _ensureSession(token);
      final experienceProject = _readExperienceProjectResponse(response.data);
      final current = state.value;
      if (current != null) {
        state = AsyncData(
          current.copyWith(
            experienceProjects: sortStudentExperienceProjects(
              <StudentExperienceProject>[
                ...current.experienceProjects,
                experienceProject,
              ],
            ),
          ),
        );
      }
      return experienceProject;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo agregar la experiencia o proyecto.',
        ),
      );
    }
  }

  Future<StudentExperienceProject> updateExperienceProject(
    String id,
    StudentExperienceProject input,
  ) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    try {
      final response = await _dio.put(
        'profile/student/experience-projects/${Uri.encodeComponent(id)}',
        data: input.toUpdateJson(),
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      _ensureSession(token);
      final experienceProject = _readExperienceProjectResponse(response.data);
      final current = state.value;
      if (current != null) {
        bool replaced = false;
        final next = current.experienceProjects.map((item) {
          if (item.id != id) return item;
          replaced = true;
          return experienceProject;
        }).toList();
        if (!replaced) next.add(experienceProject);

        state = AsyncData(
          current.copyWith(
            experienceProjects: sortStudentExperienceProjects(next),
          ),
        );
      }
      return experienceProject;
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo actualizar la experiencia o proyecto.',
        ),
      );
    }
  }

  Future<void> deleteExperienceProject(String id) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    try {
      final response = await _dio.delete(
        'profile/student/experience-projects/${Uri.encodeComponent(id)}',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      _ensureSession(token);
      _ensureSuccessResponse(response.data);

      final current = state.value;
      if (current != null) {
        state = AsyncData(
          current.copyWith(
            experienceProjects: current.experienceProjects
                .where((item) => item.id != id)
                .toList(),
          ),
        );
      }
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo eliminar la experiencia o proyecto.',
        ),
      );
    }
  }

  Future<void> markProfileCompletionAnimationShown() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) throw Exception('No autenticado.');

    try {
      final response = await _dio.post(
        'profile/student/completion-animation-shown',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      _ensureSession(token);
      final profile = _readProfileResponse(response.data);
      state = AsyncData(profile);
    } catch (error) {
      await logoutOnUnauthorized(ref, error);
      throw Exception(
        authAwareMessage(
          error,
          fallback: 'No se pudo actualizar el estado de completitud.',
        ),
      );
    }
  }

  StudentProfileData _readProfileResponse(dynamic body) {
    if (body is Map<String, dynamic> && body['success'] == true) {
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        return StudentProfileData.fromJson(data);
      }
    }
    throw Exception(
      body is Map<String, dynamic>
          ? body['message'] ?? 'No se pudo actualizar tu perfil.'
          : 'No se pudo actualizar tu perfil.',
    );
  }

  StudentExperienceProject _readExperienceProjectResponse(dynamic body) {
    if (body is Map<String, dynamic> && body['success'] == true) {
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        final experienceProject = data['experienceProject'];
        if (experienceProject is Map) {
          return StudentExperienceProject.fromJson(
            Map<String, dynamic>.from(experienceProject),
          );
        }
      }
    }
    throw Exception(
      body is Map<String, dynamic>
          ? body['message'] ?? 'No se pudo leer la experiencia o proyecto.'
          : 'No se pudo leer la experiencia o proyecto.',
    );
  }

  void _ensureSuccessResponse(dynamic body) {
    if (body is Map<String, dynamic> && body['success'] == true) return;
    throw Exception(
      body is Map<String, dynamic>
          ? body['message'] ?? 'No se pudo actualizar tu perfil.'
          : 'No se pudo actualizar tu perfil.',
    );
  }
}

final studentProfileProvider =
    AsyncNotifierProvider<StudentProfileNotifier, StudentProfileData>(
      StudentProfileNotifier.new,
    );
