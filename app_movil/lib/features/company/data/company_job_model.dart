library;

import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';

class CompanyJobApplicationStats {
  const CompanyJobApplicationStats({
    required this.total,
    required this.pending,
    required this.reviewing,
    required this.accepted,
    required this.rejected,
    this.withdrawn = 0,
  });

  final int total;
  final int pending;
  final int reviewing;
  final int accepted;
  final int rejected;
  final int withdrawn;

  factory CompanyJobApplicationStats.fromJson(Map<String, dynamic> json) {
    int readInt(dynamic value) {
      if (value is int) return value;
      if (value is num) return value.toInt();
      return 0;
    }

    return CompanyJobApplicationStats(
      total: readInt(json['total']),
      pending: readInt(json['pending']),
      reviewing: readInt(json['reviewing']),
      accepted: readInt(json['accepted']),
      rejected: readInt(json['rejected']),
      withdrawn: readInt(json['withdrawn']),
    );
  }
}

class CompanyJobCapacity {
  const CompanyJobCapacity({
    required this.slotsAvailable,
    required this.applicationLimit,
    required this.acceptedApplications,
    required this.availableSlots,
    required this.remainingApplicationSlots,
    required this.capacityStatus,
    required this.isAcceptingApplications,
  });

  final int slotsAvailable;
  final int applicationLimit;
  final int acceptedApplications;
  final int availableSlots;
  final int remainingApplicationSlots;
  final String capacityStatus;
  final bool isAcceptingApplications;

  factory CompanyJobCapacity.fromJson(Map<String, dynamic> json) {
    return CompanyJobCapacity(
      slotsAvailable: _readInt(json['slotsAvailable'], 1),
      applicationLimit: _readInt(json['applicationLimit'], 25),
      acceptedApplications: _readInt(json['acceptedApplications'], 0),
      availableSlots: _readInt(json['availableSlots'], 1),
      remainingApplicationSlots: _readInt(
        json['remainingApplicationSlots'],
        25,
      ),
      capacityStatus: (json['capacityStatus'] as String? ?? 'ACCEPTING').trim(),
      isAcceptingApplications: json['isAcceptingApplications'] != false,
    );
  }
}

class CompanyJob {
  const CompanyJob({
    required this.id,
    required this.title,
    required this.description,
    required this.requirements,
    required this.sector,
    required this.opportunityType,
    required this.targetCareers,
    required this.location,
    required this.modality,
    required this.offersSalary,
    required this.salaryMin,
    required this.salaryMax,
    required this.salaryRange,
    required this.slotsAvailable,
    required this.applicationLimit,
    required this.status,
    this.reactivationReviewRequired = false,
    required this.createdAt,
    required this.updatedAt,
    required this.applicationStats,
    required this.capacity,
    this.schedule,
    this.contactDetails,
    this.benefitsConditions,
    this.applicationDeadline,
    this.currentVersionId,
    this.versionNumber = 1,
    this.publishedAt,
    this.archivedAt,
  });

  final String id;
  final String title;
  final String description;
  final String requirements;
  final String? sector;
  final String opportunityType;
  final List<String> targetCareers;
  final String? location;
  final String modality;
  final bool offersSalary;
  final int? salaryMin;
  final int? salaryMax;
  final String? salaryRange;
  final int slotsAvailable;
  final int applicationLimit;
  final String status;
  final bool reactivationReviewRequired;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final CompanyJobApplicationStats applicationStats;
  final CompanyJobCapacity capacity;
  final String? schedule;
  final String? contactDetails;
  final String? benefitsConditions;
  final DateTime? applicationDeadline;
  final String? currentVersionId;
  final int versionNumber;
  final DateTime? publishedAt;
  final DateTime? archivedAt;

  static DateTime? _tryParseDate(dynamic value) {
    if (value is! String || value.trim().isEmpty) {
      return null;
    }
    return DateTime.tryParse(value);
  }

  static int? _tryParseInt(dynamic value) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    return null;
  }

  static List<String> _toStringList(dynamic value) {
    if (value is List) {
      return value
          .whereType<String>()
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList();
    }
    return const [];
  }

  factory CompanyJob.fromJson(Map<String, dynamic> json) {
    final statusRaw = (json['status'] as String? ?? '').toUpperCase();

    final statsRaw = json['applicationStats'];
    final capacityRaw = json['capacity'];
    final parsedStats = statsRaw is Map<String, dynamic>
        ? CompanyJobApplicationStats.fromJson(statsRaw)
        : const CompanyJobApplicationStats(
            total: 0,
            pending: 0,
            reviewing: 0,
            accepted: 0,
            rejected: 0,
            withdrawn: 0,
          );

    final currentVersionRaw = json['currentVersion'];
    final currentVersionMap = currentVersionRaw is Map<String, dynamic>
        ? currentVersionRaw
        : null;

    return CompanyJob(
      id: (json['id'] as String? ?? '').trim(),
      title: (json['title'] as String? ?? '').trim(),
      description: (json['description'] as String? ?? '').trim(),
      requirements: (json['requirements'] as String? ?? '').trim(),
      sector: (json['sector'] as String?)?.trim(),
      opportunityType: (json['opportunityType'] as String? ?? 'VACANCY').trim(),
      targetCareers: _toStringList(json['targetCareers']),
      location: (json['location'] as String?)?.trim(),
      modality: (json['modality'] as String? ?? 'ON_SITE').trim(),
      offersSalary: json['offersSalary'] == true,
      salaryMin: _tryParseInt(json['salaryMin']),
      salaryMax: _tryParseInt(json['salaryMax']),
      salaryRange: (json['salaryRange'] as String?)?.trim(),
      slotsAvailable: _readInt(json['slotsAvailable'], 1),
      applicationLimit: _readInt(json['applicationLimit'], 25),
      status: statusRaw,
      reactivationReviewRequired: json['reactivationReviewRequired'] == true,
      createdAt: _tryParseDate(json['createdAt']),
      updatedAt: _tryParseDate(json['updatedAt']),
      applicationStats: parsedStats,
      capacity: capacityRaw is Map<String, dynamic>
          ? CompanyJobCapacity.fromJson(capacityRaw)
          : CompanyJobCapacity.fromJson({
              'slotsAvailable': _readInt(json['slotsAvailable'], 1),
              'applicationLimit': _readInt(json['applicationLimit'], 25),
              'acceptedApplications': parsedStats.accepted,
              'availableSlots':
                  _readInt(json['slotsAvailable'], 1) - parsedStats.accepted,
              'remainingApplicationSlots':
                  _readInt(json['applicationLimit'], 25) - parsedStats.total,
            }),
      schedule: (json['schedule'] as String?)?.trim(),
      contactDetails: (json['contactDetails'] as String?)?.trim(),
      benefitsConditions: (json['benefitsConditions'] as String?)?.trim(),
      applicationDeadline: _tryParseDate(json['applicationDeadline']),
      currentVersionId:
          (json['currentVersionId'] as String? ??
                  json['jobVersionId'] as String? ??
                  currentVersionMap?['id'] as String?)
              ?.trim(),
      versionNumber: _readInt(
        json['versionNumber'] ?? currentVersionMap?['versionNumber'],
        1,
      ),
      publishedAt: _tryParseDate(json['publishedAt']),
      archivedAt: _tryParseDate(json['archivedAt']),
    );
  }

  String get displayTitle => title.isNotEmpty ? title : 'Borrador sin titulo';

  String get opportunityTypeLabel =>
      opportunityType.toUpperCase() == 'INTERNSHIP'
      ? 'Pasantía'
      : 'Vacante laboral';

  bool get isDraft => status == 'DRAFT';

  // Estados editables admitidos por saveDraftVacancyForCompany.
  bool get canEditDraft => isDraft || isRejected || isPaused;
  bool get isOpen => status == 'OPEN';
  bool get isPaused => status == 'PAUSED';
  bool get isClosed => status == 'CLOSED';
  bool get isArchived => status == 'ARCHIVED';
  bool get isPendingApproval => status == 'PENDING_APPROVAL';
  bool get isRejected => status == 'REJECTED';

  CreateVacancyPayload toPreviewPayload() {
    return CreateVacancyPayload(
      title: title,
      description: description,
      requirements: requirements,
      opportunityType: opportunityType.isEmpty ? 'VACANCY' : opportunityType,
      targetCareers: targetCareers,
      sector: sector ?? '',
      location: location ?? '',
      modality: modality,
      offersSalary: offersSalary,
      salaryMin: salaryMin,
      salaryMax: salaryMax,
      salaryRange: salaryRange,
      slotsAvailable: slotsAvailable,
      applicationLimit: applicationLimit,
      schedule: schedule ?? '',
      contactDetails: contactDetails ?? '',
      benefitsConditions: benefitsConditions ?? '',
      applicationDeadline: applicationDeadline?.toIso8601String(),
      versionNumber: versionNumber,
    );
  }

  Map<String, dynamic> toDraftMap() {
    return {
      'jobId': id,
      'title': title,
      'description': description,
      'requirements': requirements,
      'selectedSector': sector,
      'sector': sector,
      'selectedOpportunity': opportunityType.isEmpty
          ? 'VACANCY'
          : opportunityType,
      'location': location,
      'selectedCareers': targetCareers,
      'opportunityType': opportunityType.isEmpty ? 'VACANCY' : opportunityType,
      'targetCareers': targetCareers,
      'modality': modality,
      'selectedModality': modality,
      'offersSalary': offersSalary,
      'salaryMin': salaryMin,
      'salaryMax': salaryMax,
      'salaryRange': salaryRange,
      'slotsAvailable': slotsAvailable,
      'applicationLimit': applicationLimit,
      'schedule': schedule,
      'contactDetails': contactDetails,
      'benefitsConditions': benefitsConditions,
      'applicationDeadline': applicationDeadline?.toIso8601String(),
      'versionNumber': versionNumber,
      'currentStep': 2,
    };
  }
}

int _readInt(dynamic value, int fallback) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? fallback;
}
