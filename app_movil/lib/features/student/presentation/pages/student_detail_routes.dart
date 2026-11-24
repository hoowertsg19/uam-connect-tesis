import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/widgets/app_feedback_panel.dart';
import '../../../../core/widgets/route_feedback.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import '../../data/student_application_model.dart';
import '../../data/student_recommendation_model.dart';
import '../../providers/job_catalog_provider.dart';
import '../../providers/student_applications_provider.dart';
import 'student_application_detail_screen.dart';
import 'student_job_detail_screen.dart';

final studentJobDetailByIdProvider = FutureProvider.autoDispose
    .family<StudentRecommendedJob?, String>((ref, id) async {
      final token = await ref.watch(sessionProvider.future);
      if (token.isEmpty) throw StateError('Inicia sesión nuevamente.');
      return ref.read(jobCatalogProvider.notifier).fetchDetail(id);
    });

final studentApplicationDetailByIdProvider = FutureProvider.autoDispose
    .family<StudentApplication?, String>((ref, id) async {
      final token = await ref.watch(sessionProvider.future);
      if (token.isEmpty) throw StateError('Inicia sesión nuevamente.');
      if (!kIsWeb) {
        await ref.read(studentApplicationsProvider.notifier).refresh();
      }
      if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
        throw StateError('La sesión cambió durante la consulta.');
      }
      final apps = await (kIsWeb
          ? ref.watch(studentApplicationsProvider.future)
          : ref.read(studentApplicationsProvider.future));
      if (!ref.mounted || ref.read(sessionProvider).asData?.value != token) {
        throw StateError('La sesión cambió durante la consulta.');
      }
      for (final app in apps) {
        if (app.id == id) return app;
      }
      return null;
    });

class StudentJobDetailRoute extends ConsumerWidget {
  const StudentJobDetailRoute({super.key, required this.jobId});
  final String jobId;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(studentJobDetailByIdProvider(jobId));
    return detail.when(
      loading: () => const _LoadingDetail(),
      error: (error, _) => kIsWeb
          ? RouteFeedback.failure(
              error,
              fallback: '/student-dashboard?tab=vacancies&view=explore',
              onRetry: () =>
                  ref.invalidate(studentJobDetailByIdProvider(jobId)),
            )
          : _DetailMessage(
              message: 'No se pudo cargar la oportunidad.',
              onRetry: () =>
                  ref.invalidate(studentJobDetailByIdProvider(jobId)),
            ),
      data: (job) => job == null
          ? (kIsWeb
                ? const RouteFeedback(
                    kind: AppFeedbackKind.removed,
                    fallback: '/student-dashboard?tab=vacancies&view=explore',
                  )
                : const _DetailMessage(
                    message: 'Esta oportunidad ya no está disponible.',
                  ))
          : StudentJobDetailScreen(
              key: ValueKey('${job.id}:${job.jobVersionId}'),
              job: job,
            ),
    );
  }
}

class StudentApplicationDetailRoute extends ConsumerWidget {
  const StudentApplicationDetailRoute({super.key, required this.applicationId});
  final String applicationId;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(
      studentApplicationDetailByIdProvider(applicationId),
    );
    return detail.when(
      loading: () => const _LoadingDetail(),
      error: (error, _) => kIsWeb
          ? RouteFeedback.failure(
              error,
              fallback: '/student-dashboard?tab=apps',
              onRetry: () => ref.invalidate(studentApplicationsProvider),
            )
          : _DetailMessage(
              message: 'No se pudo cargar la postulación.',
              onRetry: () => ref.invalidate(
                studentApplicationDetailByIdProvider(applicationId),
              ),
            ),
      data: (app) => app == null
          ? (kIsWeb
                ? const RouteFeedback(
                    kind: AppFeedbackKind.removed,
                    fallback: '/student-dashboard?tab=apps',
                  )
                : const _DetailMessage(
                    message: 'No se encontró esta postulación.',
                  ))
          : StudentApplicationDetailScreen(
              key: ValueKey('${app.id}:${app.updatedAt}'),
              app: app,
            ),
    );
  }
}

class _LoadingDetail extends StatelessWidget {
  const _LoadingDetail();
  @override
  Widget build(BuildContext context) => const Scaffold(
    body: SafeArea(child: ContentSkeleton(layout: SkeletonLayout.detail)),
  );
}

class _DetailMessage extends StatelessWidget {
  const _DetailMessage({required this.message, this.onRetry});
  final String message;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(),
    body: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, textAlign: TextAlign.center),
          if (onRetry != null)
            TextButton(onPressed: onRetry, child: const Text('Reintentar')),
          TextButton(
            onPressed: () {
              if (Navigator.of(context).canPop()) {
                Navigator.of(context).pop();
              } else {
                GoRouter.maybeOf(context)?.go('/student-dashboard');
              }
            },
            child: const Text('Volver'),
          ),
        ],
      ),
    ),
  );
}
