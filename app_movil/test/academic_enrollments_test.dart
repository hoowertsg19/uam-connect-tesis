import 'dart:convert';
import 'dart:typed_data';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/authorized_grades.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/academic_grade_consents.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_profile_tab.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/academic_enrollments_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'first-session';

  void replaceSession() => state = const AsyncData('second-session');
}

class TestProfile extends StudentProfileNotifier {
  TestProfile(this.enabled);
  final bool enabled;

  @override
  Future<StudentProfileData> build() async => StudentProfileData.fromJson({
    'id': 'profile',
    'userId': 'user',
    'firstName': 'Persona',
    'lastName': 'Sintética',
    'cif': '00112233',
    'major': 'Carrera histórica',
    'academicEnrollmentsEnabled': enabled,
  });
}

class AcademicAdapter implements HttpClientAdapter {
  AcademicAdapter(this.reply);
  final (int, Map<String, Object?>) Function() reply;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final (status, body) = reply();
    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

Map<String, Object> enrollment(
  String id,
  String code,
  String name,
  String status,
) => {
  'id': id,
  'programCode': code,
  'programName': name,
  'academicStatus': status,
  'verification': {
    'rosterVersionId': 'roster-test',
    'rosterActivatedAt': '2026-11-20T14:00:00.000Z',
  },
};
final rows = [
  enrollment('enroll-1', 'TEST-A', 'Sistemas', 'ALUMNI'),
  enrollment('enroll-2', 'TEST-B', 'Administración', 'ACTIVE'),
];
Map<String, Object?> academic(String status, [List<Object> items = const []]) =>
    {
      'success': true,
      'data': {'status': status, 'enrollments': items},
    };

ProviderContainer containerFor(AcademicAdapter adapter, {bool enabled = true}) {
  final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'));
  dio.httpClientAdapter = adapter;
  return ProviderContainer(
    overrides: [
      sessionProvider.overrideWith(TestSession.new),
      studentProfileProvider.overrideWith(() => TestProfile(enabled)),
      studentProfileDioProvider.overrideWithValue(dio),
      companyApplicantsHttpProvider.overrideWithValue(dio),
    ],
  );
}

Future<void> mount(
  WidgetTester tester,
  ProviderContainer container, {
  bool show = true,
}) async {
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: ScreenUtilInit(
        designSize: const Size(375, 812),
        builder: (_, _) => MaterialApp(
          home: Scaffold(
            body: show ? const StudentProfileTab() : const Text('Otra vista'),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  useLocalGoogleFonts(bundledPoppins: true);

  testWidgets(
    'revoca autorización histórica sin ruta ni nombre de carrera vigente',
    (tester) async {
      late final AcademicAdapter adapter;
      adapter = AcademicAdapter(
        () => (
          200,
          {
            'success': true,
            'data': {
              'applications': adapter.requests.length == 1
                  ? [
                      {
                        'applicationId': 'app-1',
                        'enrollmentId': 'historic-1',
                        'programCode': 'TEST-A',
                        'companyName': 'Empresa sintética',
                        'jobTitle': 'Vacante sintética',
                        'status': 'GRANTED',
                        'canGrant': false,
                      },
                    ]
                  : [],
            },
          },
        ),
      );
      final container = containerFor(adapter);
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const MaterialApp(
            home: Scaffold(body: AcademicGradeConsents(enrollmentId: 'all')),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Código de carrera TEST-A'), findsOneWidget);
      await tester.tap(find.text('Revocar autorización'));
      await tester.pumpAndSettle();
      final write = adapter.requests.singleWhere(
        (request) => request.method == 'PUT',
      );
      expect(
        write.path,
        'profile/student/academic-enrollments/historic-1/grade-consents/app-1',
      );
      expect(write.data, {'granted': false});
      expect(find.text('Revocar autorización'), findsNothing);
    },
  );

  testWidgets(
    'consulta promedio autorizado bajo demanda y vuelve a comprobarlo',
    (tester) async {
      late final AcademicAdapter adapter;
      adapter = AcademicAdapter(
        () => (
          200,
          {
            'success': true,
            'data': {
              'rows': adapter.requests.length == 1
                  ? [
                      {
                        'applicationId': 'app-1',
                        'programName': 'Carrera A',
                        'value': '0',
                        'scaleCode': 'TEST-X',
                        'academicPeriod': 'TEST-P',
                      },
                    ]
                  : [],
            },
          },
        ),
      );
      final container = containerFor(adapter);
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const MaterialApp(
            home: Scaffold(
              body: AuthorizedGrades(jobId: 'job-1', applicationId: 'app-1'),
            ),
          ),
        ),
      );
      expect(adapter.requests, isEmpty);
      await tester.tap(find.text('Consultar promedios autorizados'));
      await tester.pumpAndSettle();
      expect(find.text('Carrera A · 0 · TEST-X · TEST-P'), findsOneWidget);
      expect(adapter.requests.single.data, {
        'applicationIds': ['app-1'],
      });
      await tester.tap(find.text('Actualizar promedios autorizados'));
      await tester.pumpAndSettle();
      expect(find.textContaining('TEST-X'), findsNothing);
      expect(find.textContaining('No hay promedios'), findsOneWidget);
    },
  );

  testWidgets('perfil anterior conserva su carrera y omite la consulta', (
    tester,
  ) async {
    final adapter = AcademicAdapter(() => (200, academic('EMPTY')));
    final container = containerFor(adapter, enabled: false);
    addTearDown(container.dispose);
    await mount(tester, container);
    expect(find.text('Carrera histórica'), findsOneWidget);
    expect(find.text('Formación académica'), findsNothing);
    expect(adapter.requests, isEmpty);
  });

  testWidgets(
    'muestra estados y permite seleccionar por ID sin cambiar la sesión',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 950);
      addTearDown(tester.view.reset);
      final adapter = AcademicAdapter(() => (200, academic('VERIFIED', rows)));
      final container = containerFor(adapter);
      addTearDown(container.dispose);
      await mount(tester, container);
      expect(find.text('Formación académica'), findsOneWidget);
      final program = find.text('Administración');
      await tester.ensureVisible(program);
      expect(find.textContaining('TEST-B · Estudiante activo'), findsOneWidget);
      expect(find.textContaining('TEST-A · Egresado'), findsOneWidget);
      await tester.tap(program);
      await tester.pumpAndSettle();
      expect(container.read(academicSelectionProvider), 'enroll-2');
      expect(container.read(sessionProvider).asData!.value, 'first-session');
      expect(
        adapter.requests.single.uri.path,
        '/api/profile/student/academic-enrollments',
      );
      expect(
        adapter.requests.single.headers['Authorization'],
        'Bearer first-session',
      );
      await mount(tester, container, show: false);
      await mount(tester, container);
      expect(container.read(academicSelectionProvider), 'enroll-2');
      (container.read(sessionProvider.notifier) as TestSession)
          .replaceSession();
      await tester.pumpAndSettle();
      expect(container.read(academicSelectionProvider), isNull);
      expect(
        adapter.requests.last.headers['Authorization'],
        'Bearer second-session',
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('muestra conciliación y permite reintentar tras un error', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 950);
    addTearDown(tester.view.reset);
    var shouldFail = true;
    final adapter = AcademicAdapter(
      () => shouldFail
          ? (503, {'success': false})
          : (200, academic('PENDING_RECONCILIATION')),
    );
    final container = containerFor(adapter);
    addTearDown(container.dispose);
    await mount(tester, container);
    final retry = find.text('Reintentar');
    await tester.ensureVisible(retry);
    shouldFail = false;
    await tester.tap(retry);
    await tester.pumpAndSettle();
    expect(find.textContaining('pendiente de conciliación'), findsOneWidget);
    expect(find.byType(RadioListTile<String>), findsNothing);
  });

  test('valida una matrícula, vacíos y estados inconsistentes', () {
    expect(
      AcademicProfile.fromResponse(
        academic('VERIFIED', [rows.first]),
      ).enrollments.single.id,
      'enroll-1',
    );
    expect(
      AcademicProfile.fromResponse(academic('EMPTY')).status,
      AcademicProfileStatus.empty,
    );
    expect(
      () => AcademicProfile.fromResponse(academic('EMPTY', rows)),
      throwsFormatException,
    );
  });
}
