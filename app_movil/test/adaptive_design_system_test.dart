import 'package:bolsa_trabajo_uam/core/layout/adaptive_content.dart';
import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_feedback_panel.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../tool/s02_catalog.dart';
import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts(bundledPoppins: true);

  test('tramos inclusivos a ambos lados de cada corte', () {
    final expected = {
      320.0: AppWidth.compact,
      599.0: AppWidth.compact,
      600.0: AppWidth.medium,
      601.0: AppWidth.medium,
      839.0: AppWidth.medium,
      840.0: AppWidth.expanded,
      841.0: AppWidth.expanded,
      1199.0: AppWidth.expanded,
      1200.0: AppWidth.wide,
      1201.0: AppWidth.wide,
      1920.0: AppWidth.wide,
    };
    for (final entry in expected.entries) {
      expect(AppWidth.fromWidth(entry.key), entry.value);
    }
  });

  test(
    'contraste de controles, textos y estados de la variante adaptativa',
    () {
      double ratio(Color a, Color b) {
        final x = a.computeLuminance() + .05;
        final y = b.computeLuminance() + .05;
        return x > y ? x / y : y / x;
      }

      const pairs = [
        (AppColors.primaryDark, AppColors.surface),
        (AppAdaptiveTokens.focus, AppAdaptiveTokens.hoverSurface),
        (AppAdaptiveTokens.mutedText, AppColors.background),
        (AppAdaptiveTokens.disabledText, AppAdaptiveTokens.disabledSurface),
        (AppAdaptiveTokens.successText, AppColors.successSoft),
        (AppAdaptiveTokens.warningText, AppColors.warningSoft),
        (AppAdaptiveTokens.errorText, AppColors.errorSoft),
        (AppAdaptiveTokens.infoText, AppColors.infoSoft),
        (Colors.white, Color(0xFF006570)),
        (Colors.white, Color(0xFF00434A)),
      ];
      for (final (fg, bg) in pairs) {
        expect(ratio(fg, bg), greaterThanOrEqualTo(4.5));
      }
      expect(
        ratio(AppColors.primary, AppColors.primarySurface),
        greaterThanOrEqualTo(3),
      );
      expect(
        ratio(AppAdaptiveTokens.fieldBorder, AppColors.surface),
        greaterThanOrEqualTo(3),
      );
      expect(
        ratio(AppAdaptiveTokens.focus, AppColors.surface),
        greaterThanOrEqualTo(3),
      );
      expect(AppTextStyles.pageTitle.fontSize, 32);
      expect(AppTextStyles.pageTitle.color, const Color(0xFF0099A8));
    },
  );

  for (final width in [
    320.0,
    599.0,
    600.0,
    839.0,
    840.0,
    1199.0,
    1200.0,
    1920.0,
  ]) {
    for (final scale in [1.0, 2.0]) {
      testWidgets(
        'catálogo sin overflow a ${width.toInt()} px y texto $scale',
        (tester) async {
          tester.view.devicePixelRatio = 1;
          tester.view.physicalSize = Size(width, 600);
          tester.platformDispatcher.textScaleFactorTestValue = scale;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

          await tester.pumpWidget(const S02Catalog());
          await tester.pumpAndSettle();
          expect(find.text('Sistema de diseño'), findsOneWidget);
          final label = find.text('Nombre de la oportunidad');
          await tester.ensureVisible(label);
          await tester.pumpAndSettle();
          expect(tester.getRect(label).left, greaterThanOrEqualTo(0));
          expect(tester.getRect(label).right, lessThanOrEqualTo(width));
          expect(
            tester.getSize(find.byType(TextFormField)).width,
            lessThanOrEqualTo(AppAdaptiveTokens.fields),
          );
          final save = find.text('Guardar muestra');
          await tester.ensureVisible(save);
          await tester.tap(save);
          await tester.pumpAndSettle();
          expect(
            find.text('Escribe el nombre de la oportunidad.'),
            findsOneWidget,
          );
          expect(tester.takeException(), isNull);
        },
      );
    }
  }

  testWidgets(
    'la composición consulta su contenedor y apila con texto grande',
    (tester) async {
      Future<void> mount(double width, double scale) => tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(scale)),
            child: Align(
              alignment: Alignment.topLeft,
              child: SizedBox(
                width: width,
                child: const AdaptiveColumns(
                  primary: Text('Uno'),
                  secondary: Text('Dos'),
                ),
              ),
            ),
          ),
        ),
      );
      await mount(700, 1);
      expect(
        tester.getTopLeft(find.text('Uno')).dy,
        tester.getTopLeft(find.text('Dos')).dy,
      );
      await mount(700, 2);
      expect(
        tester.getTopLeft(find.text('Dos')).dy,
        greaterThan(tester.getTopLeft(find.text('Uno')).dy),
      );
      await mount(550, 1);
      expect(
        tester.getTopLeft(find.text('Dos')).dy,
        greaterThan(tester.getTopLeft(find.text('Uno')).dy),
      );
    },
  );

  testWidgets('Tab, Enter, foco, hover y pulsado en acciones', (tester) async {
    final primary = FocusNode();
    final secondary = FocusNode();
    addTearDown(primary.dispose);
    addTearDown(secondary.dispose);
    var calls = 0;
    final theme = AppAdaptiveTheme.data(AppWidth.wide);
    await tester.pumpWidget(
      MaterialApp(
        theme: theme,
        home: Scaffold(
          body: Column(
            children: [
              AppActionButton(
                label: 'Primera',
                focusNode: primary,
                onPressed: () => calls++,
              ),
              AppActionButton(
                label: 'Segunda',
                focusNode: secondary,
                onPressed: () => calls++,
                secondary: true,
              ),
              AppActionButton(
                label: 'Envío',
                onPressed: () => calls++,
                loading: true,
              ),
            ],
          ),
        ),
      ),
    );
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    expect(primary.hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    expect(calls, 1);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    expect(secondary.hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    expect(calls, 2);
    final style = theme.filledButtonTheme.style!;
    expect(style.side!.resolve({WidgetState.focused})?.width, 2);
    final background = style.backgroundColor!;
    expect(
      background.resolve({WidgetState.hovered}),
      isNot(background.resolve({})),
    );
    expect(
      background.resolve({WidgetState.pressed}),
      isNot(background.resolve({WidgetState.hovered})),
    );
    final busy = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Envío · en curso'),
    );
    expect(busy.onPressed, isNull);
  });

  testWidgets('movimiento reducido muestra estados y esqueleto estáticos', (
    tester,
  ) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SectionEntry(
            identity: 'loading',
            adaptive: true,
            order: 4,
            child: AppFeedbackPanel(kind: AppFeedbackKind.loading),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      tester.widget<AnimatedSwitcher>(find.byType(AnimatedSwitcher)).duration,
      Duration.zero,
    );
    expect(
      find.descendant(
        of: find.byType(SectionEntry),
        matching: find.byType(Transform),
      ),
      findsNothing,
    );
    expect(AppMotion.stagger(12), const Duration(milliseconds: 160));
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets(
    'activar navegación accesible no sustituye la preferencia de movimiento',
    (tester) async {
      tester.platformDispatcher.accessibilityFeaturesTestValue =
          const FakeAccessibilityFeatures(accessibleNavigation: true);
      addTearDown(
        tester.platformDispatcher.clearAccessibilityFeaturesTestValue,
      );
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: SectionEntry(
              identity: 'panel',
              adaptive: true,
              order: 2,
              child: Text('Contenido'),
            ),
          ),
        ),
      );
      final opacity = find.descendant(
        of: find.byType(SectionEntry),
        matching: find.byType(Opacity),
      );
      await tester.pump(AppMotion.stagger(2));
      expect(tester.widget<Opacity>(opacity).opacity, closeTo(0, .01));
      await tester.pump(const Duration(milliseconds: 120));
      expect(tester.widget<Opacity>(opacity).opacity, inExclusiveRange(0, 1));
      await tester.pumpAndSettle();
      expect(tester.widget<Opacity>(opacity).opacity, 1);
    },
  );
}
