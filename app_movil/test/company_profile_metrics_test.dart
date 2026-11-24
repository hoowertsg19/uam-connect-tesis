import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_profile_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'company_navigation_shell_test.dart' as fixture;
import 'helpers/local_google_fonts.dart';

class Profile extends CompanyProfileNotifier {
  bool fail = false;
  int refreshes = 0;

  bool rejectUpdate = false;
  String? externalWebsite;
  final changes = <Map<String, Object?>>[];

  @override
  Future<CompanyProfileData> updateProfile({
    required int revision,
    required Map<String, Object?> changes,
  }) async {
    this.changes.add(changes);
    if (rejectUpdate) {
      throw const CompanyProfileEditError(
        'El perfil cambió en otra sesión.',
        conflict: true,
      );
    }
    final updated = state.requireValue.copyWith(
      website: () => changes['website'] as String?,
      revision: revision + 1,
    );
    state = AsyncData(updated);
    return updated;
  }

  CompanyProfileData data(int followers) => CompanyProfileData.fromJson({
    'companyName': 'Empresa de tecnología y servicios profesionales',
    'location': 'Managua, Nicaragua',
    'revision': 0,
    'metrics': {
      'followers': followers,
      'publishedVacancies': 17,
      'activeVacancies': 4,
    },
  });
  @override
  Future<CompanyProfileData> build() async => data(123);
  @override
  Future<void> refresh() async {
    refreshes++;
    if (fail) throw StateError('offline');
    state = AsyncData(
      data(124).copyWith(
        website: () => externalWebsite,
        revision: externalWebsite == null ? 0 : 1,
      ),
    );
  }
}

void main() {
  useLocalGoogleFonts();
  Future<ProviderContainer> mount(
    WidgetTester tester,
    double width,
    double scale,
  ) async {
    tester.view.physicalSize = Size(width, 844);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(fixture.Session.new),
        companyProfileProvider.overrideWith(Profile.new),
        companyJobsProvider.overrideWith(fixture.Jobs.new),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp(
            theme: AppTheme.lightTheme,
            home: const CompanyProfileScreen(showNavigationBar: false),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return container;
  }

  testWidgets('acciones de foto tienen semántica propia y abren el selector', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    try {
      await mount(tester, 390, 1);
      expect(
        tester.getSemantics(find.text('Ver foto')),
        matchesSemantics(label: 'Ver foto', isButton: true, hasTapAction: true),
      );
      await tester.tap(find.text('Ver foto'));
      await tester.pumpAndSettle();
      expect(find.text('Cambiar foto'), findsOneWidget);
      await tester.tap(find.text('Cambiar foto'));
      await tester.pumpAndSettle();
      expect(find.text('Galería'), findsOneWidget);
      expect(tester.takeException(), isNull);
    } finally {
      semantics.dispose();
    }
  });
  for (final width in [320.0, 430.0]) {
    for (final scale in [1.0, 2.0]) {
      testWidgets(
        'encabezado de empresa muestra métricas reales a $width / $scale',
        (tester) async {
          await mount(tester, width, scale);
          final metrics = find.byKey(const ValueKey('company-profile-metrics'));
          expect(metrics, findsOneWidget);
          for (final entry in {
            'followers': '123',
            'published': '17',
            'active': '4',
          }.entries) {
            expect(
              tester
                  .widget<Text>(
                    find.byKey(ValueKey('company-profile-${entry.key}')),
                  )
                  .data,
              entry.value,
            );
          }
          final name = tester.widget<Text>(
            find.byKey(const ValueKey('company-profile-name')),
          );
          expect(name.maxLines, isNull);
          expect(name.overflow, isNull);
          expect(tester.takeException(), isNull);
        },
      );
    }
  }
  testWidgets(
    'recuentos debajo del badge conservan contracción e identidad compacta al desplazar',
    (tester) async {
      await mount(tester, 390, 1);
      final header = find.byType(FlexibleSpaceBar);
      final metrics = find.byKey(const ValueKey('company-profile-metrics'));
      final compact = find.byKey(
        const ValueKey('company-profile-compact-identity'),
      );
      final expandedHeight = tester.getSize(header).height;
      expect(
        tester.getRect(metrics).top,
        greaterThanOrEqualTo(tester.getRect(header).bottom),
      );
      expect(find.descendant(of: header, matching: metrics), findsNothing);
      expect(tester.widget<AnimatedOpacity>(compact).opacity, 0);
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -70));
      await tester.pumpAndSettle();
      expect(tester.getSize(header).height, lessThan(expandedHeight));
      expect(tester.getSize(header).height, greaterThan(kToolbarHeight + 15));
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -700));
      await tester.pumpAndSettle();
      expect(tester.widget<AnimatedOpacity>(compact).opacity, 1);
      expect(
        find.descendant(of: compact, matching: find.byType(CircleAvatar)),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: compact,
          matching: find.text(
            'Empresa de tecnología y servicios profesionales',
          ),
        ),
        findsOneWidget,
      );
      await tester.drag(find.byType(CustomScrollView), const Offset(0, 1600));
      await tester.pumpAndSettle();
      expect(tester.getSize(header).height, closeTo(expandedHeight, .1));
      expect(tester.widget<AnimatedOpacity>(compact).opacity, 0);
      final gesture = await tester.startGesture(
        tester.getCenter(find.byType(CustomScrollView)),
      );
      await gesture.moveBy(const Offset(0, 150));
      await tester.pump(const Duration(milliseconds: 120));
      expect(tester.getSize(header).height, greaterThan(expandedHeight));
      await gesture.up();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'actualizar seguidores conserva el formulario y un fallo conserva contadores',
    (tester) async {
      final container = await mount(tester, 390, 1);
      final profile =
          container.read(companyProfileProvider.notifier) as Profile;
      final edit = find.text('Editar perfil');
      await tester.ensureVisible(edit);
      await tester.tap(edit);
      await tester.pumpAndSettle();
      final field = find.byKey(const ValueKey('Acerca de la empresa'));
      await tester.ensureVisible(field);
      await tester.enterText(field, 'Descripción pendiente de guardar');
      await tester.pump();
      tester.testTextInput.hide();
      final controller = tester.widget<TextFormField>(field).controller!;
      final refresh = tester.widget<RefreshIndicator>(
        find.byType(RefreshIndicator),
      );
      await refresh.onRefresh();
      await tester.pumpAndSettle();
      expect(profile.refreshes, 1);
      expect(controller.text, 'Descripción pendiente de guardar');
      await tester.drag(find.byType(CustomScrollView), const Offset(0, 1500));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<Text>(
              find.byKey(const ValueKey('company-profile-followers')),
            )
            .data,
        '124',
      );
      profile.fail = true;
      await refresh.onRefresh();
      await tester.pumpAndSettle();
      expect(
        find.textContaining('No pudimos actualizar los datos'),
        findsOneWidget,
      );
      expect(
        tester
            .widget<Text>(
              find.byKey(const ValueKey('company-profile-followers')),
            )
            .data,
        '124',
      );
      expect(controller.text, 'Descripción pendiente de guardar');
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'edita sitio, cancela sin escribir y resuelve un conflicto en 320 px',
    (tester) async {
      final container = await mount(tester, 320, 1);
      final profile =
          container.read(companyProfileProvider.notifier) as Profile;
      final website = find.byKey(const ValueKey('Sitio web (opcional)'));
      final legalName = find.byKey(const ValueKey('Razón social'));
      final button = find.text('Editar perfil');
      Future<void> tap(Finder action) async {
        await tester.ensureVisible(action);
        await tester.pumpAndSettle();
        await tester.tap(action);
        await tester.pumpAndSettle();
      }

      final input = find.descendant(
        of: website,
        matching: find.byType(TextField),
      );
      final legalInput = find.descendant(
        of: legalName,
        matching: find.byType(TextField),
      );
      expect(tester.widget<TextField>(legalInput).readOnly, isTrue);
      expect(tester.widget<TextField>(input).readOnly, isTrue);
      await tap(button);
      await tester.ensureVisible(website);
      await tester.enterText(website, 'https://cancelado.invalid');
      await tap(find.text('Cancelar cambios'));
      expect(profile.changes, isEmpty);
      expect(tester.widget<TextFormField>(website).controller!.text, isEmpty);

      await tap(button);
      await tester.ensureVisible(website);
      await tester.enterText(website, 'https://pendiente.invalid');
      profile.rejectUpdate = true;
      await tap(find.text('Guardar Cambios'));
      expect(profile.changes.single, {'website': 'https://pendiente.invalid'});
      expect(find.text('Recargar perfil vigente'), findsOneWidget);
      expect(
        tester.widget<TextFormField>(website).controller!.text,
        'https://pendiente.invalid',
      );
      profile.externalWebsite = 'https://vigente.invalid';
      await tap(find.text('Recargar perfil vigente'));
      expect(
        tester.widget<TextFormField>(website).controller!.text,
        'https://vigente.invalid',
      );

      profile.rejectUpdate = false;
      await tap(button);
      await tester.ensureVisible(website);
      await tester.enterText(website, 'https://guardado.invalid');
      await tap(find.text('Guardar Cambios'));
      expect(
        container.read(companyProfileProvider).requireValue.website,
        'https://guardado.invalid',
      );
      expect(tester.widget<TextField>(input).readOnly, isTrue);
      expect(tester.takeException(), isNull);
    },
  );

  test('los indicadores sobreviven a guardar datos o actualizar la foto', () {
    final profile = Profile().data(123);
    expect(
      profile.copyWith(companyName: 'Nuevo nombre').metrics.followers,
      123,
    );
    expect(
      profile
          .copyWith(profilePictureUrl: () => null)
          .metrics
          .publishedVacancies,
      17,
    );
    expect(CompanyProfileData.fromJson({}).metrics.activeVacancies, 0);
  });
}
