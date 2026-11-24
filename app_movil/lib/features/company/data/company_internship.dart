import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/session_provider.dart';
import '../../../core/services/auth_error_handler.dart';
import '../providers/company_applicants_provider.dart';

class InternshipEmploymentResult {
  const InternshipEmploymentResult(
    this.status,
    this.hiredOn,
    this.position,
    this.decidedAt,
  );
  final String status;
  final String? hiredOn, position, decidedAt;

  factory InternshipEmploymentResult.fromJson(Map json) =>
      InternshipEmploymentResult(
        json['status'] as String,
        json['hiredOn'] as String?,
        json['position'] as String?,
        json['decidedAt'] as String?,
      );

  String get label => status == 'HIRED' ? 'Contratado' : 'No contratado';
}

class CompanyInternship {
  const CompanyInternship(
    this.id,
    this.title,
    this.participant,
    this.commitment,
    this.enrollment,
    this.kind,
    this.outcome,
    this.history,
  );
  final String id, title, participant;
  final Map? commitment, enrollment;
  final String? kind;
  final InternshipEmploymentResult? outcome;
  final List<Map> history;

  factory CompanyInternship.fromJson(Map row) => CompanyInternship(
    row['applicationId'] as String,
    row['title'] as String,
    row['participant'] as String,
    row['commitment'] as Map?,
    row['enrollment'] as Map?,
    row['kind'] as String?,
    row['outcome'] is Map
        ? InternshipEmploymentResult.fromJson(row['outcome'] as Map)
        : null,
    (row['history'] as List? ?? const []).cast<Map>(),
  );
}

Future<Map> _read(Ref ref, String path, {Map<String, dynamic>? query}) async {
  final dio = ref.watch(companyApplicantsHttpProvider);
  final cancel = CancelToken();
  ref.onDispose(cancel.cancel);
  final token = await ref.watch(sessionProvider.future);
  if (!ref.mounted || token.isEmpty) throw StateError('Sesión no disponible');
  try {
    final response = await dio.get(
      path,
      queryParameters: query,
      cancelToken: cancel,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return companyInternshipEnvelope(response.data);
  } catch (error) {
    if (ref.mounted) await logoutOnUnauthorized(ref, error);
    rethrow;
  }
}

Map companyInternshipEnvelope(Object? value) {
  if (value is! Map || value['success'] != true || value['data'] is! Map) {
    throw const FormatException('La respuesta de pasantías no es válida.');
  }
  return value['data'] as Map;
}

final companyInternshipsProvider = FutureProvider.autoDispose
    .family<({List<CompanyInternship> rows, bool hasNext}), (String, int)>((
      ref,
      filter,
    ) async {
      final data = await _read(
        ref,
        'company/internships',
        query: {
          'page': filter.$2,
          if (filter.$1.isNotEmpty) 'status': filter.$1,
        },
      );
      return (
        rows: (data['rows'] as List)
            .cast<Map>()
            .map(CompanyInternship.fromJson)
            .toList(),
        hasNext: data['hasNext'] == true,
      );
    });

final companyInternshipProvider = FutureProvider.autoDispose
    .family<CompanyInternship, String>((ref, id) async {
      return CompanyInternship.fromJson(
        await _read(ref, 'company/internships/${Uri.encodeComponent(id)}'),
      );
    });
