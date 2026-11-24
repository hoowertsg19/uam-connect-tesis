import 'package:flutter/material.dart';
import '../../../../core/widgets/expanding_bottom_nav_bar.dart';

class StudentBottomNavBar extends StatelessWidget {
  const StudentBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.badgeCount,
  });
  final int currentIndex;
  final ValueChanged<int> onTap;
  final int badgeCount;
  @override
  Widget build(BuildContext context) => ExpandingBottomNavBar(
    currentIndex: currentIndex,
    onTap: onTap,
    badges: {3: badgeCount},
    labels: const ['Inicio', 'Vacantes', 'Mis Apps', 'Perfil'],
    activeIcons: const [
      Icons.home_rounded,
      Icons.work_rounded,
      Icons.receipt_long_rounded,
      Icons.person_rounded,
    ],
    inactiveIcons: const [
      Icons.home_outlined,
      Icons.work_outline_rounded,
      Icons.receipt_long_outlined,
      Icons.person_outline_rounded,
    ],
  );
}
