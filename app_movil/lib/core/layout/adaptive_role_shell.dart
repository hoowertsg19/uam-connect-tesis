import 'package:flutter/material.dart';

import '../motion.dart';
import '../theme/app_adaptive_theme.dart';
import '../theme/app_adaptive_tokens.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../widgets/app_section_navigation.dart';
import 'adaptive_content.dart';
import 'app_breakpoints.dart';

/// Las páginas existentes administran su propio scroll y encabezado.
class AdaptiveRoleShell extends StatelessWidget {
  const AdaptiveRoleShell({
    super.key,
    required this.roleLabel,
    required this.destinations,
    required this.selected,
    required this.onSelected,
    required this.compactNavigation,
    required this.child,
  });

  final String roleLabel;
  final List<AppSectionDestination> destinations;
  final int selected;
  final ValueChanged<int> onSelected;
  final Widget compactNavigation;
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = AppWidth.fromWidth(constraints.maxWidth);
      final isCompany = roleLabel.toLowerCase().contains('empresa');
      final navigation = Theme(
        data: AppAdaptiveTheme.data(
          width,
          reducedMotion: AppMotion.reduced(context),
        ),
        child: Semantics(
          container: true,
          explicitChildNodes: true,
          label: 'Navegación de $roleLabel',
          child: FocusTraversalGroup(
            child: AppSectionNavigation(
              width: width,
              destinations: destinations,
              selected: selected,
              onSelected: onSelected,
              materialRail: true,
            ),
          ),
        ),
      );
      final side = width.index >= AppWidth.expanded.index;
      // Una sola posición para child: el Navigator sobrevive al resize.
      return Scaffold(
        backgroundColor: AppColors.background,
        bottomNavigationBar: width == AppWidth.compact
            ? compactNavigation
            : null,
        body: SafeArea(
          child: Column(
            children: [
              if (width == AppWidth.medium)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: navigation,
                  ),
                ),
              Expanded(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (width == AppWidth.expanded)
                      Material(
                        color: AppColors.surface,
                        child: SizedBox(
                          width: AppAdaptiveTokens.rail,
                          child: Column(
                            children: [
                              const SizedBox(height: 16),
                              Image.asset(
                                'assets/logos/logo.png',
                                width: 36,
                                height: 36,
                                excludeFromSemantics: true,
                              ),
                              const SizedBox(height: 8),
                              Expanded(child: navigation),
                            ],
                          ),
                        ),
                      ),
                    if (width == AppWidth.wide)
                      Material(
                        color: AppColors.surface,
                        child: SingleChildScrollView(
                          padding: const EdgeInsets.symmetric(vertical: 20),
                          child: SizedBox(
                            width: AppAdaptiveTokens.sidebar,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 20,
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Image.asset(
                                        isCompany
                                            ? 'assets/logos/logo_for_business.png'
                                            : 'assets/logos/logo_secundario.png',
                                        width: isCompany ? 156 : 136,
                                        height: isCompany ? 68 : 64,
                                        fit: BoxFit.cover,
                                        alignment: Alignment.centerLeft,
                                        excludeFromSemantics: true,
                                      ),
                                      const SizedBox(height: 16),
                                      Text(
                                        isCompany
                                            ? 'ESPACIO EMPRESA'
                                            : 'MI ESPACIO',
                                        style: AppTextStyles.poppins(
                                          size: 11,
                                          weight: FontWeight.w600,
                                          color:
                                              AppAdaptiveTokens.v2ActionContrast,
                                          letterSpacing: 0.9,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        roleLabel,
                                        style: AppAdaptiveTheme.data(
                                          width,
                                        ).textTheme.titleMedium,
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 16),
                                navigation,
                                const SizedBox(height: 16),
                                Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                  ),
                                  child: ExcludeSemantics(
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 10,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppAdaptiveTokens.v2SurfaceSoft,
                                        borderRadius: BorderRadius.circular(12),
                                        border: Border.all(
                                          color:
                                              AppAdaptiveTokens.v2SidebarBorder,
                                        ),
                                      ),
                                      child: Row(
                                        children: [
                                          const Icon(
                                            Icons.verified_user_outlined,
                                            size: 16,
                                            color: AppAdaptiveTokens
                                                .v2ActionContrast,
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Text(
                                              isCompany
                                                  ? 'Cuenta empresarial protegida.'
                                                  : 'Sesión privada por pestaña.',
                                              style: AppTextStyles.poppins(
                                                size: 11,
                                                color:
                                                    AppAdaptiveTokens.v2Muted,
                                                height: 1.3,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    if (side)
                      const VerticalDivider(
                        width: 1,
                        thickness: 1,
                        color: AppAdaptiveTokens.v2SidebarBorder,
                      ),
                    Expanded(
                      key: const ValueKey('role-content'),
                      child: AdaptiveContent(
                        withGutter: false,
                        maxWidth: AppAdaptiveTokens.content,
                        // La barrera de la ruta anidada debe ocultar solo
                        // los nodos de su Navigator, no la navegación lateral.
                        child: Semantics(
                          container: true,
                          explicitChildNodes: true,
                          child: child,
                        ),
                      ),
                    ),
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
