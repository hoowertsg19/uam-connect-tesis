library;

import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';

class StudentSavedJob {
  const StudentSavedJob({
    required this.id,
    required this.jobId,
    required this.savedAt,
    required this.jobStatus,
    this.listingAvailable,
    required this.job,
  });

  final String id;
  final String jobId;
  final DateTime? savedAt;
  final String? jobStatus;
  final bool? listingAvailable;
  final StudentRecommendedJob job;

  static StudentSavedJob? tryParse(dynamic value) {
    if (value is! Map) return null;

    final wrapper = Map<String, dynamic>.from(value);
    final jobRaw = wrapper['job'];
    if (jobRaw is! Map) return null;

    final jobJson = Map<String, dynamic>.from(jobRaw);
    final nestedJobId = (jobJson['id'] as String? ?? '').trim();
    if (nestedJobId.isEmpty) return null;

    final wrapperJobId = (wrapper['jobId'] as String? ?? '').trim();
    if (wrapperJobId.isNotEmpty && wrapperJobId != nestedJobId) return null;

    final effectiveJobId = wrapperJobId.isNotEmpty ? wrapperJobId : nestedJobId;
    jobJson['saved'] = true;

    try {
      return StudentSavedJob(
        id: (wrapper['id'] as String? ?? '').trim(),
        jobId: effectiveJobId,
        savedAt: _parseDate(wrapper['createdAt']),
        jobStatus: _parseStatus(jobJson['status']),
        listingAvailable: wrapper['listingAvailable'] as bool?,
        job: StudentRecommendedJob.fromJson(jobJson),
      );
    } catch (_) {
      return null;
    }
  }
}

class StudentSavedJobToggleResult {
  const StudentSavedJobToggleResult({
    required this.jobId,
    required this.saved,
    required this.savedAt,
    this.message,
  });

  final String jobId;
  final bool saved;
  final DateTime? savedAt;
  final String? message;

  static StudentSavedJobToggleResult? tryParse(
    dynamic value, {
    String? message,
  }) {
    if (value is! Map) return null;

    final json = Map<String, dynamic>.from(value);
    final jobId = (json['jobId'] as String? ?? '').trim();
    final saved = json['saved'];
    if (jobId.isEmpty || saved is! bool) return null;

    return StudentSavedJobToggleResult(
      jobId: jobId,
      saved: saved,
      savedAt: _parseDate(json['savedAt']),
      message: message?.trim().isNotEmpty == true ? message!.trim() : null,
    );
  }
}

DateTime? _parseDate(dynamic value) {
  if (value is! String || value.trim().isEmpty) return null;
  return DateTime.tryParse(value.trim());
}

String? _parseStatus(dynamic value) {
  if (value is! String) return null;
  final normalized = value.trim().toUpperCase();
  return normalized.isEmpty ? null : normalized;
}
