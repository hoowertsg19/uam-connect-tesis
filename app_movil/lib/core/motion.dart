import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

enum MotionKind { forward, root, form, sheet, success, tab, fade }

abstract final class AppMotion {
  static const duration = Duration(milliseconds: 380);
  static const reverseDuration = Duration(milliseconds: 290);

  // Composiciones adaptativas. Las rutas existentes conservan sus duraciones.
  static const interaction = Duration(milliseconds: 140);
  static const stateChange = Duration(milliseconds: 180);
  static const panelEntry = Duration(milliseconds: 240);
  static const entryOffset = 8.0;

  static Duration stagger(int order) =>
      Duration(milliseconds: order.clamp(0, 5) * 32);

  static bool reduced(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context) ||
      !TickerMode.valuesOf(context).enabled;

  static MotionKind forPath(String path) {
    if (path.endsWith('dashboard') || path == '/session-check') {
      return MotionKind.root;
    }
    if (path.contains('register') ||
        path.contains('password') ||
        path.contains('skills')) {
      return MotionKind.form;
    }
    return MotionKind.forward;
  }
}

/// La política por defecto también cubre rutas nuevas que solo declaren builder.
class MotionRoute extends GoRoute {
  MotionRoute({
    required super.path,
    super.name,
    super.parentNavigatorKey,
    super.redirect,
    super.onExit,
    super.caseSensitive,
    super.routes,
    GoRouterWidgetBuilder? builder,
    GoRouterPageBuilder? pageBuilder,
    bool singleSurface = false,
  }) : super(
         pageBuilder:
             pageBuilder ??
             (builder == null
                 ? null
                 : (context, state) => MotionPage(
                     key: state.pageKey,
                     kind: AppMotion.forPath(state.uri.path),
                     transitionDuration:
                         MediaQuery.maybeOf(context)?.disableAnimations == true
                         ? Duration.zero
                         : singleSurface
                         ? AppMotion.interaction
                         : AppMotion.duration,
                     reverseTransitionDuration:
                         MediaQuery.maybeOf(context)?.disableAnimations == true
                         ? Duration.zero
                         : singleSurface
                         ? AppMotion.interaction
                         : AppMotion.reverseDuration,
                     transitionsBuilder: singleSurface
                         ? _singleSurfaceTransition
                         : null,
                     child: singleSurface
                         ? RepaintBoundary(child: builder(context, state))
                         : builder(context, state),
                   )),
       );
}

Widget _singleSurfaceTransition(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) {
  if (AppMotion.reduced(context)) return child;
  return SlideTransition(
    position: Tween(
      begin: const Offset(.018, 0),
      end: Offset.zero,
    ).animate(animation.drive(CurveTween(curve: Curves.easeOutCubic))),
    child: child,
  );
}

class MotionPage<T> extends CustomTransitionPage<T> {
  MotionPage({
    required super.child,
    super.key,
    super.name,
    super.arguments,
    MotionKind kind = MotionKind.forward,
    double direction = 1,
    Duration? transitionDuration,
    Duration? reverseTransitionDuration,
    RouteTransitionsBuilder? transitionsBuilder,
  }) : super(
         transitionDuration: transitionDuration ?? AppMotion.duration,
         reverseTransitionDuration:
             reverseTransitionDuration ?? AppMotion.reverseDuration,
         transitionsBuilder:
             transitionsBuilder ??
             (context, animation, secondary, child) => AppPageTransition(
               animation: animation,
               secondary: secondary,
               kind: kind,
               direction: direction,
               child: child,
             ),
       );
}

class AppPageTransition extends StatelessWidget {
  const AppPageTransition({
    super.key,
    required this.animation,
    required this.secondary,
    required this.child,
    this.kind = MotionKind.forward,
    this.direction = 1,
  });
  final Animation<double> animation;
  final Animation<double> secondary;
  final MotionKind kind;
  final double direction;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    final progress = animation.drive(CurveTween(curve: Curves.easeOutCubic));
    final behind = secondary.drive(CurveTween(curve: Curves.easeInOutCubic));
    final offset = switch (kind) {
      MotionKind.forward => Offset(.07 * direction, 0),
      MotionKind.root => const Offset(0, .018),
      MotionKind.form => const Offset(0, .035),
      MotionKind.sheet => const Offset(0, .085),
      MotionKind.success => const Offset(0, .025),
      MotionKind.tab => Offset(.022 * direction, 0),
      MotionKind.fade => Offset.zero,
    };
    final startScale = switch (kind) {
      MotionKind.root => .985,
      MotionKind.success => .95,
      _ => 1.0,
    };
    return ScaleTransition(
      scale: Tween(begin: 1.0, end: .99).animate(behind),
      child: SlideTransition(
        position: Tween(
          begin: Offset.zero,
          end: const Offset(-.012, 0),
        ).animate(behind),
        child: FadeTransition(
          opacity: progress,
          child: SlideTransition(
            position: Tween(begin: offset, end: Offset.zero).animate(progress),
            child: ScaleTransition(
              scale: Tween(begin: startScale, end: 1.0).animate(progress),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}

/// Cubre MaterialPageRoute usados fuera de GoRouter con la misma gramática.
class AppMotionTransitionsBuilder extends PageTransitionsBuilder {
  const AppMotionTransitionsBuilder();
  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => AppPageTransition(
    animation: animation,
    secondary: secondaryAnimation,
    kind: route.fullscreenDialog ? MotionKind.sheet : MotionKind.forward,
    child: child,
  );
}
