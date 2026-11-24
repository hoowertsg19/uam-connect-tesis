import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_coach_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_detail_screen.dart';
import 'helpers/local_google_fonts.dart';

class TestProfile extends StudentProfileNotifier {
  @override
  Future<StudentProfileData> build() async => StudentProfileData.fromJson({});
  void modifyProfile() =>
      state = AsyncData(StudentProfileData.fromJson({'major': 'Sistemas'}));
}

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'usuario-a';
  @override
  Future<void> logout() async {
    state = const AsyncData('usuario-b');
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();
  for (final scale in [1.0, 1.3, 2.0]) {
    testWidgets('orientación extensa es resumen y panel filtrable $scale', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final c = ApplicationCoach.fromJson({
        'jobId': 'j',
        'jobVersionId': 'v1',
        'rows': List.generate(
          20,
          (i) => {
            'requirement': 'Requisito $i',
            'status': i.isEven ? 'DISPONIBLE' : 'AUSENCIA_O_DUDA',
            'evidence': 'Evidencia $i',
            'preparationAction': 'Acción $i',
          },
        ),
      });
      await tester.pumpWidget(
        ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (context, _) => MaterialApp(
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(scale)),
              child: child!,
            ),
            home: Scaffold(
              body: SingleChildScrollView(
                child: CoachOverview(coach: c, onRefresh: () {}),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Requisito 0'), findsNothing);
      await tester.tap(find.text('Ver orientación'));
      await tester.pumpAndSettle();
      expect(find.text('Todos'), findsOneWidget);
      expect(find.text('Requisito 0'), findsOneWidget);
      await tester.tap(find.widgetWithText(ChoiceChip, 'Por completar'));
      await tester.pumpAndSettle();
      expect(find.text('Requisito 0'), findsNothing);
      expect(find.text('Requisito 1'), findsOneWidget);
      await tester.tap(find.text('Requisito 1'));
      await tester.pumpAndSettle();
      expect(find.text('Evidencia 1'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('la matriz abierta se oculta al cambiar de cuenta', (
    tester,
  ) async {
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(TestSession.new),
        studentProfileProvider.overrideWith(TestProfile.new),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    await container.read(studentProfileProvider.future);
    final c = ApplicationCoach.fromJson({
      'jobId': 'j',
      'jobVersionId': 'v1',
      'rows': [
        {'requirement': 'Dato privado', 'status': 'DISPONIBLE'},
      ],
    });
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (context, _) => MaterialApp(
            home: Scaffold(
              body: CoachOverview(coach: c, jobId: 'j', onRefresh: () {}),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ver orientación'));
    await tester.pumpAndSettle();
    expect(find.text('Dato privado'), findsOneWidget);
    (container.read(studentProfileProvider.notifier) as TestProfile)
        .modifyProfile();
    await tester.pumpAndSettle();
    expect(find.text('Dato privado'), findsNothing);
    await tester.tap(find.text('Ver orientación'));
    await tester.pumpAndSettle();
    expect(find.text('Dato privado'), findsOneWidget);
    await container.read(sessionProvider.notifier).logout();
    await tester.pumpAndSettle();
    expect(find.text('Dato privado'), findsNothing);
  });
  testWidgets('versión distinta avisa y oculta información previa', (
    tester,
  ) async {
    final coach = ApplicationCoach.fromJson({
      'jobId': 'j',
      'jobVersionId': 'v2',
      'rows': [
        {'requirement': 'Dato privado', 'status': 'DISPONIBLE'},
      ],
    });
    await tester.pumpWidget(
      ScreenUtilInit(
        designSize: const Size(390, 844),
        builder: (_, _) => MaterialApp(
          home: Scaffold(
            body: CoachVersionView(
              coach: coach,
              jobId: 'j',
              jobVersionId: 'v1',
              onRefresh: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('oferta cambió'), findsOneWidget);
    expect(find.textContaining('vuelve a abrir'), findsOneWidget);
    expect(find.text('Dato privado'), findsNothing);
    expect(find.text('Ver orientación'), findsNothing);
  });
}
