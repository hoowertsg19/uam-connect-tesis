import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/session_provider.dart';
import '../../../core/services/auth_error_handler.dart';
import 'student_profile_provider.dart';

enum AcademicProfileStatus { verified, pending, empty, disabled }

const academicStatusLabels = {
  'ACTIVE': 'Estudiante activo',
  'ALUMNI': 'Egresado',
  'GRADUATED': 'Graduado',
  'INACTIVE': 'Inactivo',
};

class AcademicEnrollment {
  const AcademicEnrollment({
    required this.id,
    required this.programCode,
    required this.programName,
    required this.academicStatus,
    required this.rosterActivatedAt,
    this.verifiedGrade,
  });

  final String id;
  final String programCode;
  final String programName;
  final String academicStatus;
  final DateTime rosterActivatedAt;
  final String? verifiedGrade;

  factory AcademicEnrollment.fromJson(Object? value) {
    if (value is Map<String, dynamic> &&
        value['id'] is String &&
        (value['id'] as String).isNotEmpty &&
        value['programCode'] is String &&
        value['programName'] is String &&
        academicStatusLabels.containsKey(value['academicStatus']) &&
        value['verification'] is Map<String, dynamic>) {
      final verification = value['verification'] as Map<String, dynamic>;
      final activated = DateTime.tryParse(
        '${verification['rosterActivatedAt']}',
      );
      if (verification['rosterVersionId'] is String && activated != null) {
        return AcademicEnrollment(
          id: value['id'] as String,
          programCode: value['programCode'] as String,
          programName: value['programName'] as String,
          academicStatus: value['academicStatus'] as String,
          rosterActivatedAt: activated,
          verifiedGrade: academicGradeLabel(value['verifiedGrade']),
        );
      }
    }
    throw const FormatException('Matrícula académica inválida.');
  }
}

String? academicGradeLabel(Object? grade) {
  if (grade is! Map ||
      grade['value'] is! String ||
      grade['scaleCode'] is! String ||
      grade['academicPeriod'] is! String) {
    return null;
  }
  return '${grade['value']} · ${grade['scaleCode']} · ${grade['academicPeriod']}';
}

class AcademicProfile {
  const AcademicProfile(
    this.status,
    this.enrollments, {
    this.gradesEnabled = false,
  });

  final AcademicProfileStatus status;
  final List<AcademicEnrollment> enrollments;
  final bool gradesEnabled;

  factory AcademicProfile.fromResponse(Object? response) {
    if (response is Map<String, dynamic> && response['success'] == true) {
      final data = response['data'];
      if (data is Map<String, dynamic> && data['enrollments'] is List) {
        final status = switch (data['status']) {
          'VERIFIED' => AcademicProfileStatus.verified,
          'PENDING_RECONCILIATION' => AcademicProfileStatus.pending,
          'EMPTY' => AcademicProfileStatus.empty,
          _ => null,
        };
        final rows = (data['enrollments'] as List)
            .map(AcademicEnrollment.fromJson)
            .toList(growable: false);
        if (status != null &&
            (status == AcademicProfileStatus.verified) == rows.isNotEmpty &&
            rows.map((row) => row.id).toSet().length == rows.length) {
          return AcademicProfile(
            status,
            rows,
            gradesEnabled: data['academicGradesEnabled'] == true,
          );
        }
      }
    }
    throw const FormatException('Respuesta académica inválida.');
  }
}

final academicEnrollmentsProvider = FutureProvider.autoDispose<AcademicProfile>(
  (ref) async {
    final dio = ref.watch(studentProfileDioProvider);
    final cancellation = CancelToken();
    ref.onDispose(cancellation.cancel);
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty || !ref.mounted) {
      throw StateError('Sesión no disponible.');
    }
    try {
      final response = await dio.get(
        'profile/student/academic-enrollments',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
        cancelToken: cancellation,
      );
      return AcademicProfile.fromResponse(response.data);
    } catch (error) {
      if (error is DioException && error.response?.statusCode == 404) {
        final body = error.response?.data;
        if (body is Map && body['code'] == 'ACADEMIC_ENROLLMENTS_DISABLED') {
          return const AcademicProfile(AcademicProfileStatus.disabled, []);
        }
      }
      if (ref.mounted) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  },
  retry: (_, _) => null,
);

final academicSelectionProvider = NotifierProvider<AcademicSelection, String?>(
  AcademicSelection.new,
);

class AcademicSelection extends Notifier<String?> {
  @override
  String? build() {
    ref.watch(sessionProvider);
    return null;
  }

  void select(String? enrollmentId) => state = enrollmentId;
}
