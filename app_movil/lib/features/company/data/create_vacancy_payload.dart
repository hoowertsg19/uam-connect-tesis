class CreateVacancyPayload {
  final String title;
  final String description;
  final String requirements;
  final String opportunityType;
  final List<String> targetCareers;
  final String sector;
  final String location;
  final String modality;
  final bool offersSalary;
  final int? salaryMin;
  final int? salaryMax;
  final String? salaryRange;
  final int slotsAvailable;
  final int applicationLimit;
  final String schedule;
  final String contactDetails;
  final String benefitsConditions;
  final String? applicationDeadline;
  final int versionNumber;

  const CreateVacancyPayload({
    required this.title,
    required this.description,
    required this.requirements,
    required this.opportunityType,
    required this.targetCareers,
    required this.sector,
    required this.location,
    required this.modality,
    required this.offersSalary,
    this.salaryMin,
    this.salaryMax,
    this.salaryRange,
    required this.slotsAvailable,
    required this.applicationLimit,
    this.schedule = '',
    this.contactDetails = '',
    this.benefitsConditions = '',
    this.applicationDeadline,
    this.versionNumber = 1,
  });

  String get opportunityTypeLabel =>
      opportunityType.toUpperCase() == 'INTERNSHIP'
      ? 'Pasantía'
      : 'Vacante laboral';

  factory CreateVacancyPayload.fromJson(Map<String, dynamic> json) {
    final rawCareers = json['targetCareers'];
    final careers = rawCareers is List
        ? rawCareers
              .whereType<String>()
              .map((e) => e.trim())
              .where((e) => e.isNotEmpty)
              .toList()
        : const <String>[];

    return CreateVacancyPayload(
      title: (json['title'] as String? ?? '').trim(),
      description: (json['description'] as String? ?? '').trim(),
      requirements: (json['requirements'] as String? ?? '').trim(),
      opportunityType: (json['opportunityType'] as String? ?? 'VACANCY').trim(),
      targetCareers: careers,
      sector: (json['sector'] as String? ?? '').trim(),
      location: (json['location'] as String? ?? '').trim(),
      modality: (json['modality'] as String? ?? 'ON_SITE').trim(),
      offersSalary: json['offersSalary'] as bool? ?? false,
      salaryMin: (json['salaryMin'] as num?)?.toInt(),
      salaryMax: (json['salaryMax'] as num?)?.toInt(),
      salaryRange: json['salaryRange'] as String?,
      slotsAvailable: ((json['slotsAvailable'] as num?)?.toInt() ?? 1).clamp(
        1,
        100,
      ),
      applicationLimit: ((json['applicationLimit'] as num?)?.toInt() ?? 25)
          .clamp(1, 500),
      schedule: (json['schedule'] as String? ?? '').trim(),
      contactDetails: (json['contactDetails'] as String? ?? '').trim(),
      benefitsConditions: (json['benefitsConditions'] as String? ?? '').trim(),
      applicationDeadline: json['applicationDeadline'] as String?,
      versionNumber: (json['versionNumber'] as num?)?.toInt() ?? 1,
    );
  }

  Map<String, dynamic> toJson() {
    final trimmedRange = salaryRange?.trim();
    final trimmedLocation = location.trim();
    final trimmedSchedule = schedule.trim();
    final trimmedContact = contactDetails.trim();
    final trimmedBenefits = benefitsConditions.trim();
    final trimmedDeadline = applicationDeadline?.trim();

    return {
      'title': title.trim(),
      'description': description.trim(),
      'requirements': requirements.trim(),
      'opportunityType': opportunityType.trim().isEmpty
          ? 'VACANCY'
          : opportunityType.trim().toUpperCase(),
      'targetCareers': targetCareers
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList(),
      'sector': sector.trim(),
      'location': trimmedLocation.isNotEmpty ? trimmedLocation : null,
      'modality': modality.trim(),
      'offersSalary': offersSalary,
      'salaryMin': offersSalary ? salaryMin : null,
      'salaryMax': offersSalary ? salaryMax : null,
      'salaryRange':
          offersSalary && trimmedRange != null && trimmedRange.isNotEmpty
          ? trimmedRange
          : null,
      'slotsAvailable': slotsAvailable,
      'applicationLimit': applicationLimit,
      'schedule': trimmedSchedule,
      'contactDetails': trimmedContact,
      'benefitsConditions': trimmedBenefits,
      'applicationDeadline':
          trimmedDeadline != null && trimmedDeadline.isNotEmpty
          ? trimmedDeadline
          : null,
    };
  }
}
