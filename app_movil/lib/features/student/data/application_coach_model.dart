library;

class ApplicationCoachRow {
  const ApplicationCoachRow({
    required this.requirement,
    required this.status,
    required this.evidence,
    required this.preparationAction,
  });

  final String requirement;
  final String status;
  final String evidence;
  final String preparationAction;

  bool get isAvailable => status.toUpperCase() == 'DISPONIBLE';
  bool get hasGap => !isAvailable;

  String get statusLabel =>
      isAvailable ? 'Evidencia disponible' : 'Por completar';

  factory ApplicationCoachRow.fromJson(Map<String, dynamic> json) {
    final rawStatus = (json['status'] as String?)?.trim();
    final hasGapFlag = json['hasGap'] == true;
    final resolvedStatus = rawStatus != null && rawStatus.isNotEmpty
        ? rawStatus.toUpperCase()
        : (hasGapFlag ? 'AUSENCIA_O_DUDA' : 'DISPONIBLE');

    return ApplicationCoachRow(
      requirement: (json['requirement'] as String? ?? '').trim(),
      status: resolvedStatus,
      evidence: (json['evidence'] as String? ?? '').trim(),
      preparationAction:
          (json['preparationAction'] as String? ??
                  json['actionSuggestion'] as String? ??
                  '')
              .trim(),
    );
  }
}

class ApplicationCoach {
  const ApplicationCoach({
    required this.jobId,
    this.jobVersionId,
    required this.generatedAt,
    required this.source,
    required this.summary,
    required this.rows,
    required this.disclaimer,
  });

  final String jobId;
  final String? jobVersionId;
  final DateTime? generatedAt;
  final String source;
  final String summary;
  final List<ApplicationCoachRow> rows;
  final String disclaimer;

  bool get isAi => source == 'ai';

  int get availableCount => rows.where((r) => r.isAvailable).length;
  int get gapCount => rows.where((r) => r.hasGap).length;

  factory ApplicationCoach.fromJson(Map<String, dynamic> json) {
    final rowsRaw = json['rows'] ?? json['matrix'];
    final parsedRows = rowsRaw is List
        ? rowsRaw
              .whereType<Map<String, dynamic>>()
              .map(ApplicationCoachRow.fromJson)
              .where((r) => r.requirement.isNotEmpty)
              .toList()
        : const <ApplicationCoachRow>[];

    return ApplicationCoach(
      jobId: (json['jobId'] as String? ?? '').trim(),
      jobVersionId: (json['jobVersionId'] as String?)?.trim(),
      generatedAt: DateTime.tryParse(json['generatedAt']?.toString() ?? ''),
      source: (json['source'] as String? ?? 'rules').trim().toLowerCase(),
      summary: (json['summary'] as String? ?? '').trim(),
      rows: parsedRows,
      disclaimer:
          (json['disclaimer'] as String? ??
                  'Esta matriz es orientativa y solo visible para ti (RN-15).')
              .trim(),
    );
  }
}
