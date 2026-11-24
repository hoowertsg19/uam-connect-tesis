import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_catalog.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

class _W03bSession extends SessionNotifier {
  @override
  Future<String> build() async => 'token-w03b';
}

class _FakeCatalogRepo extends CatalogRepository {
  final List<Map<String, String>> queries = <Map<String, String>>[];
  bool emptySaved = false;

  @override
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async {
    queries.add(Map<String, String>.from(query));
    final view = query['view'] ?? 'explore';
    if (view == 'saved' && emptySaved) {
      return {
        'jobs': const <Map<String, dynamic>>[],
        'pagination': {'page': 1, 'totalPages': 1, 'total': 0},
        'filters': {
          'sectors': ['Tecnología'],
          'careers': ['Ingeniería en Sistemas'],
        },
        'profile': {
          'major': 'Ingeniería en Sistemas',
          'hasRecommendationData': true,
        },
      };
    }

    final page = int.tryParse(query['page'] ?? '1') ?? 1;
    return {
      'jobs': [
        {
          'id': 'job-$view-$page-1',
          'title': view == 'recommended'
              ? 'Practicante Backend Dart'
              : 'Analista de Datos UAM',
          'location': 'Managua',
          'modality': 'HYBRID',
          'opportunityType': 'INTERNSHIP',
          'companyProfile': {'id': 'comp-1', 'companyName': 'TechNica'},
          'capacity': {'isAcceptingApplications': true, 'availableSlots': 3},
          if (view == 'recommended')
            'matchReasons': ['Coincide con tu carrera y modalidad'],
        },
        {
          'id': 'job-$view-$page-2',
          'title': 'Asistente de Producto Digital',
          'location': 'Managua',
          'modality': 'REMOTE',
          'opportunityType': 'VACANCY',
          'companyProfile': {'id': 'comp-2', 'companyName': 'InnovaLab'},
          'capacity': {'isAcceptingApplications': true, 'availableSlots': 1},
        },
      ],
      'pagination': {'page': page, 'totalPages': 2, 'total': 5},
      'filters': {
        'sectors': ['Tecnología', 'Educación'],
        'careers': ['Ingeniería en Sistemas'],
      },
      'profile': {
        'major': 'Ingeniería en Sistemas',
        'hasRecommendationData': true,
      },
    };
  }

  @override
  Future<StudentRecommendedJob?> detail(String token, String id) async =>
      StudentRecommendedJob.fromJson({
        'id': id,
        'title': 'Detalle actualizado $id',
        'modality': 'HYBRID',
        'companyProfile': {'id': 'comp-1', 'companyName': 'TechNica'},
      });
}

Widget _wrapCatalog(
  Widget child,
  _FakeCatalogRepo repo, {
  double textScale = 1.0,
}) {
  return ProviderScope(
    overrides: [
      sessionProvider.overrideWith(_W03bSession.new),
      catalogRepositoryProvider.overrideWithValue(repo),
    ],
    child: ScreenUtilInit(
      designSize: const Size(1440, 960),
      builder: (_, _) => MaterialApp(
        theme: AppTheme.lightTheme,
        builder: (context, home) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: home!,
        ),
        home: Scaffold(body: child),
      ),
    ),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts(bundledPoppins: true);

  for (final width in [1440.0, 1024.0, 768.0, 390.0, 320.0]) {
    testWidgets('PAR-02/03 catálogo V2 rinde sin desbordes en $width px', (
      tester,
    ) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 960);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repo = _FakeCatalogRepo();
      await tester.pumpWidget(
        _wrapCatalog(
          const StudentVacanciesScreen(useWebV2: true, initialQuery: {}),
          repo,
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(V2ParticipantCatalogView), findsOneWidget);
      expect(find.text('5 oportunidades'), findsOneWidget);
      expect(find.text('Analista de Datos UAM'), findsOneWidget);
      expect(find.text('Mostrando 1–2 de 5'), findsOneWidget);
      expect(find.textContaining('Empresa de ejemplo'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('PAR-02/03 cambia entre Explorar, Recomendadas y Guardadas', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1440, 960);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repo = _FakeCatalogRepo()..emptySaved = true;
    await tester.pumpWidget(
      _wrapCatalog(
        const StudentVacanciesScreen(useWebV2: true, initialQuery: {}),
        repo,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Oportunidades que conectan contigo'), findsOneWidget);

    await tester.tap(find.text('Recomendadas'));
    await tester.pumpAndSettle();
    expect(find.text('Recomendadas para ti'), findsOneWidget);
    expect(find.text('Practicante Backend Dart'), findsOneWidget);
    expect(find.text('Coincide con tu carrera y modalidad'), findsOneWidget);

    await tester.tap(find.text('Guardadas'));
    await tester.pumpAndSettle();
    expect(find.text('Tus vacantes guardadas'), findsOneWidget);
    expect(find.text('Tu selección empieza aquí'), findsOneWidget);

    await tester.tap(find.text('Explorar ofertas'));
    await tester.pumpAndSettle();
    expect(find.text('Oportunidades que conectan contigo'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'PAR-02 filtros de rail izquierdo, búsqueda y comparación funcionan con repo real',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(1440, 960);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repo = _FakeCatalogRepo();
      await tester.pumpWidget(
        _wrapCatalog(
          const StudentVacanciesScreen(useWebV2: true, initialQuery: {}),
          repo,
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Híbrido'));
      await tester.pumpAndSettle();
      expect(repo.queries.last['modality'], 'HYBRID');

      await tester.enterText(find.byType(TextField).first, 'Flutter');
      await tester.tap(find.widgetWithText(FilledButton, 'Buscar'));
      await tester.pumpAndSettle();
      expect(repo.queries.last['search'], 'Flutter');

      final compareChips = find.widgetWithText(FilterChip, 'Comparar');
      await tester.tap(compareChips.first);
      await tester.pumpAndSettle();
      await tester.tap(compareChips.last);
      await tester.pumpAndSettle();

      expect(find.text('2/2 seleccionadas para comparar'), findsOneWidget);
      await tester.tap(find.widgetWithText(FilledButton, 'Comparar'));
      await tester.pumpAndSettle();
      expect(find.text('Comparar ofertas'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('PAR-02 soporta escala 200% en móvil sin overflow', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 900);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repo = _FakeCatalogRepo();
    await tester.pumpWidget(
      _wrapCatalog(
        const StudentVacanciesScreen(useWebV2: true, initialQuery: {}),
        repo,
        textScale: 2.0,
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
