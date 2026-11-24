import 'package:flutter/material.dart';

enum SkeletonLayout {
  cards,
  profile,
  detail,
  form,
  notifications,
  history,
  home,
}

/// Estructura de carga sin datos ficticios ni controles interactivos.
class ContentSkeleton extends StatefulWidget {
  const ContentSkeleton({
    super.key,
    this.layout = SkeletonLayout.cards,
    this.scrollable = true,
    this.padding = const EdgeInsets.all(20),
    this.itemCount,
    this.adaptiveMotion = false,
  }) : assert(itemCount == null || itemCount > 0);

  final SkeletonLayout layout;
  final bool scrollable;
  final EdgeInsetsGeometry padding;
  final int? itemCount;
  final bool adaptiveMotion;

  @override
  State<ContentSkeleton> createState() => _ContentSkeletonState();
}

class _ContentSkeletonState extends State<ContentSkeleton>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1000),
  );

  @override
  void initState() {
    super.initState();
    if (widget.adaptiveMotion) WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _updatePulse();
  }

  @override
  void didUpdateWidget(ContentSkeleton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.adaptiveMotion == widget.adaptiveMotion) return;
    if (widget.adaptiveMotion) {
      WidgetsBinding.instance.addObserver(this);
    } else {
      WidgetsBinding.instance.removeObserver(this);
    }
    _updatePulse();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (widget.adaptiveMotion) _updatePulse();
  }

  void _updatePulse() {
    final lifecycle = WidgetsBinding.instance.lifecycleState;
    final hidden =
        widget.adaptiveMotion &&
        (lifecycle == AppLifecycleState.hidden ||
            lifecycle == AppLifecycleState.paused ||
            lifecycle == AppLifecycleState.detached);
    if (MediaQuery.disableAnimationsOf(context) ||
        (!widget.adaptiveMotion &&
            MediaQuery.accessibleNavigationOf(context)) ||
        !TickerMode.valuesOf(context).enabled ||
        hidden) {
      _pulse.stop();
      _pulse.value = 1;
    } else if (!_pulse.isAnimating) {
      _pulse.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    if (widget.adaptiveMotion) WidgetsBinding.instance.removeObserver(this);
    _pulse.dispose();
    super.dispose();
  }

  Widget _bar({double width = 1, double height = 12}) => Align(
    alignment: Alignment.centerLeft,
    child: FractionallySizedBox(
      widthFactor: width,
      child: Container(
        height: height,
        decoration: BoxDecoration(
          color: Theme.of(
            context,
          ).colorScheme.onSurface.withValues(alpha: 0.09),
          borderRadius: BorderRadius.circular(6),
        ),
      ),
    ),
  );

  Widget _card({bool avatar = false, bool fields = false}) => Container(
    margin: const EdgeInsets.only(bottom: 14),
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surface,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(
        color: Theme.of(
          context,
        ).colorScheme.outlineVariant.withValues(alpha: 0.45),
      ),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            if (avatar) ...[
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Theme.of(
                    context,
                  ).colorScheme.onSurface.withValues(alpha: 0.09),
                  borderRadius: BorderRadius.circular(
                    widget.layout == SkeletonLayout.profile ? 44 : 12,
                  ),
                ),
              ),
              const SizedBox(width: 12),
            ],
            Expanded(
              child: Column(
                children: [
                  _bar(width: 0.72, height: 16),
                  const SizedBox(height: 10),
                  _bar(width: 0.48),
                ],
              ),
            ),
          ],
        ),
        if (widget.layout != SkeletonLayout.history &&
            widget.layout != SkeletonLayout.notifications) ...[
          const SizedBox(height: 20),
          _bar(),
          const SizedBox(height: 10),
          _bar(width: 0.82),
          const SizedBox(height: 14),
          _bar(width: fields ? 1 : 0.38, height: fields ? 44 : 24),
        ],
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final layout = widget.layout;
    final children = <Widget>[
      if (layout == SkeletonLayout.home ||
          layout == SkeletonLayout.detail ||
          layout == SkeletonLayout.profile ||
          layout == SkeletonLayout.form) ...[
        _bar(width: 0.6, height: 24),
        const SizedBox(height: 12),
        _bar(width: 0.85),
        const SizedBox(height: 24),
      ],
      for (
        var i = 0;
        i < (widget.itemCount ?? (layout == SkeletonLayout.history ? 2 : 3));
        i++
      )
        _card(
          avatar:
              layout != SkeletonLayout.form && layout != SkeletonLayout.history,
          fields: layout == SkeletonLayout.form,
        ),
    ];
    final body = widget.scrollable
        ? ListView(
            padding: widget.padding,
            physics: const AlwaysScrollableScrollPhysics(),
            children: children,
          )
        : Padding(
            padding: widget.padding,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          );
    return Semantics(
      label: 'Cargando contenido',
      liveRegion: true,
      child: ExcludeSemantics(
        child: IgnorePointer(
          child: AnimatedBuilder(
            animation: _pulse,
            builder: (context, child) =>
                Opacity(opacity: 0.55 + _pulse.value * 0.45, child: child),
            child: body,
          ),
        ),
      ),
    );
  }
}
