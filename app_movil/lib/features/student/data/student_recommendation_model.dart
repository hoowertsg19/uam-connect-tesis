library;

import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'internship_model.dart';

class StudentRecommendations {
  StudentRecommendations({
    required this.jobs,
    required this.activeApplications,
    required this.recommendedCount,
    required this.savedCount,
    required this.activeApplicationsCount,
    required this.profileFirstName,
    required this.profileLastName,
    required this.profileMajor,
    required this.profileCvUrl,
    required this.profilePictureUrl,
    required this.profileSkills,
    required this.profilePreferredTracks,
    required this.profilePreferredModalities,
    required this.profilePreferredCity,
    required this.profileAvailability,
  });

  final List<StudentRecommendedJob> jobs;
  final List<StudentApplication> activeApplications;
  final int recommendedCount;
  final int savedCount;
  final int activeApplicationsCount;
  final String profileFirstName;
  final String profileLastName;
  final String profileMajor;
  final String profileCvUrl;
  final String profilePictureUrl;
  final List<String> profileSkills;
  final List<String> profilePreferredTracks;
  final List<String> profilePreferredModalities;
  final String profilePreferredCity;
  final String profileAvailability;

  factory StudentRecommendations.fromJson(Map<String, dynamic> json) {
    final jobsRaw = json['jobs'];
    final activeApplicationsRaw = json['activeApplications'];
    final countsRaw = json['counts'];
    final profileRaw = json['profile'];

    final counts = countsRaw is Map<String, dynamic>
        ? countsRaw
        : <String, dynamic>{};
    final profile = profileRaw is Map<String, dynamic>
        ? profileRaw
        : <String, dynamic>{};

    return StudentRecommendations(
      jobs: jobsRaw is List
          ? jobsRaw
                .whereType<Map<String, dynamic>>()
                .map(StudentRecommendedJob.fromJson)
                .toList()
          : const <StudentRecommendedJob>[],
      activeApplications: activeApplicationsRaw is List
          ? activeApplicationsRaw
                .whereType<Map<String, dynamic>>()
                .map(StudentApplication.fromJson)
                .toList()
          : const <StudentApplication>[],
      recommendedCount: _readInt(counts['recommended']),
      savedCount: _readInt(counts['saved']),
      activeApplicationsCount: _readInt(counts['activeApplications']),
      profileFirstName: (profile['firstName'] as String? ?? '').trim(),
      profileLastName: (profile['lastName'] as String? ?? '').trim(),
      profileMajor: (profile['major'] as String? ?? '').trim(),
      profileCvUrl: (profile['cvUrl'] as String? ?? '').trim(),
      profilePictureUrl: normalizeNetworkImageUrl(
        profile['profilePictureUrl'] as String?,
      ),
      profileSkills: _readStringList(profile['skills']),
      profilePreferredTracks: _readStringList(profile['preferredTracks']),
      profilePreferredModalities: _readStringList(
        profile['preferredModalities'],
      ),
      profilePreferredCity: (profile['preferredCity'] as String? ?? '').trim(),
      profileAvailability: (profile['availability'] as String? ?? '').trim(),
    );
  }

  StudentRecommendations copyWith({
    List<StudentRecommendedJob>? jobs,
    List<StudentApplication>? activeApplications,
    int? recommendedCount,
    int? savedCount,
    int? activeApplicationsCount,
    String? profileFirstName,
    String? profileLastName,
    String? profileMajor,
    String? profileCvUrl,
    String? profilePictureUrl,
    List<String>? profileSkills,
    List<String>? profilePreferredTracks,
    List<String>? profilePreferredModalities,
    String? profilePreferredCity,
    String? profileAvailability,
  }) {
    return StudentRecommendations(
      jobs: jobs ?? this.jobs,
      activeApplications: activeApplications ?? this.activeApplications,
      recommendedCount: recommendedCount ?? this.recommendedCount,
      savedCount: savedCount ?? this.savedCount,
      activeApplicationsCount:
          activeApplicationsCount ?? this.activeApplicationsCount,
      profileFirstName: profileFirstName ?? this.profileFirstName,
      profileLastName: profileLastName ?? this.profileLastName,
      profileMajor: profileMajor ?? this.profileMajor,
      profileCvUrl: profileCvUrl ?? this.profileCvUrl,
      profilePictureUrl: profilePictureUrl ?? this.profilePictureUrl,
      profileSkills: profileSkills ?? this.profileSkills,
      profilePreferredTracks:
          profilePreferredTracks ?? this.profilePreferredTracks,
      profilePreferredModalities:
          profilePreferredModalities ?? this.profilePreferredModalities,
      profilePreferredCity: profilePreferredCity ?? this.profilePreferredCity,
      profileAvailability: profileAvailability ?? this.profileAvailability,
    );
  }
}

class StudentRecommendedJob {
  StudentRecommendedJob({
    required this.id,
    required this.title,
    required this.description,
    required this.requirements,
    required this.companyName,
    this.companyId = '',
    required this.companySector,
    required this.companyInitials,
    required this.companyLogoUrl,
    required this.location,
    required this.modality,
    required this.rawModality,
    required this.opportunityType,
    required this.rawOpportunityType,
    required this.sector,
    required this.offersSalary,
    required this.salaryRange,
    required this.salaryMin,
    required this.salaryMax,
    required this.salaryLabel,
    required this.targetCareers,
    required this.matchPercentage,
    required this.matchReasons,
    required this.matchedSkills,
    required this.missingSkills,
    required this.saved,
    required this.hasApplied,
    required this.slotsAvailable,
    required this.applicationLimit,
    required this.acceptedApplications,
    required this.availableSlots,
    required this.remainingApplicationSlots,
    required this.capacityStatus,
    required this.isAcceptingApplications,
    this.jobVersionId,
    this.versionNumber = 1,
    this.schedule,
    this.contactDetails,
    this.benefitsConditions,
    this.applicationDeadline,
    this.internship,
  });

  final String id;
  final String title;
  final String description;
  final String requirements;
  final String companyName;
  final String companyId;
  final String companySector;
  final String companyInitials;
  final String companyLogoUrl;
  final String location;
  final String modality;
  final String rawModality;
  final String opportunityType;
  final String rawOpportunityType;
  final String sector;
  final bool offersSalary;
  final String salaryRange;
  final int salaryMin;
  final int salaryMax;
  final String salaryLabel;
  final List<String> targetCareers;
  final int matchPercentage;
  final List<String> matchReasons;
  final List<String> matchedSkills;
  final List<String> missingSkills;
  final bool saved;
  final bool hasApplied;
  final int slotsAvailable;
  final int applicationLimit;
  final int acceptedApplications;
  final int availableSlots;
  final int remainingApplicationSlots;
  final String capacityStatus;
  final bool isAcceptingApplications;
  final String? jobVersionId;
  final int versionNumber;
  final String? schedule;
  final String? contactDetails;
  final String? benefitsConditions;
  final DateTime? applicationDeadline;
  final InternshipApplyOptions? internship;

  static String? publishedValue(String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty ||
        RegExp(
          r'^no (especificad[oa]|definid[oa])$',
          caseSensitive: false,
        ).hasMatch(text)) {
      return null;
    }
    return text;
  }

  String get scheduleDisplay =>
      publishedValue(schedule) ?? 'Horario no informado';
  String get contactDisplay =>
      publishedValue(contactDetails) ?? 'Contacto no informado';
  String get benefitsDisplay =>
      publishedValue(benefitsConditions) ?? 'Beneficios no informados';
  String get compensationDisplay {
    if (!offersSalary) return 'No ofrece remuneración';
    final range = publishedValue(salaryRange);
    if (range != null) return range;
    if (salaryMin > 0 || salaryMax > 0) {
      return '${salaryMin > 0 ? salaryMin : "?"} – ${salaryMax > 0 ? salaryMax : "?"} (moneda no especificada)';
    }
    return 'Ofrece remuneración; monto no informado';
  }

  String get opportunityTypeLabel =>
      rawOpportunityType.toUpperCase() == 'INTERNSHIP' ||
          opportunityType.toUpperCase() == 'INTERNSHIP' ||
          opportunityType.toLowerCase().contains('pasant')
      ? 'Pasantía'
      : 'Vacante laboral';

  factory StudentRecommendedJob.fromJson(Map<String, dynamic> json) {
    final companyRaw = json['companyProfile'];
    final company = companyRaw is Map<String, dynamic>
        ? companyRaw
        : <String, dynamic>{};
    final companyName = (company['companyName'] as String? ?? '').trim();
    final companyUserRaw = company['user'];
    final companyUser = companyUserRaw is Map<String, dynamic>
        ? companyUserRaw
        : <String, dynamic>{};
    final location = (json['location'] as String?)?.trim();
    final companyLocation = (company['location'] as String?)?.trim();
    final rawModality = (json['modality'] as String? ?? '').trim();
    final rawOpportunityType = (json['opportunityType'] as String? ?? 'VACANCY')
        .trim();
    final capacityRaw = json['capacity'];
    final capacity = capacityRaw is Map<String, dynamic>
        ? capacityRaw
        : const <String, dynamic>{};
    final currentVersionRaw = json['currentVersion'];
    final currentVersionMap = currentVersionRaw is Map<String, dynamic>
        ? currentVersionRaw
        : null;

    final deadlineStr = (json['applicationDeadline'] as String?)?.trim();

    return StudentRecommendedJob(
      id: (json['id'] as String? ?? '').trim(),
      title: (json['title'] as String? ?? 'Vacante disponible').trim(),
      description: (json['description'] as String? ?? '').trim(),
      requirements: (json['requirements'] as String? ?? '').trim(),
      companyId: (company['id'] as String? ?? '').trim(),
      companyName: companyName.isNotEmpty ? companyName : 'Empresa',
      companySector: (company['sector'] as String? ?? '').trim(),
      companyInitials: _initials(companyName),
      companyLogoUrl: normalizeNetworkImageUrl(
        companyUser['profilePictureUrl'] as String?,
      ),
      location:
          (location?.isNotEmpty == true ? location : companyLocation) ??
          (rawModality.toUpperCase() == 'REMOTE'
              ? 'Remoto'
              : 'Ubicación por confirmar'),
      modality: _modalityLabel(rawModality),
      rawModality: rawModality,
      opportunityType: _opportunityTypeLabel(rawOpportunityType),
      rawOpportunityType: rawOpportunityType,
      sector: (json['sector'] as String?)?.trim() ?? '',
      offersSalary: json['offersSalary'] == true,
      salaryRange: (json['salaryRange'] as String? ?? '').trim(),
      salaryMin: _readInt(json['salaryMin']),
      salaryMax: _readInt(json['salaryMax']),
      salaryLabel: _salaryLabel(json),
      targetCareers: _readStringList(json['targetCareers']),
      matchPercentage: _readInt(json['matchPercentage']),
      matchReasons: _readStringList(json['matchReasons']),
      matchedSkills: _readStringList(json['matchedSkills']),
      missingSkills: _readStringList(
        json['missingSkills'],
        maxLength: 42,
        excludedValues: const <String>{
          'perfil del puesto',
          'responsabilidades',
          'requisitos',
        },
      ),
      saved: json['saved'] == true,
      hasApplied: json['hasApplied'] == true,
      internship: InternshipApplyOptions.fromJson(json['internship']),
      slotsAvailable: _readInt(
        capacity['slotsAvailable'] ?? json['slotsAvailable'],
        fallback: 1,
      ),
      applicationLimit: _readInt(
        capacity['applicationLimit'] ?? json['applicationLimit'],
        fallback: 25,
      ),
      acceptedApplications: _readInt(
        capacity['acceptedApplications'],
        fallback: 0,
      ),
      availableSlots: _readInt(capacity['availableSlots'], fallback: 1),
      remainingApplicationSlots: _readInt(
        capacity['remainingApplicationSlots'],
        fallback: 25,
      ),
      capacityStatus: (capacity['capacityStatus'] as String? ?? 'ACCEPTING')
          .trim(),
      isAcceptingApplications: capacity['isAcceptingApplications'] != false,
      jobVersionId:
          (json['jobVersionId'] as String? ??
                  json['currentVersionId'] as String? ??
                  currentVersionMap?['id'] as String?)
              ?.trim(),
      versionNumber: _readInt(
        json['versionNumber'] ?? currentVersionMap?['versionNumber'],
        fallback: 1,
      ),
      schedule: (json['schedule'] as String?)?.trim(),
      contactDetails: (json['contactDetails'] as String?)?.trim(),
      benefitsConditions: (json['benefitsConditions'] as String?)?.trim(),
      applicationDeadline: deadlineStr != null && deadlineStr.isNotEmpty
          ? DateTime.tryParse(deadlineStr)
          : null,
    );
  }

  StudentRecommendedJob copyWith({bool? saved, bool? hasApplied}) {
    return StudentRecommendedJob(
      id: id,
      title: title,
      description: description,
      requirements: requirements,
      companyName: companyName,
      companyId: companyId,
      companySector: companySector,
      companyInitials: companyInitials,
      companyLogoUrl: companyLogoUrl,
      location: location,
      modality: modality,
      rawModality: rawModality,
      opportunityType: opportunityType,
      rawOpportunityType: rawOpportunityType,
      sector: sector,
      offersSalary: offersSalary,
      salaryRange: salaryRange,
      salaryMin: salaryMin,
      salaryMax: salaryMax,
      salaryLabel: salaryLabel,
      targetCareers: targetCareers,
      matchPercentage: matchPercentage,
      matchReasons: matchReasons,
      matchedSkills: matchedSkills,
      missingSkills: missingSkills,
      saved: saved ?? this.saved,
      hasApplied: hasApplied ?? this.hasApplied,
      internship: internship,
      slotsAvailable: slotsAvailable,
      applicationLimit: applicationLimit,
      acceptedApplications: acceptedApplications,
      availableSlots: availableSlots,
      remainingApplicationSlots: remainingApplicationSlots,
      capacityStatus: capacityStatus,
      isAcceptingApplications: isAcceptingApplications,
      jobVersionId: jobVersionId,
      versionNumber: versionNumber,
      schedule: schedule,
      contactDetails: contactDetails,
      benefitsConditions: benefitsConditions,
      applicationDeadline: applicationDeadline,
    );
  }

  bool get isAlmostFull =>
      isAcceptingApplications &&
      (availableSlots <= 1 || remainingApplicationSlots <= 3);
}

int _readInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? fallback;
}

List<String> _readStringList(
  dynamic value, {
  int? maxLength,
  Set<String> excludedValues = const <String>{},
}) {
  if (value is! List) return const <String>[];
  return value
      .whereType<String>()
      .map(_cleanMatchLabel)
      .where((item) => item.isNotEmpty)
      .where((item) => maxLength == null || item.length <= maxLength)
      .where((item) => !excludedValues.contains(item.toLowerCase()))
      .toList();
}

String _cleanMatchLabel(String value) {
  return value
      .replaceAll('*', '')
      .replaceFirst(RegExp(r'^#+\s*'), '')
      .replaceFirst(RegExp(r'^[-•\d.\s]+'), '')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

String _initials(String value) {
  final words = value
      .trim()
      .split(RegExp(r'\s+'))
      .where((word) => word.isNotEmpty)
      .toList();
  if (words.isEmpty) return 'U';
  if (words.length == 1) return words.first.substring(0, 1).toUpperCase();
  return '${words.first[0]}${words[1][0]}'.toUpperCase();
}

String _modalityLabel(String value) {
  switch (value.toUpperCase()) {
    case 'REMOTE':
      return 'Remoto';
    case 'HYBRID':
      return 'Híbrido';
    case 'ON_SITE':
      return 'Presencial';
    default:
      return value.isNotEmpty ? value : 'Modalidad por confirmar';
  }
}

String _opportunityTypeLabel(String value) {
  switch (value.toUpperCase()) {
    case 'INTERNSHIP':
      return 'Pasantía';
    case 'VACANCY':
      return 'Vacante laboral';
    default:
      return value.isNotEmpty ? value : 'Vacante laboral';
  }
}

String _salaryLabel(Map<String, dynamic> json) {
  final salaryRange = (json['salaryRange'] as String?)?.trim();
  if (salaryRange != null && salaryRange.isNotEmpty) return salaryRange;

  final min = _readInt(json['salaryMin']);
  final max = _readInt(json['salaryMax']);
  if (min > 0 && max > 0) return 'C\$$min - C\$$max';
  if (min > 0) return 'Desde C\$$min';
  if (json['offersSalary'] == true) return 'Salario a convenir';
  return '';
}
