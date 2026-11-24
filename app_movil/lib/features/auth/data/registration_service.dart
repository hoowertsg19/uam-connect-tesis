import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';

class InstitutionalCheck {
  final bool eligible;
  final String? academicStatus;
  final bool mayRequestAlumniReview;
  const InstitutionalCheck({
    required this.eligible,
    this.academicStatus,
    this.mayRequestAlumniReview = false,
  });
  factory InstitutionalCheck.fromJson(Map<String, dynamic> data) =>
      InstitutionalCheck(
        eligible: data['eligible'] == true,
        academicStatus: data['academicStatus'] as String?,
        mayRequestAlumniReview: data['mayRequestAlumniReview'] == true,
      );
}

class EmailVerificationResult {
  final bool verified;
  final String approvalStatus;
  final bool canApply;
  final String? reviewToken;
  const EmailVerificationResult({
    required this.verified,
    required this.approvalStatus,
    required this.canApply,
    this.reviewToken,
  });
}

class RegistrationService {
  final Dio dio;
  RegistrationService(this.dio);
  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> payload, {
    CancelToken? cancelToken,
  }) async {
    try {
      final response = await dio.post(
        path,
        data: payload,
        cancelToken: cancelToken,
      );
      final body = response.data;
      if (body is! Map || body['success'] == false || body['data'] is! Map) {
        throw Exception('Respuesta inesperada. Intenta nuevamente.');
      }
      return Map<String, dynamic>.from(body['data'] as Map);
    } on DioException catch (error) {
      final body = error.response?.data;
      throw Exception(
        body is Map && body['message'] is String
            ? body['message']
            : 'No se pudo conectar con el servidor. Intenta nuevamente.',
      );
    }
  }

  Future<Map<String, dynamic>> privacyPolicy() async {
    try {
      final response = await dio.get('auth/privacy-policy');
      final body = response.data;
      if (body is! Map || body['success'] != true || body['data'] is! Map) {
        throw Exception('No se pudo consultar el aviso. Intenta nuevamente.');
      }
      return Map<String, dynamic>.from(body['data'] as Map);
    } on DioException {
      throw Exception('No se pudo consultar el aviso. Intenta nuevamente.');
    }
  }

  Future<InstitutionalCheck> checkCif(String cif) async =>
      InstitutionalCheck.fromJson(
        await _post('auth/institutional-check', {'cif': cif.trim()}),
      );
  Future<Map<String, String?>?> personalInformationOptions(
    CancelToken cancelToken,
  ) async {
    try {
      final response = await dio.get(
        'auth/register/student/personal-information',
        cancelToken: cancelToken,
      );
      final body = response.data;
      final data = body is Map && body['success'] == true ? body['data'] : null;
      final purposes = data is Map && data['enabled'] == true
          ? data['purposes']
          : null;
      if (purposes is! Map) return null;
      return {
        for (final key in ['ethnicity', 'disability'])
          key: purposes[key] is String ? purposes[key] as String : null,
      };
    } on DioException {
      return null;
    }
  }

  Future<({String requestId, bool personalDeferred})> registerStudent(
    Map<String, dynamic> payload, {
    CancelToken? cancelToken,
  }) async {
    final data = await _post(
      'auth/register/student',
      payload,
      cancelToken: cancelToken,
    );
    final requestId = data['verificationRequestId'];
    if (data['requiresEmailVerification'] != true ||
        requestId is! String ||
        requestId.isEmpty) {
      throw Exception('No se recibió la solicitud de verificación de correo.');
    }
    return (
      requestId: requestId,
      personalDeferred: data['personalInformationStatus'] == 'DEFERRED',
    );
  }

  Future<EmailVerificationResult> confirmEmail(
    String requestId,
    String code,
  ) async {
    final data = await _post('auth/email-verification/confirm', {
      'requestId': requestId,
      'code': code,
    });
    return EmailVerificationResult(
      verified: data['emailVerified'] == true || data['verified'] == true,
      approvalStatus: data['approvalStatus'] as String? ?? 'PENDING',
      canApply: data['canApply'] == true,
    );
  }

  Future<EmailVerificationResult> confirmEmailForReview(
    String requestId,
    String code,
  ) async {
    final data = await _post('auth/email-verification/confirm', {
      'requestId': requestId,
      'code': code,
      'reviewRegistration': true,
    });
    final token = data['reviewToken'];
    if (data['emailVerified'] != true || token is! String || token.isEmpty) {
      throw Exception(
        'No se recibió la revisión privada del registro. Inicia sesión para continuar.',
      );
    }
    return EmailVerificationResult(
      verified: true,
      approvalStatus: data['approvalStatus'] as String? ?? 'PENDING',
      canApply: data['canApply'] == true,
      reviewToken: token,
    );
  }

  Future<Map<String, dynamic>> verifiedProfile(String token) async =>
      _reviewRequest(token);
  Future<Map<String, dynamic>> completeReview(
    String token,
    Map<String, dynamic> profile,
  ) async {
    return _reviewRequest(token, body: profile);
  }

  Future<Map<String, dynamic>> _reviewRequest(
    String token, {
    Map<String, dynamic>? body,
  }) async {
    try {
      final options = Options(headers: {'Authorization': 'Bearer $token'});
      final response = body == null
          ? await dio.get('auth/registration-review', options: options)
          : await dio.put(
              'auth/registration-review',
              data: body,
              options: options,
            );
      final envelope = response.data;
      if (envelope is! Map ||
          envelope['success'] != true ||
          envelope['data'] is! Map) {
        throw Exception('No se pudo completar la revisión.');
      }
      return Map<String, dynamic>.from(envelope['data'] as Map);
    } on DioException catch (error) {
      final data = error.response?.data;
      throw Exception(
        data is Map && data['message'] is String
            ? data['message']
            : 'No se pudo conectar. Conservamos tus datos para reintentar.',
      );
    }
  }

  Future<String> resendEmail(String requestId) async {
    final data = await _post('auth/email-verification/request', {
      'requestId': requestId,
    });
    final next = data['requestId'] as String?;
    if (next == null || next.isEmpty) {
      throw Exception('No se pudo solicitar otro código.');
    }
    return next;
  }
}

final registrationServiceProvider = Provider<RegistrationService>(
  (ref) => RegistrationService(
    ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 20),
      ),
    ),
  ),
);
