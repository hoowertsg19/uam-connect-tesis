library;

import 'package:bolsa_trabajo_uam/core/utils/cv_filename.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';

class CompanyApplicant {
  const CompanyApplicant({
    required this.id,
    this.jobVersion = const {},
    this.cvDocumentId,
    this.cvDocument,
    required this.jobId,
    required this.status,
    required this.appliedCvUrl,
    required this.appliedAt,
    required this.userId,
    required this.email,
    required this.profilePictureUrl,
    required this.firstName,
    required this.lastName,
    required this.major,
    required this.university,
    required this.graduationYear,
    required this.experience,
    required this.skills,
    required this.preferredModalities,
    required this.preferredCity,
    this.matchPercentage,
    this.academicGradesEnabled = false,
    this.internshipEnabled = false,
  });

  final Map<String, dynamic> jobVersion;
  final String? cvDocumentId;
  final CvMetadata? cvDocument;
  final String id;
  final String jobId;
  final String status;
  final String? appliedCvUrl;
  final DateTime? appliedAt;
  final String userId;
  final String email;
  final String? profilePictureUrl;
  final String firstName;
  final String lastName;
  final String? major;
  final String? university;
  final int? graduationYear;
  final String? experience;
  final List<String> skills;
  final List<String> preferredModalities;
  final String? preferredCity;
  final int? matchPercentage;
  final bool academicGradesEnabled;
  final bool internshipEnabled;

  factory CompanyApplicant.fromJson(Map<String, dynamic> json) {
    final userRaw = json['user'];
    final user = userRaw is Map<String, dynamic>
        ? userRaw
        : <String, dynamic>{};

    final profileRaw = user['studentProfile'];
    final profile = profileRaw is Map<String, dynamic>
        ? profileRaw
        : <String, dynamic>{};

    String readStr(dynamic v) => (v is String) ? v.trim() : '';
    String? readOptStr(dynamic v) {
      final s = (v is String) ? v.trim() : null;
      return (s != null && s.isNotEmpty) ? s : null;
    }

    List<String> readStrList(dynamic v) {
      if (v is List) {
        return v
            .whereType<String>()
            .map((s) => s.trim())
            .where((s) => s.isNotEmpty)
            .toList();
      }
      return const [];
    }

    int? readOptInt(dynamic v) {
      if (v is int) return v;
      if (v is num) return v.toInt();
      return null;
    }

    return CompanyApplicant(
      jobVersion: Map<String, dynamic>.from(json['jobVersion'] as Map? ?? {}),
      cvDocumentId:
          json['currentCvDocumentId'] as String? ??
          json['cvDocumentId'] as String?,
      cvDocument: CvMetadata.fromJson(json['cvDocument']),
      id: readStr(json['id']),
      jobId: readStr(json['jobId']),
      status: readStr(json['status']).toUpperCase(),
      appliedCvUrl: readOptStr(json['appliedCvUrl']),
      appliedAt: json['appliedAt'] is String
          ? DateTime.tryParse(json['appliedAt'] as String)
          : null,
      userId: readStr(user['id']),
      email: readStr(user['email']),
      profilePictureUrl: nullableNetworkImageUrl(
        readOptStr(user['profilePictureUrl']),
      ),
      firstName: readStr(profile['firstName']),
      lastName: readStr(profile['lastName']),
      major: readOptStr(profile['major']),
      university: readOptStr(profile['university']),
      graduationYear: readOptInt(profile['graduationYear']),
      matchPercentage: readOptInt(json['matchPercentage']),
      academicGradesEnabled: json['academicGradesEnabled'] == true,
      internshipEnabled: json['internshipEnabled'] == true,
      experience: readOptStr(profile['experience']),
      skills: readStrList(profile['skills']),
      preferredModalities: readStrList(profile['preferredModalities']),
      preferredCity: readOptStr(profile['preferredCity']),
    );
  }

  String get fullName {
    final parts = [firstName, lastName].where((s) => s.isNotEmpty).toList();
    return parts.isNotEmpty ? parts.join(' ') : email;
  }

  String get statusLabel {
    switch (status) {
      case 'PENDING':
        return 'Recibida';
      case 'REVIEWING':
        return 'En revisión';
      case 'ACCEPTED':
        return 'Seleccionada';
      case 'REJECTED':
        return 'No seleccionada';
      case 'WITHDRAWN':
        return 'Retirada';
      default:
        return 'Recibida';
    }
  }

  bool get isClosed =>
      status == 'ACCEPTED' || status == 'REJECTED' || status == 'WITHDRAWN';
  bool get isActive => status == 'PENDING' || status == 'REVIEWING';

  bool get hasCv => appliedCvUrl != null && appliedCvUrl!.isNotEmpty;

  String get cvFilename => cvDocument?.name ?? cvFilenameFromUrl(appliedCvUrl);
}
