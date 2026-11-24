import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:dio/dio.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';

class StudentPreferencesState {
  const StudentPreferencesState({
    this.selectedSkills = const <String>[],
    this.preferredTracks = const <String>[],
    this.preferredModalities = const <String>[],
  });

  final List<String> selectedSkills;
  final List<String> preferredTracks;
  final List<String> preferredModalities;

  StudentPreferencesState copyWith({
    List<String>? selectedSkills,
    List<String>? preferredTracks,
    List<String>? preferredModalities,
  }) {
    return StudentPreferencesState(
      selectedSkills: selectedSkills ?? this.selectedSkills,
      preferredTracks: preferredTracks ?? this.preferredTracks,
      preferredModalities: preferredModalities ?? this.preferredModalities,
    );
  }
}

class StudentPreferencesNotifier extends Notifier<StudentPreferencesState> {
  final Dio _dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );

  @override
  StudentPreferencesState build() {
    return const StudentPreferencesState();
  }

  void toggleSkill(String skill) {
    final List<String> nextSkills = List<String>.from(state.selectedSkills);
    if (nextSkills.contains(skill)) {
      nextSkills.remove(skill);
    } else {
      nextSkills.add(skill);
    }

    state = state.copyWith(selectedSkills: nextSkills);
  }

  void toggleTrack(String track) {
    final List<String> nextTracks = List<String>.from(state.preferredTracks);
    if (nextTracks.contains(track)) {
      nextTracks.remove(track);
    } else {
      nextTracks.add(track);
    }

    state = state.copyWith(preferredTracks: nextTracks);
  }

  void toggleModality(String modality) {
    final List<String> nextModalities = List<String>.from(
      state.preferredModalities,
    );
    if (nextModalities.contains(modality)) {
      nextModalities.remove(modality);
    } else {
      nextModalities.add(modality);
    }

    state = state.copyWith(preferredModalities: nextModalities);
  }

  void reset() {
    state = const StudentPreferencesState();
  }

  void syncFromProfile(StudentProfileData profile) {
    state = state.copyWith(
      selectedSkills: profile.skills,
      preferredTracks: profile.preferredTracks,
      preferredModalities: profile.preferredModalities,
    );
  }

  Future<void> saveSkillsToProfile() async {
    final token = ref
        .read(sessionProvider)
        .when(data: (t) => t, loading: () => '', error: (_, _) => '');
    if (token.isEmpty) {
      throw Exception('No autenticado. Inicia sesion nuevamente.');
    }

    await _dio.put(
      'profile/student',
      data: <String, dynamic>{
        'skills': state.selectedSkills,
        'preferredTracks': state.preferredTracks,
        'preferredModalities': state.preferredModalities,
      },
      options: Options(
        headers: <String, String>{'Authorization': 'Bearer $token'},
      ),
    );
  }
}

final studentPreferencesProvider =
    NotifierProvider<StudentPreferencesNotifier, StudentPreferencesState>(
      StudentPreferencesNotifier.new,
    );
