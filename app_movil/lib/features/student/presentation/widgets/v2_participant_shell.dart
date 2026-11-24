import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/web_route_policy.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_section_navigation.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/participant_photo.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Destinos principales de la barra lateral V2 del participante (Figma 13 / 11).
const List<AppSectionDestination> v2ParticipantMainDestinations = [
  AppSectionDestination('Inicio', Icons.grid_view_outlined),
  AppSectionDestination('Vacantes', Icons.work_outline_rounded),
  AppSectionDestination('Postulaciones', Icons.description_outlined),
  AppSectionDestination('Mi perfil', Icons.person_outline_rounded),
  AppSectionDestination('Notificaciones', Icons.notifications_none_rounded),
];

/// Destinos secundarios de pie para el espacio de participante.
const List<AppSectionDestination> v2ParticipantFooterDestinations = [
  AppSectionDestination('Configuración', Icons.settings_outlined),
  AppSectionDestination('Centro de ayuda', Icons.help_outline_rounded),
];

/// Shell persistente Web V2 del participante (sidebar blanca + topbar + drawer/rail adaptativo).
/// Preserva la navegación móvil nativa intacta cuando la ruta no está en modo Web V2.
class V2ParticipantWorkspaceShell extends StatefulWidget {
  const V2ParticipantWorkspaceShell({
    super.key,
    required this.selectedSection,
    required this.onSelectSection,
    required this.onSelectNotifications,
    required this.onSelectSettings,
    required this.onSelectHelp,
    required this.breadcrumb,
    required this.child,
    this.userFirstName = '',
    this.userLastName = '',
    this.userPictureUrl,
    this.unreadNotifications = 0,
    this.savedCount = 0,
    this.maxContentWidth = AppAdaptiveTokens.content,
    this.wrapInScroll = false,
    this.privacyFooterText,
  });

  /// Índice activo dentro de [v2ParticipantMainDestinations] (0..4).
  final int selectedSection;
  final ValueChanged<int> onSelectSection;
  final VoidCallback onSelectNotifications;
  final VoidCallback onSelectSettings;
  final VoidCallback onSelectHelp;

  /// Migas de pan mostradas en la topbar, ej. `UAM CONNECT / MI ESPACIO / INICIO`.
  final String breadcrumb;
  final Widget child;
  final String userFirstName;
  final String userLastName;
  final String? userPictureUrl;
  final int unreadNotifications;
  final int savedCount;
  final double maxContentWidth;
  final bool wrapInScroll;
  final String? privacyFooterText;

  @override
  State<V2ParticipantWorkspaceShell> createState() =>
      _V2ParticipantWorkspaceShellState();
}

class _V2ParticipantWorkspaceShellState
    extends State<V2ParticipantWorkspaceShell> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();

  String get _fullName {
    final first = widget.userFirstName.trim();
    final last = widget.userLastName.trim();
    final combined = '$first $last'.trim();
    return combined.isEmpty ? 'Participante UAM' : combined;
  }

  String get _initials => participantInitials(
    widget.userFirstName,
    widget.userLastName,
  );

  void _handleMainDestination(int index, {bool closeDrawer = false}) {
    if (closeDrawer) {
      Navigator.of(context).maybePop();
    }
    if (index == 4) {
      widget.onSelectNotifications();
      return;
    }
    widget.onSelectSection(index);
  }

  void _handleFooterDestination(int index, {bool closeDrawer = false}) {
    if (closeDrawer) {
      Navigator.of(context).maybePop();
    }
    if (index == 0) {
      widget.onSelectSettings();
    } else {
      widget.onSelectHelp();
    }
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        final appWidth = AppWidth.fromWidth(width);
        final isCompact = appWidth == AppWidth.compact;
        final isMedium = appWidth == AppWidth.medium;
        final isExpanded = appWidth == AppWidth.expanded;
        final showDrawerLayout = isCompact || isMedium;

        final content = widget.wrapInScroll
            ? SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  appWidth.gutter,
                  isCompact ? 16 : 24,
                  appWidth.gutter,
                  28,
                ),
                child: Align(
                  alignment: Alignment.topCenter,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: widget.maxContentWidth),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        widget.child,
                        if (widget.privacyFooterText != null) ...[
                          const SizedBox(height: 22),
                          V2ParticipantPrivacyFooter(
                            text: widget.privacyFooterText!,
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              )
            : widget.child;

        if (showDrawerLayout) {
          return Scaffold(
            key: _scaffoldKey,
            backgroundColor: AppAdaptiveTokens.v2Canvas,
            drawer: Drawer(
              width: 268,
              backgroundColor: AppColors.surface,
              child: SafeArea(
                child: V2RoleSidebar.participant(
                  destinations: v2ParticipantMainDestinations,
                  selected: widget.selectedSection.clamp(0, 4),
                  onSelected: (i) =>
                      _handleMainDestination(i, closeDrawer: true),
                  footerDestinations: v2ParticipantFooterDestinations,
                  onFooterSelected: (i) =>
                      _handleFooterDestination(i, closeDrawer: true),
                  privacyNote: 'Sesión privada por pestaña',
                ),
              ),
            ),
            body: SafeArea(
              child: Column(
                children: [
                  _V2ParticipantTopBar(
                    compactLogoOnly: isCompact,
                    showMenuButton: true,
                    onMenuPressed: () =>
                        _scaffoldKey.currentState?.openDrawer(),
                    breadcrumb: widget.breadcrumb,
                    fullName: _fullName,
                    initials: _initials,
                    pictureUrl: widget.userPictureUrl,
                    unreadNotifications: widget.unreadNotifications,
                    onTapHelp: widget.onSelectHelp,
                    onTapNotifications: widget.onSelectNotifications,
                    onTapProfile: () => widget.onSelectSection(3),
                  ),
                  Expanded(child: content),
                ],
              ),
            ),
            bottomNavigationBar: isCompact
                ? _V2CompactParticipantBottomNav(
                    selectedIndex: widget.selectedSection.clamp(0, 3),
                    savedCount: widget.savedCount,
                    onSelected: widget.onSelectSection,
                  )
                : null,
          );
        }

        return Scaffold(
          backgroundColor: AppAdaptiveTokens.v2Canvas,
          body: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (isExpanded)
                _V2CompactParticipantRail(
                  selected: widget.selectedSection.clamp(0, 4),
                  unreadNotifications: widget.unreadNotifications,
                  onSelectMain: (i) => _handleMainDestination(i),
                  onSelectFooter: (i) => _handleFooterDestination(i),
                )
              else
                V2RoleSidebar.participant(
                  destinations: v2ParticipantMainDestinations,
                  selected: widget.selectedSection.clamp(0, 4),
                  onSelected: (i) => _handleMainDestination(i),
                  footerDestinations: v2ParticipantFooterDestinations,
                  onFooterSelected: (i) => _handleFooterDestination(i),
                  privacyNote: 'Sesión privada por pestaña',
                ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _V2ParticipantTopBar(
                      compactLogoOnly: false,
                      showMenuButton: false,
                      breadcrumb: widget.breadcrumb,
                      fullName: _fullName,
                      initials: _initials,
                      pictureUrl: widget.userPictureUrl,
                      unreadNotifications: widget.unreadNotifications,
                      onTapHelp: widget.onSelectHelp,
                      onTapNotifications: widget.onSelectNotifications,
                      onTapProfile: () => widget.onSelectSection(3),
                    ),
                    Expanded(child: content),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _V2CompactParticipantRail extends StatelessWidget {
  const _V2CompactParticipantRail({
    required this.selected,
    required this.unreadNotifications,
    required this.onSelectMain,
    required this.onSelectFooter,
  });

  final int selected;
  final int unreadNotifications;
  final ValueChanged<int> onSelectMain;
  final ValueChanged<int> onSelectFooter;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 76,
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          right: BorderSide(color: AppAdaptiveTokens.v2SidebarBorder),
        ),
      ),
      child: Column(
        children: [
          const SizedBox(height: 18),
          Image.asset(
            'assets/logos/logo.png',
            width: 36,
            height: 36,
            fit: BoxFit.contain,
            excludeFromSemantics: true,
          ),
          const SizedBox(height: 20),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Column(
                children: [
                  for (var i = 0; i < v2ParticipantMainDestinations.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: _RailIconButton(
                        label: v2ParticipantMainDestinations[i].label,
                        icon: v2ParticipantMainDestinations[i].icon,
                        selected: i == selected,
                        badgeCount: i == 4 ? unreadNotifications : 0,
                        onPressed: () => onSelectMain(i),
                      ),
                    ),
                ],
              ),
            ),
          ),
          const Divider(height: 1, color: AppAdaptiveTokens.v2SidebarBorder),
          const SizedBox(height: 10),
          for (var i = 0; i < v2ParticipantFooterDestinations.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: _RailIconButton(
                label: v2ParticipantFooterDestinations[i].label,
                icon: v2ParticipantFooterDestinations[i].icon,
                selected: false,
                onPressed: () => onSelectFooter(i),
              ),
            ),
          const SizedBox(height: 12),
        ],
      ),
    );
  }
}

class _RailIconButton extends StatelessWidget {
  const _RailIconButton({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onPressed,
    this.badgeCount = 0,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onPressed;
  final int badgeCount;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: Tooltip(
        message: label,
        child: Material(
          color: selected
              ? AppAdaptiveTokens.v2SidebarActive
              : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              width: 48,
              height: 48,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  Icon(
                    icon,
                    size: 21,
                    color: selected
                        ? AppAdaptiveTokens.v2ActionContrast
                        : AppAdaptiveTokens.v2Muted,
                  ),
                  if (badgeCount > 0)
                    Positioned(
                      top: 9,
                      right: 9,
                      child: Container(
                        width: 8,
                        height: 8,
                        decoration: const BoxDecoration(
                          color: AppAdaptiveTokens.v2Brand,
                          shape: BoxShape.circle,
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
}

class _V2ParticipantTopBar extends StatelessWidget {
  const _V2ParticipantTopBar({
    required this.compactLogoOnly,
    required this.showMenuButton,
    required this.breadcrumb,
    required this.fullName,
    required this.initials,
    required this.unreadNotifications,
    required this.onTapHelp,
    required this.onTapNotifications,
    required this.onTapProfile,
    this.onMenuPressed,
    this.pictureUrl,
  });

  final bool compactLogoOnly;
  final bool showMenuButton;
  final VoidCallback? onMenuPressed;
  final String breadcrumb;
  final String fullName;
  final String initials;
  final String? pictureUrl;
  final int unreadNotifications;
  final VoidCallback onTapHelp;
  final VoidCallback onTapNotifications;
  final VoidCallback onTapProfile;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(minHeight: compactLogoOnly ? 60 : 76),
      padding: EdgeInsets.symmetric(
        horizontal: compactLogoOnly ? 12 : 28,
        vertical: 10,
      ),
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(bottom: BorderSide(color: Color(0xFFDEE9EA))),
      ),
      child: Row(
        children: [
          if (showMenuButton)
            IconButton(
              tooltip: 'Abrir menú de navegación',
              onPressed: onMenuPressed,
              icon: const Icon(
                Icons.menu_rounded,
                color: AppAdaptiveTokens.v2Ink,
              ),
            ),
          if (compactLogoOnly)
            Expanded(
              child: Center(
                child: Image.asset(
                  'assets/logos/logo_secundario.png',
                  height: 36,
                  fit: BoxFit.contain,
                  excludeFromSemantics: true,
                ),
              ),
            )
          else
            Expanded(
              child: Text(
                breadcrumb,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w500,
                  color: const Color(0xFF627D86),
                  letterSpacing: 0.4,
                ),
              ),
            ),
          if (!compactLogoOnly) ...[
            IconButton(
              tooltip: 'Centro de ayuda',
              onPressed: onTapHelp,
              icon: const Icon(
                Icons.help_outline_rounded,
                size: 20,
                color: AppAdaptiveTokens.v2Muted,
              ),
            ),
            const SizedBox(width: 2),
          ],
          _NotificationBellButton(
            unreadCount: unreadNotifications,
            onPressed: onTapNotifications,
          ),
          if (!compactLogoOnly) ...[
            const SizedBox(width: 10),
            InkWell(
              onTap: onTapProfile,
              borderRadius: BorderRadius.circular(999),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _ParticipantAvatar(
                      initials: initials,
                      pictureUrl: pictureUrl,
                    ),
                    const SizedBox(width: 10),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 180),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            fullName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTextStyles.poppins(
                              size: 13,
                              weight: FontWeight.w600,
                              color: AppAdaptiveTokens.v2HeadingInk,
                            ),
                          ),
                          Text(
                            'Participante UAM',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTextStyles.poppins(
                              size: 11,
                              color: const Color(0xFF627D86),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _NotificationBellButton extends StatelessWidget {
  const _NotificationBellButton({
    required this.unreadCount,
    required this.onPressed,
  });

  final int unreadCount;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final badgeLabel = unreadCount > 99 ? '99+' : '$unreadCount';
    return Semantics(
      button: true,
      label: unreadCount > 0
          ? 'Notificaciones ($unreadCount sin leer)'
          : 'Notificaciones',
      child: IconButton(
        tooltip: 'Notificaciones',
        onPressed: onPressed,
        icon: Stack(
          clipBehavior: Clip.none,
          children: [
            const Icon(
              Icons.notifications_none_rounded,
              size: 22,
              color: AppAdaptiveTokens.v2Ink,
            ),
            if (unreadCount > 0)
              Positioned(
                right: -5,
                top: -4,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4.5,
                    vertical: 1,
                  ),
                  decoration: BoxDecoration(
                    color: AppAdaptiveTokens.v2Brand,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    badgeLabel,
                    style: AppTextStyles.poppins(
                      size: 9.5,
                      weight: FontWeight.w700,
                      color: AppColors.surface,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _ParticipantAvatar extends ConsumerWidget {
  const _ParticipantAvatar({
    required this.initials,
    this.pictureUrl,
  });

  final String initials;
  final String? pictureUrl;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final image = participantPhoto(pictureUrl, ref.watch(sessionProvider).asData?.value);
    return Container(
      width: 39,
      height: 39,
      decoration: const BoxDecoration(
        color: AppAdaptiveTokens.v2SidebarActive,
        shape: BoxShape.circle,
      ),
      alignment: Alignment.center,
      clipBehavior: Clip.antiAlias,
      child: image != null
          ? Image(
              image: image,
              width: 39,
              height: 39,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => _InitialsText(initials: initials),
            )
          : _InitialsText(initials: initials),
    );
  }
}

class _InitialsText extends StatelessWidget {
  const _InitialsText({required this.initials});

  final String initials;

  @override
  Widget build(BuildContext context) {
    return Text(
      initials,
      style: AppTextStyles.poppins(
        size: 13,
        weight: FontWeight.w700,
        color: AppAdaptiveTokens.v2DeepDark,
      ),
    );
  }
}

class _V2CompactParticipantBottomNav extends StatelessWidget {
  const _V2CompactParticipantBottomNav({
    required this.selectedIndex,
    required this.savedCount,
    required this.onSelected,
  });

  final int selectedIndex;
  final int savedCount;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          top: BorderSide(color: AppAdaptiveTokens.v2SidebarBorder),
        ),
      ),
      child: NavigationBar(
        selectedIndex: selectedIndex,
        backgroundColor: AppColors.surface,
        indicatorColor: AppAdaptiveTokens.v2SidebarActive,
        height: 68,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: onSelected,
        destinations: [
          const NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(
              Icons.home_rounded,
              color: AppAdaptiveTokens.v2ActionContrast,
            ),
            label: 'Inicio',
          ),
          NavigationDestination(
            icon: Badge(
              isLabelVisible: savedCount > 0,
              label: Text('$savedCount'),
              backgroundColor: AppAdaptiveTokens.v2Brand,
              child: const Icon(Icons.work_outline_rounded),
            ),
            selectedIcon: const Icon(
              Icons.work_rounded,
              color: AppAdaptiveTokens.v2ActionContrast,
            ),
            label: 'Vacantes',
          ),
          const NavigationDestination(
            icon: Icon(Icons.assignment_outlined),
            selectedIcon: Icon(
              Icons.assignment_rounded,
              color: AppAdaptiveTokens.v2ActionContrast,
            ),
            label: 'Historial',
          ),
          const NavigationDestination(
            icon: Icon(Icons.person_outline_rounded),
            selectedIcon: Icon(
              Icons.person_rounded,
              color: AppAdaptiveTokens.v2ActionContrast,
            ),
            label: 'Perfil',
          ),
        ],
      ),
    );
  }
}

/// Banner menta reutilizable en catálogo, detalle, comparador y empresa (PAR-02..PAR-06).
class V2ParticipantMintBanner extends StatelessWidget {
  const V2ParticipantMintBanner({
    super.key,
    required this.eyebrow,
    required this.title,
    this.trailing,
  });

  final String eyebrow;
  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.sizeOf(context).width < 600;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 18 : 28,
        vertical: compact ? 18 : 22,
      ),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2Tint,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final stack = constraints.maxWidth < 560 && trailing != null;
          final textBlock = Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                eyebrow,
                style: AppTextStyles.poppins(
                  size: 11,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2ActionContrast,
                  letterSpacing: 0.7,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                title,
                style: AppTextStyles.poppins(
                  size: compact ? 18 : 21,
                  weight: FontWeight.w700,
                  color: AppAdaptiveTokens.v2HeadingInk,
                  height: 1.25,
                ),
              ),
            ],
          );
          if (trailing == null) return textBlock;
          if (stack) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [textBlock, const SizedBox(height: 14), trailing!],
            );
          }
          return Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(child: textBlock),
              const SizedBox(width: 16),
              trailing!,
            ],
          );
        },
      ),
    );
  }
}

/// Banner oscuro editorial estrecho para seguimiento de postulaciones (PAR-07, PAR-08).
class V2ParticipantDarkBanner extends StatelessWidget {
  const V2ParticipantDarkBanner({
    super.key,
    required this.eyebrow,
    required this.title,
  });

  final String eyebrow;
  final String title;

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.sizeOf(context).width < 600;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 18 : 28,
        vertical: compact ? 18 : 22,
      ),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2DeepDark,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            eyebrow,
            style: AppTextStyles.poppins(
              size: 11,
              weight: FontWeight.w600,
              color: const Color(0xFF86E7E9),
              letterSpacing: 0.7,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            title,
            style: AppTextStyles.poppins(
              size: compact ? 18 : 22,
              weight: FontWeight.w700,
              color: AppColors.surface,
              height: 1.25,
            ),
          ),
        ],
      ),
    );
  }
}

/// Nota institucional inferior de privacidad de CV / sesión.
class V2ParticipantPrivacyFooter extends StatelessWidget {
  const V2ParticipantPrivacyFooter({
    super.key,
    this.text =
        'Tu CV es privado: solo se comparte mediante postulación y acceso autorizado.',
  });

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1.5),
            child: Icon(
              Icons.lock_outline_rounded,
              size: 15,
              color: Color(0xFF627D86),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: AppTextStyles.poppins(
                size: 11.5,
                color: const Color(0xFF627D86),
                height: 1.4,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Calcula iniciales legibles a partir de nombre y apellido reales del participante.
String participantInitials(String firstName, String lastName) {
  final parts = <String>[
    if (firstName.trim().isNotEmpty) firstName.trim(),
    if (lastName.trim().isNotEmpty) lastName.trim(),
  ];
  if (parts.isEmpty) return 'U';
  if (parts.length == 1) {
    final code = parts.first.runes.first;
    return String.fromCharCode(code).toUpperCase();
  }
  final a = String.fromCharCode(parts.first.runes.first).toUpperCase();
  final b = String.fromCharCode(parts.last.runes.first).toUpperCase();
  return '$a$b';
}

/// Estilo de botón primario V2 compartido (color acción `#007985`, radio 8).
ButtonStyle v2PrimaryButtonStyle({EdgeInsetsGeometry? padding}) =>
    FilledButton.styleFrom(
      backgroundColor: AppAdaptiveTokens.v2Action,
      foregroundColor: AppColors.surface,
      disabledBackgroundColor: AppAdaptiveTokens.v2Action.withValues(alpha: 0.4),
      disabledForegroundColor: AppColors.surface,
      padding:
          padding ?? const EdgeInsets.symmetric(horizontal: 20, vertical: 13),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      textStyle: AppTextStyles.poppins(size: 14, weight: FontWeight.w500),
    );

/// Estilo de botón secundario V2 compartido (fondo blanco, borde `#D8E3E6`, texto `#007985`).
ButtonStyle v2SecondaryButtonStyle({EdgeInsetsGeometry? padding}) =>
    OutlinedButton.styleFrom(
      backgroundColor: AppColors.surface,
      foregroundColor: AppAdaptiveTokens.v2Action,
      side: const BorderSide(color: AppAdaptiveTokens.v2Line),
      padding:
          padding ?? const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      textStyle: AppTextStyles.poppins(size: 14, weight: FontWeight.w500),
    );

/// Envoltorio ligero del shell persistente V2 para subrutas de participante
/// (`PAR-04`..`PAR-08`) con lectura segura de perfil, contador y navegación GoRouter.
class V2ParticipantRouteFrame extends ConsumerWidget {
  const V2ParticipantRouteFrame({
    super.key,
    required this.selectedSection,
    required this.breadcrumb,
    required this.child,
    this.privacyFooterText =
        'Tu CV es privado: solo se comparte mediante postulación y acceso autorizado.',
    this.wrapInScroll = true,
    this.maxContentWidth = AppAdaptiveTokens.content,
    this.onSelectSection,
  });

  final int selectedSection;
  final String breadcrumb;
  final Widget child;
  final String? privacyFooterText;
  final bool wrapInScroll;
  final double maxContentWidth;
  final ValueChanged<int>? onSelectSection;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(studentProfileProvider).asData?.value;
    final recs = ref.watch(studentRecommendationsProvider).asData?.value;
    final unread = ref.watch(unreadStudentNotificationsCountProvider);

    final firstName = recs?.profileFirstName.isNotEmpty == true
        ? recs!.profileFirstName
        : profile?.firstName ?? '';
    final lastName = recs?.profileLastName.isNotEmpty == true
        ? recs!.profileLastName
        : profile?.lastName ?? '';
    final pictureUrl = profile?.profilePictureUrl?.isNotEmpty == true
        ? profile!.profilePictureUrl
        : (recs?.profilePictureUrl.isNotEmpty == true
              ? recs!.profilePictureUrl
              : null);
    final savedCount = recs?.savedCount ?? 0;

    void navigateSection(int index) {
      if (onSelectSection != null) {
        onSelectSection!(index);
        return;
      }
      final router = GoRouter.maybeOf(context);
      router?.go(participantLocation(index).toString());
    }

    void pushRoute(String path) {
      GoRouter.maybeOf(context)?.push(path);
    }

    return V2ParticipantWorkspaceShell(
      selectedSection: selectedSection.clamp(0, 4),
      onSelectSection: navigateSection,
      onSelectNotifications: () => pushRoute('/student-notifications'),
      onSelectSettings: () => pushRoute('/student-settings'),
      onSelectHelp: () => pushRoute('/student-help'),
      breadcrumb: breadcrumb,
      userFirstName: firstName,
      userLastName: lastName,
      userPictureUrl: pictureUrl,
      unreadNotifications: unread,
      savedCount: savedCount,
      maxContentWidth: maxContentWidth,
      wrapInScroll: wrapInScroll,
      privacyFooterText: privacyFooterText,
      child: child,
    );
  }
}
