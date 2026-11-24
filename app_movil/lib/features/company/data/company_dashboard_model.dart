/// lib/features/company/data/company_dashboard_model.dart
/// Modelos de datos para el Dashboard de Empresa.
library;

import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';

class RecentCandidate {
  final String applicationId;
  final String fullName;
  final String major;
  final String jobTitle;
  final String jobId;
  final String status;
  final String? profilePicture;
  final DateTime appliedAt;

  const RecentCandidate({
    required this.applicationId,
    required this.fullName,
    required this.major,
    required this.jobTitle,
    required this.jobId,
    required this.status,
    this.profilePicture,
    required this.appliedAt,
  });

  factory RecentCandidate.fromJson(Map<String, dynamic> json) {
    return RecentCandidate(
      applicationId: json['applicationId'] as String,
      fullName: json['fullName'] as String,
      major: json['major'] as String,
      jobTitle: json['jobTitle'] as String,
      jobId: json['jobId'] as String,
      status: json['status'] as String,
      profilePicture: nullableNetworkImageUrl(
        (json['profilePictureUrl'] ?? json['profilePicture']) as String?,
      ),
      appliedAt: DateTime.parse(json['appliedAt'] as String),
    );
  }
}

class CompanyDashboardData {
  final bool employmentEnabled;
  final int candidatePage, candidateTotal, candidatePages;
  final String companyName;
  final int activeJobs;
  final int newCandidates;
  final int reviewing;
  final int draftJobs; // Borradores de vacantes (aún no publicadas)
  final List<RecentCandidate> recentCandidates;

  const CompanyDashboardData({
    this.employmentEnabled = false,
    required this.companyName,
    required this.activeJobs,
    required this.newCandidates,
    required this.reviewing,
    this.draftJobs = 0,
    this.candidatePage = 1,
    this.candidateTotal = 0,
    this.candidatePages = 1,
    required this.recentCandidates,
  });

  factory CompanyDashboardData.fromJson(Map<String, dynamic> json) {
    final pagination = json['candidatesPagination'] is Map
        ? json['candidatesPagination'] as Map
        : const {};
    final stats = json['stats'] is Map ? json['stats'] as Map : json;
    final candidatesJson = json['recentCandidates'] as List<dynamic>? ?? [];
    return CompanyDashboardData(
      employmentEnabled: json['employmentEnabled'] == true,
      companyName: json['companyName'] as String,
      candidatePage: (pagination['page'] as num?)?.toInt() ?? 1,
      candidateTotal:
          (pagination['total'] as num?)?.toInt() ?? candidatesJson.length,
      candidatePages: (pagination['totalPages'] as num?)?.toInt() ?? 1,
      activeJobs: (stats['activeJobs'] as num?)?.toInt() ?? 0,
      draftJobs: (stats['draftJobs'] as num?)?.toInt() ?? 0,
      newCandidates: (stats['newCandidates'] as num?)?.toInt() ?? 0,
      reviewing: (stats['reviewing'] as num?)?.toInt() ?? 0,
      recentCandidates: candidatesJson
          .map((c) => RecentCandidate.fromJson(c as Map<String, dynamic>))
          .toList(),
    );
  }
}
