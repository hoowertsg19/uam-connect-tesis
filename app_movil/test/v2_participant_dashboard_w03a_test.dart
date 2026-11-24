import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_section_navigation.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_dashboard_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_dashboard.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_preferences_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

class _TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'token-w03a';
}

class _TestPrefs extends StudentPreferencesNotifier {
  @override
  StudentPreferencesState build() => const StudentPreferencesState();
}

class _TestProfile extends StudentProfileNotifier {
  _TestProfile(this._profile);
  final StudentProfileData _profile;

  @override
  Future<StudentProfileData> build() async => _profile;

  @override
  Future<void> refresh({bool showLoading = true}) async {}
}

class _TestNotifications extends StudentNotificationsNotifier {
  @override
  Future<List<StudentNotification>> build() async => <StudentNotification>[
    StudentNotification(
      id: 'n1',
      userId: 'usr-1',
      message: 'Tu postulación fue vista',
      type: 'APPLICATION',
      isRead: false,
      createdAt: DateTime(2026, 11, 1),
    ),
  ];
}

class _TestRecommendations extends StudentRecommendationsNotifier {
  _TestRecommendations({this.data, this.error});

  final StudentRecommendations? data;
  final Object? error;
  int refreshCalls = 0;

  @override
  Future<StudentRecommendations> build() async {
    if (error != null) throw error!;
    return data!;
  }

  @override
  Future<void> refresh() async {
    refreshCalls++;
  }
}

StudentProfileData _sampleProfile({
  String firstName = 'Carlos',
  String lastName = 'Mendoza',
  bool complete = false,
}) => StudentProfileData(
  id: 'stu-1',
  userId: 'usr-1',
  firstName: firstName,
  lastName: lastName,
  gender: 'M',
  major: 'Ingeniería en Sistemas',
  graduationYear: 2027,
  skills: complete ? const ['Dart', 'SQL'] : const [],
  languages: const [
    StudentLanguageSelection(
      language: 'ES',
      label: 'Español',
      level: 'NATIVE',
      levelLabel: 'Nativo',
    ),
  ],
  experienceProjects: const [],
  preferredTracks: const ['Tecnología'],
  preferredModalities: const ['Híbrido'],
  preferredCity: 'Managua',
  availability: 'Inmediata',
  email: 'carlos@uamv.edu.ni',
);

StudentRecommendedJob _sampleJob(String id, String title, String company) =>
    StudentRecommendedJob(
      id: id,
      title: title,
      description: 'Descripción real de la oportunidad.',
      requirements: 'Conocimientos base.',
      companyName: company,
      companyId: 'comp-$id',
      companySector: 'Tecnología',
      companyInitials: 'EM',
      companyLogoUrl: '',
      location: 'Managua',
      modality: 'Híbrido',
      rawModality: 'HYBRID',
      opportunityType: 'INTERNSHIP',
      rawOpportunityType: 'INTERNSHIP',
      sector: 'Tecnología',
      offersSalary: false,
      salaryRange: '',
      salaryMin: 0,
      salaryMax: 0,
      salaryLabel: '',
      targetCareers: const ['Ingeniería en Sistemas'],
      matchPercentage: 85,
      matchReasons: const [],
      matchedSkills: const ['SQL'],
      missingSkills: const [],
      saved: false,
      hasApplied: false,
      slotsAvailable: 2,
      applicationLimit: 10,
      acceptedApplications: 0,
      availableSlots: 2,
      remainingApplicationSlots: 10,
      capacityStatus: 'OPEN',
      isAcceptingApplications: true,
    );

StudentApplication _sampleApp(String id, String title, String status) =>
    StudentApplication(
      id: id,
      jobId: 'job-$id',
      status: status,
      cvUrl: '',
      createdAt: DateTime(2026, 11, 10),
      updatedAt: DateTime(2026, 11, 12),
      jobTitle: title,
      companyName: 'NicaTech',
      companyId: 'comp-1',
      companyLogoUrl: '',
      jobLocation: 'Managua',
      jobSector: 'Tecnología',
      jobStatus: 'OPEN',
    );

StudentRecommendations _sampleRecommendations() => StudentRecommendations(
  jobs: [
    _sampleJob('j1', 'Practicante de software', 'NicaTech'),
    _sampleJob('j2', 'Analista de datos junior', 'DataLab'),
  ],
  activeApplications: [
    _sampleApp('a1', 'Asistente de QA', 'REVIEWING'),
    _sampleApp('a2', 'Pasante Frontend', 'PENDING'),
  ],
  recommendedCount: 7,
  savedCount: 4,
  activeApplicationsCount: 3,
  profileFirstName: 'Carlos',
  profileLastName: 'Mendoza',
  profileMajor: 'Ingeniería en Sistemas',
  profileCvUrl: '',
  profilePictureUrl: '',
  profileSkills: const ['Dart'],
  profilePreferredTracks: const ['Tecnología'],
  profilePreferredModalities: const ['Híbrido'],
  profilePreferredCity: 'Managua',
  profileAvailability: 'Inmediata',
);

Widget _wrapApp(
  Widget child, {
  Key? scopeKey,
  List<dynamic> overrides = const [],
  double textScale = 1.0,
  bool disableAnimations = false,
}) {
  return ProviderScope(
    key: scopeKey,
    overrides: [
      sessionProvider.overrideWith(_TestSession.new),
      studentPreferencesProvider.overrideWith(_TestPrefs.new),
      studentNotificationsProvider.overrideWith(_TestNotifications.new),
      ...overrides.cast(),
    ],
    child: ScreenUtilInit(
      designSize: const Size(1440, 960),
      builder: (context, _) => MaterialApp(
        theme: AppTheme.lightTheme,
        builder: (context, home) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            textScaler: TextScaler.linear(textScale),
            disableAnimations: disableAnimations,
          ),
          child: home!,
        ),
        home: child,
      ),
    ),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts(bundledPoppins: true);

  for (final width in [1440.0, 1024.0, 768.0, 390.0, 320.0]) {
    testWidgets('PAR-01 Web V2 rinde sin desbordes en $width px', (
      tester,
    ) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 960);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final recNotifier = _TestRecommendations(data: _sampleRecommendations());
      await tester.pumpWidget(
        _wrapApp(
          const StudentDashboardScreen(
            webCatalogQuery: {},
            useWebV2: true,
          ),
          overrides: [
            studentProfileProvider.overrideWith(
              () => _TestProfile(_sampleProfile()),
            ),
            studentRecommendationsProvider.overrideWith(() => recNotifier),
          ],
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(V2ParticipantWorkspaceShell), findsOneWidget);
      expect(find.byType(V2ParticipantDashboardView), findsOneWidget);

      if (width >= 1200) {
        expect(find.byType(V2RoleSidebar), findsOneWidget);
      }
      if (width < 600) {
        expect(find.text('Hola, Carlos'), findsOneWidget);
        expect(find.byType(NavigationBar), findsOneWidget);
      } else {
        expect(find.text('Hola, Carlos.'), findsOneWidget);
        expect(find.text('Oportunidades para ti'), findsOneWidget);
      }
      // Nunca usa datos ficticios del prototipo Figma.
      expect(find.textContaining('Valeria'), findsNothing);
      expect(find.textContaining('DATOS FICTICIOS'), findsNothing);
      expect(find.text('Practicante de software'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('PAR-01 Web V2 muestra nombre completo real, iniciales y KPIs', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1440, 960);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final recNotifier = _TestRecommendations(data: _sampleRecommendations());
    await tester.pumpWidget(
      _wrapApp(
        const StudentDashboardScreen(
          webCatalogQuery: {},
          useWebV2: true,
        ),
        overrides: [
          studentProfileProvider.overrideWith(
            () => _TestProfile(_sampleProfile()),
          ),
          studentRecommendationsProvider.overrideWith(() => recNotifier),
        ],
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Carlos Mendoza'), findsOneWidget);
    expect(find.text('CM'), findsOneWidget);
    expect(find.text('03'), findsOneWidget);
    expect(find.text('04'), findsOneWidget);
    expect(find.text('07'), findsOneWidget);
    expect(find.text('1 en revisión · ver historial'), findsOneWidget);
    expect(find.text('Asistente de QA'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('PAR-01 Web V2 soporta escala de texto 200% y reduced motion', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 900);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final recNotifier = _TestRecommendations(data: _sampleRecommendations());
    await tester.pumpWidget(
      _wrapApp(
        const StudentDashboardScreen(
          webCatalogQuery: {},
          useWebV2: true,
        ),
        textScale: 2.0,
        disableAnimations: true,
        overrides: [
          studentProfileProvider.overrideWith(
            () => _TestProfile(_sampleProfile()),
          ),
          studentRecommendationsProvider.overrideWith(() => recNotifier),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('PAR-01 Web V2 renderiza estado vacío y error con reintento real', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1440, 960);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final emptyRecs = StudentRecommendations(
      jobs: const [],
      activeApplications: const [],
      recommendedCount: 0,
      savedCount: 0,
      activeApplicationsCount: 0,
      profileFirstName: 'Lucía',
      profileLastName: 'Rojas',
      profileMajor: 'Ingeniería Civil',
      profileCvUrl: '',
      profilePictureUrl: '',
      profileSkills: const [],
      profilePreferredTracks: const [],
      profilePreferredModalities: const [],
      profilePreferredCity: '',
      profileAvailability: '',
    );

    await tester.pumpWidget(
      _wrapApp(
        const StudentDashboardScreen(
          webCatalogQuery: {},
          useWebV2: true,
        ),
        overrides: [
          studentProfileProvider.overrideWith(
            () => _TestProfile(
              _sampleProfile(firstName: 'Lucía', lastName: 'Rojas'),
            ),
          ),
          studentRecommendationsProvider.overrideWith(
            () => _TestRecommendations(data: emptyRecs),
          ),
        ],
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Aún no hay recomendaciones personalizadas'), findsOneWidget);
    expect(find.text('Aún no tienes postulaciones activas.'), findsOneWidget);
    expect(find.text('00'), findsNWidgets(3));

    final errorRecs = _TestRecommendations(error: StateError('offline'));
    await tester.pumpWidget(
      _wrapApp(
        const StudentDashboardScreen(
          webCatalogQuery: {},
          useWebV2: true,
        ),
        scopeKey: const ValueKey('error-scope'),
        overrides: [
          studentProfileProvider.overrideWith(
            () => _TestProfile(
              _sampleProfile(firstName: 'Lucía', lastName: 'Rojas'),
            ),
          ),
          studentRecommendationsProvider.overrideWith(() => errorRecs),
        ],
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No pudimos cargar tus recomendaciones'), findsOneWidget);
    await tester.tap(find.text('Reintentar'));
    await tester.pump();
    expect(errorRecs.refreshCalls, 1);
  });

  testWidgets('Experiencia Android preserva StudentHomeBento sin shell V2', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final recNotifier = _TestRecommendations(data: _sampleRecommendations());
    await tester.pumpWidget(
      _wrapApp(
        const StudentDashboardScreen(useWebV2: false),
        overrides: [
          studentProfileProvider.overrideWith(
            () => _TestProfile(_sampleProfile()),
          ),
          studentRecommendationsProvider.overrideWith(() => recNotifier),
        ],
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(V2ParticipantWorkspaceShell), findsNothing);
    expect(find.byType(StudentHomeBento), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
