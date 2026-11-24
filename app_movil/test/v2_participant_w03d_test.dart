import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_history.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_intent_store.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_application_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_my_apps_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/application_history_section.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_job_application_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

class _W03dSession extends SessionNotifier {
  @override
  Future<String> build() async => 'token-w03d';
}

class _W03dProfile extends StudentProfileNotifier {
  @override
  Future<StudentProfileData> build() async => StudentProfileData.fromJson({
    'id': 'stu-w03d',
    'userId': 'usr-w03d',
    'firstName': 'Camila',
    'lastName': 'Mendoza',
    'major': 'Ingeniería en Sistemas',
    'currentCvDocumentId': 'cv-w03d',
  });
}

class _W03dRecs extends StudentRecommendationsNotifier {
  @override
  Future<StudentRecommendations> build() async => StudentRecommendations(
    jobs: const [],
    activeApplications: const [],
    recommendedCount: 3,
    savedCount: 1,
    activeApplicationsCount: 2,
    profileFirstName: 'Camila',
    profileLastName: 'Mendoza',
    profileMajor: 'Ingeniería en Sistemas',
    profileCvUrl: '',
    profilePictureUrl: '',
    profileSkills: const [],
    profilePreferredTracks: const [],
    profilePreferredModalities: const [],
    profilePreferredCity: '',
    profileAvailability: '',
  );
}

class _W03dNotifications extends StudentNotificationsNotifier {
  @override
  Future<List<StudentNotification>> build() async => const [];
}

class _FakeApplyService extends StudentJobApplicationService {
  _FakeApplyService(super.ref);

  @override
  Future<List<PendingApplicationIntent>> pendingAttempts() async => const [];
}

class _FakeAppsNotifier extends StudentApplicationsNotifier {
  _FakeAppsNotifier(this.items, {this.failLoad = false});

  final List<StudentApplication> items;
  bool failLoad;
  int refreshCalls = 0;
  int withdrawCalls = 0;

  @override
  Future<List<StudentApplication>> build() async {
    if (failLoad) throw Exception('Falla temporal de red');
    return items;
  }

  @override
  Future<void> refresh() async {
    refreshCalls++;
    if (failLoad) {
      state = AsyncError(Exception('Falla temporal de red'), StackTrace.empty);
      return;
    }
    state = AsyncData(items);
  }

  @override
  Future<StudentApplication> withdrawApplication(String applicationId) async {
    withdrawCalls++;
    final current = items.firstWhere((e) => e.id == applicationId);
    final updated = StudentApplication(
      id: current.id,
      jobId: current.jobId,
      status: 'WITHDRAWN',
      cvUrl: current.cvUrl,
      createdAt: current.createdAt,
      updatedAt: DateTime.now(),
      jobTitle: current.jobTitle,
      companyName: current.companyName,
      companyId: current.companyId,
      companyLogoUrl: current.companyLogoUrl,
      jobLocation: current.jobLocation,
      jobSector: current.jobSector,
      jobStatus: current.jobStatus,
    );
    state = AsyncData([
      for (final a in items)
        if (a.id == applicationId) updated else a,
    ]);
    return updated;
  }
}

StudentApplication _sampleApp({
  String id = 'app-1',
  String status = 'PENDING',
  String title = 'Practicante de Ingeniería de Software',
  String company = 'NicaCloud Solutions',
}) => StudentApplication(
  id: id,
  jobId: 'job-$id',
  status: status,
  cvUrl: '/api/participants/applications/$id/cv/camila_cv.pdf',
  createdAt: DateTime.now().subtract(const Duration(days: 2)),
  updatedAt: DateTime.now().subtract(const Duration(hours: 3)),
  jobTitle: title,
  companyName: company,
  companyId: 'comp-1',
  companyLogoUrl: '',
  jobLocation: 'Managua',
  jobSector: 'Tecnología',
  jobStatus: 'ACTIVE',
);

ApplicationHistory _sampleHistory(String id) => ApplicationHistory.fromJson({
  'applicationId': id,
  'jobVersion': {'id': 'ver-1', 'versionNumber': 1},
  'events': [
    {
      'id': 'ev-1',
      'eventType': 'CREATED',
      'actor': {'id': 'usr-w03d', 'name': 'Camila Mendoza', 'role': 'STUDENT'},
      'createdAt': '2026-11-10T12:00:00Z',
    },
  ],
  'documents': [
    {
      'id': 'cv-w03d',
      'originalName': 'camila_cv.pdf',
      'sha256': 'abc123',
      'byteSize': 102400,
    },
  ],
});

Future<void> _mountW03d(
  WidgetTester tester,
  Widget child, {
  double width = 1440,
  double textScale = 1.0,
  bool disableAnimations = false,
  bool settle = true,
  List<dynamic> extraOverrides = const [],
}) async {
  tester.view.physicalSize = Size(width, 960);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  await tester.pumpWidget(
    ProviderScope(
      key: UniqueKey(),
      overrides: [
        sessionProvider.overrideWith(_W03dSession.new),
        studentProfileProvider.overrideWith(_W03dProfile.new),
        studentRecommendationsProvider.overrideWith(_W03dRecs.new),
        studentNotificationsProvider.overrideWith(_W03dNotifications.new),
        studentJobApplicationProvider.overrideWith(_FakeApplyService.new),
        ...extraOverrides,
      ],
      child: MediaQuery(
        data: MediaQueryData(
          size: Size(width, 960),
          textScaler: TextScaler.linear(textScale),
          disableAnimations: disableAnimations,
        ),
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          minTextAdapt: true,
          builder: (_, _) => MaterialApp(
            theme: AppAdaptiveTheme.data(AppWidth.fromWidth(width)),
            home: child,
          ),
        ),
      ),
    ),
  );
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();

  group('W03-D PAR-07 Mis postulaciones V2', () {
    for (final width in [1440.0, 1024.0, 768.0, 390.0, 320.0]) {
      testWidgets('PAR-07 sin overflow y filtros en ${width.toInt()}px', (
        tester,
      ) async {
        final apps = [
          _sampleApp(id: 'app-1', status: 'PENDING'),
          _sampleApp(
            id: 'app-2',
            status: 'REVIEWING',
            title: 'Analista QA Junior',
            company: 'DataLab UAM',
          ),
          _sampleApp(
            id: 'app-3',
            status: 'WITHDRAWN',
            title: 'Soporte TI',
            company: 'TechNica',
          ),
        ];
        final notifier = _FakeAppsNotifier(apps);

        await _mountW03d(
          tester,
          const StudentMyAppsScreen(useWebV2: true, wrapWithShell: false),
          width: width,
          textScale: width == 320.0 ? 2.0 : 1.0,
          disableAnimations: width == 320.0,
          extraOverrides: [
            studentApplicationsProvider.overrideWith(() => notifier),
          ],
        );

        expect(tester.takeException(), isNull);
        expect(find.text('Tu camino, paso a paso'), findsOneWidget);
        expect(
          find.text('Practicante de Ingeniería de Software'),
          findsOneWidget,
        );
        expect(find.text('Analista QA Junior'), findsOneWidget);
        expect(find.text('Soporte TI'), findsOneWidget);
        expect(find.text('Explorar más oportunidades'), findsOneWidget);

        await tester.tap(find.text('En curso (2)'));
        await tester.pumpAndSettle();
        expect(find.text('Soporte TI'), findsNothing);
        expect(find.text('Analista QA Junior'), findsOneWidget);

        await tester.tap(find.text('Cerradas (1)'));
        await tester.pumpAndSettle();
        expect(find.text('Soporte TI'), findsOneWidget);
        expect(find.text('Analista QA Junior'), findsNothing);
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('PAR-07 estado de error recuperable y Android intacto', (
      tester,
    ) async {
      final notifier = _FakeAppsNotifier(const [], failLoad: true);

      await _mountW03d(
        tester,
        const StudentMyAppsScreen(useWebV2: true, wrapWithShell: false),
        width: 1024,
        extraOverrides: [
          studentApplicationsProvider.overrideWith(() => notifier),
        ],
      );

      expect(
        find.text('No se pudieron cargar tus postulaciones'),
        findsOneWidget,
      );
      notifier.failLoad = false;
      await tester.tap(find.text('Reintentar'));
      await tester.pumpAndSettle();
      expect(notifier.refreshCalls, 1);
      expect(find.text('Aún no tienes postulaciones'), findsOneWidget);

      await _mountW03d(
        tester,
        const StudentMyAppsScreen(useWebV2: false),
        width: 390,
        extraOverrides: [
          studentApplicationsProvider.overrideWith(
            () => _FakeAppsNotifier([_sampleApp()]),
          ),
        ],
      );
      expect(find.text('Mis Apps'), findsOneWidget);
    });
  });

  group('W03-D PAR-08 Detalle de postulación V2', () {
    for (final width in [1440.0, 768.0, 320.0]) {
      testWidgets('PAR-08 detalle PENDING y 200% escala en ${width.toInt()}px', (
        tester,
      ) async {
        final app = _sampleApp(id: 'app-1', status: 'PENDING');
        await _mountW03d(
          tester,
          StudentApplicationDetailScreen(app: app, useWebV2: true),
          width: width,
          textScale: width == 320.0 ? 2.0 : 1.0,
          disableAnimations: width == 320.0,
          extraOverrides: [
            studentApplicationsProvider.overrideWith(
              () => _FakeAppsNotifier([app]),
            ),
            applicationHistoryProvider(
              'participants/applications/app-1',
            ).overrideWith((ref) async => _sampleHistory('app-1')),
          ],
        );

        expect(tester.takeException(), isNull);
        expect(find.text('Tu postulación'), findsOneWidget);
        expect(find.text('Postulación recibida'), findsOneWidget);
        expect(find.text('CV privado'), findsOneWidget);
        expect(find.text('Descargar CV'), findsOneWidget);
        expect(find.text('Reemplazar CV'), findsOneWidget);
        expect(find.text('Retirar postulación'), findsOneWidget);
        expect(find.text('Volver al historial'), findsOneWidget);
      });
    }

    testWidgets('PAR-08 flujo real de retiro pasa a estado retirada', (
      tester,
    ) async {
      final app = _sampleApp(id: 'app-w', status: 'PENDING');
      final notifier = _FakeAppsNotifier([app]);

      await _mountW03d(
        tester,
        StudentApplicationDetailScreen(app: app, useWebV2: true),
        width: 1440,
        extraOverrides: [
          studentApplicationsProvider.overrideWith(() => notifier),
          applicationHistoryProvider(
            'participants/applications/app-w',
          ).overrideWith((ref) async => _sampleHistory('app-w')),
        ],
      );

      await tester.ensureVisible(find.text('Retirar postulación'));
      await tester.tap(find.text('Retirar postulación'));
      await tester.pumpAndSettle();

      expect(find.text('¿Retirar esta postulación?'), findsOneWidget);
      await tester.tap(find.text('Confirmar retiro'));
      await tester.pumpAndSettle();

      expect(notifier.withdrawCalls, 1);
      expect(find.text('Postulación retirada'), findsWidgets);
      expect(tester.takeException(), isNull);
    });

    testWidgets('PAR-08 REVIEWING bloquea edición y Android queda intacto', (
      tester,
    ) async {
      final app = _sampleApp(id: 'app-r', status: 'REVIEWING');
      await _mountW03d(
        tester,
        StudentApplicationDetailScreen(app: app, useWebV2: true),
        width: 1024,
        extraOverrides: [
          studentApplicationsProvider.overrideWith(
            () => _FakeAppsNotifier([app]),
          ),
          applicationHistoryProvider(
            'participants/applications/app-r',
          ).overrideWith((ref) async => _sampleHistory('app-r')),
        ],
      );

      expect(find.text('En revisión por la empresa'), findsOneWidget);
      expect(find.text('Retirar postulación'), findsNothing);
      expect(find.text('Reemplazar CV'), findsNothing);
      expect(find.text('Descargar CV'), findsOneWidget);

      await _mountW03d(
        tester,
        StudentApplicationDetailScreen(app: app, useWebV2: false),
        width: 390,
        disableAnimations: true,
        settle: false,
        extraOverrides: [
          studentApplicationsProvider.overrideWith(
            () => _FakeAppsNotifier([app]),
          ),
          applicationHistoryProvider(
            'participants/applications/app-r',
          ).overrideWith((ref) async => _sampleHistory('app-r')),
        ],
      );
      expect(find.text('Etapa actual · En revisión'), findsOneWidget);
      expect(find.text('Mi postulación'), findsOneWidget);
    });
  });
}
