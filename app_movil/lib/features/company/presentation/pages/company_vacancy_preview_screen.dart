import '../widgets/company_workspace_content.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../data/create_vacancy_payload.dart';
import '../../providers/company_profile_provider.dart';
import '../../providers/company_jobs_provider.dart';
import '../../providers/create_vacancy_provider.dart';
import '../../../student/data/student_recommendation_model.dart';
import '../../../student/presentation/pages/student_job_detail_screen.dart';

class CompanyVacancyPreviewScreen extends ConsumerStatefulWidget {
  const CompanyVacancyPreviewScreen({
    super.key,
    required this.payload,
    this.draftJobId,
    this.isReadOnly = false,
  });
  final CreateVacancyPayload payload;
  final String? draftJobId;
  final bool isReadOnly;
  @override
  ConsumerState<CompanyVacancyPreviewScreen> createState() =>
      _CompanyVacancyPreviewScreenState();
}

class _CompanyVacancyPreviewScreenState
    extends ConsumerState<CompanyVacancyPreviewScreen> {
  bool _publishing = false;
  final _backFocus = FocusNode(debugLabel: 'Volver desde vista previa');

  @override
  void dispose() {
    _backFocus.dispose();
    super.dispose();
  }

  Future<void> _publishVacancy() async {
    if (_publishing) return;
    setState(() => _publishing = true);
    try {
      if ((widget.draftJobId ?? '').trim().isNotEmpty) {
        await ref
            .read(createVacancyProvider.notifier)
            .publishDraft(jobId: widget.draftJobId!, payload: widget.payload);
      } else {
        await ref
            .read(createVacancyProvider.notifier)
            .publishVacancy(widget.payload);
      }
      if (!mounted) return;
      ref.read(companyJobsProvider.notifier).refresh();
      context.go('/company-dashboard');
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Solicitud enviada a revisión institucional.'),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _publishing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = ref.watch(companyProfileProvider);
    final state = ref.watch(createVacancyProvider);
    final liveJob = ref
        .watch(companyJobsProvider)
        .asData
        ?.value
        .where((job) => job.id == widget.draftJobId)
        .firstOrNull;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        title: const Text('Vista previa'),
        leading: IconButton(
          autofocus: true,
          focusNode: _backFocus,
          tooltip: MaterialLocalizations.of(context).backButtonTooltip,
          icon: const BackButtonIcon(),
          onPressed: () => context.popOrGo('/company-dashboard'),
        ),
      ),
      body: CompanyWorkspaceContent(
        maxWidth: 960,
        child: profile.when(
          loading: () => const ContentSkeleton(layout: SkeletonLayout.detail),
          error: (_, _) => Center(
            child: TextButton(
              onPressed: () => ref.invalidate(companyProfileProvider),
              child: const Text('Reintentar cargar la empresa'),
            ),
          ),
          data: (company) => StudentJobDetailScreen(
            key: ValueKey('${widget.payload.hashCode}:${liveJob?.updatedAt}'),
            previewMode: true,
            job: StudentRecommendedJob.fromJson({
              ...widget.payload.toJson(),
              'id': widget.draftJobId ?? 'preview',
              'jobVersionId': liveJob?.currentVersionId,
              'versionNumber': widget.payload.versionNumber,
              'companyProfile': {
                'id': company.id,
                'companyName': company.companyName,
                'user': {'profilePictureUrl': company.profilePictureUrl},
                'sector': company.sector,
              },
              'capacity': {
                'slotsAvailable': widget.payload.slotsAvailable,
                'availableSlots':
                    liveJob?.capacity.availableSlots ??
                    widget.payload.slotsAvailable,
                'remainingApplicationSlots':
                    liveJob?.capacity.remainingApplicationSlots ??
                    widget.payload.applicationLimit,
                'isAcceptingApplications':
                    liveJob?.capacity.isAcceptingApplications ?? true,
              },
            }),
          ),
        ),
      ),
      bottomNavigationBar: widget.isReadOnly
          ? null
          : SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: FilledButton.icon(
                  onPressed: (_publishing || state.isSubmitting)
                      ? null
                      : _publishVacancy,
                  icon: const Icon(Icons.send_outlined),
                  label: Text(
                    (_publishing || state.isSubmitting)
                        ? 'Enviando a revisión…'
                        : 'Enviar a revisión',
                  ),
                ),
              ),
            ),
    );
  }
}
