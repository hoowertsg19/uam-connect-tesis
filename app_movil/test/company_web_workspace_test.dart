import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/web_route_policy.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_candidate_table.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_report_content.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_applicant_workspace.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_history.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/application_history_section.dart';
import 'helpers/local_google_fonts.dart';
import 'workspace_redesign_widgets_test.dart' show Session, Company, Applicants;
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_applicants_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

final candidate = CompanyApplicant.fromJson({
  'id': 'application',
  'jobId': 'job',
  'status': 'PENDING',
  'user': {
    'email': 'qa@example.invalid',
    'studentProfile': {
      'firstName': 'Participante',
      'lastName': 'Sintético',
      'major': 'Ingeniería en Sistemas de Información',
      'skills': ['Dart', 'SQL'],
      'experience': 'Experiencia exclusivamente sintética.',
    },
  },
});
final report = <String, dynamic>{
  'generatedAt': '2026-11-07T12:00:00Z',
  'summary': {
    'jobsByStatus': {'OPEN': 2, 'CLOSED': 1},
    'applicationsByStatus': {'PENDING': 5, 'REVIEWING': 2},
  },
  'jobs': [
    {
      'id': 'job',
      'title':
          'Oportunidad de análisis y desarrollo de soluciones institucionales',
      'status': 'OPEN',
      'applicationsByStatus': {'PENDING': 5, 'REVIEWING': 2},
    },
  ],
  'pagination': {'page': 1, 'totalPages': 2, 'total': 21},
};

void main() {
  useLocalGoogleFonts();
  Future<void> mount(
    WidgetTester t,
    Widget child,
    double width,
    double scale,
  ) async {
    t.view.physicalSize = Size(width, 900);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    await t.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          companyProfileProvider.overrideWith(Company.new),
          companyApplicantsProvider('job').overrideWith(Applicants.new),
          applicationHistoryProvider(
            'company/applications/application',
          ).overrideWith(
            (ref) async => ApplicationHistory.fromJson({
              'applicationId': 'application',
              'events': [],
              'documents': [],
              'jobVersion': {'versionNumber': 1},
            }),
          ),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          enableScaleWH: () => false,
          enableScaleText: () => false,
          builder: (_, _) => MaterialApp(
            theme: AppTheme.lightTheme,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                textScaler: TextScaler.linear(scale),
                disableAnimations: true,
              ),
              child: child!,
            ),
            home: Scaffold(body: child),
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
  }

  for (final width in [320.0, 768.0, 1024.0, 1440.0, 1920.0]) {
    for (final scale in [1.0, 2.0]) {
      testWidgets('reporte responsive $width texto $scale sin overflow', (
        t,
      ) async {
        await mount(
          t,
          CompanyReportContent(
            data: report,
            page: 1,
            exporting: false,
            onExport: () {},
            onRefresh: () {},
            onPage: (_) {},
            onJob: (_) {},
          ),
          width,
          scale,
        );
        expect(find.text('Reportes'), findsOneWidget);
        expect(find.text('Guardar en Drive'), findsNothing);
        expect(find.text('Descargar Excel'), findsOneWidget);
        expect(t.takeException(), isNull);
        await t.scrollUntilVisible(
          find.text('Ver candidatos'),
          300,
          scrollable: find.byType(Scrollable).first,
        );
        expect(t.takeException(), isNull);
      });
    }
  }
  for (final width in [320.0, 768.0, 1440.0]) {
    testWidgets('perfil e historial reutilizado $width texto 200%', (t) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await mount(
        t,
        CompanyApplicantWorkspace(
          job: CompanyJob.fromJson({'id': 'job', 'title': 'Vacante sintética'}),
          applicant: candidate,
          statusFocus: node,
          onBack: () {},
          onCv: () {},
          onChange: () {},
        ),
        width,
        2,
      );
      expect(find.text('Participante Sintético'), findsOneWidget);
      expect(t.takeException(), isNull);
      await t.scrollUntilVisible(
        find.text('Historial de postulación'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(t.takeException(), isNull);
    });
  }
  testWidgets('reporte vacío conserva métricas cero y explicación útil', (
    t,
  ) async {
    await mount(
      t,
      CompanyReportContent(
        data: {
          'summary': {'jobsByStatus': {}, 'applicationsByStatus': {}},
          'jobs': [],
          'pagination': {'totalPages': 0, 'page': 1, 'total': 0},
        },
        page: 1,
        exporting: false,
        onExport: () {},
        onRefresh: () {},
        onPage: (_) {},
        onJob: (_) {},
      ),
      320,
      2,
    );
    await t.scrollUntilVisible(
      find.text('Aún no hay vacantes para incluir en este reporte.'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(
      find.text('Aún no hay vacantes para incluir en este reporte.'),
      findsOneWidget,
    );
    expect(t.takeException(), isNull);
  });
  testWidgets('tabla conserva la identidad de selección, favorito y apertura', (
    t,
  ) async {
    String? selected, favorite, opened;
    await mount(
      t,
      CompanyCandidateTable(
        candidates: [candidate],
        selected: const {},
        favorites: const {},
        onSelect: (id) => selected = id,
        onFavorite: (id) => favorite = id,
        onOpen: (a) => opened = a.id,
      ),
      1024,
      1,
    );
    await t.tap(find.byType(Checkbox));
    expect(selected, candidate.id);
    await t.tap(find.byTooltip('Marcar a Participante Sintético favorito'));
    expect(favorite, candidate.id);
    Focus.of(t.element(find.text(candidate.fullName))).requestFocus();
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(opened, candidate.id);
    expect(t.takeException(), isNull);
  });
  testWidgets('búsqueda conserva editor, foco y control de limpiar estable', (
    t,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await mount(
      t,
      CompanyApplicantsScreen(
        job: CompanyJob.fromJson({'id': 'job', 'title': 'Prueba'}),
      ),
      1024,
      1,
    );
    final finder = find.byKey(const ValueKey('candidate-search'));
    final before = t.state(finder);
    final field = t.widget<TextField>(finder);
    expect(field.decoration!.suffixIcon, isNotNull);
    expect(
      t
          .widget<IconButton>(
            find.byWidgetPredicate(
              (w) => w is IconButton && w.tooltip == 'Limpiar búsqueda',
            ),
          )
          .onPressed,
      isNull,
    );
    field.focusNode!.requestFocus();
    await t.pump();
    for (final value in ['A', 'An', 'Ana']) {
      t.testTextInput.enterText(value);
      await t.pump();
    }
    expect(identical(t.state(finder), before), isTrue);
    expect(identical(t.widget<TextField>(finder), field), isTrue);
    expect(t.widget<TextField>(finder).controller!.text, 'Ana');
    expect(field.focusNode!.hasFocus, isTrue);
    expect(
      t
          .widget<IconButton>(
            find.byWidgetPredicate(
              (w) => w is IconButton && w.tooltip == 'Limpiar búsqueda',
            ),
          )
          .onPressed,
      isNotNull,
    );
    expect(t.takeException(), isNull);
  });
  testWidgets('filtrar y restaurar filas conserva destinos semánticos', (
    t,
  ) async {
    final handle = t.ensureSemantics();
    final other = CompanyApplicant.fromJson({
      'id': 'other',
      'status': 'PENDING',
      'user': {
        'email': 'other@example.invalid',
        'studentProfile': {'firstName': 'Otro', 'lastName': 'Sintético'},
      },
    });
    List<CompanyApplicant> rows = [candidate, other];
    late StateSetter change;
    String? opened;
    await mount(
      t,
      StatefulBuilder(
        builder: (context, setState) {
          change = setState;
          return CompanyCandidateTable(
            candidates: rows,
            selected: const {},
            favorites: const {},
            onSelect: (_) {},
            onFavorite: (_) {},
            onOpen: (a) => opened = a.id,
          );
        },
      ),
      1024,
      1,
    );
    for (final next in [
      [candidate],
      [other, candidate],
      [candidate],
    ]) {
      change(() => rows = next);
      await t.pumpAndSettle();
      final node = t.getSemantics(find.text(candidate.fullName));
      expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isTrue);
      node.owner!.performAction(node.id, SemanticsAction.tap);
      await t.pump();
      expect(opened, candidate.id);
      expect(t.takeException(), isNull);
    }
    await t.pumpWidget(const SizedBox());
    handle.dispose();
  });
  test(
    'paginación de reportes acepta solo números y retira consultas privadas',
    () {
      expect(
        canonicalWebLocation(
          Uri.parse('/company-reports?page=2&token=privado&name=Persona'),
        ).toString(),
        '/company-reports?page=2',
      );
      for (final query in [
        'page=0',
        'page=1000001',
        'page=-1',
        'page=x',
        'page=2&page=3',
      ]) {
        expect(
          canonicalWebLocation(Uri.parse('/company-reports?$query')).toString(),
          '/company-reports',
        );
      }
    },
  );
}
