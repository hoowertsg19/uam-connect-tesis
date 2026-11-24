library;

class CandidateRadar {
  const CandidateRadar({
    required this.jobId,
    required this.generatedAt,
    required this.source,
    required this.totalApplicants,
    required this.summary,
    required this.groups,
    required this.candidates,
    required this.disclaimer,
  });

  final String jobId;
  final DateTime? generatedAt;
  final String source;
  final int totalApplicants;
  final String summary;
  final CandidateRadarGroups groups;
  final List<CandidateRadarCandidate> candidates;
  final String disclaimer;

  bool get isAi => source == 'ai';
  bool get isEmpty => candidates.isEmpty;
  List<CandidateRadarCandidate> get topCandidates =>
      candidates.take(3).toList();

  factory CandidateRadar.fromJson(Map<String, dynamic> json) {
    final rawCandidates = json['candidates'];
    return CandidateRadar(
      jobId: (json['jobId'] as String? ?? '').trim(),
      generatedAt: DateTime.tryParse(json['generatedAt']?.toString() ?? ''),
      source: (json['source'] as String? ?? 'fallback').trim().toLowerCase(),
      totalApplicants: _readInt(json['totalApplicants']),
      summary: (json['summary'] as String? ?? '').trim(),
      groups: CandidateRadarGroups.fromJson(
        json['groups'] is Map<String, dynamic>
            ? json['groups'] as Map<String, dynamic>
            : const <String, dynamic>{},
      ),
      candidates: rawCandidates is List
          ? rawCandidates
                .whereType<Map<String, dynamic>>()
                .map(CandidateRadarCandidate.fromJson)
                .toList()
          : const <CandidateRadarCandidate>[],
      disclaimer: (json['disclaimer'] as String? ?? '').trim(),
    );
  }
}

class CandidateRadarGroups {
  const CandidateRadarGroups({
    required this.muyCompatibles,
    required this.potenciales,
    required this.bajaCompatibilidad,
  });

  final List<String> muyCompatibles;
  final List<String> potenciales;
  final List<String> bajaCompatibilidad;

  factory CandidateRadarGroups.fromJson(Map<String, dynamic> json) {
    return CandidateRadarGroups(
      muyCompatibles: _readStringList(json['muyCompatibles']),
      potenciales: _readStringList(json['potenciales']),
      bajaCompatibilidad: _readStringList(json['bajaCompatibilidad']),
    );
  }
}

class CandidateRadarCandidate {
  const CandidateRadarCandidate({
    required this.applicationId,
    required this.userId,
    required this.fullName,
    required this.matchPercentage,
    required this.group,
    required this.summary,
    required this.strengths,
    required this.gaps,
    required this.suggestedAction,
    required this.confidence,
  });

  final String applicationId;
  final String userId;
  final String fullName;
  final int matchPercentage;
  final String group;
  final String summary;
  final List<String> strengths;
  final List<String> gaps;
  final String suggestedAction;
  final String confidence;

  factory CandidateRadarCandidate.fromJson(Map<String, dynamic> json) {
    return CandidateRadarCandidate(
      applicationId: (json['applicationId'] as String? ?? '').trim(),
      userId: (json['userId'] as String? ?? '').trim(),
      fullName: (json['fullName'] as String? ?? 'Candidato').trim(),
      matchPercentage: _clamp(_readInt(json['matchPercentage'])),
      group: (json['group'] as String? ?? 'potenciales').trim(),
      summary: (json['summary'] as String? ?? '').trim(),
      strengths: _readStringList(json['strengths']),
      gaps: _readStringList(json['gaps']),
      suggestedAction: (json['suggestedAction'] as String? ?? 'Revisar perfil')
          .trim(),
      confidence: (json['confidence'] as String? ?? 'media').trim(),
    );
  }
}

int _readInt(dynamic value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? 0;
}

int _clamp(int value) => value.clamp(0, 100).toInt();

List<String> _readStringList(dynamic value) {
  if (value is! List) return const <String>[];
  return value
      .whereType<String>()
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toList();
}
