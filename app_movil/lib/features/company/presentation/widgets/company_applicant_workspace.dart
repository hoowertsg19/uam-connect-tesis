import 'package:flutter/material.dart';
import '../../../student/presentation/widgets/weekly_schedule.dart';
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../student/presentation/widgets/application_history_section.dart';
import '../../../student/presentation/widgets/internship_panel.dart';
import '../../data/company_applicant_model.dart';
import 'authorized_grades.dart';
import '../../data/company_job_model.dart';
import 'company_workspace_content.dart';

/// Composición web del perfil autorizado; reutiliza CV, historial y decisiones.
class CompanyApplicantWorkspace extends StatelessWidget {
  const CompanyApplicantWorkspace({
    super.key,
    required this.job,
    required this.applicant,
    required this.onBack,
    required this.onCv,
    required this.onChange,
    required this.statusFocus,
    this.successStatus,
  });
  final CompanyJob job;
  final CompanyApplicant applicant;
  final VoidCallback onBack, onCv, onChange;
  final FocusNode statusFocus;
  final String? successStatus;

  Widget _panel(BuildContext context, String title, Widget child) => AppSurface(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          container: true,
          child: Text(title, style: Theme.of(context).textTheme.titleLarge),
        ),
        const SizedBox(height: 16),
        child,
      ],
    ),
  );
  @override
  Widget build(BuildContext context) {
    final a = applicant;
    return Scaffold(
      backgroundColor: AppColors.background,
      body: CompanyWorkspaceContent(
        child: ListView(
          padding: const EdgeInsets.symmetric(vertical: 24),
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onBack,
                icon: const Icon(Icons.arrow_back),
                label: const Text('Volver a candidatos'),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              job.displayTitle,
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 8),
            Semantics(
              header: true,
              container: true,
              child: Text(a.fullName, style: AppTextStyles.pageTitle),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 16,
              runSpacing: 8,
              children: [
                SelectableText(a.email),
                Text(a.major ?? 'Formación no indicada'),
                Text(
                  a.statusLabel,
                  style: const TextStyle(
                    color: AppColors.primaryDark,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            if (successStatus != null)
              Padding(
                padding: const EdgeInsets.only(top: 16),
                child: Semantics(
                  liveRegion: true,
                  child: Text('Estado actualizado: ${a.statusLabel}.'),
                ),
              ),
            const SizedBox(height: 24),
            AdaptiveColumns(
              primaryMin: 400,
              secondaryMin: 300,
              primary: _panel(
                context,
                'Perfil compartido',
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (a.internshipEnabled) ...[
                      InternshipPanel(key: ValueKey(a.id), applicationId: a.id, company: true),
                      const SizedBox(height: 24),
                    ],
                    if (a.status != 'WITHDRAWN') CompanyDeclaredAvailability(applicationId: a.id),
                    if (a.academicGradesEnabled && a.status != 'WITHDRAWN') ...[
                      AuthorizedGrades(key: ValueKey(a.id), jobId: job.id, applicationId: a.id),
                      const SizedBox(height: 24),
                    ],
                    Text(
                      'Experiencia',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    SelectableText(
                      a.experience?.trim().isNotEmpty == true
                          ? a.experience!
                          : 'Experiencia no indicada.',
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'Habilidades',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 12),
                    if (a.skills.isEmpty)
                      const Text('No se indicaron habilidades.'),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final skill in a.skills) Chip(label: Text(skill)),
                      ],
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'Preferencias',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    Text(a.preferredCity ?? 'Ubicación no indicada'),
                    Text(
                      a.preferredModalities
                          .map(
                            (m) =>
                                const {
                                  'REMOTE': 'Remoto',
                                  'ON_SITE': 'Presencial',
                                  'HYBRID': 'Híbrido',
                                }[m] ??
                                m,
                          )
                          .join(' · '),
                    ),
                  ],
                ),
              ),
              secondary: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _panel(
                    context,
                    'Decisión de selección',
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          a.isClosed
                              ? 'Este proceso está cerrado.'
                              : 'Actualiza el estado según la revisión del perfil.',
                        ),
                        const SizedBox(height: 16),
                        AppActionButton(
                          focusNode: statusFocus,
                          synchronizeFocus: true,
                          onPressed: a.isClosed ? null : onChange,
                          label: a.isClosed
                              ? 'Proceso cerrado'
                              : 'Cambiar estado',
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Seleccionar no confirma una contratación formal.',
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  _panel(
                    context,
                    'Currículum',
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          a.hasCv || a.cvDocumentId != null
                              ? 'Documento compartido en esta postulación.'
                              : 'Sin currículum adjunto.',
                        ),
                        const SizedBox(height: 16),
                        OutlinedButton.icon(
                          onPressed: a.hasCv || a.cvDocumentId != null
                              ? onCv
                              : null,
                          icon: const Icon(Icons.picture_as_pdf_outlined),
                          label: const Text('Abrir CV privado'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            ApplicationHistorySection(applicationId: a.id, company: true),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}
