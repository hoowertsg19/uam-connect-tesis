library;

import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_filename.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';

class StudentProfileData {
  const StudentProfileData({
    required this.id,
    required this.userId,
    required this.firstName,
    required this.lastName,
    required this.gender,
    required this.major,
    required this.graduationYear,
    required this.skills,
    required this.languages,
    required this.experienceProjects,
    required this.preferredTracks,
    required this.preferredModalities,
    required this.email,
    this.cif = '',
    this.role = '',
    this.approvalStatus = '',
    this.experience,
    this.cvUrl,
    this.currentCvDocumentId,
    this.cvDocument,
    this.preferredCity,
    this.availability,
    this.profilePictureUrl,
    this.memberSince,
    this.profileCompletedAt,
    this.profileCompletionAnimationShownAt,
    this.academicEnrollmentsEnabled = false,
    this.personalInformationEnabled = false,
  });

  final String id;
  final String userId;
  final String firstName;
  final String lastName;
  final String gender;
  final String major;
  final int graduationYear;
  final String? experience;
  final String? cvUrl;
  final String? currentCvDocumentId;
  final CvMetadata? cvDocument;
  final List<String> skills;
  final List<StudentLanguageSelection> languages;
  final List<StudentExperienceProject> experienceProjects;
  final List<String> preferredTracks;
  final List<String> preferredModalities;
  final String? preferredCity;
  final String? availability;
  final String email;
  final String cif;
  final String role;
  final String approvalStatus;
  final String? profilePictureUrl;
  final String? memberSince;
  final DateTime? profileCompletedAt;
  final DateTime? profileCompletionAnimationShownAt;
  final bool academicEnrollmentsEnabled;
  final bool personalInformationEnabled;

  bool get hasSkills => skills.isNotEmpty;
  bool get hasCv => cvUrl?.isNotEmpty == true;
  bool get hasPhoto => profilePictureUrl?.isNotEmpty == true;
  String get cvFilename => cvDocument?.name ?? cvFilenameFromUrl(cvUrl);

  factory StudentProfileData.fromJson(Map<String, dynamic> json) {
    return StudentProfileData(
      cvDocument: CvMetadata.fromJson(json['cvDocument']),
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      firstName: json['firstName'] as String? ?? '',
      lastName: json['lastName'] as String? ?? '',
      gender: json['gender'] as String? ?? '',
      major: json['major'] as String? ?? '',
      graduationYear: _readInt(json['graduationYear']),
      experience: json['experience'] as String?,
      cvUrl: json['cvUrl'] as String?,
      currentCvDocumentId: json['currentCvDocumentId'] as String?,
      skills: _readStringList(json['skills']),
      languages: readStudentLanguageSelections(json['languages']),
      experienceProjects: readStudentExperienceProjects(
        json['experienceProjects'],
      ),
      preferredTracks: _readStringList(json['preferredTracks']),
      preferredModalities: _readStringList(json['preferredModalities']),
      preferredCity: json['preferredCity'] as String?,
      availability: json['availability'] as String?,
      email: json['email'] as String? ?? '',
      cif: json['cif'] as String? ?? '',
      role: json['role'] as String? ?? '',
      approvalStatus: json['approvalStatus'] as String? ?? '',
      profilePictureUrl: nullableNetworkImageUrl(
        json['profilePictureUrl'] as String?,
      ),
      memberSince: json['memberSince']?.toString(),
      profileCompletedAt: _readDateTime(json['profileCompletedAt']),
      profileCompletionAnimationShownAt: _readDateTime(
        json['profileCompletionAnimationShownAt'],
      ),
      academicEnrollmentsEnabled: json['academicEnrollmentsEnabled'] == true,
      personalInformationEnabled: json['personalInformationEnabled'] == true,
    );
  }

  StudentProfileData copyWith({
    String? Function()? cvUrl,
    String? preferredCity,
    String? availability,
    String? Function()? profilePictureUrl,
    List<String>? skills,
    List<StudentLanguageSelection>? languages,
    List<StudentExperienceProject>? experienceProjects,
    List<String>? preferredTracks,
    List<String>? preferredModalities,
    DateTime? profileCompletedAt,
    DateTime? profileCompletionAnimationShownAt,
  }) {
    return StudentProfileData(
      id: id,
      userId: userId,
      firstName: firstName,
      lastName: lastName,
      gender: gender,
      major: major,
      graduationYear: graduationYear,
      experience: experience,
      cvUrl: cvUrl != null ? cvUrl() : this.cvUrl,
      currentCvDocumentId: currentCvDocumentId,
      skills: skills ?? this.skills,
      languages: languages ?? this.languages,
      experienceProjects: experienceProjects ?? this.experienceProjects,
      preferredTracks: preferredTracks ?? this.preferredTracks,
      preferredModalities: preferredModalities ?? this.preferredModalities,
      preferredCity: preferredCity ?? this.preferredCity,
      availability: availability ?? this.availability,
      email: email,
      cif: cif,
      role: role,
      approvalStatus: approvalStatus,
      profilePictureUrl: profilePictureUrl != null
          ? profilePictureUrl()
          : this.profilePictureUrl,
      memberSince: memberSince,
      profileCompletedAt: profileCompletedAt ?? this.profileCompletedAt,
      profileCompletionAnimationShownAt:
          profileCompletionAnimationShownAt ??
          this.profileCompletionAnimationShownAt,
      academicEnrollmentsEnabled: academicEnrollmentsEnabled,
      personalInformationEnabled: personalInformationEnabled,
    );
  }
}

int _readInt(dynamic value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? 0;
}

List<String> _readStringList(dynamic value) {
  if (value is! List) return const <String>[];
  return value
      .whereType<String>()
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toList();
}

DateTime? _readDateTime(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  return DateTime.tryParse(value.toString());
}
