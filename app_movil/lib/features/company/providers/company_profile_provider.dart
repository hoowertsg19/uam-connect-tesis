/// lib/features/company/providers/company_profile_provider.dart
///
/// Proveedor unificado para el perfil de empresa.
/// - Lee y actualiza el perfil via API.
/// - La foto de perfil se actualiza a través de un multipart request.

library;

import 'package:dio/dio.dart';
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import '../../../core/services/auth_error_handler.dart';

// ── Modelo de datos del perfil ────────────────────────────────────────────────
class CompanyProfileMetrics {
  const CompanyProfileMetrics({
    this.followers = 0,
    this.publishedVacancies = 0,
    this.activeVacancies = 0,
  });

  final int followers;
  final int publishedVacancies;
  final int activeVacancies;

  factory CompanyProfileMetrics.fromJson(Map<String, dynamic> json) =>
      CompanyProfileMetrics(
        followers: (json['followers'] as num?)?.toInt() ?? 0,
        publishedVacancies: (json['publishedVacancies'] as num?)?.toInt() ?? 0,
        activeVacancies: (json['activeVacancies'] as num?)?.toInt() ?? 0,
      );
}

class CompanyProfileData {
  const CompanyProfileData({
    required this.id,
    required this.companyName,
    required this.contactName,
    required this.nif,
    required this.sector,
    required this.phone,
    this.recruiterAcademicLevel,
    this.recruiterJobTitle,
    this.corporatePhone,
    this.phoneExtension,
    required this.location,
    this.officeAddress = '',
    this.website,
    this.revision,
    required this.description,
    required this.approvalStatus,
    required this.email,
    this.profilePictureUrl,
    this.memberSince,
    this.metrics = const CompanyProfileMetrics(),
  });

  final String id;
  final String companyName;
  final String contactName;
  final String nif;
  final String sector;
  final String phone;
  final String? recruiterAcademicLevel;
  final String? recruiterJobTitle;
  final String? corporatePhone;
  final String? phoneExtension;
  final String location;
  final String officeAddress;
  final String? website;
  final int? revision;
  final String? description;
  final String approvalStatus;
  final String email;
  final String? profilePictureUrl;
  final String? memberSince;
  final CompanyProfileMetrics metrics;

  factory CompanyProfileData.fromJson(Map<String, dynamic> json) {
    return CompanyProfileData(
      id: json['id'] as String? ?? '',
      companyName: json['companyName'] as String? ?? '',
      contactName: json['contactName'] as String? ?? '',
      nif: json['nif'] as String? ?? '',
      sector: json['sector'] as String? ?? '',
      phone: json['phone'] as String? ?? '',
      recruiterAcademicLevel: json['recruiterAcademicLevel'] as String?,
      recruiterJobTitle: json['recruiterJobTitle'] as String?,
      corporatePhone: json['corporatePhone'] as String?,
      phoneExtension: json['phoneExtension'] as String?,
      location: json['location'] as String? ?? '',
      officeAddress: json['officeAddress'] as String? ?? '',
      description: json['description'] as String?,
      website: json['website'] as String?,
      revision: json['revision'] as int?,
      approvalStatus: json['approvalStatus'] as String? ?? 'PENDING',
      email: json['email'] as String? ?? '',
      profilePictureUrl: nullableNetworkImageUrl(
        json['profilePictureUrl'] as String?,
      ),
      memberSince: json['memberSince'] as String?,
      metrics: CompanyProfileMetrics.fromJson(
        Map<String, dynamic>.from(json['metrics'] as Map? ?? const {}),
      ),
    );
  }

  CompanyProfileData copyWith({
    String? companyName,
    String? sector,
    String? phone,
    String? recruiterAcademicLevel,
    String? recruiterJobTitle,
    String? corporatePhone,
    String? Function()? phoneExtension,
    String? location,
    String? officeAddress,
    String? description,
    bool clearDescription = false,
    String? Function()? website,
    int? revision,
    String? Function()? profilePictureUrl,
  }) {
    return CompanyProfileData(
      id: id,
      companyName: companyName ?? this.companyName,
      contactName: contactName,
      nif: nif,
      sector: sector ?? this.sector,
      phone: phone ?? this.phone,
      recruiterAcademicLevel:
          recruiterAcademicLevel ?? this.recruiterAcademicLevel,
      recruiterJobTitle: recruiterJobTitle ?? this.recruiterJobTitle,
      corporatePhone: corporatePhone ?? this.corporatePhone,
      phoneExtension: phoneExtension == null
          ? this.phoneExtension
          : phoneExtension(),
      location: location ?? this.location,
      officeAddress: officeAddress ?? this.officeAddress,
      description: clearDescription ? null : description ?? this.description,
      website: website == null ? this.website : website(),
      revision: revision ?? this.revision,
      approvalStatus: approvalStatus,
      email: email,
      profilePictureUrl: profilePictureUrl != null
          ? profilePictureUrl()
          : this.profilePictureUrl,
      memberSince: memberSince,
      metrics: metrics,
    );
  }
}

class CompanyProfileEditError implements Exception {
  const CompanyProfileEditError(this.message, {this.conflict = false});

  final String message;
  final bool conflict;

  @override
  String toString() => message;
}

// ── Singleton Dio ─────────────────────────────────────────────────────────────
final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 12),
    receiveTimeout: const Duration(seconds: 20),
  ),
);
final companyProfileHttpProvider = Provider<Dio>((ref) => _dio);

// ── AsyncNotifier ─────────────────────────────────────────────────────────────
class CompanyProfileNotifier extends AsyncNotifier<CompanyProfileData> {
  bool _owns(String token) =>
      token.isNotEmpty &&
      ref.mounted &&
      ref.read(sessionProvider).asData?.value == token;

  Future<Response<dynamic>> _send(
    String token,
    Future<Response<dynamic>> Function(Dio client) request,
  ) async {
    if (!_owns(token)) throw StateError('La sesión cambió.');
    try {
      final response = await request(ref.read(companyProfileHttpProvider));
      if (!_owns(token)) throw StateError('La sesión cambió.');
      return response;
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }

  @override
  Future<CompanyProfileData> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) throw Exception('No autenticado.');
    return _fetchProfile(token);
  }

  Future<CompanyProfileData> _fetchProfile(String token) async {
    final response = await _send(
      token,
      (client) => client.get(
        'company/profile',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      ),
    );
    if (response.data['success'] == true) {
      return CompanyProfileData.fromJson(
        response.data['data'] as Map<String, dynamic>,
      );
    }
    throw Exception(response.data['message'] ?? 'Error al cargar el perfil.');
  }

  /// Recarga los indicadores sin ocultar el formulario ni descartar sus cambios.
  Future<void> refresh() async {
    final token = await ref.read(sessionProvider.future);
    if (token.isEmpty) {
      throw StateError('Inicia sesión para actualizar tu perfil.');
    }
    final profile = await _fetchProfile(token);
    if (_owns(token) &&
        (profile.revision ?? 0) >= (state.asData?.value.revision ?? 0)) {
      state = AsyncData(profile);
    }
  }

  /// Envía solo los campos modificados con la revisión que vio el usuario.
  Future<CompanyProfileData> updateProfile({
    required int revision,
    required Map<String, Object?> changes,
  }) async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    try {
      final response = await _send(
        token,
        (client) => client.patch(
          'company/profile',
          data: changes,
          options: Options(
            headers: {
              'Authorization': 'Bearer $token',
              'X-Company-Profile-Revision': '$revision',
            },
          ),
        ),
      );
      final current = state.asData?.value;
      final body = response.data;
      final data = body is Map && body['success'] == true ? body['data'] : null;
      if (data is! Map ||
          current == null ||
          data['id'] != current.id ||
          data['revision'] is! int) {
        throw const CompanyProfileEditError(
          'No se pudo confirmar la versión actualizada. Recarga el perfil.',
        );
      }
      final updated = current.copyWith(
        sector: data['sector'] as String?,
        phone: data['phone'] as String?,
        recruiterAcademicLevel: data['recruiterAcademicLevel'] as String?,
        recruiterJobTitle: data['recruiterJobTitle'] as String?,
        corporatePhone: data['corporatePhone'] as String?,
        phoneExtension: data.containsKey('phoneExtension')
            ? () => data['phoneExtension'] as String?
            : null,
        location: data['location'] as String?,
        officeAddress: data['officeAddress'] as String?,
        description: data['description'] as String?,
        clearDescription: data['description'] == null,
        website: () => data['website'] as String?,
        revision: data['revision'] as int,
      );
      if ((current.revision ?? 0) > updated.revision!) return current;
      state = AsyncData(updated);
      return updated;
    } on DioException catch (error) {
      final body = error.response?.data;
      final message = body is Map && body['message'] is String
          ? body['message'] as String
          : 'No se pudo conectar o guardar el perfil. Intenta nuevamente.';
      throw CompanyProfileEditError(
        message,
        conflict: error.response?.statusCode == 409,
      );
    }
  }

  /// Sube una foto de perfil (POST /api/company/profile/picture)
  Future<String> uploadProfilePicture(XFile imageFile) async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');

    final bytes = await imageFile.readAsBytes();
    if (!ref.mounted ||
        token.isEmpty ||
        ref.read(sessionProvider).asData?.value != token) {
      throw StateError('La sesión cambió. Vuelve a seleccionar la imagen.');
    }

    final formData = FormData.fromMap({
      'image': MultipartFile.fromBytes(
        bytes,
        filename: imageFile.name.isNotEmpty
            ? imageFile.name
            : 'profile_${DateTime.now().millisecondsSinceEpoch}.jpg',
        contentType: MediaType('image', 'jpeg'),
      ),
    });

    final response = await _send(
      token,
      (client) => client.post(
        'company/profile/picture',
        data: formData,
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      ),
    );

    if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
      throw StateError('La sesión cambió durante la carga.');
    }
    if (response.data['success'] == true) {
      final url = normalizeNetworkImageUrl(
        response.data['data']['profilePictureUrl'] as String?,
      );
      // Actualización optimista de la foto
      final current = state.when(
        data: (d) => d,
        loading: () => null,
        error: (e, s) => null,
      );
      if (current != null) {
        state = AsyncData(current.copyWith(profilePictureUrl: () => url));
      }
      return url;
    }
    throw Exception(response.data['message'] ?? 'Error al subir la imagen.');
  }

  Future<void> deleteProfilePicture() async {
    final token = await ref.read(sessionProvider.future);
    if (token.isEmpty) throw Exception('No autenticado.');

    final response = await _send(
      token,
      (client) => client.delete(
        'company/profile/picture',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      ),
    );

    if (response.data['success'] == true) {
      final current = state.value;
      if (current != null) {
        state = AsyncData(current.copyWith(profilePictureUrl: () => null));
      }
    } else {
      throw Exception(response.data['message'] ?? 'Error al eliminar foto.');
    }
  }
}

final companyProfileProvider =
    AsyncNotifierProvider<CompanyProfileNotifier, CompanyProfileData>(
      CompanyProfileNotifier.new,
    );
