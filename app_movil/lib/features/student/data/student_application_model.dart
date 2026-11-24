library;

import 'package:bolsa_trabajo_uam/core/utils/cv_filename.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';

class StudentApplication {
  const StudentApplication({
    required this.id,
    this.jobVersion = const {},
    this.cvDocumentId,
    this.cvDocument,
    required this.jobId,
    required this.status,
    required this.cvUrl,
    required this.createdAt,
    required this.updatedAt,
    required this.jobTitle,
    required this.companyName,
    this.companyId = '',
    required this.companyLogoUrl,
    required this.jobLocation,
    required this.jobSector,
    required this.jobStatus,
    this.internshipEnabled = false,
  });

  final Map<String, dynamic> jobVersion;
  final String? cvDocumentId;
  final CvMetadata? cvDocument;
  final String id;
  final String jobId;
  final String status;
  final String cvUrl;
  final DateTime createdAt;
  final DateTime updatedAt;
  final String jobTitle;
  final String companyName;
  final String companyId;
  final String companyLogoUrl;
  final String jobLocation;
  final String jobSector;
  final String jobStatus;
  final bool internshipEnabled;

  factory StudentApplication.fromJson(Map<String, dynamic> json) {
    final job = json['job'] as Map<String, dynamic>?;
    final company = job?['companyProfile'] as Map<String, dynamic>?;

    return StudentApplication(
      jobVersion: Map<String, dynamic>.from(json['jobVersion'] as Map? ?? {}),
      cvDocumentId:
          json['currentCvDocumentId'] as String? ??
          json['cvDocumentId'] as String?,
      cvDocument: CvMetadata.fromJson(json['cvDocument']),
      id: (json['id'] as String?) ?? '',
      jobId: (json['jobId'] as String?) ?? '',
      status: (json['status'] as String?) ?? '',
      cvUrl:
          (json['cvUrl'] as String?) ?? (json['appliedCvUrl'] as String?) ?? '',
      createdAt: _parseDate(json['createdAt'] ?? json['appliedAt']),
      updatedAt: _parseDate(json['updatedAt']),
      jobTitle: (job?['title'] as String?) ?? 'Vacante sin titulo',
      companyName: (company?['companyName'] as String?) ?? 'Empresa',
      companyId: (company?['id'] as String?) ?? '',
      companyLogoUrl: normalizeNetworkImageUrl(
        (company?['logoUrl'] as String?) ??
            (company?['profilePictureUrl'] as String?) ??
            (company?['profilePicture'] as String?) ??
            ((company?['user'] as Map<String, dynamic>?)?['profilePictureUrl']
                as String?),
      ),
      jobLocation: (job?['location'] as String?) ?? '',
      jobSector: (job?['sector'] as String?) ?? '',
      jobStatus: (job?['status'] as String?) ?? '',
      internshipEnabled: json['internshipEnabled'] == true,
    );
  }

  static DateTime _parseDate(dynamic value) {
    if (value is String && value.isNotEmpty) {
      return DateTime.tryParse(value) ?? DateTime(2000);
    }
    return DateTime(2000);
  }

  String get statusLabel => switch (status) {
    'PENDING' => 'Recibida',
    'REVIEWING' => 'En revisión',
    'ACCEPTED' => 'Seleccionada',
    'REJECTED' => 'No seleccionada',
    'WITHDRAWN' => 'Retirada',
    _ => 'Recibida',
  };

  bool get isActive => status == 'PENDING' || status == 'REVIEWING';

  bool get isClosed =>
      status == 'ACCEPTED' || status == 'REJECTED' || status == 'WITHDRAWN';

  String get cvFilename => cvDocument?.name ?? cvFilenameFromUrl(cvUrl);
}
