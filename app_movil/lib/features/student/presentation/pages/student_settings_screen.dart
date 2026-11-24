import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:package_info_plus/package_info_plus.dart';
import '../../../../core/config/api_config.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme.dart';
import '../../../../core/widgets/dev_connection_sheet.dart';
import '../../../auth/presentation/widgets/privacy_notice_link.dart';
import '../../providers/student_notifications_provider.dart';

final appPackageInfoProvider = FutureProvider<PackageInfo>(
  (ref) => PackageInfo.fromPlatform(),
);

class StudentSettingsScreen extends ConsumerStatefulWidget {
  const StudentSettingsScreen({super.key});
  @override
  ConsumerState<StudentSettingsScreen> createState() =>
      _StudentSettingsScreenState();
}

class _StudentSettingsScreenState extends ConsumerState<StudentSettingsScreen> {
  bool _leaving = false;
  bool _dialogOpen = false;

  Future<void> _logout() async {
    if (_leaving || _dialogOpen) return;
    final token = ref.read(sessionProvider).asData?.value;
    if (token == null || token.isEmpty) return;
    _dialogOpen = true;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('¿Cerrar sesión?'),
        content: const Text(
          'Para volver a entrar necesitarás tu correo y contraseña.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Cerrar sesión'),
          ),
        ],
      ),
    );
    _dialogOpen = false;
    if (confirmed != true || !mounted) return;
    if (ref.read(sessionProvider).asData?.value != token) return;
    setState(() => _leaving = true);
    try {
      final loggedOut = await ref
          .read(sessionProvider.notifier)
          .logoutIfToken(token, revoke: true);
      if (mounted && loggedOut) context.go('/login');
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('No se pudo cerrar sesión. Intenta nuevamente.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _leaving = false);
    }
  }

  Future<void> _about() => showDialog<void>(
    context: context,
    builder: (_) => const _AboutAppDialog(),
  );

  Widget _section(String title, List<Widget> rows) => Padding(
    padding: const EdgeInsets.only(bottom: 22),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4, bottom: 9),
          child: Text(
            title,
            style: AppTextStyles.title.copyWith(color: AppColors.textSecondary),
          ),
        ),
        Card(
          margin: EdgeInsets.zero,
          elevation: 0,
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(color: AppColors.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              for (var i = 0; i < rows.length; i++) ...[
                if (i > 0) const Divider(height: 1, indent: 60),
                rows[i],
              ],
            ],
          ),
        ),
      ],
    ),
  );

  Widget _row(
    IconData icon,
    String title,
    String subtitle,
    VoidCallback onTap, {
    bool destructive = false,
  }) => ListTile(
    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
    leading: Icon(
      icon,
      color: destructive ? AppColors.error : AppColors.primary,
    ),
    title: Text(
      title,
      style: AppTextStyles.title.copyWith(
        color: destructive ? AppColors.error : AppColors.textPrimary,
      ),
    ),
    subtitle: Text(
      subtitle,
      style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
    ),
    trailing: const Icon(Icons.chevron_right_rounded),
    onTap: _leaving ? null : onTap,
  );

  @override
  Widget build(BuildContext context) {
    final notifications = ref.watch(studentNotificationsProvider);
    final unread = notifications.asData?.value.where((n) => !n.isRead).length;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
            .clamp(84.0, 164.0),
        flexibleSpace: SectionBackdrop(
          figure: SectionFigure.settings,
          child: const SizedBox.expand(),
        ),
        title: Text(
          'Configuración',
          softWrap: true,
          style: AppTextStyles.pageTitle,
        ),
        leading: BackButton(
          onPressed: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go('/student-dashboard?tab=profile');
            }
          },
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
                Text('Tu cuenta, a tu manera', style: AppTextStyles.heading2),
                const SizedBox(height: 6),
                const Text(
                  'Gestiona tu acceso y encuentra las opciones que necesitas.',
                ),
                const SizedBox(height: 24),
                _section('Cuenta y seguridad', [
                  _row(
                    Icons.badge_outlined,
                    'Datos de mi cuenta',
                    'Consulta tu información institucional',
                    () => context.push('/student-account'),
                  ),
                  _row(
                    Icons.lock_outline_rounded,
                    'Cambiar contraseña',
                    'Actualiza tu contraseña de acceso',
                    () => context.push('/student-account-security'),
                  ),
                ]),
                _section('Preferencias laborales', [
                  _row(
                    Icons.tune_rounded,
                    'Personalizar oportunidades',
                    'Intereses, modalidades y disponibilidad',
                    () => context.push('/student-preferences'),
                  ),
                ]),
                _section('Notificaciones', [
                  _row(
                    Icons.tune_rounded,
                    'Preferencias de avisos',
                    'Elige avisos en la app y por correo',
                    () => context.push('/student-notification-preferences'),
                  ),
                  _row(
                    Icons.notifications_none_rounded,
                    'Mis notificaciones',
                    unread == null
                        ? 'Consulta tus avisos y novedades'
                        : unread == 0
                        ? 'Estás al día con tus avisos'
                        : '$unread sin leer',
                    () => context.push('/student-notifications'),
                  ),
                ]),
                _section('Ayuda y privacidad', [
                  _row(
                    Icons.help_outline_rounded,
                    'Guía de uso',
                    'Conoce los pasos y cómo continuar',
                    () => context.push('/student-help'),
                  ),
                  _row(
                    Icons.privacy_tip_outlined,
                    'Privacidad del piloto',
                    'Consulta el aviso vigente',
                    () => showPilotPrivacyNotice(context),
                  ),
                ]),
                _section('Acerca de', [
                  _row(
                    Icons.info_outline_rounded,
                    'Acerca de UAM Connect',
                    'Información y versión de la aplicación',
                    _about,
                  ),
                ]),
                if (kDebugMode)
                  _section('Desarrollo', [
                    _row(
                      Icons.lan_outlined,
                      'Conexión de desarrollo',
                      ApiConfig.baseUrl,
                      () async {
                        await showDevConnectionSheet(context);
                        if (mounted) setState(() {});
                      },
                    ),
                  ]),
                _section('Sesión', [
                  _row(
                    Icons.logout_rounded,
                    _leaving ? 'Cerrando sesión…' : 'Cerrar sesión',
                    'Salir de tu cuenta en este dispositivo',
                    _logout,
                    destructive: true,
                  ),
                ]),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AboutAppDialog extends ConsumerWidget {
  const _AboutAppDialog();
  @override
  Widget build(BuildContext context, WidgetRef ref) => AlertDialog(
    title: const Text('Acerca de UAM Connect'),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Conecta a estudiantes y egresados con oportunidades laborales y pasantías. Completa tu perfil, explora ofertas y da seguimiento a tus postulaciones.',
          ),
          const SizedBox(height: 16),
          ref
              .watch(appPackageInfoProvider)
              .when(
                loading: () => const Text('Consultando versión…'),
                error: (_, _) => TextButton(
                  onPressed: () => ref.invalidate(appPackageInfoProvider),
                  child: const Text('Reintentar consultar versión'),
                ),
                data: (info) => Text(
                  'Versión ${info.version}\nCompilación ${info.buildNumber}',
                ),
              ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cerrar'),
      ),
    ],
  );
}
