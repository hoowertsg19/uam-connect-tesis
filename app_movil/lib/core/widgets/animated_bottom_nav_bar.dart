import 'package:flutter/material.dart';
import 'expanding_bottom_nav_bar.dart';

/// Barra de empresa. Conserva los índices de sus rutas: 0, 1, 3 y 4.
class AnimatedBottomNavBar extends StatelessWidget {
  const AnimatedBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.badgeCount,
    this.vacanciesIconKey,
  });
  final int currentIndex;
  final ValueChanged<int> onTap;
  final int badgeCount;
  final Key? vacanciesIconKey;
  static const _routeIndices = [0, 1, 3, 4];
  @override
  Widget build(BuildContext context) => ExpandingBottomNavBar(
    // Crear una vacante pertenece a Vacantes, sin una quinta pestaña.
    currentIndex: currentIndex == 2 ? 1 : _routeIndices.indexOf(currentIndex),
    allowActiveTap: currentIndex == 2,
    onTap: (index) => onTap(_routeIndices[index]),
    badges: {1: badgeCount},
    itemKeys: {1: ?vacanciesIconKey},
    labels: const ['Inicio', 'Vacantes', 'Avisos', 'Perfil'],
    activeIcons: const [
      Icons.home_rounded,
      Icons.work_rounded,
      Icons.notifications_rounded,
      Icons.person_rounded,
    ],
    inactiveIcons: const [
      Icons.home_outlined,
      Icons.work_outline_rounded,
      Icons.notifications_outlined,
      Icons.person_outline_rounded,
    ],
  );
}
