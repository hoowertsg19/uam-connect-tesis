import 'package:flutter/material.dart';

class AuthEntranceColumn extends StatelessWidget {
  const AuthEntranceColumn({
    super.key,
    required this.children,
    this.crossAxisAlignment = CrossAxisAlignment.center,
  });
  final List<Widget> children;
  final CrossAxisAlignment crossAxisAlignment;

  @override
  Widget build(BuildContext context) {
    final column = Column(
      crossAxisAlignment: crossAxisAlignment,
      children: staggerAuthChildren(children),
    );
    return context.dependOnInheritedWidgetOfExactType<_EntranceScope>() != null
        ? column
        : AuthEntrance(child: column);
  }
}

/// El panel y sus campos usan el mismo reloj: primero asciende la superficie,
/// después aparecen sus elementos. La foto superior conserva su posición.
class AuthPanelClip extends StatelessWidget {
  const AuthPanelClip({
    super.key,
    required this.borderRadius,
    required this.child,
  });
  final BorderRadiusGeometry borderRadius;
  final Widget child;

  @override
  Widget build(BuildContext context) => AuthEntrance(
    child: _PanelReveal(
      child: ClipRRect(borderRadius: borderRadius, child: child),
    ),
  );
}

class _PanelReveal extends StatelessWidget {
  const _PanelReveal({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    final clock = context
        .dependOnInheritedWidgetOfExactType<_EntranceScope>()!
        .animation;
    return FadeTransition(
      opacity: clock.drive(
        CurveTween(curve: const Interval(0, .44, curve: Curves.easeOutCubic)),
      ),
      child: SlideTransition(
        position: Tween(begin: const Offset(0, 1), end: Offset.zero).animate(
          clock.drive(
            CurveTween(
              curve: const Interval(0, .72, curve: Curves.easeOutCubic),
            ),
          ),
        ),
        child: child,
      ),
    );
  }
}

/// Un reloj compartido; los hijos del formulario no se reconstruyen por fotograma.
class AuthEntrance extends StatefulWidget {
  const AuthEntrance({
    super.key,
    required this.child,
    this.followRoute = false,
    this.duration = const Duration(milliseconds: 650),
    this.routeStart = .78,
  });

  /// Espera al final del zoom, pero conserva un reloj independiente de la ruta.
  final bool followRoute;
  final Duration duration;
  final double routeStart;
  final Widget child;
  @override
  State<AuthEntrance> createState() => _AuthEntranceState();
}

class _AuthEntranceState extends State<AuthEntrance>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: widget.duration);
  }

  bool _started = false;
  Animation<double>? _route;

  void _startWhenReady() {
    if (_started || (_route != null && _route!.value < widget.routeStart)) {
      return;
    }
    _started = true;
    _controller.forward();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final route = widget.followRoute ? ModalRoute.of(context)?.animation : null;
    if (route != _route) {
      _route?.removeListener(_startWhenReady);
      _route = route;
      _route?.addListener(_startWhenReady);
    }
    if (MediaQuery.disableAnimationsOf(context)) {
      _started = true;
      _controller.value = 1;
    } else if (_route == null) {
      _startWhenReady();
    } else {
      // Al instalar una ruta Flutter puede exponer inicialmente valor 1 antes
      // de comenzar el vuelo en 0. Esperar al primer fotograma evita anticiparlo.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _startWhenReady();
      });
    }
  }

  @override
  void dispose() {
    _route?.removeListener(_startWhenReady);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _EntranceScope(
    animation: MediaQuery.disableAnimationsOf(context)
        ? const AlwaysStoppedAnimation(1.0)
        : _controller,
    child: widget.child,
  );
}

class _EntranceScope extends InheritedWidget {
  const _EntranceScope({required this.animation, required super.child});
  final Animation<double> animation;
  @override
  bool updateShouldNotify(_EntranceScope oldWidget) =>
      animation != oldWidget.animation;
}

class AuthEntranceItem extends StatelessWidget {
  const AuthEntranceItem({
    super.key,
    required this.order,
    required this.child,
    this.interval,
    this.distance = 10,
    this.beginScale = 1,
  });
  final int order;
  final Widget child;
  final Interval? interval;
  final double distance;
  final double beginScale;
  @override
  Widget build(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<_EntranceScope>();
    if (scope == null || MediaQuery.disableAnimationsOf(context)) return child;
    final start = (order * .045).clamp(0.0, .48);
    final progress = scope.animation.drive(
      CurveTween(
        curve:
            interval ?? Interval(start, start + .5, curve: Curves.easeOutCubic),
      ),
    );
    return FadeTransition(
      opacity: progress,
      child: AnimatedBuilder(
        animation: progress,
        child: child,
        builder: (context, child) => Transform.translate(
          offset: Offset(0, distance * (1 - progress.value)),
          child: Transform.scale(
            scale: beginScale + (1 - beginScale) * progress.value,
            child: IgnorePointer(
              ignoring: progress.value < .5,
              child: ExcludeSemantics(
                excluding: progress.value == 0,
                child: child!,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Los espaciadores/flex conservan sus restricciones y no se animan.
List<Widget> staggerAuthChildren(List<Widget> children) {
  var order = 0;
  return [
    for (final child in children)
      if ((child is SizedBox && child.child == null) ||
          child is Spacer ||
          child is Expanded)
        child
      else
        AuthEntranceItem(order: order++, child: child),
  ];
}
