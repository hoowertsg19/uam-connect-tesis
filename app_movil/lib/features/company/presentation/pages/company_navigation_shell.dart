import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/widgets/animated_bottom_nav_bar.dart';
import '../../../../core/layout/adaptive_role_shell.dart';
import '../../../../core/widgets/app_section_navigation.dart';
import '../../providers/company_jobs_provider.dart';

/// La barra permanece montada al cambiar de ruta, conservando sus animaciones.
class CompanyNavigationShell extends ConsumerWidget {
  const CompanyNavigationShell({
    super.key,
    required this.location,
    required this.child,
  });
  final String location;
  final Widget child;
  static const destinations = <int, String>{
    0: '/company-dashboard',
    1: '/company-vacancies',
    3: '/company-notifications',
    4: '/company-profile',
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final section = location.startsWith('/company-vacancies/')
        ? '/company-vacancies'
        : location;
    final compact = AnimatedBottomNavBar(
      currentIndex: destinations.entries
          .firstWhere(
            (entry) => entry.value == section,
            orElse: () => destinations.entries.first,
          )
          .key,
      badgeCount: ref.watch(draftJobsCountProvider),
      onTap: (index) {
        final target = destinations[index]!;
        if (target == location) return;
        context.go(target);
      },
    );
    if (!kIsWeb) return Scaffold(body: child, bottomNavigationBar: compact);
    const urls = [
      '/company-dashboard',
      '/company-vacancies',
      '/company-notifications',
      '/company-profile',
      '/company-reports',
      '/company-settings',
    ];
    return AdaptiveRoleShell(
      roleLabel: 'Empresas',
      destinations: const [
        AppSectionDestination('Inicio', Icons.home_outlined),
        AppSectionDestination('Vacantes', Icons.work_outline),
        AppSectionDestination('Avisos', Icons.notifications_none),
        AppSectionDestination('Perfil', Icons.business_outlined),
        AppSectionDestination('Reportes', Icons.bar_chart_outlined),
        AppSectionDestination('Ajustes', Icons.settings_outlined),
      ],
      selected: urls.indexOf(section).clamp(0, urls.length - 1),
      onSelected: (index) {
        if (urls[index] != location) context.go(urls[index]);
      },
      compactNavigation: compact,
      child: child,
    );
  }
}
