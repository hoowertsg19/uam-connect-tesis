import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_dashboard_screen.dart';
import 'helpers/local_google_fonts.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  useLocalGoogleFonts();
  for (final width in [320.0, 360.0, 390.0, 430.0]) {
    for (final scale in [1.0, 1.3, 2.0]) {
      testWidgets('inicio $width px, texto $scale', (tester) async {
        tester.view.physicalSize = Size(width, 932);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        var recommended = 0;
        var saved = 0;
        var applications = 0;
        await tester.pumpWidget(
          ScreenUtilInit(
            designSize: const Size(390, 844),
            builder: (context, child) => MaterialApp(
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(
                  context,
                ).copyWith(textScaler: TextScaler.linear(scale)),
                child: child!,
              ),
              home: Scaffold(
                body: SingleChildScrollView(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: StudentHomeBento(
                      recommendedCount: 3,
                      savedCount: 0,
                      activeApplications: 0,
                      skills: const [
                        'Trabajo en equipo',
                        'Liderazgo y comunicación',
                      ],
                      onRecommended: () => recommended++,
                      onSaved: () => saved++,
                      onApplications: () => applications++,
                      onEditSkills: () {},
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('Trabajo en equipo'), findsOneWidget);
        expect(find.text('Liderazgo y comunicación'), findsOneWidget);
        await tester.ensureVisible(find.text('Vacantes'));
        await tester.tap(find.text('Vacantes'));
        await tester.ensureVisible(find.text('Guardadas'));
        await tester.tap(find.text('Guardadas'));
        await tester.ensureVisible(find.text('Postulaciones'));
        await tester.tap(find.text('Postulaciones'));
        expect([recommended, saved, applications], [1, 1, 1]);
        expect(tester.takeException(), isNull);
      });
    }
  }
}
