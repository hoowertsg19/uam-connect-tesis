import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';

const int _photoWeight = 15;
const int _cityWeight = 15;
const int _availabilityWeight = 15;
const int _languagesWeight = 15;
const int _cvWeight = 15;
const int _skillsWeight = 10;
const int _experienceWeight = 15;

bool isInitialProfileReady(StudentProfileData profile) {
  return isInitialProfileInputReady(
    hasPhoto: profile.hasPhoto,
    preferredCity: profile.preferredCity,
    availability: profile.availability,
    languages: profile.languages,
  );
}

bool isInitialProfileInputReady({
  required bool hasPhoto,
  required String? preferredCity,
  required String? availability,
  required List<StudentLanguageSelection> languages,
}) {
  return missingInitialProfileInputReasons(
    hasPhoto: hasPhoto,
    preferredCity: preferredCity,
    availability: availability,
    languages: languages,
  ).isEmpty;
}

int profileCompletionPercent(StudentProfileData profile) {
  int score = 0;

  if (profile.hasPhoto) score += _photoWeight;
  if (_hasText(profile.preferredCity)) score += _cityWeight;
  if (_hasText(profile.availability)) score += _availabilityWeight;
  if (_hasLanguages(profile)) score += _languagesWeight;
  if (profile.hasCv) score += _cvWeight;
  if (_hasSkills(profile)) score += _skillsWeight;
  if (_hasExperience(profile)) score += _experienceWeight;

  return score.clamp(0, 100).toInt();
}

List<String> missingInitialProfileReasons(StudentProfileData profile) {
  return missingInitialProfileInputReasons(
    hasPhoto: profile.hasPhoto,
    preferredCity: profile.preferredCity,
    availability: profile.availability,
    languages: profile.languages,
  );
}

List<String> missingInitialProfileInputReasons({
  required bool hasPhoto,
  required String? preferredCity,
  required String? availability,
  required List<StudentLanguageSelection> languages,
}) {
  return <String>[
    if (!hasPhoto) 'Agrega tu foto de perfil',
    if (!_hasText(preferredCity)) 'Selecciona tu departamento',
    if (!_hasText(availability)) 'Indica tu disponibilidad',
    if (!_hasLanguageSelections(languages)) 'Agrega al menos un idioma',
  ];
}

List<String> missingCompletionReasons(StudentProfileData profile) {
  return <String>[
    if (!profile.hasPhoto) 'Foto de perfil',
    if (!_hasText(profile.preferredCity)) 'Departamento',
    if (!_hasText(profile.availability)) 'Disponibilidad',
    if (!_hasLanguages(profile)) 'Idiomas',
    if (!profile.hasCv) 'CV',
    if (!_hasSkills(profile)) 'Habilidades',
    if (!_hasExperience(profile)) 'Experiencias o proyectos',
  ];
}

bool _hasText(String? value) {
  return value?.trim().isNotEmpty == true;
}

bool _hasLanguages(StudentProfileData profile) {
  return _hasLanguageSelections(profile.languages);
}

bool _hasLanguageSelections(List<StudentLanguageSelection> languages) {
  return languages.any(
    (language) => _hasText(language.language) && _hasText(language.level),
  );
}

bool _hasSkills(StudentProfileData profile) {
  return profile.skills.any(_hasText);
}

bool _hasExperience(StudentProfileData profile) {
  return profile.experienceProjects.isNotEmpty;
}
