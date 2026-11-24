library;

class StudentLanguageOption {
  const StudentLanguageOption({required this.code, required this.label});

  final String code;
  final String label;
}

class StudentLanguageSelection {
  const StudentLanguageSelection({
    required this.language,
    required this.label,
    required this.level,
    required this.levelLabel,
  });

  final String language;
  final String label;
  final String level;
  final String levelLabel;

  static StudentLanguageSelection? tryParse(dynamic value) {
    if (value is! Map) return null;

    final json = Map<String, dynamic>.from(value);
    final language = _readCode(json['language']);
    final level = _readCode(json['level']);
    if (!isKnownStudentLanguage(language) ||
        !isKnownStudentLanguageLevel(level)) {
      return null;
    }

    return StudentLanguageSelection(
      language: language,
      label: _readLabel(json['label'], studentLanguageLabel(language)),
      level: level,
      levelLabel: _readLabel(
        json['levelLabel'],
        studentLanguageLevelLabel(level),
      ),
    );
  }

  StudentLanguageSelection copyWith({
    String? language,
    String? label,
    String? level,
    String? levelLabel,
  }) {
    return StudentLanguageSelection(
      language: language ?? this.language,
      label: label ?? this.label,
      level: level ?? this.level,
      levelLabel: levelLabel ?? this.levelLabel,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{'language': language, 'level': level};
  }
}

const String defaultStudentLanguageLevel = 'BASIC';

const List<StudentLanguageOption> studentLanguageOptions =
    <StudentLanguageOption>[
      StudentLanguageOption(code: 'SPANISH', label: 'Español'),
      StudentLanguageOption(code: 'ENGLISH', label: 'Inglés'),
      StudentLanguageOption(code: 'FRENCH', label: 'Francés'),
      StudentLanguageOption(code: 'PORTUGUESE', label: 'Portugués'),
      StudentLanguageOption(code: 'MANDARIN', label: 'Mandarín'),
    ];

const List<StudentLanguageOption> studentLanguageLevelOptions =
    <StudentLanguageOption>[
      StudentLanguageOption(code: 'BASIC', label: 'Básico'),
      StudentLanguageOption(code: 'INTERMEDIATE', label: 'Intermedio'),
      StudentLanguageOption(code: 'ADVANCED', label: 'Avanzado'),
      StudentLanguageOption(code: 'NATIVE', label: 'Nativo'),
    ];

List<StudentLanguageSelection> readStudentLanguageSelections(dynamic value) {
  if (value is! List) return const <StudentLanguageSelection>[];
  return value
      .map(StudentLanguageSelection.tryParse)
      .whereType<StudentLanguageSelection>()
      .toList();
}

bool isKnownStudentLanguage(String code) {
  return studentLanguageOptions.any((option) => option.code == code);
}

bool isKnownStudentLanguageLevel(String code) {
  return studentLanguageLevelOptions.any((option) => option.code == code);
}

String studentLanguageLabel(String code) {
  return studentLanguageOptions
      .firstWhere(
        (option) => option.code == code,
        orElse: () => StudentLanguageOption(code: code, label: code),
      )
      .label;
}

String studentLanguageLevelLabel(String code) {
  return studentLanguageLevelOptions
      .firstWhere(
        (option) => option.code == code,
        orElse: () => StudentLanguageOption(code: code, label: code),
      )
      .label;
}

String _readCode(dynamic value) {
  if (value is! String) return '';
  return value.trim().toUpperCase();
}

String _readLabel(dynamic value, String fallback) {
  if (value is! String || value.trim().isEmpty) return fallback;
  return value.trim();
}
