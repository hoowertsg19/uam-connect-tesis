import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart' show OrdinalSortKey;
import 'package:flutter/services.dart';
import '../motion.dart';

import '../layout/app_breakpoints.dart';
import '../theme/app_adaptive_tokens.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

class AppSectionDestination {
  const AppSectionDestination(this.label, this.icon);
  final String label;
  final IconData icon;
}

/// Selector de secciones. El llamador mantiene selección y navegación.
class AppSectionNavigation extends StatelessWidget {
  const AppSectionNavigation({
    super.key,
    required this.width,
    required this.destinations,
    required this.selected,
    required this.onSelected,
    this.materialRail = false,
  });

  final AppWidth width;
  final List<AppSectionDestination> destinations;
  final int selected;
  final ValueChanged<int> onSelected;
  final bool materialRail;

  @override
  Widget build(BuildContext context) {
    if (materialRail &&
        width == AppWidth.expanded &&
        destinations.length >= 2) {
      return NavigationRail(
        key: AppMotion.reduced(context) ? ValueKey(selected) : null,
        minWidth: AppAdaptiveTokens.rail,
        backgroundColor: AppColors.surface,
        groupAlignment: -1,
        scrollable: true,
        selectedIndex: selected < 0 ? null : selected,
        onDestinationSelected: onSelected,
        indicatorColor: AppAdaptiveTokens.v2SidebarActive,
        indicatorShape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
        ),
        selectedIconTheme: const IconThemeData(
          color: AppAdaptiveTokens.v2ActionContrast,
          size: 20,
        ),
        unselectedIconTheme: const IconThemeData(
          color: AppAdaptiveTokens.v2SidebarInactive,
          size: 20,
        ),
        selectedLabelTextStyle: AppTextStyles.poppins(
          size: 12,
          weight: FontWeight.w600,
          color: AppAdaptiveTokens.v2ActionContrast,
        ),
        unselectedLabelTextStyle: AppTextStyles.poppins(
          size: 12,
          weight: FontWeight.w500,
          color: AppAdaptiveTokens.v2SidebarInactive,
        ),
        destinations: [
          for (final item in destinations)
            NavigationRailDestination(
              icon: Tooltip(
                message: item.label,
                excludeFromSemantics: true,
                child: Icon(item.icon),
              ),
              label: Text(item.label),
            ),
        ],
      );
    }
    final menu = width.index < AppWidth.expanded.index;
    if (menu) {
      return _SectionMenu(
        destinations: destinations,
        selected: selected,
        onSelected: onSelected,
      );
    }
    final rail = width == AppWidth.expanded;
    return SizedBox(
      width: rail ? AppAdaptiveTokens.rail : AppAdaptiveTokens.sidebar,
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: rail ? 8 : 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < destinations.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: _V2NavTile(
                  label: destinations[i].label,
                  icon: destinations[i].icon,
                  selected: i == selected,
                  compact: rail,
                  onTap: () => onSelected(i),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _V2NavTile extends StatelessWidget {
  const _V2NavTile({
    required this.label,
    required this.icon,
    required this.selected,
    required this.compact,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final bool compact;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = selected
        ? AppAdaptiveTokens.v2ActionContrast
        : AppAdaptiveTokens.v2SidebarInactive;
    return Semantics(
      selected: selected,
      label: compact ? label : null,
      child: Tooltip(
        message: label,
        excludeFromSemantics: true,
        child: TextButton(
          onPressed: onTap,
          style: ButtonStyle(
            minimumSize: const WidgetStatePropertyAll(
              Size(AppAdaptiveTokens.target, 44),
            ),
            padding: WidgetStatePropertyAll(
              EdgeInsets.symmetric(
                horizontal: compact ? 8 : 14,
                vertical: 10,
              ),
            ),
            alignment: compact ? Alignment.center : Alignment.centerLeft,
            shape: WidgetStatePropertyAll(
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            backgroundColor: WidgetStateProperty.resolveWith((states) {
              if (selected) return AppAdaptiveTokens.v2SidebarActive;
              if (states.contains(WidgetState.pressed)) {
                return AppAdaptiveTokens.v2SidebarActive;
              }
              if (states.contains(WidgetState.hovered)) {
                return AppAdaptiveTokens.v2Canvas;
              }
              return Colors.transparent;
            }),
            foregroundColor: WidgetStatePropertyAll(fg),
            overlayColor: const WidgetStatePropertyAll(Colors.transparent),
            side: WidgetStateProperty.resolveWith((states) {
              if (states.contains(WidgetState.focused)) {
                return const BorderSide(
                  color: AppAdaptiveTokens.v2Action,
                  width: 2,
                );
              }
              return BorderSide.none;
            }),
          ),
          child: compact
              ? Icon(icon, size: 20, color: fg)
              : Row(
                  children: [
                    Icon(icon, size: 20, color: fg),
                    const SizedBox(width: AppAdaptiveTokens.md),
                    Expanded(
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.poppins(
                          size: 13.5,
                          weight: selected ? FontWeight.w600 : FontWeight.w500,
                          color: fg,
                        ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

enum V2SidebarRole { participant, company }

/// Sidebar blanca V2 aprobada (`82:417` Participante y `82:523` Empresa).
/// Muestra el logotipo oficial directamente sobre blanco sin tarjeta ni fondo añadido.
class V2RoleSidebar extends StatelessWidget {
  const V2RoleSidebar({
    super.key,
    required this.role,
    required this.destinations,
    required this.selected,
    required this.onSelected,
    this.footerDestinations = const [],
    this.onFooterSelected,
    this.privacyNote,
  });

  const V2RoleSidebar.participant({
    super.key,
    required this.destinations,
    required this.selected,
    required this.onSelected,
    this.footerDestinations = const [],
    this.onFooterSelected,
    this.privacyNote = 'Tu información permanece privada por pestaña.',
  }) : role = V2SidebarRole.participant;

  const V2RoleSidebar.company({
    super.key,
    required this.destinations,
    required this.selected,
    required this.onSelected,
    this.footerDestinations = const [],
    this.onFooterSelected,
    this.privacyNote = 'Cuenta empresarial protegida por pestaña.',
  }) : role = V2SidebarRole.company;

  final V2SidebarRole role;
  final List<AppSectionDestination> destinations;
  final int selected;
  final ValueChanged<int> onSelected;
  final List<AppSectionDestination> footerDestinations;
  final ValueChanged<int>? onFooterSelected;
  final String? privacyNote;

  @override
  Widget build(BuildContext context) {
    final isCompany = role == V2SidebarRole.company;
    final logoAsset = isCompany
        ? 'assets/logos/logo_for_business.png'
        : 'assets/logos/logo_secundario.png';
    final sectionTag = isCompany ? 'ESPACIO EMPRESA' : 'MI ESPACIO';

    return Container(
      width: AppAdaptiveTokens.sidebar,
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(
          right: BorderSide(color: AppAdaptiveTokens.v2SidebarBorder),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Image.asset(
                  logoAsset,
                  width: isCompany ? 156 : 136,
                  height: isCompany ? 68 : 64,
                  fit: BoxFit.cover,
                  alignment: Alignment.centerLeft,
                  excludeFromSemantics: true,
                ),
                const SizedBox(height: 18),
                Text(
                  sectionTag,
                  style: AppTextStyles.poppins(
                    size: 11,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2ActionContrast,
                    letterSpacing: 0.9,
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (var i = 0; i < destinations.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: _V2NavTile(
                        label: destinations[i].label,
                        icon: destinations[i].icon,
                        selected: i == selected,
                        compact: false,
                        onTap: () => onSelected(i),
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (footerDestinations.isNotEmpty) ...[
            const Divider(
              height: 1,
              color: AppAdaptiveTokens.v2SidebarBorder,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (var i = 0; i < footerDestinations.length; i++)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: _V2NavTile(
                        label: footerDestinations[i].label,
                        icon: footerDestinations[i].icon,
                        selected: false,
                        compact: false,
                        onTap: () => onFooterSelected?.call(i),
                      ),
                    ),
                ],
              ),
            ),
          ],
          if (privacyNote != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 6, 14, 16),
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
                      color: AppAdaptiveTokens.v2SidebarBorder,
                    ),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.verified_user_outlined,
                        size: 16,
                        color: AppAdaptiveTokens.v2ActionContrast,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          privacyNote!,
                          style: AppTextStyles.poppins(
                            size: 11,
                            color: AppAdaptiveTokens.v2Muted,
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
    );
  }
}

class _SectionMenu extends StatefulWidget {
  const _SectionMenu({
    required this.destinations,
    required this.selected,
    required this.onSelected,
  });

  final List<AppSectionDestination> destinations;
  final int selected;
  final ValueChanged<int> onSelected;

  @override
  State<_SectionMenu> createState() => _SectionMenuState();
}

class _SectionMenuState extends State<_SectionMenu> {
  final _trigger = FocusNode(debugLabel: 'Secciones');
  final _traversal = WidgetOrderTraversalPolicy();
  bool _expanded = false;

  void _close() {
    _trigger.requestFocus();
    setState(() => _expanded = false);
  }

  void _toggle() {
    if (_expanded) {
      _close();
    } else {
      _trigger.requestFocus();
      setState(() => _expanded = true);
    }
  }

  @override
  void dispose() {
    _trigger.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CallbackShortcuts(
    bindings: {
      if (_expanded) const SingleActivator(LogicalKeyboardKey.escape): _close,
    },
    child: FocusTraversalGroup(
      policy: _traversal,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _SectionControl(
            label: 'Secciones',
            order: 0,
            expanded: _expanded,
            focusNode: _trigger,
            onPressed: _toggle,
          ),
          if (_expanded)
            Wrap(
              spacing: AppAdaptiveTokens.sm,
              children: [
                for (var i = 0; i < widget.destinations.length; i++)
                  _SectionControl(
                    key: ValueKey(widget.destinations[i].label),
                    label: widget.destinations[i].label,
                    icon: widget.destinations[i].icon,
                    order: i + 1,
                    selected: i == widget.selected,
                    onPressed: () {
                      _close();
                      widget.onSelected(i);
                    },
                  ),
              ],
            ),
        ],
      ),
    ),
  );
}

/// El botón y su nodo semántico comparten el foco y la misma acción.
class _SectionControl extends StatefulWidget {
  const _SectionControl({
    super.key,
    required this.label,
    required this.order,
    required this.onPressed,
    this.icon,
    this.selected,
    this.expanded,
    this.focusNode,
  });

  final String label;
  final int order;
  final VoidCallback onPressed;
  final IconData? icon;
  final bool? selected;
  final bool? expanded;
  final FocusNode? focusNode;

  @override
  State<_SectionControl> createState() => _SectionControlState();
}

class _SectionControlState extends State<_SectionControl> {
  final _localFocus = FocusNode();

  @override
  void dispose() {
    _localFocus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final focus = widget.focusNode ?? _localFocus;
    final icon = widget.icon;
    return ListenableBuilder(
      listenable: focus,
      builder: (context, child) => Semantics(
        container: true,
        sortKey: OrdinalSortKey(widget.order.toDouble()),
        label: widget.label,
        button: true,
        enabled: true,
        selected: widget.selected,
        expanded: widget.expanded,
        focusable: true,
        focused: focus.hasPrimaryFocus,
        onFocus: focus.requestFocus,
        onTap: widget.onPressed,
        child: child,
      ),
      child: ExcludeSemantics(
        child: icon == null
            ? OutlinedButton(
                // La ruta web puede enfocar por defecto su primer nodo
                // semántico. El botón también debe recibir el foco de Flutter.
                autofocus: true,
                focusNode: focus,
                onPressed: widget.onPressed,
                child: Text(widget.label),
              )
            : TextButton.icon(
                focusNode: focus,
                icon: Icon(icon, size: 20),
                label: Text(widget.label),
                onPressed: widget.onPressed,
              ),
      ),
    );
  }
}
