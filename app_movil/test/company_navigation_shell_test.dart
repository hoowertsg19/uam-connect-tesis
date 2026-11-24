import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_profile_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_operation_gate.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolsa_trabajo_uam/core/router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/core/widgets/expanding_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_dashboard_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_dashboard_model.dart';
import 'helpers/local_google_fonts.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'e30.eyJyb2xlIjoiQ09NUEFOWSJ9.signature';
  void expire() => state = const AsyncData('');
}

class Profile extends CompanyProfileNotifier {
  @override
  Future<CompanyProfileData> build() async =>
      CompanyProfileData.fromJson({'companyName': 'Empresa'});
}

class Jobs extends CompanyJobsNotifier {
  @override
  Future<List<CompanyJob>> build() async => [];
}

class Notifications extends CompanyNotificationsNotifier {
  @override
  Future<List<CompanyNotification>> build() async => [];
}

class Dashboard extends CompanyDashboardNotifier {
  @override
  Future<CompanyDashboardData> build() async => const CompanyDashboardData(
    companyName: 'Empresa',
    activeJobs: 0,
    newCandidates: 0,
    reviewing: 0,
    recentCandidates: [],
  );
}

void main() {
  useLocalGoogleFonts();
  testWidgets('barra persiste y anima Perfil → Vacantes con el router real', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({});
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        companyOperationProvider.overrideWith((ref, token) async => true),
        companyProfileProvider.overrideWith(Profile.new),
        companyJobsProvider.overrideWith(Jobs.new),
        companyNotificationsProvider.overrideWith(Notifications.new),
        companyDashboardProvider.overrideWith(Dashboard.new),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    final router = container.read(routerProvider);
    addTearDown(router.dispose);
    router.go('/company-profile');
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp.router(
            theme: AppTheme.lightTheme,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final profileElement = tester.element(find.byType(CompanyProfileScreen));
    final bar = find.byType(ExpandingBottomNavBar);
    final element = tester.element(bar);
    final workTab = find
        .ancestor(
          of: find.byIcon(Icons.work_outline_rounded),
          matching: find.byType(InkWell),
        )
        .last;
    final initialWidth = tester.getSize(workTab).width;
    await tester.tap(workTab);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(identical(tester.element(bar), element), true);
    final intermediateWidth = tester
        .getSize(
          find
              .ancestor(
                of: find.byIcon(Icons.work_rounded),
                matching: find.byType(InkWell),
              )
              .last,
        )
        .width;
    await tester.pumpAndSettle();
    final finalWidth = tester
        .getSize(
          find
              .ancestor(
                of: find.byIcon(Icons.work_rounded),
                matching: find.byType(InkWell),
              )
              .last,
        )
        .width;
    expect(intermediateWidth, greaterThan(initialWidth));
    expect(intermediateWidth, lessThan(finalWidth));
    expect(find.byType(AnimatedBottomNavBar), findsOneWidget);
    for (final destination in [
      '/company-notifications',
      '/company-dashboard',
      '/company-profile',
    ]) {
      router.go(destination);
      await tester.pumpAndSettle();
      expect(identical(tester.element(bar), element), true);
      expect(find.byType(AnimatedBottomNavBar), findsOneWidget);
    }
    expect(
      identical(
        tester.element(find.byType(CompanyProfileScreen)),
        profileElement,
      ),
      true,
    );
    router.push('/company-settings');
    await tester.pumpAndSettle();
    router.pop();
    await tester.pumpAndSettle();
    expect(identical(tester.element(bar), element), true);
    (container.read(sessionProvider.notifier) as Session).expire();
    await tester.pumpAndSettle();
    expect(find.byType(AnimatedBottomNavBar), findsNothing);
    expect(
      router.routerDelegate.currentConfiguration.last.matchedLocation,
      '/company-login',
    );
  });
  testWidgets(
    'todos los estilos del tema usan la misma familia que Mi Perfil',
    (tester) async {
      late ThemeData theme;
      await tester.pumpWidget(
        ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) {
            theme = AppTheme.lightTheme;
            return MaterialApp(theme: theme, home: const Scaffold());
          },
        ),
      );
      final family = AppTextStyles.heading1.fontFamily;
      for (final style in [
        theme.textTheme.titleMedium,
        theme.textTheme.titleSmall,
        theme.textTheme.bodyLarge,
        theme.textTheme.bodyMedium,
        theme.textTheme.labelLarge,
      ]) {
        expect(style!.fontFamily!.split('_').first, family!.split('_').first);
      }
    },
  );
}
