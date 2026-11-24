import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../motion.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Elemento individual de navegación para [FluidSegmentedNav].
class FluidNavItem {
  const FluidNavItem({
    required this.label,
    this.icon,
    this.count,
    this.key,
  });

  final String label;
  final IconData? icon;
  final int? count;
  final Key? key;
}

/// Barra segmentada fluida estilo iOS/Instagram: la píldora celeste sigue el dedo
/// al mantener presionado y arrastrar, se eleva sutilmente y se desliza suave al tocar.
class FluidSegmentedNav extends StatefulWidget {
  const FluidSegmentedNav({
    super.key,
    required this.items,
    required this.selectedIndex,
    required this.onChanged,
    this.pillColor = AppColors.primary,
    this.inactiveColor = AppColors.textSecondary,
    this.borderRadius = 18,
    this.padding = const EdgeInsets.all(4),
    this.height = 46,
    this.backgroundColor,
    this.borderColor,
  });

  final List<FluidNavItem> items;
  final int selectedIndex;
  final ValueChanged<int> onChanged;
  final Color pillColor;
  final Color inactiveColor;
  final double borderRadius;
  final EdgeInsetsGeometry padding;
  final double height;
  final Color? backgroundColor;
  final Color? borderColor;

  @override
  State<FluidSegmentedNav> createState() => _FluidSegmentedNavState();
}

class _FluidSegmentedNavState extends State<FluidSegmentedNav>
    with TickerProviderStateMixin {
  late final AnimationController _posController;
  late final AnimationController _pressController;
  Animation<double>? _posAnimation;

  double _currentPos = 0.0;
  bool _isDragging = false;
  int _lastHapticIndex = 0;

  int get _safeSelected =>
      widget.items.isEmpty
          ? 0
          : widget.selectedIndex.clamp(0, widget.items.length - 1);

  @override
  void initState() {
    super.initState();
    _currentPos = _safeSelected.toDouble();
    _lastHapticIndex = _safeSelected;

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
  void didUpdateWidget(covariant FluidSegmentedNav oldWidget) {
    super.didUpdateWidget(oldWidget);
    final target = _safeSelected.toDouble();
    if (!_isDragging && oldWidget.selectedIndex != widget.selectedIndex) {
      _animateTo(target);
      _lastHapticIndex = _safeSelected;
    } else if (_currentPos > (widget.items.length - 1).clamp(0, 999)) {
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

  double _dxToPos(double localX, double trackWidth, int count) {
    if (count <= 1 || trackWidth <= 0) return 0.0;
    final segW = trackWidth / count;
    return ((localX - segW * 0.5) / segW).clamp(0.0, (count - 1).toDouble());
  }

  int _dxToIndex(double localX, double trackWidth, int count) {
    if (count <= 1 || trackWidth <= 0) return 0;
    final segW = trackWidth / count;
    return (localX / segW).floor().clamp(0, count - 1);
  }

  void _commitIndex(int index) {
    final safe = index.clamp(0, widget.items.length - 1);
    _animateTo(safe.toDouble());
    if (safe != _safeSelected) {
      widget.onChanged(safe);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.items.isEmpty) return const SizedBox.shrink();

    final count = widget.items.length;
    final reduced = AppMotion.reduced(context);
    final stacked = MediaQuery.textScalerOf(context).scale(13) > 21;

    final containerBg =
        widget.backgroundColor ?? Colors.white.withValues(alpha: 0.85);
    final containerBorder = widget.borderColor ?? AppColors.border;

    if (stacked) {
      return Container(
        padding: widget.padding,
        decoration: BoxDecoration(
          color: containerBg,
          borderRadius: BorderRadius.circular(widget.borderRadius),
          border: Border.all(color: containerBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < count; i++)
              _buildStackedItem(widget.items[i], i == _safeSelected, i, reduced),
          ],
        ),
      );
    }

    final resolvedPadding = widget.padding.resolve(Directionality.of(context));
    final pressT = reduced ? 0.0 : _pressController.value;
    final pillRadius = (widget.borderRadius - 4).clamp(8.0, 24.0);

    // Realza levemente el celeste y la elevación mientras el usuario desliza.
    final basePill = widget.pillColor;
    final liftedPill = Color.lerp(basePill, AppColors.primaryLight, 0.14 * pressT)!;
    final pillGradient = LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [
        liftedPill,
        Color.lerp(basePill, AppColors.primaryDark, 0.12)!,
      ],
    );

    return Container(
      padding: resolvedPadding,
      decoration: BoxDecoration(
        color: containerBg,
        borderRadius: BorderRadius.circular(widget.borderRadius),
        border: Border.all(color: containerBorder),
        boxShadow: [
          BoxShadow(
            color: AppColors.primary.withValues(alpha: 0.04 + 0.04 * pressT),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final trackWidth = constraints.maxWidth;
          final segWidth = trackWidth / count;
          final pos = _currentPos.clamp(0.0, (count - 1).toDouble());
          final pillLeft = pos * segWidth;

          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (_) {
              if (!reduced) _pressController.forward();
            },
            onTapUp: (details) {
              if (!reduced) _pressController.reverse();
              final target = _dxToIndex(details.localPosition.dx, trackWidth, count);
              HapticFeedback.selectionClick();
              _commitIndex(target);
            },
            onTapCancel: () {
              if (!reduced) _pressController.reverse();
            },
            onHorizontalDragStart: (details) {
              _posController.stop();
              _isDragging = true;
              if (!reduced) _pressController.forward();
              final nextPos = _dxToPos(details.localPosition.dx, trackWidth, count);
              setState(() => _currentPos = nextPos);
              _lastHapticIndex = nextPos.round();
            },
            onHorizontalDragUpdate: (details) {
              final nextPos = _dxToPos(details.localPosition.dx, trackWidth, count);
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
              _commitIndex(target);
            },
            onHorizontalDragCancel: () {
              _isDragging = false;
              if (!reduced) _pressController.reverse();
              _animateTo(_safeSelected.toDouble());
            },
            child: SizedBox(
              height: widget.height,
              child: Stack(
                alignment: Alignment.centerLeft,
                children: [
                  // Píldora celeste flotante que sigue el dedo de forma continua.
                  Positioned(
                    left: pillLeft,
                    top: 0,
                    bottom: 0,
                    width: segWidth,
                    child: Transform.scale(
                      scale: 1.0 + 0.03 * pressT,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: pillGradient,
                          borderRadius: BorderRadius.circular(pillRadius),
                          boxShadow: [
                            BoxShadow(
                              color: basePill.withValues(
                                alpha: 0.24 + 0.16 * pressT,
                              ),
                              blurRadius: 10 + 6 * pressT,
                              offset: Offset(0, 3 + 2 * pressT),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = 0; i < count; i++)
                        Expanded(
                          child: _buildHorizontalSegment(
                            item: widget.items[i],
                            index: i,
                            proximity: (1.0 - (pos - i).abs()).clamp(0.0, 1.0),
                            isSelected: i == _safeSelected,
                            pressT: pressT,
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildHorizontalSegment({
    required FluidNavItem item,
    required int index,
    required double proximity,
    required bool isSelected,
    required double pressT,
  }) {
    final fg = Color.lerp(widget.inactiveColor, Colors.white, proximity)!;
    final badgeBg = Color.lerp(
      AppColors.surfaceVariant,
      Colors.white.withValues(alpha: 0.24),
      proximity,
    )!;
    final badgeFg = Color.lerp(widget.inactiveColor, Colors.white, proximity)!;
    final scale = 1.0 + (0.025 * proximity * pressT);

    return Semantics(
      key: item.key,
      button: true,
      selected: isSelected,
      label: item.label,
      child: Center(
        child: Transform.scale(
          scale: scale,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (item.icon != null) ...[
                    Icon(item.icon, size: 17, color: fg),
                    const SizedBox(width: 6),
                  ],
                  Text(
                    item.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 13,
                      weight:
                          proximity >= 0.5 ? FontWeight.w700 : FontWeight.w600,
                      color: fg,
                    ),
                  ),
                  if (item.count != null) ...[
                    const SizedBox(width: 5),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 1.5,
                      ),
                      decoration: BoxDecoration(
                        color: badgeBg,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        '${item.count}',
                        style: AppTextStyles.poppins(
                          size: 11,
                          weight: FontWeight.w700,
                          color: badgeFg,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildStackedItem(
    FluidNavItem item,
    bool selected,
    int index,
    bool reduced,
  ) {
    final pillRadius = (widget.borderRadius - 4).clamp(8.0, 24.0);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: InkWell(
        key: item.key,
        borderRadius: BorderRadius.circular(pillRadius),
        onTap: () => _commitIndex(index),
        child: AnimatedContainer(
          duration: reduced ? Duration.zero : AppMotion.stateChange,
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: selected ? widget.pillColor : Colors.transparent,
            borderRadius: BorderRadius.circular(pillRadius),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (item.icon != null) ...[
                Icon(
                  item.icon,
                  size: 17,
                  color: selected ? Colors.white : widget.inactiveColor,
                ),
                const SizedBox(width: 6),
              ],
              Flexible(
                child: Text(
                  item.count != null
                      ? '${item.label} (${item.count})'
                      : item.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 13,
                    weight: FontWeight.w700,
                    color: selected ? Colors.white : widget.inactiveColor,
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
