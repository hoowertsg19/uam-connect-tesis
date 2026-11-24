import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/router.dart';
import 'package:bolsa_trabajo_uam/core/widgets/retained_tab_stack.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

class _NoSession extends SessionNotifier {
  @override
  Future<String> build() async => '';
}

class _TabProbe extends StatefulWidget {
  const _TabProbe({super.key, required this.id});
  final int id;
  @override
  State<_TabProbe> createState() => _TabProbeState();
}

class _TabProbeState extends State<_TabProbe> {
  final text = TextEditingController();
  int count = 0;
  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      TextField(key: ValueKey('field-${widget.id}'), controller: text),
      TextButton(
        key: ValueKey('add-${widget.id}'),
        onPressed: () => setState(() => count++),
        child: Text('$count'),
      ),
    ],
  );
}

void main() {
  test('todas las rutas de la app declaran una página con transición', () {
    final container = ProviderContainer(
      overrides: [sessionProvider.overrideWith(_NoSession.new)],
    );
    final router = container.read(routerProvider);
    var count = 0;
    void inspect(RouteBase route) {
      if (route is GoRoute) {
        count++;
        expect(route, isA<MotionRoute>());
        expect(route.pageBuilder, isNotNull, reason: route.path);
      }
      if (route is ShellRoute) expect(route.pageBuilder, isNotNull);
      if (route is StatefulShellRoute) expect(route.pageBuilder, isNotNull);
      for (final child in route.routes) {
        inspect(child);
      }
    }

    for (final route in router.configuration.routes) {
      inspect(route);
    }
    expect(count, greaterThan(45));
    router.dispose();
    container.dispose();
  });

  testWidgets(
    'avance y retorno tienen fotogramas intermedios, sin perder la primera página',
    (tester) async {
      final router = GoRouter(
        routes: [
          MotionRoute(
            path: '/',
            builder: (_, _) => const Scaffold(body: Text('primera')),
          ),
          MotionRoute(
            path: '/detail',
            builder: (_, _) => const Scaffold(body: Text('detalle')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(MaterialApp.router(routerConfig: router));
      await tester.pumpAndSettle();
      router.push('/detail');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 120));
      final transition = tester.widget<AppPageTransition>(
        find
            .ancestor(
              of: find.text('detalle'),
              matching: find.byType(AppPageTransition),
            )
            .first,
      );
      expect(transition.animation.value, greaterThan(0));
      expect(transition.animation.value, lessThan(1));
      await tester.pumpAndSettle();
      router.pop();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 90));
      expect(transition.animation.value, greaterThan(0));
      expect(transition.animation.value, lessThan(1));
      await tester.pumpAndSettle();
      expect(find.text('primera'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  for (final reduced in [false, true]) {
    testWidgets(
      'pestañas conservan datos y admiten cambios rápidos; reducido=$reduced',
      (tester) async {
        final selected = ValueNotifier(0);
        final keys = List.generate(3, (_) => GlobalKey<_TabProbeState>());
        addTearDown(selected.dispose);
        await tester.pumpWidget(
          MaterialApp(
            home: ValueListenableBuilder<int>(
              valueListenable: selected,
              builder: (context, index, _) => MediaQuery(
                data: MediaQuery.of(
                  context,
                ).copyWith(disableAnimations: reduced),
                child: Scaffold(
                  body: RetainedTabStack(
                    index: index,
                    count: 3,
                    builder: (_, i) => _TabProbe(key: keys[i], id: i),
                  ),
                ),
              ),
            ),
          ),
        );
        final state = keys[0].currentState;
        expect(
          keys[1].currentState,
          isNull,
          reason: 'Las secciones no visitadas no se inicializan',
        );
        await tester.enterText(
          find.byKey(const ValueKey('field-0')),
          'filtro conservado',
        );
        await tester.tap(find.byKey(const ValueKey('add-0')));
        selected.value = 1;
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 70));
        selected.value = 2;
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 70));
        selected.value = 0;
        await tester.pumpAndSettle();
        expect(identical(keys[0].currentState, state), isTrue);
        expect(state!.text.text, 'filtro conservado');
        expect(state.count, 1);
        expect(keys[1].currentState, isNotNull);
        expect(keys[2].currentState, isNotNull);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
      },
    );
  }

  testWidgets('movimiento reducido muestra el contenido sin transformaciones', (
    tester,
  ) async {
    final animation = AnimationController(vsync: tester, value: .2);
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(disableAnimations: true),
          child: AppPageTransition(
            animation: animation,
            secondary: const AlwaysStoppedAnimation(0),
            child: const Text('contenido estático'),
          ),
        ),
      ),
    );
    expect(find.text('contenido estático'), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(AppPageTransition),
        matching: find.byType(SlideTransition),
      ),
      findsNothing,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    animation.dispose();
  });
}
