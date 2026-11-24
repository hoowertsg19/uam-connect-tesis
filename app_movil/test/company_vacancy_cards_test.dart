import 'package:flutter/services.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_vacancies_screen.dart';
import 'helpers/local_google_fonts.dart';

class Jobs extends CompanyJobsNotifier {
  static String status = 'OPEN';
  static String? archivedReason;
  @override
  Future<void> archiveJob(CompanyJob job, {String? reason}) async {
    archivedReason = reason;
  }

  @override
  Future<List<CompanyJob>> build() async => [
    CompanyJob.fromJson({
      'id': 'job',
      'title': 'Especialista en análisis y visualización de datos',
      'status': status,
      'modality': 'REMOTE',
      'versionNumber': 8,
      'applicationStats': {'total': 3, 'pending': 1},
    }),
  ];
}

Future<GoRouter> mount(
  WidgetTester tester, {
  double width = 390,
  double scale = 1,
}) async {
  tester.view.physicalSize = Size(width, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  final router = GoRouter(
    initialLocation: '/company-vacancies',
    routes: [
      GoRoute(
        path: '/company-vacancies',
        builder: (_, _) => const CompanyVacanciesScreen(),
      ),
      GoRoute(
        path: '/company-applicants',
        builder: (_, _) => const Scaffold(body: Text('Postulantes')),
      ),
      GoRoute(
        path: '/create-vacancy',
        builder: (_, _) => const Scaffold(body: Text('Editar')),
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [companyJobsProvider.overrideWith(Jobs.new)],
      child: ScreenUtilInit(
        designSize: const Size(390, 844),
        builder: (_, _) => MaterialApp.router(routerConfig: router),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.pump(const Duration(seconds: 1));
  await tester.pumpAndSettle();
  return router;
}

void main() {
  testWidgets('Escape cancela el diálogo destructivo y conserva el borrador', (
    tester,
  ) async {
    Jobs.status = 'DRAFT';
    await mount(tester);
    await tester.drag(find.byType(Dismissible).first, const Offset(-500, 0));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextButton, 'Cancelar'), findsOneWidget);
    expect(Focus.of(tester.element(find.text('Cancelar'))).hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextButton, 'Cancelar'), findsNothing);
    expect(find.byType(Dismissible), findsOneWidget);
    expect(
      tester
          .widget<IconButton>(
            find.widgetWithIcon(IconButton, Icons.more_horiz_rounded),
          )
          .focusNode!
          .hasFocus,
      isTrue,
    );
  });
  test(
    'edición por ID conserva el contrato de borrador y revisión material',
    () {
      for (final status in [
        'DRAFT',
        'REJECTED',
        'PAUSED',
        'OPEN',
        'PENDING_APPROVAL',
        'CLOSED',
        'ARCHIVED',
      ]) {
        final job = CompanyJob.fromJson({'id': 'synthetic', 'status': status});
        expect(
          job.canEditDraft,
          ['DRAFT', 'REJECTED', 'PAUSED'].contains(status),
          reason: status,
        );
      }
    },
  );
  useLocalGoogleFonts();
  setUp(() {
    Jobs.status = 'OPEN';
    Jobs.archivedReason = null;
  });
  testWidgets(
    'archivar exige motivo y conserva el formulario hasta que sea válido',
    (tester) async {
      await mount(tester);
      await tester.tap(find.byTooltip('Más opciones'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Archivar vacante'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Archivar'));
      await tester.pumpAndSettle();
      expect(find.text('Indica por qué archivas esta oferta.'), findsOneWidget);
      expect(Jobs.archivedReason, isNull);
      await tester.enterText(find.byType(TextField), 'Convocatoria finalizada');
      await tester.tap(find.widgetWithText(FilledButton, 'Archivar'));
      await tester.pumpAndSettle();
      expect(Jobs.archivedReason, 'Convocatoria finalizada');
    },
  );
  for (final entry in {
    'PAUSED': 'Ver postulantes',
    'CLOSED': 'Ver postulantes',
    'ARCHIVED': 'Ver postulantes',
    'REJECTED': 'Corregir y reenviar',
    'PENDING_APPROVAL': 'Esperando revisión',
  }.entries) {
    testWidgets('tarjeta ${entry.key} conserva su acción adecuada', (
      tester,
    ) async {
      Jobs.status = entry.key;
      await mount(tester);
      final card = find.byKey(const ValueKey('job-card-job'));
      expect(
        find.descendant(of: card, matching: find.text(entry.value)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: card, matching: find.text('Cerrar')),
        findsNothing,
      );
      expect(tester.takeException(), isNull);
    });
  }
  for (final width in [320.0, 430.0]) {
    for (final scale in [1.0, 2.0]) {
      testWidgets('tarjeta simplificada a $width px y texto $scale', (
        tester,
      ) async {
        final router = await mount(tester, width: width, scale: scale);
        final card = find.byKey(const ValueKey('job-card-job'));
        expect(
          find.descendant(of: card, matching: find.text('v8')),
          findsNothing,
        );
        expect(
          find.descendant(of: card, matching: find.textContaining('Bandeja')),
          findsNothing,
        );
        expect(
          find.descendant(of: card, matching: find.text('Cerrar')),
          findsNothing,
        );
        expect(
          find.descendant(of: card, matching: find.byType(FilledButton)),
          findsOneWidget,
        );
        expect(find.text('3 postulantes'), findsOneWidget);
        expect(find.text('1 nuevo'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.ensureVisible(find.text('Ver postulantes'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Ver postulantes'));
        await tester.pumpAndSettle();
        expect(
          router.routerDelegate.currentConfiguration.last.matchedLocation,
          '/company-applicants',
        );
      });
    }
  }
  testWidgets('acciones secundarias sólo se muestran al abrir Más opciones', (
    tester,
  ) async {
    await mount(tester);
    expect(find.text('Pausar vacante'), findsNothing);
    await tester.tap(find.byTooltip('Más opciones'));
    await tester.pumpAndSettle();
    expect(find.text('Pausar vacante'), findsOneWidget);
    expect(find.text('Editar oferta'), findsOneWidget);
    expect(find.text('Archivar vacante'), findsOneWidget);
    await tester.tap(find.text('Editar oferta'));
    await tester.pumpAndSettle();
    expect(find.text('¿Editar esta oferta?'), findsOneWidget);
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('job-card-job')), findsOneWidget);
  });
  testWidgets('borrador conserva continuar y eliminación por deslizamiento', (
    tester,
  ) async {
    Jobs.status = 'DRAFT';
    await mount(tester);
    final card = find.byKey(const ValueKey('job-card-job'));
    expect(
      find.descendant(of: card, matching: find.textContaining('postulantes')),
      findsNothing,
    );
    expect(
      find.descendant(of: card, matching: find.text('Eliminar borrador')),
      findsNothing,
    );
    expect(find.text('Continuar borrador'), findsOneWidget);
    await tester.drag(find.byType(Dismissible), const Offset(-500, 0));
    await tester.pumpAndSettle();
    expect(find.text('Eliminar borrador'), findsWidgets);
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(card, findsOneWidget);
  });
  testWidgets('vacante activa conserva cierre por deslizamiento', (
    tester,
  ) async {
    await mount(tester);
    await tester.drag(find.byType(Dismissible), const Offset(-500, 0));
    await tester.pumpAndSettle();
    expect(find.text('Cerrar vacante'), findsOneWidget);
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('job-card-job')), findsOneWidget);
  });
}
