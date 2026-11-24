library;

import 'package:curved_labeled_navigation_bar/curved_navigation_bar.dart';
import 'package:curved_labeled_navigation_bar/curved_navigation_bar_item.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

class CompanyCurvedBottomNav extends StatefulWidget {
  const CompanyCurvedBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.draftCount,
    this.vacanciesIconKey,
  });

  final int currentIndex;
  final ValueChanged<int> onTap;
  final int draftCount;
  final Key? vacanciesIconKey;

  @override
  State<CompanyCurvedBottomNav> createState() => _CompanyCurvedBottomNavState();
}

class _CompanyCurvedBottomNavState extends State<CompanyCurvedBottomNav> {
  static const _brandColor = Color(0xFF0099A8);
  static const _iconMuted = Color(0xFF6B7280);

  late int _displayIndex;
  int _tapToken = 0;

  @override
  void initState() {
    super.initState();
    _displayIndex = widget.currentIndex;
  }

  @override
  void didUpdateWidget(covariant CompanyCurvedBottomNav oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.currentIndex != widget.currentIndex) {
      _displayIndex = widget.currentIndex;
    }
  }

  Future<void> _handleTap(int index) async {
    if (index == widget.currentIndex) return;

    final token = ++_tapToken;
    setState(() => _displayIndex = index);
    HapticFeedback.selectionClick();

    await Future<void>.delayed(const Duration(milliseconds: 120));
    if (!mounted || token != _tapToken) return;
    widget.onTap(index);
  }

  Widget _navIcon({
    required int index,
    required IconData active,
    required IconData inactive,
    Key? key,
  }) {
    final selected = _displayIndex == index;
    return AnimatedContainer(
      key: key,
      duration: const Duration(milliseconds: 180),
      curve: Curves.easeOutCubic,
      width: 44.w,
      height: 44.w,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: selected
            ? _brandColor.withValues(alpha: 0.14)
            : Colors.transparent,
      ),
      child: Center(
        child: AnimatedScale(
          scale: selected ? 1.08 : 1,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOutCubic,
          child: Icon(
            selected ? active : inactive,
            size: 28.sp,
            color: selected ? _brandColor : _iconMuted,
          ),
        ),
      ),
    );
  }

  Widget _vacanciesIcon() {
    final base = _navIcon(
      index: 1,
      active: Icons.work_rounded,
      inactive: Icons.work_outline_rounded,
      key: widget.vacanciesIconKey,
    );

    if (widget.draftCount <= 0) return base;

    final badgeText = widget.draftCount > 99 ? '99+' : '${widget.draftCount}';

    return Stack(
      clipBehavior: Clip.none,
      children: [
        base,
        Positioned(
          right: -4,
          top: -3,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
            decoration: BoxDecoration(
              color: Colors.red.shade600,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              badgeText,
              style: TextStyle(
                fontSize: 9.sp,
                color: Colors.white,
                fontWeight: FontWeight.w700,
                height: 1.1,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _centerIcon() {
    return AnimatedScale(
      scale: _displayIndex == 2 ? 1.1 : 1,
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOutBack,
      child: Icon(Icons.add, color: _brandColor, size: 34.sp),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        decoration: BoxDecoration(
          color: _brandColor,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.15),
              blurRadius: 20,
              offset: const Offset(0, -4),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(height: 44.h),
            CurvedNavigationBar(
              index: _displayIndex,
              color: Colors.white,
              backgroundColor: _brandColor,
              buttonBackgroundColor: Colors.white,
              animationDuration: const Duration(milliseconds: 300),
              animationCurve: Curves.easeOutCubic,
              height: 70.h,
              iconPadding: 2,
              items: [
                CurvedNavigationBarItem(
                  child: _navIcon(
                    index: 0,
                    active: Icons.home_rounded,
                    inactive: Icons.home_outlined,
                  ),
                  label: '',
                ),
                CurvedNavigationBarItem(child: _vacanciesIcon(), label: ''),
                CurvedNavigationBarItem(child: _centerIcon(), label: ''),
                CurvedNavigationBarItem(
                  child: _navIcon(
                    index: 3,
                    active: Icons.notifications_rounded,
                    inactive: Icons.notifications_none_rounded,
                  ),
                  label: '',
                ),
                CurvedNavigationBarItem(
                  child: _navIcon(
                    index: 4,
                    active: Icons.person_rounded,
                    inactive: Icons.person_outline_rounded,
                  ),
                  label: '',
                ),
              ],
              onTap: _handleTap,
            ),
          ],
        ),
      ),
    );
  }
}
