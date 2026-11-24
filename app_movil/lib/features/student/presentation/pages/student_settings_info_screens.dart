import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/utils/masked_email.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../providers/student_profile_provider.dart';

class StudentAccountScreen extends ConsumerWidget {
  const StudentAccountScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: AppBar(
      toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
          .clamp(84.0, 164.0),
      flexibleSpace: SectionBackdrop(
        figure: SectionFigure.settings,
        child: const SizedBox.expand(),
      ),
      title: Text('Mi cuenta', softWrap: true, style: AppTextStyles.pageTitle),
      leading: BackButton(
        onPressed: () => context.popOrGo('/student-settings'),
      ),
    ),
    body: StudentDetailContent(
      maxWidth: 800,
      child: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: SafeArea(
          child: ref
              .watch(studentProfileProvider)
              .when(
                loading: () =>
                    const ContentSkeleton(layout: SkeletonLayout.profile),
                error: (_, _) => Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text('No se pudo cargar tu cuenta.'),
                        TextButton(
                          onPressed: () =>
                              ref.invalidate(studentProfileProvider),
                          child: const Text('Reintentar'),
                        ),
                      ],
                    ),
                  ),
                ),
                data: (p) => ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: AppColors.primarySurface,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.verified_user_outlined,
                            color: AppColors.primary,
                            size: 30,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            '${p.firstName} ${p.lastName}',
                            style: AppTextStyles.heading2,
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            'Tu identidad institucional se conserva protegida. Los cambios laborales se gestionan desde tu perfil.',
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                    for (final entry in <String, String>{
                      'Nombre': '${p.firstName} ${p.lastName}'.trim(),
                      'Correo': maskedEmail(p.email),
                      'CIF': p.cif,
                      'Carrera': p.major,
                      'Condición académica': switch (p.role) {
                        'STUDENT' => 'Estudiante',
                        'ALUMNI' => 'Egresado',
                        _ => '',
                      },
                      'Estado de aprobación': switch (p.approvalStatus) {
                        'APPROVED' => 'Aprobado',
                        'PENDING' => 'Pendiente de aprobación',
                        'REJECTED' => 'Rechazado',
                        _ => '',
                      },
                    }.entries)
                      Card(
                        elevation: 0,
                        color: Colors.white.withValues(alpha: .84),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: ListTile(
                          leading: Icon(switch (entry.key) {
                            'Correo' => Icons.alternate_email,
                            'CIF' => Icons.badge_outlined,
                            'Carrera' => Icons.school_outlined,
                            _ => Icons.person_outline,
                          }, color: AppColors.primary),
                          title: Text(entry.key, style: AppTextStyles.title),
                          subtitle: SelectableText(
                            entry.value.isEmpty ? 'No disponible' : entry.value,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
        ),
      ),
    ),
  );
}

class StudentHelpScreen extends StatelessWidget {
  const StudentHelpScreen({super.key});
  static const topics = <String, String>{
    'Registro y aprobación':
        'Ingresa tu CIF y el correo asociado a tu registro institucional. Confirma el código del correo y revisa tus datos. Si eres egresado, tu cuenta puede requerir aprobación antes de postular. Confirmar el correo no sustituye esa aprobación.',
    'Perfil y CV':
        'En Mi Perfil puedes editar habilidades, idiomas, disponibilidad y departamento, además de experiencias o proyectos. Usa un CV en PDF, DOCX, JPG, JPEG o PNG de hasta 5 MB. Puedes abrirlo, reemplazarlo o eliminarlo del perfil.',
    'Búsqueda y Guardadas':
        'Explora Vacantes y combina sus filtros para encontrar oportunidades. Para mí utiliza la información de tu perfil. Guarda las ofertas que quieras revisar y compara dos oportunidades. Una oferta cerrada puede dejar de aceptar postulaciones.',
    'Postulación':
        'Revisa las condiciones publicadas y confirma el CV antes de postular. Si la oportunidad cambia, revisa su nueva versión. Si la confirmación queda pendiente, usa Resolver en Mis Apps para consultar el resultado sin crear otro envío.',
    'Seguimiento':
        'Consulta Mis Apps y el historial para conocer los cambios de estado. Sólo puedes reemplazar el CV de una postulación o retirarla mientras esté Recibida. El retiro es permanente: no podrás volver a postular a esa oportunidad. Cambiar el CV del perfil no modifica documentos históricos.',
    'Recuperar el acceso':
        'Desde Iniciar sesión, elige la recuperación de contraseña y sigue el código enviado a tu correo. Desde Configuración puedes cambiar tu contraseña actual; después tendrás que iniciar sesión nuevamente. Nunca compartas tu contraseña ni tus códigos.',
  };
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
          .clamp(84.0, 164.0),
      flexibleSpace: SectionBackdrop(
        figure: SectionFigure.settings,
        child: const SizedBox.expand(),
      ),
      title: Text(
        'Guía de uso',
        softWrap: true,
        style: AppTextStyles.pageTitle,
      ),
      leading: BackButton(
        onPressed: () => context.popOrGo('/student-settings'),
      ),
    ),
    body: StudentDetailContent(
      maxWidth: 800,
      child: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(22),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(
                      Icons.explore_outlined,
                      color: AppColors.primary,
                      size: 32,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Tu recorrido, paso a paso',
                      style: AppTextStyles.heading2,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Abre el tema que necesitas y continúa a tu ritmo. Puedes consultar esta guía sin conexión.',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              for (final topic in topics.entries)
                Card(
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: ExpansionTile(
                    leading: const Icon(
                      Icons.help_outline_rounded,
                      color: AppColors.primary,
                    ),
                    key: PageStorageKey(topic.key),
                    title: Text(topic.key, style: AppTextStyles.title),
                    subtitle: Text(
                      'Paso ${topics.keys.toList().indexOf(topic.key) + 1}',
                      style: AppTextStyles.caption,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                    collapsedShape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                    backgroundColor: AppColors.primarySurface.withValues(
                      alpha: .3,
                    ),
                    childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
                    children: [Text(topic.value)],
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  );
}
