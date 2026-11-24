import 'package:go_router/go_router.dart';
import 'package:flutter/services.dart';
import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';
import 'dart:async';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_vacancy_preview_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/create_vacancy_provider.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/create_vacancy_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'company_navigation_shell_test.dart' as fixture;
import 'helpers/local_google_fonts.dart';

class Saves extends CreateVacancyNotifier {
  static Map<String, dynamic>? saved;
  static int publishes = 0;
  static bool fail = false;
  static Completer<void>? pending;
  @override
  Future<void> publishDraft({
    required String jobId,
    required CreateVacancyPayload payload,
  }) async {
    publishes++;
    await pending!.future;
  }

  @override
  CreateVacancyState build() => const CreateVacancyState();
  @override
  Future<DraftSaveResult> saveDraft({
    required Map<String, dynamic> payload,
    String? jobId,
    bool silent = false,
  }) async {
    if (fail) throw StateError('offline');
    saved = payload;
    return DraftSaveResult(jobId: jobId ?? 'synthetic', titleWasEmpty: false);
  }
}

class QuietJobs extends fixture.Jobs {
  @override
  Future<void> refresh() async {}
}

void main() {
  setUp(() => Saves.fail = false);
  useLocalGoogleFonts();
  testWidgets(
    'preview de edición legacy vuelve al campo obligatorio sin excepción',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(fixture.Session.new),
          companyProfileProvider.overrideWith(fixture.Profile.new),
          companyJobsProvider.overrideWith(fixture.Jobs.new),
          createVacancyProvider.overrideWith(Saves.new),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      final job = CompanyJob.fromJson({
        'id': 'synthetic',
        'status': 'PAUSED',
        'title': 'Legacy',
        'description': 'Descripción suficiente para el caso de validación.',
        'requirements': 'Análisis de datos',
        'targetCareers': ['Ingeniería en Sistemas'],
        'modality': 'REMOTE',
        'schedule': 'Lunes a viernes',
        'contactDetails': 'qa@example.invalid',
        'benefitsConditions': 'Formación',
      });
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: ScreenUtilInit(
            designSize: const Size(390, 844),
            builder: (_, _) => MaterialApp(
              home: CreateVacancyScreen(initialDraft: job.toDraftMap()),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 26));
      await tester.pumpAndSettle();
      expect(Saves.saved?['modality'], 'REMOTE');
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Cerrar'));
      await tester.pumpAndSettle();
      final preview = find.widgetWithText(FilledButton, 'Vista Previa');
      await tester.ensureVisible(preview);
      await tester.pumpAndSettle();
      await tester.tap(preview);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Paso 1 de 3'), findsOneWidget);
      expect(find.text('Selecciona un sector.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpAndSettle();
    },
  );
  testWidgets('doble activación de preview no duplica el envío pendiente', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(fixture.Session.new),
        companyProfileProvider.overrideWith(fixture.Profile.new),
        companyJobsProvider.overrideWith(fixture.Jobs.new),
        createVacancyProvider.overrideWith(Saves.new),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    Saves.publishes = 0;
    Saves.pending = Completer<void>();
    final payload = CompanyJob.fromJson({
      'id': 'synthetic',
      'status': 'DRAFT',
      'title': 'S08',
      'description': 'Descripción sintética de prueba.',
    }).toPreviewPayload();
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => MaterialApp(
            home: CompanyVacancyPreviewScreen(
              payload: payload,
              draftJobId: 'synthetic',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final send = find.widgetWithText(FilledButton, 'Enviar a revisión');
    await tester.tap(send);
    await tester.tap(send);
    expect(Saves.publishes, 1);
    await tester.pumpWidget(const SizedBox.shrink());
    Saves.pending!.complete();
    await tester.pumpAndSettle();
  });
  testWidgets('guardar fallido conserva el editor y no anuncia éxito', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({});
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(fixture.Session.new),
        companyProfileProvider.overrideWith(fixture.Profile.new),
        companyJobsProvider.overrideWith(QuietJobs.new),
        createVacancyProvider.overrideWith(Saves.new),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    Saves.fail = true;
    final job = CompanyJob.fromJson({
      'id': 'synthetic',
      'title': 'Conservar borrador',
      'status': 'DRAFT',
    });
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => MaterialApp(
            home: CreateVacancyScreen(initialDraft: job.toDraftMap()),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Cerrar'));
    await tester.pumpAndSettle();
    final save = find.widgetWithText(OutlinedButton, 'Guardar como borrador');
    await tester.ensureVisible(save);
    await tester.pumpAndSettle();
    await tester.tap(save);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Guardar'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('Publicar Nueva Vacante'), findsOneWidget);
    expect(
      find.text(
        'No se pudo confirmar el guardado. Conserva esta página y vuelve a intentarlo.',
      ),
      findsOneWidget,
    );
    expect(
      find.text('Borrador guardado. Puedes continuarlo despues.'),
      findsNothing,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });
  testWidgets('Enter en regreso de preview recupera la ruta del listado', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(fixture.Session.new),
        companyProfileProvider.overrideWith(fixture.Profile.new),
        companyJobsProvider.overrideWith(QuietJobs.new),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    final payload = CompanyJob.fromJson({
      'id': 'synthetic',
      'title': 'S08',
      'description': 'Prueba de navegación por teclado.',
    }).toPreviewPayload();
    final router = GoRouter(
      initialLocation: '/list',
      routes: [
        GoRoute(
          path: '/list',
          builder: (_, _) => const Scaffold(body: Text('Listado QA')),
        ),
        GoRoute(
          path: '/preview',
          builder: (_, _) =>
              CompanyVacancyPreviewScreen(payload: payload, isReadOnly: true),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => MaterialApp.router(routerConfig: router),
        ),
      ),
    );
    router.push('/preview');
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<IconButton>(
            find.ancestor(
              of: find.byType(BackButtonIcon),
              matching: find.byType(IconButton),
            ),
          )
          .focusNode
          ?.hasFocus,
      isTrue,
    );
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(router.routerDelegate.currentConfiguration.uri.path, '/list');
    expect(find.text('Listado QA'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();
  });
}
