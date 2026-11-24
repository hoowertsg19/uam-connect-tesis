import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_dashboard_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_dashboard_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_dashboard_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_vacancy_preview_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_applicant_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_edit_profile_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_compare_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'helpers/local_google_fonts.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'fixture';
}

class Profile extends CompanyProfileNotifier {
  @override
  Future<CompanyProfileData> build() async => CompanyProfileData.fromJson({
    'companyName': 'Empresa',
    'sector': 'Tecnología',
  });
}

class Jobs extends CompanyJobsNotifier {
  @override
  Future<List<CompanyJob>> build() async => [
    CompanyJob.fromJson({'id': 'job', 'title': 'Analista', 'status': 'OPEN'}),
  ];
}

class Applicants extends CompanyApplicantsNotifier {
  Applicants(super.jobId);
  @override
  Future<List<CompanyApplicant>> build() async => [
    CompanyApplicant.fromJson({
      'id': 'app',
      'jobId': 'job',
      'status': 'PENDING',
    }),
  ];
}

class Dashboard extends CompanyDashboardNotifier {
  static int page = 1;
  static String? photo;
  CompanyDashboardData data() => CompanyDashboardData(
    companyName: 'Empresa',
    activeJobs: 1,
    newCandidates: 9,
    reviewing: 2,
    candidatePage: page,
    candidateTotal: 9,
    candidatePages: 3,
    recentCandidates: [
      RecentCandidate(
        applicationId: 'app',
        fullName: 'Ana Pérez',
        major: 'Sistemas',
        jobTitle: 'Analista',
        jobId: 'job',
        status: 'PENDING',
        profilePicture: photo,
        appliedAt: DateTime(2026),
      ),
    ],
  );
  @override
  Future<CompanyDashboardData> build() async {
    await ref.watch(sessionProvider.future);
    return data();
  }

  @override
  Future<void> loadCandidatePage(int value, {String? status}) async {
    page = value;
    state = AsyncData(data());
  }
}

class Student extends StudentProfileNotifier {
  @override
  Future<StudentProfileData> build() async => StudentProfileData.fromJson({
    'firstName': 'Ana',
    'cvUrl':
        'https://example.invalid/Curriculum-con-un-nombre-muy-largo-para-comprobar-el-ajuste.pdf',
  });
}

void main() {
  useLocalGoogleFonts();
  setUp(() {
    Dashboard.page = 1;
    Dashboard.photo = null;
  });
  Future<void> mount(
    WidgetTester tester,
    Widget child, {
    double width = 390,
    double scale = 1,
  }) async {
    tester.view.physicalSize = Size(width, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          companyProfileProvider.overrideWith(Profile.new),
          companyJobsProvider.overrideWith(Jobs.new),
          companyDashboardProvider.overrideWith(Dashboard.new),
          companyApplicantsProvider(
            'job',
          ).overrideWith(() => Applicants('job')),
          studentProfileProvider.overrideWith(Student.new),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) =>
              MaterialApp(theme: AppTheme.lightTheme, home: child),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('Candidatos recientes usa la sesión para imágenes privadas', (tester) async {
    Dashboard.photo = '/api/profile/photos/student-fixture/r2-aabbaabb-aabb-4aab-8aab-aabbaabbaabb';
    await mount(tester, const CompanyDashboardScreen(showNavigationBar: false));
    final avatars = tester.widgetList<CircleAvatar>(find.byType(CircleAvatar));
    final candidate = avatars.singleWhere((avatar) => avatar.foregroundImage != null);
    expect(candidate.foregroundImage, isNot(isA<NetworkImage>()));
    expect(candidate.onForegroundImageError, isNotNull);
  });

  for (final width in [320.0, 430.0]) {
    testWidgets(
      'comparación mantiene títulos completos a $width px y texto al 200%',
      (tester) async {
        final jobs = List.generate(
          2,
          (i) => StudentRecommendedJob.fromJson({
            'id': 'job-$i',
            'title': 'Especialista en análisis y visualización de datos $i',
            'description': 'Descripción',
            'requirements': 'SQL, datos',
            'companyProfile': {'companyName': 'Empresa $i'},
          }),
        );
        await mount(
          tester,
          StudentJobCompareScreen(jobs: jobs, previous: jobs),
          width: width,
          scale: 2,
        );
        expect(find.text('Comparar ofertas'), findsOneWidget);
        final title = tester.widget<Text>(find.text(jobs.first.title));
        expect(title.overflow, isNot(TextOverflow.ellipsis));
        await tester.scrollUntilVisible(
          find.text('Ver oferta 1'),
          400,
          scrollable: find.byType(Scrollable).first,
        );
        expect(tester.takeException(), isNull);
      },
    );
    testWidgets('CV largo se adapta a $width px y texto al 200%', (
      tester,
    ) async {
      await mount(
        tester,
        const StudentEditProfileScreen(),
        width: width,
        scale: 2,
      );
      await tester.scrollUntilVisible(
        find.byTooltip('Eliminar CV'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      expect(tester.takeException(), isNull);
    });
    testWidgets('dashboard pagina a $width px sin desbordarse', (tester) async {
      await mount(
        tester,
        const CompanyDashboardScreen(showNavigationBar: false),
        width: width,
        scale: 2,
      );
      await tester.scrollUntilVisible(
        find.byTooltip('Siguientes candidatos'),
        400,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.byTooltip('Siguientes candidatos'));
      await tester.pumpAndSettle();
      expect(Dashboard.page, 2);
      expect(find.textContaining('Página 2 de 3'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets(
    'vista previa reutiliza detalle del participante sin mapa ni postulación',
    (tester) async {
      await mount(
        tester,
        CompanyVacancyPreviewScreen(
          isReadOnly: true,
          payload: CreateVacancyPayload.fromJson({
            'title': 'Analista',
            'description': 'Descripción de la oferta',
            'requirements': 'SQL',
            'opportunityType': 'INTERNSHIP',
            'modality': 'REMOTE',
            'location': 'Managua',
            'slotsAvailable': 1,
            'applicationLimit': 25,
          }),
        ),
      );
      final detail = tester.widget<StudentJobDetailScreen>(
        find.byType(StudentJobDetailScreen),
      );
      expect(detail.previewMode, true);
      expect(detail.job.title, 'Analista');
      expect(find.text('Postularme'), findsNothing);
      expect(find.text('Consultar orientación'), findsNothing);
      expect(find.textContaining('Mapa'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('candidato reciente abre la postulación elegida', (tester) async {
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) =>
              const CompanyDashboardScreen(showNavigationBar: false),
        ),
        GoRoute(
          path: '/company-applicant-detail',
          builder: (_, state) {
            final args = state.extra! as CompanyApplicantDetailArgs;
            return Scaffold(body: Text('Postulación ${args.applicant.id}'));
          },
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          companyProfileProvider.overrideWith(Profile.new),
          companyJobsProvider.overrideWith(Jobs.new),
          companyDashboardProvider.overrideWith(Dashboard.new),
          companyApplicantsProvider(
            'job',
          ).overrideWith(() => Applicants('job')),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => MaterialApp.router(routerConfig: router),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Ana Pérez'));
    await tester.tap(find.text('Ana Pérez'));
    await tester.pumpAndSettle();
    expect(find.text('Postulación app'), findsOneWidget);
  });
}
