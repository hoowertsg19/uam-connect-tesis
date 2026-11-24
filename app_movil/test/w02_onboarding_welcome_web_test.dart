import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_brand_assets.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_public_welcome.dart';

import 'helpers/local_google_fonts.dart';

Widget _wrapOnboardingTest(
  Widget child, {
  required Size size,
  double textScale = 1.0,
  bool disableAnimations = false,
}) {
  final width = AppWidth.fromWidth(size.width);
  return MediaQuery(
    data: MediaQueryData(
      size: size,
      textScaler: TextScaler.linear(textScale),
      disableAnimations: disableAnimations,
    ),
    child: ScreenUtilInit(
      designSize: const Size(390, 844),
      builder: (_, _) => MaterialApp(
        theme: AppAdaptiveTheme.data(width, reducedMotion: disableAnimations),
        home: child,
      ),
    ),
  );
}

Future<void> _useViewport(WidgetTester tester, Size size) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
}

Future<void> _resetViewport(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  tester.view.resetPhysicalSize();
  tester.view.resetDevicePixelRatio();
}

void main() {
  useLocalGoogleFonts();

  group('PUB-01 Portada pública web y Sobre nosotros', () {
    testWidgets(
      'muestra contenido institucional, CTA reales y responde a teclado sin overflow en 320/768/1024/1440',
      (tester) async {
        var roleSelectionTaps = 0;
        var participantTaps = 0;
        var companyTaps = 0;

        for (final size in const [
          Size(320, 800),
          Size(768, 900),
          Size(1024, 900),
          Size(1440, 960),
        ]) {
          await _useViewport(tester, size);
          await tester.pumpWidget(
            _wrapOnboardingTest(
              V2PublicLandingView(
                onEnterRoleSelection: () => roleSelectionTaps++,
                onSelectParticipant: () => participantTaps++,
                onSelectCompany: () => companyTaps++,
              ),
              size: size,
              textScale: size.width == 320 ? 2.0 : 1.0,
              disableAnimations: size.width == 768,
            ),
          );
          await tester.pumpAndSettle();

          expect(tester.takeException(), isNull, reason: 'landing ${size.width}');
          expect(find.text('SOBRE NOSOTROS'), findsOneWidget);
          expect(find.text('Bolsa de Trabajo UAM'), findsWidgets);
        }

        await tester.tap(find.text('Sobre nosotros').last);
        await tester.pumpAndSettle();
        expect(find.text('Vinculación institucional'), findsOneWidget);
        expect(find.text('Acceso oportuno a vacantes'), findsOneWidget);

        await tester.ensureVisible(find.text('Volver a inicio'));
        await tester.tap(find.text('Volver a inicio'));
        await tester.pumpAndSettle();

        await tester.ensureVisible(find.text('Talento UAM').first);
        await tester.tap(find.text('Talento UAM').first);
        await tester.pump();
        await tester.ensureVisible(find.text('Portal de empresas').first);
        await tester.tap(find.text('Portal de empresas').first);
        await tester.pump();
        expect(participantTaps, 1);
        expect(companyTaps, 1);

        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pump();
        await tester.ensureVisible(find.text('Ingresar').first);
        await tester.tap(find.text('Ingresar').first);
        await tester.pump();
        expect(roleSelectionTaps, 1);

        await _resetViewport(tester);
      },
    );
  });

  group('AUTH-07 y AUTH-10 Portales de bienvenida, onboarding y skills', () {
    testWidgets(
      'portales de bienvenida de participante y empresa rinden sin overflow y disparan acciones',
      (tester) async {
        var registerCalls = 0;
        var loginCalls = 0;
        var backCalls = 0;

        for (final track in [
          V2PublicTrack.participant,
          V2PublicTrack.company,
        ]) {
          await _useViewport(tester, const Size(1280, 900));
          await tester.pumpWidget(
            _wrapOnboardingTest(
              V2WelcomePortalView(
                track: track,
                isCompanyBrand: track == V2PublicTrack.company,
                railBadge: 'TRACK',
                railTitle: track == V2PublicTrack.company
                    ? 'Portal de Empresas'
                    : 'Portal del Estudiante',
                railDescription: 'Descripción oficial',
                railBullets: const ['Punto A', 'Punto B'],
                eyebrow: 'EYEBROW',
                title: 'Título de acceso',
                subtitle: 'Subtítulo claro',
                highlights: const [
                  V2FeatureHighlight(
                    icon: Icons.verified_outlined,
                    title: 'Proceso verificado',
                    description: 'Control real de credenciales',
                  ),
                ],
                primaryLabel: 'Crear cuenta',
                onPrimaryTap: () => registerCalls++,
                secondaryLabel: 'Ya tengo cuenta',
                onSecondaryTap: () => loginCalls++,
                onBack: () => backCalls++,
              ),
              size: const Size(1280, 900),
            ),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
        }

        await tester.tap(find.text('Crear cuenta'));
        await tester.pump();
        await tester.tap(find.text('Ya tengo cuenta'));
        await tester.pump();
        await tester.tap(find.text('Volver a selección de perfil'));
        await tester.pump();

        expect(registerCalls, 1);
        expect(loginCalls, 1);
        expect(backCalls, 1);
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'V2OnboardingStepView recorre slides con Anterior, Continuar, saltar y fin con ReducedMotion',
      (tester) async {
        await _useViewport(tester, const Size(1024, 860));

        var index = 0;
        var finished = 0;
        var skipped = 0;

        const slides = [
          V2OnboardingSlideItem(
            eyebrow: 'PASO 1',
            title: 'Primer paso',
            subtitle: 'Subtítulo 1',
            highlightTitle: 'Destacado 1',
            highlightSubtitle: 'Detalle 1',
            icon: Icons.school_outlined,
            tags: ['UAM', 'Talento'],
          ),
          V2OnboardingSlideItem(
            eyebrow: 'PASO 2',
            title: 'Segundo paso',
            subtitle: 'Subtítulo 2',
            highlightTitle: 'Destacado 2',
            highlightSubtitle: 'Detalle 2',
            icon: Icons.work_outline_rounded,
          ),
        ];

        await tester.pumpWidget(
          StatefulBuilder(
            builder: (context, setState) => _wrapOnboardingTest(
              V2OnboardingStepView(
                track: V2PublicTrack.participant,
                isCompanyBrand: false,
                railBadge: 'ONBOARDING',
                railTitle: 'Bienvenida',
                railDescription: 'Recorrido web',
                slides: slides,
                currentIndex: index,
                onSelectSlide: (next) => setState(() => index = next),
                onNext: () {
                  if (index < slides.length - 1) {
                    setState(() => index++);
                  } else {
                    finished++;
                  }
                },
                onPrevious: index > 0 ? () => setState(() => index--) : null,
                onSkip: () => skipped++,
                finishLabel: 'Ir al inicio de sesión',
              ),
              size: const Size(1024, 860),
              disableAnimations: true,
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Primer paso'), findsOneWidget);
        expect(find.text('Anterior'), findsNothing);

        await tester.tap(find.text('Continuar'));
        await tester.pumpAndSettle();
        expect(find.text('Segundo paso'), findsOneWidget);
        expect(find.text('Anterior'), findsOneWidget);
        expect(find.text('Ir al inicio de sesión'), findsOneWidget);

        await tester.tap(find.text('Ir al inicio de sesión'));
        await tester.pump();
        await tester.tap(find.text('Saltar').last);
        await tester.pump();
        expect(finished, 1);
        expect(skipped, 1);
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'V2StudentSkillsView bloquea guardado bajo 3 skills, agrega skill propia y activa botón al llegar a 3',
      (tester) async {
        await _useViewport(tester, const Size(1280, 920));

        final searchCtrl = TextEditingController();
        addTearDown(searchCtrl.dispose);

        final selectedSkills = <String>['Flutter', 'Dart'];
        final selectedModalities = <String>['Remoto'];
        var selectedGroup = 'Desarrollo';
        var saves = 0;

        await tester.pumpWidget(
          StatefulBuilder(
            builder: (context, setState) => _wrapOnboardingTest(
              V2StudentSkillsView(
                major: 'Ingeniería en Sistemas de Información',
                groups: const ['Desarrollo', 'Diseño'],
                selectedGroup: selectedGroup,
                onSelectGroup: (g) => setState(() => selectedGroup = g),
                visibleSkills: const ['Flutter', 'Dart', 'SQL', 'Testing'],
                selectedSkills: selectedSkills,
                onToggleSkill: (skill) => setState(() {
                  if (selectedSkills.contains(skill)) {
                    selectedSkills.remove(skill);
                  } else {
                    selectedSkills.add(skill);
                  }
                }),
                modalities: const ['Remoto', 'Híbrido'],
                selectedModalities: selectedModalities,
                onToggleModality: (m) => setState(() {
                  if (selectedModalities.contains(m)) {
                    selectedModalities.remove(m);
                  } else {
                    selectedModalities.add(m);
                  }
                }),
                searchController: searchCtrl,
                onSearchChanged: (_) => setState(() {}),
                onAddCustomSkill: () => setState(() {
                  if (searchCtrl.text.trim().isNotEmpty) {
                    selectedSkills.add(searchCtrl.text.trim());
                    searchCtrl.clear();
                  }
                }),
                onSave: () => saves++,
                onBack: () {},
              ),
              size: const Size(1280, 920),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text(
            'Elige 1 skill más para habilitar tu panel personalizado.',
          ),
          findsOneWidget,
        );
        await tester.tap(find.text('Guardar y entrar al portal'));
        await tester.pump();
        expect(saves, 0);

        await tester.tap(find.text('SQL').first);
        await tester.pump();
        expect(
          find.text(
            'Listo para guardar. Puedes ajustar tus habilidades después desde Mi Perfil.',
          ),
          findsOneWidget,
        );

        await tester.tap(find.text('Guardar y entrar al portal'));
        await tester.pump();
        expect(saves, 1);
        await _resetViewport(tester);
      },
    );

    testWidgets(
      'componentes de marca compactos V2BusinessLogo y V2OfficialLogo conservan geometría legible',
      (tester) async {
        await _useViewport(tester, const Size(320, 700));

        await tester.pumpWidget(
          _wrapOnboardingTest(
            V2BrandPreloader(
              child: Builder(
                builder: (context) => Scaffold(
                  body: Column(
                    children: const [
                      V2OfficialLogo(width: 92, height: 44),
                      SizedBox(height: 12),
                      V2BusinessLogo(width: 88, height: 36, compact: true),
                    ],
                  ),
                ),
              ),
            ),
            size: const Size(320, 700),
          ),
        );
        await tester.pumpAndSettle();

        expect(tester.takeException(), isNull);
        final officialBox = tester.getSize(find.byType(V2OfficialLogo));
        final businessBox = tester.getSize(find.byType(V2BusinessLogo));
        expect(officialBox.width, greaterThanOrEqualTo(92));
        expect(officialBox.height, greaterThanOrEqualTo(44));
        expect(businessBox.width, greaterThanOrEqualTo(88));
        expect(businessBox.height, greaterThanOrEqualTo(36));
        await _resetViewport(tester);
      },
    );
  });
}
