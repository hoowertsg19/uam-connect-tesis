import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/providers/session_provider.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme.dart';
import '../../../../core/config/api_config.dart';
import '../../../../core/services/cv_opener.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../data/company_applicant_model.dart';
import '../../data/company_job_model.dart';
import 'company_applicant_detail_screen.dart';
import '../widgets/company_workspace_content.dart';

class CompanyCandidateCompareScreen extends ConsumerWidget {
  const CompanyCandidateCompareScreen({
    super.key,
    required this.job,
    required this.candidates,
    required this.ownerToken,
  });
  final CompanyJob job;
  final List<CompanyApplicant> candidates;
  final String ownerToken;
  Future<void> _cv(BuildContext context, CompanyApplicant candidate) async {
    final result = await openCvUrl(
      candidate.appliedCvUrl ??
          '${ApiConfig.baseUrl}company/applications/${candidate.id}/cv',
      filename: candidate.cvFilename,
      downloadUrl:
          '${ApiConfig.baseUrl}company/applications/${candidate.id}/cv',
    );
    if (context.mounted && !result.opened && result.message != null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(result.message!)));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      ref.watch(sessionProvider).asData?.value != ownerToken
      ? Scaffold(
          appBar: AppBar(title: const Text('Comparación')),
          body: const Center(
            child: Text(
              'La sesión cambió. Vuelve a abrir los candidatos desde tu cuenta.',
            ),
          ),
        )
      : Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            title: const FittedBox(
              fit: BoxFit.scaleDown,
              child: Text('Comparar perfiles'),
            ),
          ),
          body: SectionBackdrop(
            figure: SectionFigure.subtle,
            child: CompanyWorkspaceContent(
              child: candidates.length != 2
                  ? const Center(
                      child: Text(
                        'Selecciona dos candidatos de la misma vacante.',
                      ),
                    )
                  : LayoutBuilder(
                      builder: (context, c) {
                        final stacked =
                            c.maxWidth < (kIsWeb ? 600 : 380) ||
                            MediaQuery.textScalerOf(context).scale(14) > 21;
                        Widget pair(List<Widget> children) => stacked
                            ? Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  for (final item in children)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 8),
                                      child: item,
                                    ),
                                ],
                              )
                            : Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(child: children[0]),
                                  const SizedBox(width: 16),
                                  Expanded(child: children[1]),
                                ],
                              );
                        Widget panel(String title, List<String> values) =>
                            Container(
                              margin: const EdgeInsets.only(bottom: 12),
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(20),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(title, style: AppTextStyles.title),
                                  const SizedBox(height: 6),
                                  pair([
                                    for (var i = 0; i < 2; i++)
                                      Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            candidates[i].fullName,
                                            style: AppTextStyles.caption
                                                .copyWith(
                                                  color: AppColors.primary,
                                                ),
                                          ),
                                          const SizedBox(height: 5),
                                          SelectableText(
                                            values[i].trim().isEmpty
                                                ? 'No indicado'
                                                : values[i],
                                            style: AppTextStyles.body,
                                          ),
                                        ],
                                      ),
                                  ]),
                                ],
                              ),
                            );
                        return ListView(
                          padding: const EdgeInsets.fromLTRB(20, 12, 20, 30),
                          children: [
                            Text(
                              job.displayTitle,
                              style: AppTextStyles.heading2,
                            ),
                            const SizedBox(height: 8),
                            const Text(
                              'Contrasta la información compartida por cada candidato. La decisión de selección sigue siendo tuya.',
                            ),
                            const SizedBox(height: 20),
                            panel('Situación actual', [
                              for (final a in candidates) a.statusLabel,
                            ]),
                            panel('Formación', [
                              for (final a in candidates)
                                [a.major, a.university]
                                    .whereType<String>()
                                    .where((s) => s.isNotEmpty)
                                    .join('\n'),
                            ]),
                            panel('Habilidades', [
                              for (final a in candidates) a.skills.join(' · '),
                            ]),
                            panel('Experiencia', [
                              for (final a in candidates) a.experience ?? '',
                            ]),
                            panel('Ubicación preferida', [
                              for (final a in candidates) a.preferredCity ?? '',
                            ]),
                            panel('Modalidad preferida', [
                              for (final a in candidates)
                                a.preferredModalities
                                    .map(
                                      (s) =>
                                          const {
                                            'REMOTE': 'Remoto',
                                            'HYBRID': 'Híbrido',
                                            'ON_SITE': 'Presencial',
                                          }[s] ??
                                          s,
                                    )
                                    .join(' · '),
                            ]),
                            pair([
                              for (final a in candidates)
                                Container(
                                  padding: const EdgeInsets.all(16),
                                  decoration: BoxDecoration(
                                    color: AppColors.primarySurface,
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.stretch,
                                    children: [
                                      Text(
                                        a.fullName,
                                        style: AppTextStyles.title,
                                      ),
                                      const SizedBox(height: 12),
                                      OutlinedButton.icon(
                                        onPressed:
                                            a.appliedCvUrl == null &&
                                                a.cvDocumentId == null
                                            ? null
                                            : () => _cv(context, a),
                                        icon: const Icon(
                                          Icons.description_outlined,
                                        ),
                                        label: Text(
                                          switch (a.cvDocument?.format) {
                                            final format? => 'Ver CV ($format)',
                                            null => 'Ver CV enviado',
                                          },
                                        ),
                                      ),
                                      FilledButton(
                                        onPressed: () => context.push(
                                          kIsWeb
                                              ? '/company-vacancies/${job.id}/applicants/${a.id}'
                                              : '/company-applicant-detail',
                                          extra: kIsWeb
                                              ? null
                                              : CompanyApplicantDetailArgs(
                                                  job: job,
                                                  applicant: a,
                                                ),
                                        ),
                                        child: const Text('Evaluar perfil'),
                                      ),
                                    ],
                                  ),
                                ),
                            ]),
                          ],
                        );
                      },
                    ),
            ),
          ),
        );
}
