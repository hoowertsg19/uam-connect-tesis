import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_job_application_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';

class Session extends SessionNotifier {
  static int logouts = 0;
  @override
  Future<String> build() async => 'fixture';
  @override
  Future<void> logout() async {
    logouts++;
    state = const AsyncData('');
  }
}

class Catalog extends CatalogRepository {
  final queries = <Map<String, String>>[];
  int details = 0;
  @override
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async {
    queries.add(query);
    return {
      'jobs': List.generate(
        2,
        (i) => {
          'id': '$i',
          'title': 'Oferta $i',
          'companyProfile': {'companyName': 'Empresa López'},
          'modality': 'REMOTE',
          'opportunityType': 'INTERNSHIP',
          'capacity': {'isAcceptingApplications': true},
        },
      ),
      'pagination': {'total': 2, 'page': 1, 'totalPages': 1},
      'filters': {
        'careers': <String>[],
        'sectors': ['Tecnología'],
      },
      'profile': {'major': '', 'hasRecommendationData': false},
    };
  }

  @override
  Future<StudentRecommendedJob?> detail(String token, String id) async {
    details++;
    return StudentRecommendedJob.fromJson({
      'id': id,
      'title': 'Oferta actualizada $id',
      'modality': 'REMOTE',
    });
  }
}

void main() {
  testWidgets('completar perfil abre la edición de perfil', (tester) async {
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(
            body: StudentVacanciesScreen(initialView: 'recommended'),
          ),
        ),
        GoRoute(
          path: '/student-profile-edit',
          builder: (_, _) => const Scaffold(body: Text('Edición de perfil')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          catalogRepositoryProvider.overrideWithValue(Catalog()),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp.router(routerConfig: router),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.text('Completa tu perfil para obtener motivos de afinidad'),
    );
    await tester.pumpAndSettle();
    expect(find.text('Edición de perfil'), findsOneWidget);
  });
  test('actualiza la vacante desde su detalle publicado', () async {
    final api = Catalog();
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        catalogRepositoryProvider.overrideWithValue(api),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    final job = await container
        .read(studentJobApplicationProvider)
        .fetchLatestJob('0');
    expect(job?.title, 'Oferta actualizada 0');
    expect(api.details, 1);
  });
  authTest();
  for (final width in [320.0, 375.0, 430.0]) {
    testWidgets(
      'Vacantes: búsqueda, filtros y comparación sin desbordes a $width px',
      (tester) async {
        tester.view.physicalSize = Size(
          width,
          width == 320
              ? 568
              : width == 375
              ? 667
              : 932,
        );
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final api = Catalog();
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              sessionProvider.overrideWith(Session.new),
              catalogRepositoryProvider.overrideWithValue(api),
            ],
            child: MaterialApp(
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(
                  context,
                ).copyWith(textScaler: const TextScaler.linear(1.3)),
                child: child!,
              ),
              home: const Scaffold(body: StudentVacanciesScreen()),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Vacantes'), findsOneWidget);
        await tester.enterText(find.byType(TextField).first, 'Dart');
        await tester.pump(const Duration(milliseconds: 400));
        await tester.pumpAndSettle();
        expect(api.queries.last['search'], 'Dart');
        final requestsAfterSearch = api.queries.length;
        await tester.testTextInput.receiveAction(TextInputAction.done);
        await tester.pumpAndSettle();
        expect(api.queries, hasLength(requestsAfterSearch));
        await tester.tap(find.byTooltip('Filtros'));
        await tester.pumpAndSettle();
        expect(
          find.text('Mi carrera no está disponible en el perfil'),
          findsOneWidget,
        );
        await tester.ensureVisible(find.text('Aplicar filtros'));
        await tester.tap(find.text('Aplicar filtros'));
        await tester.pumpAndSettle();
        ScreenUtil.init(
          tester.element(find.byType(MaterialApp)),
          designSize: const Size(375, 812),
        );
        final compare = find.widgetWithText(FilterChip, 'Comparar');
        await tester.scrollUntilVisible(
          find.byKey(const ValueKey('catalog-job-0')),
          180,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.ensureVisible(compare.first);
        await tester.pumpAndSettle();
        await tester.tap(compare.first);
        await tester.pumpAndSettle();
        await tester.scrollUntilVisible(
          find.byKey(const ValueKey('catalog-job-1')),
          180,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.ensureVisible(compare.last);
        await tester.pumpAndSettle();
        await tester.tap(compare.last);
        await tester.pumpAndSettle();
        expect(find.text('2/2'), findsOneWidget);
        expect(
          tester
              .widget<FilledButton>(
                find.widgetWithText(FilledButton, 'Comparar'),
              )
              .onPressed,
          isNotNull,
        );
        await tester.tap(find.widgetWithText(FilledButton, 'Comparar'));
        await tester.pumpAndSettle();
        expect(api.details, 2);
        expect(find.text('Comparar ofertas'), findsOneWidget);
        expect(find.text('Oferta actualizada 0'), findsOneWidget);
      },
    );
  }
}

class ExpiredCatalog extends Catalog {
  @override
  Future<StudentRecommendedJob?> detail(String token, String id) async {
    final request = RequestOptions(path: 'detail');
    throw DioException(
      requestOptions: request,
      response: Response(
        requestOptions: request,
        statusCode: 401,
        data: {'message': 'Expired'},
      ),
    );
  }
}

void authTest() {
  testWidgets(
    'sesión vencida al abrir detalle se cierra y no aparenta error de conexión',
    (tester) async {
      Session.logouts = 0;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sessionProvider.overrideWith(Session.new),
            catalogRepositoryProvider.overrideWithValue(ExpiredCatalog()),
          ],
          child: const MaterialApp(
            home: Scaffold(body: StudentVacanciesScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final open = find.text('Ver detalles').first;
      await tester.ensureVisible(open);
      await tester.pumpAndSettle();
      await tester.tap(open);
      await tester.pumpAndSettle();
      expect(Session.logouts, 1);
    },
  );
}
