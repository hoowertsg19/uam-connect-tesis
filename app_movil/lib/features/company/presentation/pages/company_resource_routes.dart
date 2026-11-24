import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/web_route_policy.dart';
import '../../../../core/widgets/app_feedback_panel.dart';
import '../../../../core/widgets/route_feedback.dart';
import '../../providers/company_applicants_provider.dart';
import '../../providers/company_jobs_provider.dart';
import 'company_applicant_detail_screen.dart';
import 'company_applicants_screen.dart';
import 'company_candidate_compare_screen.dart';
import 'company_vacancy_preview_screen.dart';
import 'create_vacancy_screen.dart';

enum CompanyResource { applicants, applicant, compare, edit, preview }

/// Resuelve solamente recursos de la lista autenticada de la empresa.
class CompanyResourceRoute extends ConsumerWidget {
  const CompanyResourceRoute({
    super.key,
    required this.jobId,
    required this.resource,
    this.applicationId,
    this.compareIds = const [],
  });

  final String jobId;
  final CompanyResource resource;
  final String? applicationId;
  final List<String> compareIds;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    const back = '/company-vacancies';
    const missing = RouteFeedback(
      kind: AppFeedbackKind.removed,
      fallback: back,
    );
    const loading = RouteFeedback(
      kind: AppFeedbackKind.loading,
      fallback: back,
    );
    if (!isRouteId(jobId)) return missing;
    final session = ref.watch(sessionProvider);
    final token = session.asData?.value ?? '';
    if (session.isLoading || token.isEmpty) return loading;
    final jobs = ref.watch(companyJobsProvider);
    if (jobs.isLoading) return loading;
    if (jobs.hasError) {
      return RouteFeedback.failure(
        jobs.error!,
        fallback: back,
        onRetry: () => ref.invalidate(companyJobsProvider),
      );
    }
    final job = jobs.asData?.value
        .where((value) => value.id == jobId)
        .firstOrNull;
    if (job == null) return missing;
    switch (resource) {
      case CompanyResource.applicants:
        return CompanyApplicantsScreen(key: ValueKey(job.id), job: job);
      case CompanyResource.edit:
        if (!job.canEditDraft) {
          return const RouteFeedback(
            kind: AppFeedbackKind.denied,
            fallback: back,
          );
        }
        return CreateVacancyScreen(
          key: ValueKey(job.id),
          initialDraft: {
            ...job.toDraftMap(),
            if (job.isRejected) 'fromRejected': true,
          },
        );
      case CompanyResource.preview:
        return CompanyVacancyPreviewScreen(
          key: ValueKey(job.id),
          payload: job.toPreviewPayload(),
          draftJobId: job.id,
          isReadOnly: !job.canEditDraft,
        );
      case CompanyResource.applicant:
      case CompanyResource.compare:
        final ids = resource == CompanyResource.applicant
            ? [applicationId ?? '']
            : compareIds;
        if (ids.isEmpty ||
            !ids.every(isRouteId) ||
            resource == CompanyResource.compare && ids.length != 2) {
          return missing;
        }
        final provider = companyApplicantsProvider(jobId);
        final rows = ref.watch(provider);
        if (rows.isLoading) return loading;
        if (rows.hasError) {
          return RouteFeedback.failure(
            rows.error!,
            fallback: back,
            onRetry: () => ref.invalidate(provider),
          );
        }
        final values = rows.asData?.value;
        if (values == null) return missing;
        final candidates = [
          for (final id in ids) values.where((row) => row.id == id).firstOrNull,
        ];
        if (candidates.any((candidate) => candidate == null)) return missing;
        if (resource == CompanyResource.applicant) {
          return CompanyApplicantDetailScreen(
            key: ValueKey(ids.single),
            args: CompanyApplicantDetailArgs(
              job: job,
              applicant: candidates.single!,
            ),
          );
        }
        return CompanyCandidateCompareScreen(
          job: job,
          candidates: candidates.nonNulls.toList(growable: false),
          ownerToken: token,
        );
    }
  }
}
