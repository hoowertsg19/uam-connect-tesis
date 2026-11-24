import 'package:flutter_riverpod/flutter_riverpod.dart';

const _registrationUnchanged = Object();

/// State class to hold the student's registration data as they progress through the flow.
class StudentRegistrationState {
  final String firstName;
  final String lastName;
  final String cif;
  final String major;
  final String role;
  final int? graduationYear;
  final String gender;
  final String email;
  final String password;
  final bool consentAccepted;
  final String consentVersion;
  final String reviewToken;

  const StudentRegistrationState({
    this.firstName = '',
    this.lastName = '',
    this.cif = '',
    this.major = '',
    this.role = 'STUDENT',
    this.graduationYear,
    this.gender = '',
    this.email = '',
    this.password = '',
    this.consentAccepted = false,
    this.consentVersion = '',
    this.reviewToken = '',
  });

  StudentRegistrationState copyWith({
    String? firstName,
    String? lastName,
    String? cif,
    String? major,
    String? role,
    Object? graduationYear = _registrationUnchanged,
    String? gender,
    String? email,
    String? password,
    bool? consentAccepted,
    String? consentVersion,
    String? reviewToken,
  }) {
    return StudentRegistrationState(
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      cif: cif ?? this.cif,
      major: major ?? this.major,
      role: role ?? this.role,
      graduationYear: identical(graduationYear, _registrationUnchanged)
          ? this.graduationYear
          : graduationYear as int?,
      gender: gender ?? this.gender,
      email: email ?? this.email,
      password: password ?? this.password,
      consentAccepted: consentAccepted ?? this.consentAccepted,
      consentVersion: consentVersion ?? this.consentVersion,
      reviewToken: reviewToken ?? this.reviewToken,
    );
  }

  Map<String, dynamic> toRegistrationPayload() => {
    'email': email.trim(),
    'password': password,
    'prefillFromRoster': true,
    if (firstName.trim().isNotEmpty) 'firstName': firstName,
    if (lastName.trim().isNotEmpty) 'lastName': lastName,
    'cif': cif,
    if (major.trim().isNotEmpty) 'major': major,
    'role': role,
    'consentAccepted': consentAccepted,
    'consentVersion': consentVersion,
    if (graduationYear != null) 'graduationYear': graduationYear,
    if (gender.trim().isNotEmpty) 'gender': gender.trim(),
  };

  @override
  String toString() => 'StudentRegistrationState(role: $role)';
}

/// Notifier to manage the student registration flow state.
class StudentRegistrationNotifier extends Notifier<StudentRegistrationState> {
  Map<String, Map<String, String>>? _personalDraft;

  @override
  StudentRegistrationState build() {
    return const StudentRegistrationState();
  }

  void updateName({required String firstName, required String lastName}) {
    state = state.copyWith(firstName: firstName, lastName: lastName);
  }

  void updateInstitutionalCheck({required String cif, required String role}) {
    final next = cif.trim();
    if (state.cif == next && state.role == role) return;
    _personalDraft = null;
    state = StudentRegistrationState(cif: next, role: role);
  }

  void markAwaitingVerification() {
    state = state.copyWith(password: '');
  }

  void applyVerifiedProfile(String token, Map<String, dynamic> profile) {
    if (token.isEmpty ||
        profile['cif'] != state.cif ||
        profile['role'] != state.role) {
      throw StateError(
        'La confirmación no corresponde a este registro. Inicia sesión para continuar.',
      );
    }
    state = state.copyWith(
      firstName: profile['firstName'] as String? ?? '',
      lastName: profile['lastName'] as String? ?? '',
      major: profile['major'] as String? ?? '',
      email: profile['email'] as String? ?? state.email,
      gender: profile['gender'] as String? ?? '',
      graduationYear: profile['graduationYear'] as int?,
      password: '',
      reviewToken: token,
    );
  }

  void clearSecrets() {
    _personalDraft = null;
    state = const StudentRegistrationState();
  }

  void updateCif({required String cif}) {
    _personalDraft = null;
    state = state.copyWith(cif: cif);
  }

  void updateInfo({
    required String major,
    String role = 'STUDENT',
    int? graduationYear,
    String? gender,
  }) {
    state = state.copyWith(
      major: major,
      role: role,
      graduationYear: graduationYear,
      gender: gender ?? '',
    );
  }

  void updateAuth({
    required String email,
    required String password,
    bool consentAccepted = false,
    String consentVersion = '',
    Map<String, Map<String, String>>? personalDraft,
  }) {
    _personalDraft = personalDraft;
    state = state.copyWith(
      email: email,
      password: password,
      consentAccepted: consentAccepted,
      consentVersion: consentVersion,
    );
  }

  Map<String, Map<String, String>>? takePersonalDraft() {
    final draft = _personalDraft;
    _personalDraft = null;
    return draft;
  }
}

/// Provider to access and manipulate the student registration state.
final studentRegistrationProvider =
    NotifierProvider<StudentRegistrationNotifier, StudentRegistrationState>(
      () => StudentRegistrationNotifier(),
    );
