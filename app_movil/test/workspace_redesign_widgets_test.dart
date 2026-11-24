import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/public_company_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_company_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/skill_selector.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/public_company_link.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_applicants_screen.dart';
import 'helpers/local_google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/candidate_workspace.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'first';
  void change() => state = const AsyncData('second');
}

class Company extends CompanyProfileNotifier {
  @override
  Future<CompanyProfileData> build() async =>
      CompanyProfileData.fromJson({'id': 'company', 'companyName': 'Empresa'});
}

class Applicants extends CompanyApplicantsNotifier {
  Applicants() : super('job');
  List<CompanyApplicant> rows() => List.generate(
    10,
    (i) => CompanyApplicant.fromJson({
      'id': 'app-$i',
      'jobId': 'job',
      'status': i < 5 ? 'PENDING' : 'REVIEWING',
      'appliedAt': '2026-10-${(i + 1).toString().padLeft(2, '0')}',
      'appliedCvUrl': 'https://example.invalid/cv.pdf',
      'user': {
        'studentProfile': {
          'firstName': 'Persona $i',
          'lastName': 'Pérez',
          'major': 'Ingeniería en Sistemas',
          'skills': [i.isEven ? 'SQL' : 'Figma'],
        },
      },
    }),
  );
  @override
  Future<List<CompanyApplicant>> build() async {
    await ref.watch(sessionProvider.future);
    return rows();
  }

  @override
  Future<void> refresh({bool showLoading = true}) async =>
      state = AsyncData(rows());
}

class PublicRepo extends PublicCompanyRepository {
  final pages = <int>[];
  bool fail = false;
  Completer<void>? pending;
  @override
  Future<PublicCompanyData> fetch(String token, String id, int page) async {
    pages.add(page);
    await pending?.future;
    if (fail) throw StateError('offline');
    return PublicCompanyData.fromJson({
      'company': {
        'id': id,
        'name': token == 'first'
            ? 'Empresa de tecnología y servicios profesionales'
            : 'Otra cuenta',
        'description':
            'Creamos soluciones y oportunidades para desarrollar tu talento.',
        'sector': 'Tecnología',
        'location': 'Managua',
      },
      'jobs': [
        {
          'id': 'offer-$page',
          'title': 'Especialista en análisis y visualización de datos',
          'companyProfile': {'id': id, 'companyName': 'Empresa'},
        },
      ],
      'pagination': {'page': page, 'totalPages': 2, 'total': 13},
    });
  }
}

class CatalogRepo extends CatalogRepository {
  @override
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async => {
    'jobs': [
      {
        'id': 'offer',
        'title': 'Especialista en análisis y visualización de datos',
        'location': 'Managua, Nicaragua',
        'modality': 'REMOTE',
        'companyProfile': {
          'id': 'company',
          'companyName': 'Empresa de servicios profesionales',
        },
        'capacity': {'isAcceptingApplications': true, 'availableSlots': 2},
      },
    ],
    'pagination': {'page': 1, 'totalPages': 1, 'total': 1},
    'filters': {'sectors': <String>[], 'careers': <String>[]},
    'profile': {'major': 'Sistemas', 'hasRecommendationData': true},
  };
}

class FailingWorkspace extends CandidateWorkspaceRepository {
  bool fail = true;
  CandidateWorkspace value = const CandidateWorkspace();
  @override
  Future<CandidateWorkspace> read(String companyId, String jobId) async =>
      value;
  @override
  Future<void> save(
    String companyId,
    String jobId,
    CandidateWorkspace next,
  ) async {
    if (fail) throw StateError('offline');
    value = next;
  }
}

void main() {
  useLocalGoogleFonts();
  setUp(() => SharedPreferences.setMockInitialValues({}));
  Future<void> size(WidgetTester tester, double width, double scale) async {
    tester.view.physicalSize = Size(width, 844);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }

  Future<void> mount(
    WidgetTester tester,
    Widget child, {
    PublicRepo? repo,
    CandidateWorkspaceRepository? workspace,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          companyProfileProvider.overrideWith(Company.new),
          companyApplicantsProvider('job').overrideWith(Applicants.new),
          catalogRepositoryProvider.overrideWithValue(CatalogRepo()),
          if (workspace != null)
            candidateWorkspaceRepositoryProvider.overrideWithValue(workspace),
          if (repo != null)
            publicCompanyRepositoryProvider.overrideWithValue(repo),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) =>
              MaterialApp(theme: AppTheme.lightTheme, home: child),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  test('empresa conserva su id al leer y copiar una oportunidad', () {
    final job = StudentRecommendedJob.fromJson({
      'companyProfile': {'id': 'company', 'companyName': 'Empresa'},
    });
    expect(job.companyId, 'company');
    expect(job.copyWith(saved: true).companyId, 'company');
  });
  for (final width in [320.0, 430.0]) {
    testWidgets('catálogo y filtros completos a $width y texto 200%', (
      tester,
    ) async {
      await size(tester, width, 2);
      await mount(tester, const Scaffold(body: StudentVacanciesScreen()));
      await tester.scrollUntilVisible(
        find.byKey(const ValueKey('catalog-job-offer')),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      final compare = find.widgetWithText(FilterChip, 'Comparar');
      await tester.ensureVisible(compare);
      await tester.pumpAndSettle();
      await tester.tap(compare);
      await tester.pumpAndSettle();
      expect(find.text('1/2'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
    testWidgets('habilidades sugeridas, sin comas y sin desbordes a $width', (
      tester,
    ) async {
      await size(tester, width, 2);
      var skills = <String>[];
      await mount(
        tester,
        Scaffold(
          body: SingleChildScrollView(
            child: StatefulBuilder(
              builder: (_, update) => Padding(
                padding: const EdgeInsets.all(18),
                child: SkillSelector(
                  skills: skills,
                  onChanged: (value) => update(() => skills = value),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.ensureVisible(find.widgetWithText(ActionChip, 'Excel'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ActionChip, 'Excel'));
      await tester.pumpAndSettle();
      expect(skills, ['Excel']);
      await tester.enterText(find.byType(TextField), 'Power BI');
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.widgetWithText(ActionChip, 'Power BI'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ActionChip, 'Power BI'));
      await tester.pumpAndSettle();
      expect(skills, ['Excel', 'Power BI']);
      await tester.enterText(find.byType(TextField), 'SQL, Java');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      expect(find.text('Agrega una habilidad a la vez.'), findsOneWidget);
      expect(skills.length, 2);
      await tester.enterText(find.byType(TextField), 'Oratoria');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();
      expect(skills, contains('Oratoria'));
      await tester.ensureVisible(find.byTooltip('Quitar Excel'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Quitar Excel'));
      await tester.pumpAndSettle();
      expect(skills, isNot(contains('Excel')));
      expect(tester.takeException(), isNull);
    });
    testWidgets('perfil de empresa adaptable y paginado a $width', (
      tester,
    ) async {
      await size(tester, width, 2);
      final repo = PublicRepo();
      await mount(
        tester,
        const StudentCompanyScreen(companyId: 'company'),
        repo: repo,
      );
      expect(
        find.text('Empresa de tecnología y servicios profesionales'),
        findsOneWidget,
      );
      await tester.scrollUntilVisible(
        find.byTooltip('Más ofertas de la empresa'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await Scrollable.ensureVisible(
        tester.element(find.byTooltip('Más ofertas de la empresa')),
        alignment: .5,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Más ofertas de la empresa'));
      await tester.pumpAndSettle();
      expect(repo.pages.last, 2);
      expect(tester.takeException(), isNull);
    });
    testWidgets('postulantes: búsqueda, favoritos y paginación a $width', (
      tester,
    ) async {
      await size(tester, width, 2);
      await mount(
        tester,
        CompanyApplicantsScreen(
          job: CompanyJob.fromJson({
            'id': 'job',
            'title': 'Analista',
            'status': 'OPEN',
          }),
        ),
      );
      await tester.scrollUntilVisible(
        find.byTooltip('Siguientes candidatos'),
        500,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.byTooltip('Siguientes candidatos'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Página 2 de 2'),
        400,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Página 2 de 2'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('favoritos funcionan y un error de guardado permite reintentar', (
    tester,
  ) async {
    final repo = FailingWorkspace();
    await mount(
      tester,
      CompanyApplicantsScreen(
        job: CompanyJob.fromJson({
          'id': 'job',
          'title': 'Analista',
          'status': 'OPEN',
        }),
      ),
      workspace: repo,
    );
    final card = find.byKey(const ValueKey('candidate-app-4'));
    await tester.scrollUntilVisible(
      card,
      300,
      scrollable: find.byType(Scrollable).first,
    );
    final favorite = find.descendant(
      of: card,
      matching: find.byTooltip('Marcar candidato favorito'),
    );
    await tester.ensureVisible(favorite);
    await tester.pumpAndSettle();
    await tester.tap(favorite);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Reintentar preferencias'),
      -350,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('No se guardó esta selección'), findsOneWidget);
    repo.fail = false;
    await tester.tap(find.text('Reintentar preferencias'));
    await tester.pumpAndSettle();
    expect(repo.value.favorites, {'app-4'});
    await tester.scrollUntilVisible(
      find.widgetWithText(FilterChip, 'Favoritos'),
      -350,
      scrollable: find.byType(Scrollable).first,
    );
    await Scrollable.ensureVisible(
      tester.element(find.widgetWithText(FilterChip, 'Favoritos')),
      alignment: .5,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilterChip, 'Favoritos'));
    await tester.pumpAndSettle();
    expect(find.text('1 candidato en esta vista'), findsOneWidget);
    expect(repo.value.favoritesOnly, true);
    await tester.scrollUntilVisible(
      find.byType(TextField),
      -300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.enterText(find.byType(TextField), 'no coincide');
    await tester.pumpAndSettle();
    expect(find.text('0 candidatos en esta vista'), findsOneWidget);
  });
  testWidgets('perfil público muestra error y se recupera al reintentar', (
    tester,
  ) async {
    final repo = PublicRepo()..fail = true;
    await mount(
      tester,
      const StudentCompanyScreen(companyId: 'company'),
      repo: repo,
    );
    expect(find.text('No pudimos cargar la empresa'), findsOneWidget);
    repo.fail = false;
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Acerca de'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Acerca de'));
    await tester.pumpAndSettle();
    expect(find.text('Quiénes somos'), findsOneWidget);
  });
  testWidgets('imagen de empresa abre su perfil por id', (tester) async {
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(
            body: PublicCompanyLink(
              companyId: 'company',
              name: 'Empresa',
              child: SizedBox(
                width: 60,
                height: 60,
                child: Icon(Icons.business),
              ),
            ),
          ),
        ),
        GoRoute(
          path: '/student-company/:id',
          builder: (_, state) =>
              Scaffold(body: Text('Perfil ${state.pathParameters['id']}')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.tap(find.byTooltip('Ver empresa Empresa'));
    await tester.pumpAndSettle();
    expect(find.text('Perfil company'), findsOneWidget);
  });
  test(
    'respuesta pendiente de empresa no reemplaza datos de la siguiente cuenta',
    () async {
      final repo = PublicRepo()..pending = Completer<void>();
      final c = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          publicCompanyRepositoryProvider.overrideWithValue(repo),
        ],
      );
      addTearDown(c.dispose);
      const key = (id: 'company', page: 1);
      final first = c.read(publicCompanyProvider(key).future);
      await Future<void>.delayed(Duration.zero);
      (c.read(sessionProvider.notifier) as Session).change();
      final second = c.read(publicCompanyProvider(key).future);
      repo.pending!.complete();
      await first;
      await second;
      expect(
        c.read(publicCompanyProvider(key)).requireValue.name,
        'Otra cuenta',
      );
    },
  );
  testWidgets('comparación usa dos postulaciones reales de la vacante', (
    tester,
  ) async {
    await size(tester, 390, 1);
    await mount(
      tester,
      CompanyApplicantsScreen(
        job: CompanyJob.fromJson({
          'id': 'job',
          'title': 'Analista',
          'status': 'OPEN',
        }),
      ),
    );
    for (final id in ['app-4', 'app-3']) {
      final card = find.byKey(ValueKey('candidate-$id'));
      await tester.scrollUntilVisible(
        card,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      final compare = find.descendant(
        of: card,
        matching: find.widgetWithText(FilterChip, 'Comparar'),
      );
      await tester.ensureVisible(compare);
      await tester.pumpAndSettle();
      await tester.tap(compare);
      await tester.pumpAndSettle();
    }
    await tester.tap(find.widgetWithText(FilledButton, 'Comparar perfiles'));
    await tester.pumpAndSettle();
    expect(find.text('Comparar perfiles'), findsOneWidget);
    expect(find.text('Situación actual'), findsOneWidget);
    final scope = ProviderScope.containerOf(
      tester.element(find.text('Situación actual')),
    );
    (scope.read(sessionProvider.notifier) as Session).change();
    await tester.pumpAndSettle();
    expect(find.text('Situación actual'), findsNothing);
    expect(
      find.text(
        'La sesión cambió. Vuelve a abrir los candidatos desde tu cuenta.',
      ),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });
}
