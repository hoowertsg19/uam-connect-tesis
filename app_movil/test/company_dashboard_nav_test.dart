import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_dashboard_model.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/core/widgets/expanding_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_bottom_nav_bar.dart';
import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts();
  test('dashboard interpreta stats y candidatos del contrato del backend', () {
    final data = CompanyDashboardData.fromJson({
      'companyName': 'Claro Nicaragua',
      'stats': {
        'activeJobs': 9,
        'draftJobs': 2,
        'pausedJobs': 1,
        'newCandidates': 5,
        'reviewing': 3,
      },
      'recentCandidates': [
        {
          'applicationId': 'a',
          'fullName': 'Ana Pérez',
          'major': 'Sistemas',
          'jobTitle': 'Analista',
          'jobId': 'j',
          'status': 'PENDING',
          'profilePictureUrl': 'https://example.invalid/profile.png',
          'appliedAt': '2026-10-29T18:00:00.000Z',
        },
      ],
    });
    expect(data.activeJobs, 9);
    expect(data.draftJobs, 2);
    expect(data.newCandidates, 5);
    expect(data.reviewing, 3);
    expect(
      data.recentCandidates.single.profilePicture,
      'https://example.invalid/profile.png',
    );
  });
  test('dashboard vacío y respuesta plana anterior no fallan', () {
    final empty = CompanyDashboardData.fromJson({
      'companyName': 'Empresa',
      'stats': {},
    });
    expect(empty.activeJobs, 0);
    expect(empty.recentCandidates, isEmpty);
    expect(
      CompanyDashboardData.fromJson({
        'companyName': 'Empresa',
        'activeJobs': 4,
      }).activeJobs,
      4,
    );
  });
  for (final width in [320.0, 390.0, 430.0]) {
    for (final scale in [1.0, 2.0]) {
      testWidgets(
        'barra empresa $width px / texto $scale: cuatro destinos sin +',
        (tester) async {
          tester.view.physicalSize = Size(width, 812);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
          var selected = 0;
          await tester.pumpWidget(
            ScreenUtilInit(
              designSize: const Size(375, 812),
              builder: (_, _) => MaterialApp(
                home: StatefulBuilder(
                  builder: (context, setState) => Scaffold(
                    bottomNavigationBar: AnimatedBottomNavBar(
                      currentIndex: selected,
                      badgeCount: 2,
                      onTap: (index) => setState(() => selected = index),
                    ),
                  ),
                ),
              ),
            ),
          );
          expect(find.byType(ExpandingBottomNavBar), findsOneWidget);
          expect(find.byIcon(Icons.add), findsNothing);
          expect(find.text('2'), findsOneWidget);
          for (final entry in {
            Icons.work_outline_rounded: 1,
            Icons.notifications_outlined: 3,
            Icons.person_outline_rounded: 4,
            Icons.home_outlined: 0,
          }.entries) {
            await tester.tap(
              find
                  .ancestor(
                    of: find.byIcon(entry.key),
                    matching: find.byType(InkWell),
                  )
                  .first,
            );
            await tester.pumpAndSettle();
            expect(selected, entry.value);
            expect(tester.takeException(), isNull);
          }
        },
      );
    }
  }
  testWidgets('desde creación se puede volver a Vacantes y conserva su clave', (
    tester,
  ) async {
    var destination = -1;
    const key = ValueKey('vacancies');
    await tester.pumpWidget(
      ScreenUtilInit(
        designSize: const Size(375, 812),
        builder: (_, _) => MaterialApp(
          home: Scaffold(
            bottomNavigationBar: AnimatedBottomNavBar(
              currentIndex: 2,
              onTap: (i) => destination = i,
              badgeCount: 0,
              vacanciesIconKey: key,
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(key));
    expect(destination, 1);
  });
  testWidgets('barra estudiante conserva destinos y componente compartido', (
    tester,
  ) async {
    var destination = -1;
    await tester.pumpWidget(
      ScreenUtilInit(
        designSize: const Size(375, 812),
        builder: (_, _) => MaterialApp(
          home: Scaffold(
            bottomNavigationBar: StudentBottomNavBar(
              currentIndex: 0,
              onTap: (i) => destination = i,
              badgeCount: 3,
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byIcon(Icons.receipt_long_outlined));
    expect(destination, 2);
    expect(find.byType(ExpandingBottomNavBar), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
  });
}
