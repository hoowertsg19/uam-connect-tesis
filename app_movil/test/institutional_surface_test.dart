import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_empty_state.dart';
import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts();
  for (final width in [320.0, 430.0]) {
    testWidgets('encabezados de marca legibles a $width px con texto al 200%', (
      tester,
    ) async {
      tester.view.physicalSize = Size(width, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp(
            theme: AppTheme.lightTheme,
            home: MediaQuery(
              data: MediaQueryData(
                size: Size(width, 568),
                textScaler: const TextScaler.linear(2),
              ),
              child: Scaffold(
                body: SectionBackdrop(
                  child: ListView(
                    children: const [
                      InstitutionalHeader(
                        title: 'Personalizar oportunidades',
                        subtitle: 'Elige las oportunidades que se adapten a ti',
                        figure: SectionFigure.settings,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final title = tester.widget<Text>(
        find.text('Personalizar oportunidades'),
      );
      expect(title.style!.color, AppColors.primary);
      expect(title.style!.fontSize, 32);
      expect(title.style!.fontFamily, startsWith('Poppins'));
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets(
    'figuras no bloquean toques y entrada respeta movimiento reducido',
    (tester) async {
      var taps = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(disableAnimations: true),
            child: Scaffold(
              body: SectionEntry(
                identity: 'settings',
                child: SectionBackdrop(
                  figure: SectionFigure.settings,
                  child: Align(
                    alignment: Alignment.topRight,
                    child: TextButton(
                      onPressed: () => taps++,
                      child: const Text('Acción'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Acción'));
      expect(taps, 1);
      expect(
        find.descendant(
          of: find.byType(SectionEntry),
          matching: find.byType(SlideTransition),
        ),
        findsNothing,
      );
    },
  );
  testWidgets('estado vacío recupera el jaguar con lupa', (tester) async {
    await tester.pumpWidget(
      ScreenUtilInit(
        designSize: const Size(375, 812),
        builder: (_, _) => MaterialApp(
          theme: AppTheme.lightTheme,
          home: const Scaffold(
            body: SingleChildScrollView(
              child: AppEmptyState(
                icon: Icons.notifications_off_rounded,
                imageAsset: 'assets/no_noti.png',
                title: 'No hay notificaciones',
                subtitle: 'Estás al día.',
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      tester.widget<Image>(find.byType(Image)).image,
      const AssetImage('assets/no_noti.png'),
    );
    expect(find.byIcon(Icons.notifications_off_rounded), findsNothing);
  });
}
