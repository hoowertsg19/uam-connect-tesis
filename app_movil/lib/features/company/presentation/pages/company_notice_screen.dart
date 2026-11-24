import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/navigation_back.dart';
import '../../../../core/web_route_policy.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../../core/widgets/app_feedback_panel.dart';
import '../../../../core/widgets/route_feedback.dart';
import '../../providers/company_notifications_provider.dart';
import '../widgets/company_workspace_content.dart';

class CompanyNoticeScreen extends ConsumerWidget {
  const CompanyNoticeScreen({super.key, required this.id});
  final String id;
  static const _inbox = '/company-notifications';

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!isRouteId(id)) {
      return const RouteFeedback(
        kind: AppFeedbackKind.removed,
        fallback: _inbox,
      );
    }
    final provider = companyNoticeProvider(id);
    return ref
        .watch(provider)
        .when(
          loading: () => const RouteFeedback(
            kind: AppFeedbackKind.loading,
            fallback: _inbox,
          ),
          error: (error, _) => RouteFeedback.failure(
            error,
            fallback: _inbox,
            onRetry: () => ref.invalidate(provider),
          ),
          data: (notice) {
            final job = notice.metadata['jobId'];
            final isApplicant = notice.type == 'NEW_APPLICANT';
            final showJob =
                job is String &&
                isRouteId(job) &&
                (isApplicant || notice.type == 'VACANCY_STATUS');
            return Scaffold(
              appBar: AppBar(
                leading: BackButton(onPressed: () => context.popOrGo(_inbox)),
                title: const Text('Aviso'),
              ),
              body: CompanyWorkspaceContent(
                maxWidth: 720,
                child: ListView(
                  padding: const EdgeInsets.symmetric(vertical: 24),
                  children: [
                    AppSurface(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            notice.message,
                            style: Theme.of(context).textTheme.bodyLarge,
                          ),
                          if (showJob) ...[
                            const SizedBox(height: 16),
                            AppActionButton(
                              label: isApplicant
                                  ? 'Ver candidatos'
                                  : 'Ver vacante',
                              onPressed: () => context.push(
                                '/company-vacancies/$job/${isApplicant ? 'applicants' : 'preview'}',
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
  }
}
