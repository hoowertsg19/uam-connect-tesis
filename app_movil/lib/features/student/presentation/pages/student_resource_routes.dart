import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/widgets/app_feedback_panel.dart';
import '../../../../core/widgets/route_feedback.dart';
import '../../providers/student_profile_provider.dart';
import 'student_detail_routes.dart';
import 'student_experience_project_form_screen.dart';
import 'student_job_compare_screen.dart';

class StudentProjectEditRoute extends ConsumerWidget {
  const StudentProjectEditRoute({super.key, required this.projectId});
  final String projectId;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const back = '/student-profile-experience-projects';
    final profile = ref.watch(studentProfileProvider);
    if (profile.isLoading) {
      return const RouteFeedback(kind: AppFeedbackKind.loading, fallback: back);
    }
    if (profile.hasError) {
      return RouteFeedback.failure(
        profile.error!,
        fallback: back,
        onRetry: () => ref.invalidate(studentProfileProvider),
      );
    }
    final project = profile.asData?.value.experienceProjects
        .where((item) => item.id == projectId)
        .firstOrNull;
    return project == null
        ? const RouteFeedback(kind: AppFeedbackKind.removed, fallback: back)
        : StudentExperienceProjectFormScreen(
            key: ValueKey(projectId),
            initialProject: project,
          );
  }
}

class StudentJobCompareRoute extends ConsumerWidget {
  const StudentJobCompareRoute({super.key, required this.ids});
  final List<String> ids;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const back = '/student-dashboard?tab=vacancies&view=explore';
    const missing = RouteFeedback(
      kind: AppFeedbackKind.removed,
      fallback: back,
    );
    if (ids.length != 2) return missing;
    final providers = ids.map(studentJobDetailByIdProvider.call).toList();
    final states = providers.map(ref.watch).toList();
    if (states.any((state) => state.isLoading)) {
      return const RouteFeedback(kind: AppFeedbackKind.loading, fallback: back);
    }
    for (final state in states) {
      if (state.hasError) {
        return RouteFeedback.failure(
          state.error!,
          fallback: back,
          onRetry: () {
            for (final provider in providers) {
              ref.invalidate(provider);
            }
          },
        );
      }
    }
    final jobs = states.map((state) => state.asData?.value).toList();
    return jobs.any((job) => job == null)
        ? missing
        : StudentJobCompareScreen(
            jobs: jobs,
            previous: jobs.nonNulls.toList(growable: false),
          );
  }
}
