import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_saved_job_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_company_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_compare_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/public_company_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_job_application_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

class _W03cSession extends SessionNotifier {
  @override
  Future<String> build() async => 'token-w03c';
}

class _W03cProfile extends StudentProfileNotifier {
  @override
  Future<StudentProfileData> build() async => StudentProfileData.fromJson({
    'id': 'stu-w03c',
    'userId': 'usr-w03c',
    'firstName': 'Camila',
    'lastName': 'Mendoza',
    'major': 'Ingeniería en Sistemas',
    'currentCvDocumentId': 'cv-doc-w03c',
  });
}

class _W03cRecs extends StudentRecommendationsNotifier {
  @override
  Future<StudentRecommendations> build() async => StudentRecommendations(
    jobs: const [],
    activeApplications: const [],
    recommendedCount: 2,
    savedCount: 2,
    activeApplicationsCount: 1,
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

class _W03cNotifications extends StudentNotificationsNotifier {
  @override
  Future<List<StudentNotification>> build() async => const [];
}

class _FakeSavedNotifier extends StudentSavedJobsNotifier {
  int toggleCalls = 0;

  @override
  Future<List<StudentSavedJob>> build() async => const [];

  @override
  Future<StudentSavedJobToggleResult> toggleSaved(String jobId) async {
    toggleCalls++;
    return StudentSavedJobToggleResult(
      jobId: jobId,
      saved: toggleCalls.isOdd,
      savedAt: DateTime.now(),
      message: toggleCalls.isOdd ? 'Guardada' : 'Retirada',
    );
  }
}

class _FakeApplyService extends StudentJobApplicationService {
  _FakeApplyService(super.ref);

  int applyCalls = 0;

  @override
  Future<bool> hasPendingAttempt(String jobId) async => false;

  @override
  Future<bool> canApply() async => true;

  @override
  Future<JobApplicationResult> applyToJob(
    String jobId, {
    String? jobVersionId,
    String? idempotencyId,
    String? reviewedCvDocumentId,
    String? internshipEnrollmentId,
  }) async {
    applyCalls++;
    return const JobApplicationResult(
      success: true,
      message: 'Puedes seguir su avance desde tu historial de postulaciones.',
      alreadyApplied: false,
    );
  }
}

class _FakeCompanyRepo extends PublicCompanyRepository {
  bool return404 = false;
  bool followingState = false;
  bool notificationsState = false;
  String? lastSearch;

  @override
  Future<PublicCompanyData> fetch(String token, String id, int page) async {
    if (return404) {
      throw DioException(
        requestOptions: RequestOptions(path: 'participants/companies/$id'),
        response: Response(
          requestOptions: RequestOptions(path: 'participants/companies/$id'),
          statusCode: 404,
        ),
        type: DioExceptionType.badResponse,
      );
    }
    return PublicCompanyData.fromJson({
      'company': {
        'id': id,
        'name': 'NicaCloud Solutions',
        'sector': 'Tecnología y servicios digitales',
        'location': 'Managua, Nicaragua',
        'description':
            'Equipo de ingeniería de software orientado a plataformas educativas.',
      },
      'metrics': {
        'followers': followingState ? 19 : 18,
        'publishedVacancies': 4,
        'completedProcesses': 5,
        'processesWithSelection': 4,
        'selectionRate': 80,
      },
      'subscription': {
        'following': followingState,
        'notificationsEnabled': notificationsState,
      },
      'gallery': [],
      'jobs': [
        {
          'id': 'job-co-1',
          'title': 'Desarrollador Flutter Web Jr.',
          'location': 'Managua',
          'modality': 'HYBRID',
          'opportunityType': 'INTERNSHIP',
          'companyProfile': {'id': id, 'companyName': 'NicaCloud Solutions'},
          'capacity': {'isAcceptingApplications': true, 'availableSlots': 2},
        },
      ],
      'pagination': {'page': page, 'totalPages': 1, 'total': 1},
    });
  }

  @override
  Future<PublicCompanyData> fetchFiltered(
    String token,
    CompanyOffersQuery key,
  ) {
    lastSearch = key.search;
    return fetch(token, key.id, key.page);
  }

  @override
  Future<CompanyFollowData> setFollow(
    String token,
    String id, {
    bool? following,
    bool? notificationsEnabled,
  }) async {
    if (following != null) followingState = following;
    if (notificationsEnabled != null) notificationsState = notificationsEnabled;
    return CompanyFollowData(
      following: followingState,
      notificationsEnabled: notificationsState,
      followers: followingState ? 19 : 18,
    );
  }
}

StudentRecommendedJob _sampleJob({
  String id = 'job-1',
  String title = 'Practicante de desarrollo de software',
  String company = 'NicaCloud Solutions',
}) => StudentRecommendedJob.fromJson({
  'id': id,
  'jobVersionId': 'ver-$id',
  'versionNumber': 2,
  'title': title,
  'description': 'Colabora en el desarrollo web y móvil con Flutter.',
  'requirements': 'Dart, Flutter, Git',
  'location': 'Managua, Nicaragua',
  'modality': 'HYBRID',
  'opportunityType': 'INTERNSHIP',
  'schedule': 'Lunes a viernes, 4h diarias',
  'offersSalary': true,
  'salaryAmount': 450,
  'salaryCurrency': 'USD',
  'salaryPeriod': 'mensual',
  'companyProfile': {'id': 'comp-nica', 'companyName': company},
  'capacity': {
    'isAcceptingApplications': true,
    'availableSlots': 2,
    'slotsAvailable': 3,
  },
  'matchReasons': ['Coincide con tu carrera de Sistemas'],
  'matchedSkills': ['Flutter', 'Dart'],
  'missingSkills': ['Docker'],
  'targetCareers': ['Ingeniería en Sistemas'],
});

Future<void> _mountW03c(
  WidgetTester tester,
  Widget child, {
  double width = 1440,
  double textScale = 1.0,
  bool disableAnimations = false,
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
        sessionProvider.overrideWith(_W03cSession.new),
        studentProfileProvider.overrideWith(_W03cProfile.new),
        studentRecommendationsProvider.overrideWith(_W03cRecs.new),
        studentNotificationsProvider.overrideWith(_W03cNotifications.new),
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
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();

  group('W03-C PAR-04 Detalle de vacante V2', () {
    for (final width in [1440.0, 1024.0, 768.0, 390.0, 320.0]) {
      testWidgets('PAR-04 sin overflow en ${width.toInt()}px', (tester) async {
        final job = _sampleJob();
        await _mountW03c(
          tester,
          StudentJobDetailScreen(job: job, useWebV2: true),
          width: width,
        );
        expect(tester.takeException(), isNull);
        expect(find.text(job.title), findsOneWidget);
        expect(find.text('Sobre la oportunidad'), findsOneWidget);
        expect(find.text('Postularme'), findsOneWidget);
        expect(find.text('Guardar vacante'), findsOneWidget);
        expect(find.text('Ver perfil público de empresa'), findsOneWidget);
        expect(find.text('Empresa de ejemplo'), findsNothing);
      });
    }

    testWidgets('PAR-04 flujo real de postulación muestra diálogo V2 y éxito', (
      tester,
    ) async {
      late _FakeApplyService applyService;
      final savedNotifier = _FakeSavedNotifier();
      await _mountW03c(
        tester,
        StudentJobDetailScreen(job: _sampleJob(), useWebV2: true),
        extraOverrides: [
          studentSavedJobsProvider.overrideWith(() => savedNotifier),
          studentJobApplicationProvider.overrideWith((ref) {
            applyService = _FakeApplyService(ref);
            return applyService;
          }),
        ],
      );

      await tester.ensureVisible(find.text('Guardar vacante'));
      await tester.tap(find.text('Guardar vacante'));
      await tester.pumpAndSettle();
      expect(savedNotifier.toggleCalls, 1);
      expect(find.text('Guardada en tu lista'), findsOneWidget);

      await tester.ensureVisible(find.text('Postularme'));
      await tester.tap(find.text('Postularme'));
      await tester.pumpAndSettle();

      expect(find.text('¿Enviar tu postulación?'), findsOneWidget);
      expect(find.text('CV privado · Acceso autorizado'), findsOneWidget);
      await tester.tap(find.text('Confirmar y enviar'));
      await tester.pumpAndSettle();

      expect(applyService.applyCalls, 1);
      expect(find.text('Postulación enviada'), findsOneWidget);
      expect(find.text('Ver mis postulaciones'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('PAR-04 preserva diseño Android cuando useWebV2=false', (
      tester,
    ) async {
      await _mountW03c(
        tester,
        StudentJobDetailScreen(job: _sampleJob(), useWebV2: false),
        width: 390,
      );
      expect(find.text('Detalle de pasantía'), findsOneWidget);
      expect(find.text('Condiciones y contacto'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('W03-C PAR-05 Comparador de vacantes V2', () {
    for (final width in [1440.0, 768.0, 320.0]) {
      testWidgets('PAR-05 render y transición de quitar en ${width.toInt()}px', (
        tester,
      ) async {
        final j1 = _sampleJob(id: 'j1', title: 'Practicante de desarrollo');
        final j2 = _sampleJob(
          id: 'j2',
          title: 'Analista de datos junior',
          company: 'DataLab UAM',
        );
        await _mountW03c(
          tester,
          StudentJobCompareScreen(
            jobs: [j1, j2],
            previous: [j1, j2],
            useWebV2: true,
          ),
          width: width,
        );
        expect(tester.takeException(), isNull);
        expect(find.text('Compara tus oportunidades'), findsOneWidget);
        expect(find.text('Practicante de desarrollo'), findsOneWidget);
        expect(find.text('Analista de datos junior'), findsOneWidget);

        await tester.ensureVisible(find.text('Quitar segunda vacante'));
        await tester.tap(find.text('Quitar segunda vacante'));
        await tester.pumpAndSettle();

        expect(find.text('Selecciona otra oportunidad'), findsOneWidget);
        expect(find.text('Practicante de desarrollo'), findsOneWidget);
        expect(find.text('Agregar otra vacante'), findsOneWidget);
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('PAR-05 conserva comparador móvil cuando useWebV2=false', (
      tester,
    ) async {
      final j1 = _sampleJob(id: 'j1');
      final j2 = _sampleJob(id: 'j2');
      await _mountW03c(
        tester,
        StudentJobCompareScreen(
          jobs: [j1, j2],
          previous: [j1, j2],
          useWebV2: false,
        ),
        width: 390,
      );
      expect(find.text('Comparar ofertas'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Ver oferta 1'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Ver oferta 1'), findsOneWidget);
    });
  });

  group('W03-C PAR-06 Perfil público de empresa V2', () {
    testWidgets('PAR-06 render, seguimiento, pestañas y 200% escala', (
      tester,
    ) async {
      final repo = _FakeCompanyRepo();
      await _mountW03c(
        tester,
        const StudentCompanyScreen(companyId: 'comp-nica', useWebV2: true),
        width: 1440,
        extraOverrides: [
          publicCompanyRepositoryProvider.overrideWithValue(repo),
        ],
      );
      expect(tester.takeException(), isNull);
      expect(find.text('NicaCloud Solutions'), findsOneWidget);
      expect(find.text('Un espacio para conocer la empresa'), findsOneWidget);
      expect(find.text('Oportunidades de esta empresa'), findsOneWidget);
      expect(find.text('Desarrollador Flutter Web Jr.'), findsOneWidget);

      await tester.tap(find.text('Seguir empresa'));
      await tester.pumpAndSettle();
      expect(repo.followingState, isTrue);
      expect(find.text('Siguiendo'), findsOneWidget);

      await tester.tap(find.text('Acerca de'));
      await tester.pumpAndSettle();
      expect(find.text('Acerca de NicaCloud Solutions'), findsOneWidget);

      await tester.tap(find.text('Galería'));
      await tester.pumpAndSettle();
      expect(
        find.text('Esta empresa aún no ha compartido fotos.'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('PAR-06 responsive 320px + 200% texto + movimiento reducido', (
      tester,
    ) async {
      final repo = _FakeCompanyRepo();
      await _mountW03c(
        tester,
        const StudentCompanyScreen(companyId: 'comp-nica', useWebV2: true),
        width: 320,
        textScale: 2.0,
        disableAnimations: true,
        extraOverrides: [
          publicCompanyRepositoryProvider.overrideWithValue(repo),
        ],
      );
      expect(find.text('NicaCloud Solutions'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('PAR-06 estado 404 recuperable sin datos ficticios', (
      tester,
    ) async {
      final repo = _FakeCompanyRepo()..return404 = true;
      await _mountW03c(
        tester,
        const StudentCompanyScreen(companyId: 'missing', useWebV2: true),
        width: 1024,
        extraOverrides: [
          publicCompanyRepositoryProvider.overrideWithValue(repo),
        ],
      );
      expect(find.text('Este perfil ya no está disponible'), findsOneWidget);
      expect(find.text('Volver'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
