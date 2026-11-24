import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

extension NavigationBack on BuildContext {
  /// Conserva la pila cuando existe; las entradas directas tienen una salida.
  void popOrGo(String fallback) {
    final router = GoRouter.of(this);
    if (router.canPop()) {
      router.pop();
    } else {
      router.go(fallback);
    }
  }
}

/// El botón Atrás del sistema también debe funcionar tras limpiar la sesión.
class NavigationBackScope extends StatelessWidget {
  const NavigationBackScope({
    super.key,
    required this.fallback,
    required this.child,
  });
  final String fallback;
  final Widget child;

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: GoRouter.of(context).canPop(),
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) context.popOrGo(fallback);
    },
    child: child,
  );
}
