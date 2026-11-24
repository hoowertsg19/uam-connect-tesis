import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../motion.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Barra de navegación inferior institucional compartida con píldora celeste
/// fluida que sigue el dedo al presionar y deslizar, o se desliza suave al tocar.
class ExpandingBottomNavBar extends StatefulWidget {
  const ExpandingBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.labels,
    required this.activeIcons,
    required this.inactiveIcons,
    this.badges = const {},
    this.itemKeys = const {},
    this.allowActiveTap = false,
  });

  final int currentIndex;
  final ValueChanged<int> onTap;

  final List<String> labels;
  final List<IconData> activeIcons;
  final List<IconData> inactiveIcons;
  final Map<int, int> badges;
  final Map<int, Key> itemKeys;
  final bool allowActiveTap;

  @override
  State<ExpandingBottomNavBar> createState() => _ExpandingBottomNavBarState();
}

class _ExpandingBottomNavBarState extends State<ExpandingBottomNavBar>
    with TickerProviderStateMixin {
  late final AnimationController _posController;
  late final AnimationController _pressController;
  Animation<double>? _posAnimation;

  double _currentPos = 0.0;
  bool _isDragging = false;
  int _lastHapticIndex = 0;

  int get _tabCount => widget.labels.length;

  int get _safeCurrentIndex =>
      _tabCount == 0 ? 0 : widget.currentIndex.clamp(0, _tabCount - 1);

  @override
  void initState() {
    super.initState();
    _currentPos = _safeCurrentIndex.toDouble();
    _lastHapticIndex = _safeCurrentIndex;

    _posController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 280),
    )..addListener(() {
        if (!_isDragging && _posAnimation != null) {
          setState(() => _currentPos = _posAnimation!.value);
        }
      });

    _pressController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 140),
    )..addListener(() {
        setState(() {});
      });
  }

  @override
  void didUpdateWidget(covariant ExpandingBottomNavBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_tabCount == 0) return;
    final target = _safeCurrentIndex.toDouble();
    if (!_isDragging && oldWidget.currentIndex != widget.currentIndex) {
      _animateTo(target);
      _lastHapticIndex = _safeCurrentIndex;
    } else if (_currentPos > _tabCount - 1) {
      _currentPos = target;
    }
  }

  @override
  void dispose() {
    _posController.dispose();
    _pressController.dispose();
    super.dispose();
  }

  void _animateTo(double target) {
    if (AppMotion.reduced(context)) {
      _posController.stop();
      setState(() => _currentPos = target);
      return;
    }
    _posAnimation = Tween<double>(begin: _currentPos, end: target).animate(
      CurvedAnimation(parent: _posController, curve: Curves.easeOutCubic),
    );
    _posController.forward(from: 0.0);
  }

  void _handleTap(int index) {
    final safe = index.clamp(0, _tabCount - 1);
    _animateTo(safe.toDouble());
    if (safe == _safeCurrentIndex && !widget.allowActiveTap) return;
    widget.onTap(safe);
  }

  double _dxToPos(
    double localX,
    double activeW,
    double inactiveW,
    double gap,
    int count,
  ) {
    if (count <= 1) return 0.0;
    final step = inactiveW + gap;
    if (step <= 0) return 0.0;
    return ((localX - activeW * 0.5) / step).clamp(0.0, (count - 1).toDouble());
  }

  @override
  Widget build(BuildContext context) {
    final count = _tabCount;
    if (count == 0) return const SizedBox.shrink();

    final bottomPadding = MediaQuery.paddingOf(context).bottom;
    final reduced = AppMotion.reduced(context);
    final pressT = reduced ? 0.0 : _pressController.value;

    return Container(
      height: 66 + bottomPadding,
      padding: EdgeInsets.only(bottom: bottomPadding),
      decoration: BoxDecoration(
        color: AppColors.surface.withValues(alpha: 0.96),
        border: const Border(
          top: BorderSide(color: AppColors.border, width: 1),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.045),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          const double sidePadding = 12.0;
          const double gap = 6.0;
          const double inactiveW = 52.0;
          final double availableTrackW =
              (constraints.maxWidth - (sidePadding * 2)).clamp(120.0, 900.0);

          // El tab activo toma todo el ancho restante después de los inactivos.
          final double activeW =
              (availableTrackW - (gap * (count - 1)) - (inactiveW * (count - 1)))
                  .clamp(76.0, 220.0);

          final double pos = _currentPos.clamp(0.0, (count - 1).toDouble());
          final List<double> proximities = List<double>.generate(
            count,
            (i) => (1.0 - (pos - i).abs()).clamp(0.0, 1.0),
          );
          final List<double> widths = List<double>.generate(
            count,
            (i) => lerpDouble(inactiveW, activeW, proximities[i])!,
          );
          final double rowWidth =
              activeW + (inactiveW * (count - 1)) + (gap * (count - 1));
          final double trackStart =
              ((availableTrackW - rowWidth) * 0.5).clamp(0.0, double.infinity);
          final double pillLeft = trackStart + pos * (inactiveW + gap);

          // Píldora celeste que se intensifica suavemente mientras se arrastra.
          final pillGradient = LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color.lerp(
                const Color(0xFFE0F5F7),
                const Color(0xFFC4EEF2),
                pressT,
              )!,
              Color.lerp(
                const Color(0xFFCCF0F4),
                AppColors.primaryLight,
                0.35 + 0.4 * pressT,
              )!,
            ],
          );

          return Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: sidePadding,
              vertical: 8,
            ),
            child: Material(
              type: MaterialType.transparency,
              child: GestureDetector(
                behavior: HitTestBehavior.translucent,
                onHorizontalDragStart: (details) {
                  _posController.stop();
                  _isDragging = true;
                  if (!reduced) _pressController.forward();
                  final nextPos = _dxToPos(
                    details.localPosition.dx - trackStart,
                    activeW,
                    inactiveW,
                    gap,
                    count,
                  );
                  setState(() => _currentPos = nextPos);
                  _lastHapticIndex = nextPos.round();
                },
                onHorizontalDragUpdate: (details) {
                  final nextPos = _dxToPos(
                    details.localPosition.dx - trackStart,
                    activeW,
                    inactiveW,
                    gap,
                    count,
                  );
                  final rounded = nextPos.round();
                  if (rounded != _lastHapticIndex) {
                    _lastHapticIndex = rounded;
                    HapticFeedback.selectionClick();
                  }
                  setState(() => _currentPos = nextPos);
                },
                onHorizontalDragEnd: (details) {
                  _isDragging = false;
                  if (!reduced) _pressController.reverse();
                  final velocity = details.primaryVelocity ?? 0.0;
                  int target;
                  if (velocity > 240) {
                    target = _currentPos.ceil();
                  } else if (velocity < -240) {
                    target = _currentPos.floor();
                  } else {
                    target = _currentPos.round();
                  }
                  target = target.clamp(0, count - 1);
                  _handleTap(target);
                },
                onHorizontalDragCancel: () {
                  _isDragging = false;
                  if (!reduced) _pressController.reverse();
                  _animateTo(_safeCurrentIndex.toDouble());
                },
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    // Píldora celeste deslizante en toda la barra.
                    Positioned(
                      left: pillLeft,
                      top: 1,
                      bottom: 1,
                      width: activeW,
                      child: Transform.scale(
                        scale: 1.0 + 0.04 * pressT,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: pillGradient,
                            borderRadius: BorderRadius.circular(24),
                            border: Border.all(
                              color: AppColors.primary.withValues(
                                alpha: 0.25 + 0.25 * pressT,
                              ),
                              width: 1.1,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(
                                  alpha: 0.12 + 0.14 * pressT,
                                ),
                                blurRadius: 10 + 6 * pressT,
                                offset: Offset(0, 2 + 2 * pressT),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < count; i++) ...[
                          if (i > 0) const SizedBox(width: gap),
                          _FluidNavTab(
                            key: widget.itemKeys[i],
                            label: widget.labels[i],
                            activeIcon: widget.activeIcons[i],
                            inactiveIcon: widget.inactiveIcons[i],
                            proximity: proximities[i],
                            isActive: i == _safeCurrentIndex,
                            width: widths[i],
                            pressT: pressT,
                            badgeCount: widget.badges[i] ?? 0,
                            onTapDown: () {
                              if (!reduced) _pressController.forward();
                            },
                            onTapCancel: () {
                              if (!reduced) _pressController.reverse();
                            },
                            onTap: () {
                              if (!reduced) _pressController.reverse();
                              HapticFeedback.selectionClick();
                              _handleTap(i);
                            },
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _FluidNavTab extends StatelessWidget {
  const _FluidNavTab({
    super.key,
    required this.label,
    required this.activeIcon,
    required this.inactiveIcon,
    required this.proximity,
    required this.isActive,
    required this.width,
    required this.pressT,
    required this.onTap,
    required this.onTapDown,
    required this.onTapCancel,
    this.badgeCount = 0,
  });

  final String label;
  final IconData activeIcon;
  final IconData inactiveIcon;
  final double proximity;
  final bool isActive;
  final double width;
  final double pressT;
  final VoidCallback onTap;
  final VoidCallback onTapDown;
  final VoidCallback onTapCancel;
  final int badgeCount;

  @override
  Widget build(BuildContext context) {
    final fgColor = Color.lerp(
      AppColors.textSecondary,
      AppColors.primaryDark,
      proximity,
    )!;
    final labelOpacity = ((proximity - 0.35) / 0.65).clamp(0.0, 1.0);
    final iconScale = 1.0 + (0.06 * proximity * pressT);

    return Semantics(
      selected: isActive,
      button: true,
      label: label,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        splashColor: Colors.transparent,
        highlightColor: Colors.transparent,
        onTapDown: (_) => onTapDown(),
        onTapCancel: onTapCancel,
        onTap: onTap,
        child: SizedBox(
          width: width,
          height: 46,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                Transform.scale(
                  scale: iconScale,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Icon(
                        proximity >= 0.5 ? activeIcon : inactiveIcon,
                        size: 22,
                        color: fgColor,
                      ),
                      if (badgeCount > 0)
                        Positioned(
                          right: -6,
                          top: -5,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 4.5,
                              vertical: 1.5,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.error,
                              borderRadius: BorderRadius.circular(9),
                              border: Border.all(
                                color: Colors.white,
                                width: 1.2,
                              ),
                            ),
                            constraints: const BoxConstraints(minWidth: 16),
                            child: Text(
                              badgeCount > 99 ? '99+' : '$badgeCount',
                              textAlign: TextAlign.center,
                              style: AppTextStyles.poppins(
                                size: 9.5,
                                weight: FontWeight.w700,
                                color: Colors.white,
                                height: 1.1,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                if (labelOpacity > 0.02)
                  Flexible(
                    child: Opacity(
                      opacity: labelOpacity,
                      child: Padding(
                        padding: const EdgeInsets.only(left: 7),
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Text(
                            label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTextStyles.poppins(
                              size: 13,
                              weight: FontWeight.w700,
                              color: fgColor,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
