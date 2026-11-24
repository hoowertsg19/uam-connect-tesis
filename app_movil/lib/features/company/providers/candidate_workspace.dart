import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../data/company_applicant_model.dart';

const candidateStatusLabels = {
  'ALL': 'Todos',
  'PENDING': 'Por revisar',
  'REVIEWING': 'En revisión',
  'ACCEPTED': 'Seleccionados',
  'REJECTED': 'No seleccionados',
  'WITHDRAWN': 'Retirados',
};
const candidateSortLabels = {
  'pending': 'Pendientes primero',
  'recent': 'Más recientes',
  'oldest': 'Más antiguos',
  'name': 'Nombre',
};

class CandidateWorkspace {
  const CandidateWorkspace({
    this.status = 'ALL',
    this.sort = 'pending',
    this.favorites = const {},
    this.favoritesOnly = false,
  });
  final String status, sort;
  final Set<String> favorites;
  final bool favoritesOnly;
  factory CandidateWorkspace.fromJson(Map<String, dynamic> data) =>
      CandidateWorkspace(
        favoritesOnly: data['favoritesOnly'] == true,
        status: candidateStatusLabels.containsKey(data['status'])
            ? data['status'] as String
            : 'ALL',
        sort: candidateSortLabels.containsKey(data['sort'])
            ? data['sort'] as String
            : 'pending',
        favorites:
            (data['favorites'] is List
                    ? (data['favorites'] as List).whereType<String>().take(2000)
                    : const <String>[])
                .toSet(),
      );
  Map<String, dynamic> toJson() => {
    'status': status,
    'sort': sort,
    'favorites': favorites.toList(),
    'favoritesOnly': favoritesOnly,
  };
}

class CandidateWorkspaceRepository {
  String _key(String companyId, String jobId) =>
      'recruiter.workspace.v1.${Uri.encodeComponent(companyId)}.${Uri.encodeComponent(jobId)}';
  Future<CandidateWorkspace> read(String companyId, String jobId) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key(companyId, jobId));
    if (raw == null) return const CandidateWorkspace();
    try {
      return CandidateWorkspace.fromJson(
        Map<String, dynamic>.from(jsonDecode(raw) as Map),
      );
    } catch (_) {
      return const CandidateWorkspace();
    }
  }

  Future<void> save(
    String companyId,
    String jobId,
    CandidateWorkspace value,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    if (!await prefs.setString(
      _key(companyId, jobId),
      jsonEncode(value.toJson()),
    )) {
      throw StateError('No se pudo recordar la selección.');
    }
  }
}

final candidateWorkspaceRepositoryProvider = Provider(
  (ref) => CandidateWorkspaceRepository(),
);
String candidateSearchKey(String value) {
  var result = value.toLowerCase();
  for (final e in const {
    'á': 'a',
    'é': 'e',
    'í': 'i',
    'ó': 'o',
    'ú': 'u',
    'ü': 'u',
    'ñ': 'n',
  }.entries) {
    result = result.replaceAll(e.key, e.value);
  }
  return result;
}

List<CompanyApplicant> selectCandidates(
  List<CompanyApplicant> all, {
  required CandidateWorkspace workspace,
  String search = '',
  bool? favoritesOnly,
}) {
  final words = candidateSearchKey(
    search,
  ).split(RegExp(r'\s+')).where((s) => s.isNotEmpty).toList();
  final rows = all.where((a) {
    if (workspace.status != 'ALL' && a.status != workspace.status) return false;
    if ((favoritesOnly ?? workspace.favoritesOnly) &&
        !workspace.favorites.contains(a.id)) {
      return false;
    }
    if (words.isEmpty) return true;
    final text = candidateSearchKey(
      '${a.fullName} ${a.major ?? ''} ${a.skills.join(' ')} ${a.preferredCity ?? ''}',
    );
    return words.every(text.contains);
  }).toList();
  final fallbackDate = DateTime(0);
  final names = workspace.sort == 'name'
      ? {for (final row in rows) row: candidateSearchKey(row.fullName)}
      : null;
  rows.sort((a, b) {
    final date = (b.appliedAt ?? fallbackDate).compareTo(
      a.appliedAt ?? fallbackDate,
    );
    final compare = switch (workspace.sort) {
      'name' => names![a]!.compareTo(names[b]!),
      'oldest' => -date,
      'pending' =>
        (const {'PENDING': 0, 'REVIEWING': 1}[a.status] ?? 2).compareTo(
          const {'PENDING': 0, 'REVIEWING': 1}[b.status] ?? 2,
        ),
      _ => date,
    };
    return compare != 0
        ? compare
        : date != 0
        ? date
        : a.id.compareTo(b.id);
  });
  return rows;
}
