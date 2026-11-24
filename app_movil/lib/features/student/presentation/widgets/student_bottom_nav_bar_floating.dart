// Sprint 3: Floating dark nav con glass morphism.
//
// CÓMO ACTIVAR (reemplaza Sprint 1+2):
// En student_dashboard_screen.dart:
//   1. Cambia bottomNavigationBar: null
//   2. Envuelve el body en Stack y agrega Positioned con este widget abajo.
//   3. Agrega padding inferior al CustomScrollView: bottom: 90.h
//
// Ver comentario en _buildScaffold() del dashboard para referencia exacta.

import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';

class StudentBottomNavBarFloating extends StatelessWidget {
  const StudentBottomNavBarFloating({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.badgeCount,
  });

  final int currentIndex;
  final ValueChanged<int> onTap;
  final int badgeCount;

  static const List<String> _labels = <String>[
    'Inicio',
    'Vacantes',
    'Mis Apps',
    'Perfil',
  ];

  static const List<IconData> _activeIcons = <IconData>[
    Icons.home_rounded,
    Icons.work_rounded,
    Icons.receipt_long_rounded,
    Icons.person_rounded,
  ];

  static const List<IconData> _inactiveIcons = <IconData>[
    Icons.home_outlined,
    Icons.work_outline_rounded,
    Icons.receipt_long_outlined,
    Icons.person_outline_rounded,
  ];

  void _handleTap(int index) {
    if (currentIndex == index) return;
    HapticFeedback.selectionClick();
    onTap(index);
  }

  @override
  Widget build(BuildContext context) {
    final double bottomInset = MediaQuery.paddingOf(context).bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(16.w, 0, 16.w, (bottomInset + 10.h)),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24.r),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 22, sigmaY: 22),
          child: Container(
            height: 62.h,
            decoration: BoxDecoration(
              // Oscuro semitransparente encima del blur
              color: const Color(0xFF0F1923).withValues(alpha: 0.88),
              borderRadius: BorderRadius.circular(24.r),
              border: Border.all(
                color: Colors.white.withValues(alpha: 0.08),
                width: 1,
              ),
              boxShadow: <BoxShadow>[
                BoxShadow(
                  color: AppColors.primary.withValues(alpha: 0.18),
                  blurRadius: 32,
                  offset: const Offset(0, 8),
                ),
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.28),
                  blurRadius: 16,
                ),
              ],
            ),
            child: LayoutBuilder(
              builder: (BuildContext context, BoxConstraints constraints) {
                const double gap = 6.0;
                const double inactiveW = 50.0;
                const int tabCount = 4; // debe coincidir con _labels.length
                final double activeW =
                    (constraints.maxWidth -
                            (gap * (tabCount - 1)) -
                            (inactiveW * (tabCount - 1)))
                        .clamp(90.0, 200.0);

                return Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: 10.w,
                    vertical: 8.h,
                  ),
                  child: Row(
                    children: <Widget>[
                      for (int i = 0; i < tabCount; i++) ...<Widget>[
                        if (i > 0) const SizedBox(width: gap),
                        _FloatingNavTab(
                          label: _labels[i],
                          activeIcon: _activeIcons[i],
                          inactiveIcon: _inactiveIcons[i],
                          isActive: currentIndex == i,
                          activeWidth: activeW,
                          inactiveWidth: inactiveW,
                          badge: i == 1 ? badgeCount : 0,
                          onTap: () => _handleTap(i),
                        ),
                      ],
                    ],
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

class _FloatingNavTab extends StatelessWidget {
  const _FloatingNavTab({
    required this.label,
    required this.activeIcon,
    required this.inactiveIcon,
    required this.isActive,
    required this.activeWidth,
    required this.inactiveWidth,
    required this.badge,
    required this.onTap,
  });

  final String label;
  final IconData activeIcon;
  final IconData inactiveIcon;
  final bool isActive;
  final double activeWidth;
  final double inactiveWidth;
  final int badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: isActive,
      button: true,
      label: label,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
        width: isActive ? activeWidth : inactiveWidth,
        height: double.infinity,
        decoration: BoxDecoration(
          // Pill activo en color primary semitransparente sobre el fondo oscuro
          color: isActive
              ? AppColors.primary.withValues(alpha: 0.22)
              : Colors.transparent,
          borderRadius: BorderRadius.circular(14.r),
          border: isActive
              ? Border.all(
                  color: AppColors.primary.withValues(alpha: 0.35),
                  width: 1,
                )
              : null,
        ),
        clipBehavior: Clip.antiAlias,
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            highlightColor: Colors.transparent,
            splashColor: AppColors.primary.withValues(alpha: 0.15),
            borderRadius: BorderRadius.circular(14.r),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  // Ícono con glow cuando activo
                  Stack(
                    clipBehavior: Clip.none,
                    children: <Widget>[
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 180),
                        child: Icon(
                          isActive ? activeIcon : inactiveIcon,
                          key: ValueKey<bool>(isActive),
                          color: isActive
                              ? Colors.white
                              : Colors.white.withValues(alpha: 0.40),
                          size: 20.sp,
                          shadows: isActive
                              ? <Shadow>[
                                  Shadow(
                                    color: AppColors.primary.withValues(
                                      alpha: 0.80,
                                    ),
                                    blurRadius: 10,
                                  ),
                                ]
                              : null,
                        ),
                      ),
                      if (badge > 0)
                        Positioned(
                          top: -4,
                          right: -8,
                          child: Container(
                            constraints: const BoxConstraints(
                              minWidth: 14,
                              minHeight: 14,
                            ),
                            padding: const EdgeInsets.symmetric(horizontal: 3),
                            decoration: BoxDecoration(
                              color: AppColors.primary,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: const Color(0xFF0F1923),
                                width: 1.5,
                              ),
                            ),
                            alignment: Alignment.center,
                            child: Text(
                              badge > 99 ? '99+' : '$badge',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 7,
                                fontWeight: FontWeight.w800,
                                height: 1.1,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),

                  AnimatedSize(
                    duration: const Duration(milliseconds: 260),
                    curve: Curves.easeOutCubic,
                    child: SizedBox(width: isActive ? 7 : 0),
                  ),

                  AnimatedOpacity(
                    opacity: isActive ? 1.0 : 0.0,
                    duration: Duration(milliseconds: isActive ? 220 : 80),
                    child: AnimatedSize(
                      duration: const Duration(milliseconds: 260),
                      curve: Curves.easeOutCubic,
                      child: isActive
                          ? Text(
                              label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTextStyles.poppins(
                                size: 12.sp,
                                weight: FontWeight.w700,
                                color: Colors.white,
                                height: 1.0,
                              ),
                            )
                          : const SizedBox.shrink(),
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
