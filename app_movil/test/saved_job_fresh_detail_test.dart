import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_saved_job_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_saved_jobs_tab.dart';
import 'helpers/local_google_fonts.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'a';
  void change() => state = const AsyncData('b');
}

class Saved extends StudentSavedJobsNotifier {
  @override
  Future<List<StudentSavedJob>> build() async => [
    StudentSavedJob.tryParse({
      'id': 'save',
      'jobId': 'job',
      'job': {
        'id': 'job',
        'status': 'OPEN',
        'title': 'Anterior',
        'companyProfile': {'companyName': 'Empresa'},
      },
    })!,
  ];
  @override
  Future<List<StudentSavedJob>> refresh() async => state.value ?? [];
}

class Apps extends StudentApplicationsNotifier {
  @override
  Future<List<StudentApplication>> build() async => [];
  @override
  Future<void> refresh() async => state = const AsyncData([]);
}

class Applied extends StudentApplicationsNotifier {
  @override
  Future<List<StudentApplication>> build() async => [
    StudentApplication.fromJson({
      'id': 'application',
      'jobId': 'job',
      'status': 'PENDING',
    }),
  ];
}

class Catalog extends CatalogRepository {
  final Completer<StudentRecommendedJob?> result = Completer();
  int calls = 0;
  @override
  Future<StudentRecommendedJob?> detail(String token, String id) {
    calls++;
    return result.future;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();
  for (final outcome in [
    'actualizada',
    'cerrada',
    'cambio de sesión',
    'historial',
  ]) {
    testWidgets('guardada consulta versión $outcome', (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = Catalog();
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          studentSavedJobsProvider.overrideWith(Saved.new),
          studentApplicationsProvider.overrideWith(
            outcome == 'historial' ? Applied.new : Apps.new,
          ),
          catalogRepositoryProvider.overrideWithValue(api),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      await container.read(studentApplicationsProvider.future);
      final router = GoRouter(
        initialLocation: '/',
        routes: [
          GoRoute(
            path: '/',
            builder: (_, _) => const Scaffold(body: StudentSavedJobsTab()),
          ),
          GoRoute(
            path: '/student-job-detail/:id',
            builder: (_, state) => Scaffold(
              body: Text((state.extra! as StudentRecommendedJob).title),
            ),
          ),
          GoRoute(
            path: '/student-application-detail/:id',
            builder: (_, _) => const Scaffold(body: Text('Historial')),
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
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Ver detalle'));
      await tester.tap(find.text('Ver detalle'));
      await tester.pump();
      await tester.pump();
      if (outcome == 'historial') {
        await tester.pumpAndSettle();
        expect(find.text('Historial'), findsOneWidget);
        expect(api.calls, 0);
        return;
      }
      expect(api.calls, 1);
      if (outcome == 'cambio de sesión') {
        (container.read(sessionProvider.notifier) as Session).change();
        await tester.pump();
      }
      api.result.complete(
        outcome == 'cerrada'
            ? null
            : StudentRecommendedJob.fromJson({
                'id': 'job',
                'title': 'Versión actual',
                'status': 'OPEN',
              }),
      );
      await tester.pumpAndSettle();
      if (outcome == 'actualizada') {
        expect(find.text('Versión actual'), findsOneWidget);
      } else {
        expect(find.text('Versión actual'), findsNothing);
        if (outcome == 'cerrada') {
          expect(
            find.text('Esta vacante ya no está disponible.'),
            findsOneWidget,
          );
        }
      }
      expect(tester.takeException(), isNull);
    });
  }
}
