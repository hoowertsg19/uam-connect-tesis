import '../../../../core/navigation_back.dart';
import '../widgets/student_detail_content.dart';
import '../widgets/v2_participant_job_compare.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../widgets/public_company_link.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../data/student_recommendation_model.dart';
import 'student_vacancies_screen.dart' show catalogSalary, catalogDate;

class StudentJobCompareScreen extends StatelessWidget {
  const StudentJobCompareScreen({
    super.key,
    required this.jobs,
    required this.previous,
    this.useWebV2,
  });
  final List<StudentRecommendedJob?> jobs;
  final List<StudentRecommendedJob> previous;
  final bool? useWebV2;

  @override
  Widget build(BuildContext context) {
    if (useWebV2 ?? kIsWeb) {
      return V2ParticipantJobCompareView(jobs: jobs, previous: previous);
    }
    return Scaffold(
    backgroundColor: AppColors.background,
    appBar: AppBar(
      title: const Text('Comparar ofertas'),
      leading: kIsWeb
          ? BackButton(
              onPressed: () => context.popOrGo(
                '/student-dashboard?tab=vacancies&view=explore',
              ),
            )
          : null,
      toolbarHeight: kIsWeb
          ? null
          : (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12).clamp(
              84.0,
              164.0,
            ),
    ),
    body: SectionBackdrop(
      figure: SectionFigure.applications,
      child: jobs.length != 2 || previous.length != 2
          ? const Center(
              child: Text('Selecciona dos ofertas para compararlas.'),
            )
          : StudentDetailContent(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final stacked =
                      constraints.maxWidth < (kIsWeb ? 600 : 360) ||
                      MediaQuery.textScalerOf(context).scale(14) > 21;
                  Widget values(List<Widget> children) => stacked
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            for (var i = 0; i < children.length; i++)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 12),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    _number(i),
                                    const SizedBox(width: 10),
                                    Expanded(child: children[i]),
                                  ],
                                ),
                              ),
                          ],
                        )
                      : Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(child: children[0]),
                            const SizedBox(width: 18),
                            Expanded(child: children[1]),
                          ],
                        );
                  return ListView(
                    padding: const EdgeInsets.all(18),
                    children: [
                      Text(
                        'Dos opciones, una decisión más clara',
                        style: AppTextStyles.heading2,
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Compara las condiciones actuales. Cada oferta conserva su número durante el recorrido.',
                        style: AppTextStyles.body.copyWith(
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 18),
                      values([
                        for (var i = 0; i < 2; i++)
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: .86),
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(
                                color: AppColors.primary.withValues(alpha: .18),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _number(i),
                                const SizedBox(height: 10),
                                Text(
                                  jobs[i]?.title ?? previous[i].title,
                                  style: AppTextStyles.title,
                                ),
                                const SizedBox(height: 5),
                                PublicCompanyLink(
                                  companyId:
                                      jobs[i]?.companyId ??
                                      previous[i].companyId,
                                  name:
                                      jobs[i]?.companyName ??
                                      previous[i].companyName,
                                  child: Text(
                                    jobs[i]?.companyName ??
                                        previous[i].companyName,
                                    style: AppTextStyles.body,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  jobs[i] == null
                                      ? 'No disponible'
                                      : jobs[i]!.isAcceptingApplications
                                      ? 'Recibe postulaciones'
                                      : 'No recibe postulaciones',
                                  style: AppTextStyles.caption.copyWith(
                                    color: AppColors.primaryDark,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ]),
                      const SizedBox(height: 18),
                      for (final field in [
                        'Modalidad',
                        'Ubicación',
                        'Remuneración',
                        'Horario',
                        'Cierre',
                        'Requisitos',
                      ])
                        Card(
                          margin: const EdgeInsets.only(bottom: 12),
                          elevation: 0,
                          color: Colors.white.withValues(alpha: .86),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                            side: BorderSide(color: AppColors.border),
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text(
                                  field,
                                  style: AppTextStyles.title.copyWith(
                                    color: AppColors.primary,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                values([
                                  for (var i = 0; i < 2; i++)
                                    SelectableText(
                                      _value(field, jobs[i], previous[i]),
                                      style: AppTextStyles.body,
                                    ),
                                ]),
                              ],
                            ),
                          ),
                        ),
                      values([
                        for (var i = 0; i < 2; i++)
                          FilledButton.icon(
                            onPressed: jobs[i] == null
                                ? null
                                : () => context.push(
                                    '/student-job-detail/${Uri.encodeComponent(jobs[i]!.id)}',
                                    extra: jobs[i],
                                  ),
                            icon: const Icon(Icons.open_in_new, size: 16),
                            label: Text('Ver oferta ${i + 1}'),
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
  Widget _number(int i) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
    decoration: BoxDecoration(
      color: AppColors.primarySurface,
      borderRadius: BorderRadius.circular(9),
    ),
    child: Text(
      'Opción ${i + 1}',
      style: AppTextStyles.poppins(
        size: 11,
        weight: FontWeight.w700,
        color: AppColors.primaryDark,
      ),
    ),
  );
  String _value(
    String field,
    StudentRecommendedJob? job,
    StudentRecommendedJob old,
  ) {
    if (job == null) {
      return field == 'Puesto'
          ? old.title
          : field == 'Estado'
          ? 'Ya no está disponible'
          : 'No disponible';
    }
    final value = switch (field) {
      'Puesto' => job.title,
      'Empresa' => job.companyName,
      'Estado' =>
        job.isAcceptingApplications
            ? 'Recibe postulaciones'
            : 'No recibe postulaciones',
      'Modalidad' => job.modality,
      'Ubicación' => job.location,
      'Horario' => job.scheduleDisplay,
      'Remuneración' => catalogSalary(job),
      'Requisitos' => job.requirements,
      'Cierre' => catalogDate(job.applicationDeadline),
      _ => '',
    };
    return value.trim().isEmpty ? 'No especificado' : value;
  }
}
