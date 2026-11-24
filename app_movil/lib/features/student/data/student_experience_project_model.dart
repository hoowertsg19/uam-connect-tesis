library;

class StudentExperienceProjectTypeOption {
  const StudentExperienceProjectTypeOption({
    required this.code,
    required this.label,
  });

  final String code;
  final String label;
}

class StudentExperienceProject {
  const StudentExperienceProject({
    required this.id,
    required this.type,
    required this.title,
    required this.organization,
    required this.startDate,
    required this.isCurrent,
    required this.description,
    required this.skills,
    required this.sortOrder,
    this.endDate,
    this.projectUrl,
    this.location,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String type;
  final String title;
  final String organization;
  final DateTime startDate;
  final DateTime? endDate;
  final bool isCurrent;
  final String description;
  final List<String> skills;
  final String? projectUrl;
  final String? location;
  final int sortOrder;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  static StudentExperienceProject? tryParse(dynamic value) {
    if (value is! Map) return null;
    return StudentExperienceProject.fromJson(Map<String, dynamic>.from(value));
  }

  factory StudentExperienceProject.fromJson(Map<String, dynamic> json) {
    return StudentExperienceProject(
      id: _readText(json['id']),
      type: _readText(json['type']).toUpperCase(),
      title: _readText(json['title']),
      organization: _readText(json['organization']),
      startDate: _readRequiredDate(json['startDate']),
      endDate: _readOptionalDate(json['endDate']),
      isCurrent: _readBool(json['isCurrent']),
      description: _readText(json['description']),
      skills: _readStringList(json['skills']),
      projectUrl: _readNullableText(json['projectUrl']),
      location: _readNullableText(json['location']),
      sortOrder: _readInt(json['sortOrder']),
      createdAt: _readOptionalDate(json['createdAt']),
      updatedAt: _readOptionalDate(json['updatedAt']),
    );
  }

  StudentExperienceProject copyWith({
    String? id,
    String? type,
    String? title,
    String? organization,
    DateTime? startDate,
    DateTime? Function()? endDate,
    bool? isCurrent,
    String? description,
    List<String>? skills,
    String? Function()? projectUrl,
    String? Function()? location,
    int? sortOrder,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return StudentExperienceProject(
      id: id ?? this.id,
      type: type ?? this.type,
      title: title ?? this.title,
      organization: organization ?? this.organization,
      startDate: startDate ?? this.startDate,
      endDate: endDate != null ? endDate() : this.endDate,
      isCurrent: isCurrent ?? this.isCurrent,
      description: description ?? this.description,
      skills: skills ?? this.skills,
      projectUrl: projectUrl != null ? projectUrl() : this.projectUrl,
      location: location != null ? location() : this.location,
      sortOrder: sortOrder ?? this.sortOrder,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'type': type,
      'title': title,
      'organization': organization,
      'startDate': startDate.toIso8601String(),
      'endDate': isCurrent ? null : endDate?.toIso8601String(),
      'isCurrent': isCurrent,
      'description': description,
      'skills': skills,
      'projectUrl': projectUrl,
      'location': location,
      'sortOrder': sortOrder,
    };
  }

  Map<String, dynamic> toCreateJson() => toJson();

  Map<String, dynamic> toUpdateJson() => toJson();
}

const List<StudentExperienceProjectTypeOption>
studentExperienceProjectTypeOptions = <StudentExperienceProjectTypeOption>[
  StudentExperienceProjectTypeOption(
    code: 'ACADEMIC_PROJECT',
    label: 'Proyecto académico',
  ),
  StudentExperienceProjectTypeOption(code: 'INTERNSHIP', label: 'Pasantía'),
  StudentExperienceProjectTypeOption(
    code: 'VOLUNTEERING',
    label: 'Voluntariado',
  ),
  StudentExperienceProjectTypeOption(code: 'PRACTICE', label: 'Práctica'),
  StudentExperienceProjectTypeOption(code: 'RESEARCH', label: 'Investigación'),
  StudentExperienceProjectTypeOption(
    code: 'WORK',
    label: 'Experiencia laboral',
  ),
  StudentExperienceProjectTypeOption(code: 'OTHER', label: 'Otro'),
];

List<StudentExperienceProject> readStudentExperienceProjects(dynamic value) {
  if (value is! List) return const <StudentExperienceProject>[];
  return sortStudentExperienceProjects(
    value
        .map(StudentExperienceProject.tryParse)
        .whereType<StudentExperienceProject>()
        .toList(),
  );
}

List<StudentExperienceProject> sortStudentExperienceProjects(
  List<StudentExperienceProject> items,
) {
  final sorted = List<StudentExperienceProject>.from(items);
  sorted.sort((a, b) {
    final sortOrderComparison = a.sortOrder.compareTo(b.sortOrder);
    if (sortOrderComparison != 0) return sortOrderComparison;
    return b.startDate.compareTo(a.startDate);
  });
  return sorted;
}

bool isKnownStudentExperienceProjectType(String code) {
  return studentExperienceProjectTypeOptions.any(
    (option) => option.code == code,
  );
}

String studentExperienceProjectTypeLabel(String code) {
  return studentExperienceProjectTypeOptions
      .firstWhere(
        (option) => option.code == code,
        orElse: () =>
            StudentExperienceProjectTypeOption(code: code, label: code),
      )
      .label;
}

String _readText(dynamic value) {
  if (value is! String) return '';
  return value.trim();
}

String? _readNullableText(dynamic value) {
  final text = _readText(value);
  return text.isEmpty ? null : text;
}

DateTime _readRequiredDate(dynamic value) {
  return _readOptionalDate(value) ?? DateTime.fromMillisecondsSinceEpoch(0);
}

DateTime? _readOptionalDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  return DateTime.tryParse(value.toString());
}

bool _readBool(dynamic value) {
  return value == true || value?.toString().toLowerCase() == 'true';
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
