import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/expanding_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/core/widgets/fluid_segmented_nav.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

class _TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'fixture-token';
}

class _TestCatalogRepo extends CatalogRepository {
  final List<Map<String, String>> queries = [];

  @override
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async {
    queries.add(query);
    final view = query['view'] ?? 'explore';
    return {
      'jobs': [
        {
          'id': '$view-1',
          'title': 'Oferta $view',
          'companyProfile': {'companyName': 'Empresa UAM'},
          'modality': 'REMOTE',
          'opportunityType': 'VACANCY',
          'capacity': {'isAcceptingApplications': true},
        },
      ],
      'pagination': {'total': 1, 'page': 1, 'totalPages': 1},
      'filters': {
        'careers': <String>[],
        'sectors': ['Tecnología'],
      },
      'profile': {'major': 'Sistemas', 'hasRecommendationData': true},
    };
  }
}

void main() {
  testWidgets('FluidSegmentedNav responde a toque y arrastre horizontal', (
    tester,
  ) async {
    int current = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: StatefulBuilder(
          builder: (context, setState) => Scaffold(
            body: Center(
              child: SizedBox(
                width: 300,
                child: FluidSegmentedNav(
                  items: const [
                    FluidNavItem(label: 'Explorar', icon: Icons.search_rounded),
                    FluidNavItem(
                      label: 'Para mí',
                      icon: Icons.auto_awesome_outlined,
                    ),
                    FluidNavItem(
                      label: 'Guardadas',
                      icon: Icons.bookmark_border_rounded,
                    ),
                  ],
                  selectedIndex: current,
                  onChanged: (i) => setState(() => current = i),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    expect(tester.takeException(), isNull);

    // Toque directo sobre "Para mí".
    await tester.tap(find.text('Para mí'));
    await tester.pumpAndSettle();
    expect(current, 1);

    // Arrastrar desde la izquierda hacia el extremo derecho selecciona "Guardadas".
    final navBox = tester.getRect(find.byType(FluidSegmentedNav));
    final gesture = await tester.startGesture(
      Offset(navBox.left + 30, navBox.center.dy),
    );
    await gesture.moveTo(Offset(navBox.right - 25, navBox.center.dy));
    await tester.pump();
    await gesture.up();
    await tester.pumpAndSettle();
    expect(current, 2);
  });

  testWidgets(
    'ExpandingBottomNavBar conserva badges/keys y soporta arrastre horizontal',
    (tester) async {
      int current = 0;
      const keys = {
        0: Key('nav_0'),
        1: Key('nav_1'),
        2: Key('nav_2'),
        3: Key('nav_3'),
      };

      await tester.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (context, setState) => Scaffold(
              bottomNavigationBar: ExpandingBottomNavBar(
                currentIndex: current,
                onTap: (i) => setState(() => current = i),
                labels: const ['Inicio', 'Vacantes', 'Postulaciones', 'Perfil'],
                activeIcons: const [
                  Icons.home_rounded,
                  Icons.work_rounded,
                  Icons.assignment_rounded,
                  Icons.person_rounded,
                ],
                inactiveIcons: const [
                  Icons.home_outlined,
                  Icons.work_outline_rounded,
                  Icons.assignment_outlined,
                  Icons.person_outline_rounded,
                ],
                badges: const {2: 3},
                itemKeys: keys,
              ),
            ),
          ),
        ),
      );

      expect(find.text('3'), findsOneWidget);
      expect(find.byKey(keys[1]!), findsOneWidget);

      // Toque normal al segundo tab.
      await tester.tap(find.byKey(keys[1]!));
      await tester.pumpAndSettle();
      expect(current, 1);

      // Deslizamiento con el dedo hacia el último tab (Perfil).
      final barRect = tester.getRect(find.byType(ExpandingBottomNavBar));
      final drag = await tester.startGesture(
        Offset(barRect.left + 80, barRect.center.dy),
      );
      await drag.moveTo(Offset(barRect.right - 24, barRect.center.dy));
      await tester.pump();
      await drag.up();
      await tester.pumpAndSettle();
      expect(current, 3);
    },
  );

  testWidgets(
    'StudentVacanciesScreen mantiene nav fluida y transiciona entre secciones',
    (tester) async {
      tester.view.physicalSize = const Size(360, 740);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repo = _TestCatalogRepo();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sessionProvider.overrideWith(_TestSession.new),
            catalogRepositoryProvider.overrideWithValue(repo),
          ],
          child: ScreenUtilInit(
            designSize: const Size(375, 812),
            builder: (_, _) => const MaterialApp(
              home: Scaffold(body: StudentVacanciesScreen()),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Oferta explore'), findsOneWidget);
      expect(find.byType(FluidSegmentedNav), findsOneWidget);

      // Cambio por toque a "Para mí".
      await tester.tap(find.text('Para mí'));
      await tester.pumpAndSettle();
      expect(find.text('Oferta recommended'), findsOneWidget);

      // Cambio por arrastre hacia "Guardadas".
      final navRect = tester.getRect(find.byType(FluidSegmentedNav));
      final drag = await tester.startGesture(
        Offset(navRect.center.dx, navRect.center.dy),
      );
      await drag.moveTo(Offset(navRect.right - 20, navRect.center.dy));
      await tester.pump();
      await drag.up();
      await tester.pumpAndSettle();
      expect(find.text('Oferta saved'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
