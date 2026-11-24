/// lib/core/router.dart
///
/// GoRouter con autenticación persistente basada en sessionProvider.
///
/// Lógica de redirección:
///   • Si hay JWT en memoria  + usuario intenta ir a /company-login  → /company-dashboard
///   • Si NO hay JWT         + usuario intenta /company-dashboard    → /company-login
///   • Cualquier otro caso: dejar pasar (splash, onboarding, register, etc.)

library;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'web_route_policy.dart';
import 'widgets/app_feedback_panel.dart';
import 'widgets/route_feedback.dart';
import '../features/company/presentation/pages/company_resource_routes.dart';
import '../features/company/presentation/pages/company_reports_screen.dart';
import '../features/company/presentation/pages/company_internships_screen.dart';
import '../features/student/presentation/pages/student_resource_routes.dart';
import 'motion.dart';
import 'widgets/retained_tab_stack.dart';

import '../features/auth/presentation/widgets/welcome_transition.dart';
import '../features/auth/presentation/widgets/brand_motion.dart';

import '../features/company/presentation/pages/company_gallery_screen.dart';
import '../features/company/presentation/pages/company_notice_screen.dart';
import '../features/company/presentation/widgets/company_session_content.dart';

import '../features/student/presentation/pages/student_company_screen.dart';

import '../features/student/presentation/pages/student_notification_preferences_screen.dart';

import '../features/company/presentation/pages/company_navigation_shell.dart';
import '../features/company/presentation/widgets/company_operation_gate.dart';
import 'navigation_back.dart';
import '../features/auth/presentation/widgets/v2_student_auth_views.dart';
import '../features/student/presentation/pages/student_settings_screen.dart';
import '../features/student/presentation/pages/student_settings_info_screens.dart';
import '../features/student/presentation/pages/student_preferences_screen.dart';

import '../features/auth/presentation/providers/student_registration_provider.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/welcome_page_view.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/role_selection_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/splash_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/session_recovery_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/student_welcome_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_name_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_cif_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_info_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_auth_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_result_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_email_verification_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/login_screen_student.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/student_skills_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_dashboard_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_job_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_application_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_detail_routes.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_notifications_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_profile_completion_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_account_security_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_edit_profile_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_experience_projects_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_experience_project_form_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_terms_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_step1_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_step2_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_register_success_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/registration_complete_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_welcome_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_login_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_force_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_onboarding_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/auth_restart_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/auth_workspace.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_dashboard_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_profile_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_settings_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_security_verify_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_security_change_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_security_success_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_forgot_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_otp_verify_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_reset_password_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_applicants_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_applicant_detail_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_notifications_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_review_outcome_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/create_vacancy_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_vacancy_preview_screen.dart';

// ── Rutas protegidas (requieren JWT) ─────────────────────────────────────────
const _protectedRoutes = {
  '/company-internships',
  '/company-reports',
  '/student-job-compare',
  '/student-profile-experience-projects/new',
  '/company-dashboard',
  '/company-profile',
  '/company-gallery',
  '/company-vacancies',
  '/company-notifications',
  '/company-review-outcome',
  '/company-applicants',
  '/company-applicant-detail',
  '/create-vacancy',
  '/company-vacancy-preview',
  '/company-settings',
  '/company-security-verify',
  '/company-security-change',
  '/student-skills',
  '/student-dashboard',
  '/student-job-detail',
  '/student-application-detail',
  '/student-profile-completion',
  '/student-profile-edit',
  '/student-account-security',
  '/student-settings',
  '/student-notification-preferences',
  '/student-account',
  '/student-preferences',
  '/student-help',
  '/student-profile-experience-projects',
  '/student-profile-experience-projects/edit',
  '/student-notifications',
  // La ruta de éxito '/company-security-success' NO debe estar protegida
  // para permitir que el flujo de recuperación (sin token) pueda accederla.
};

const _sessionEntryRoutes = {
  '/welcome',
  '/role-selection',
  '/student-welcome',
  '/company-welcome',
  '/login',
  '/company-login',
};

// ═══════════════════════════════════════════════════════════════════════════
// RouterNotifier — puente ChangeNotifier entre sessionProvider y GoRouter
// ═══════════════════════════════════════════════════════════════════════════
class RouterNotifier extends ChangeNotifier {
  final Ref _ref;
  bool _discardPrivateDestination = false;
  String? _lastAccount;

  RouterNotifier(this._ref) {
    _ref.listen<AsyncValue<String>>(sessionProvider, (_, next) {
      final current = next.asData?.value;
      if (kIsWeb && current != null) {
        final account = sessionAccountIdFromToken(current);
        if (_lastAccount != null && account != _lastAccount) {
          _ref.read(webReturnTargetProvider).clear();
          _discardPrivateDestination = true;
        }
        _lastAccount = account;
      }
      notifyListeners();
    });
  }

  String _afterSession(WebReturnTarget? pending, String? role, String home) {
    final target = pending?.target;
    final expected = target == null ? null : recoverableRole(target.path);
    if (expected != null && !routeRoleMatches(expected, role)) {
      pending!.clear();
      return '/route-denied';
    }
    return pending?.take(role) ?? home;
  }

  String? redirect(BuildContext context, GoRouterState state) {
    if (kIsWeb && !state.uri.hasAuthority) {
      final canonical = canonicalWebLocation(state.uri);
      if (canonical != state.uri) return canonical.toString();
    }
    if (state.matchedLocation == '/registration-complete' &&
        _ref.read(registrationCompleteProvider) == null) {
      return '/login';
    }
    final location = state.matchedLocation;
    final protectedRoute =
        _protectedRoutes.contains(location) ||
        location.startsWith('/company-notifications/') ||
        location.startsWith('/company-vacancies/') ||
        location.startsWith('/student-profile-experience-projects/') ||
        location.startsWith('/student-job-detail/') ||
        location.startsWith('/student-company/') ||
        location.startsWith('/student-application-detail/');
    final registration = _ref.read(studentRegistrationProvider);
    if (location == '/register-result' &&
        (registration.cif.isEmpty ||
            registration.email.isEmpty ||
            registration.password.isEmpty ||
            !registration.consentAccepted)) {
      return kIsWeb ? '/auth-restart/registro' : '/register-cif';
    }
    if ((location == '/register-name' || location == '/register-info') &&
        registration.reviewToken.isEmpty) {
      return kIsWeb ? '/auth-restart/registro' : '/register-cif';
    }
    if (location == '/register-auth' && registration.cif.isEmpty) {
      return kIsWeb ? '/auth-restart/registro' : '/register-cif';
    }

    if (kIsWeb &&
        (location == '/company-register-step2' ||
            location == '/company-register-success')) {
      final company = _ref.read(companyRegistrationProvider);
      if (company.companyName.isEmpty ||
          (location == '/company-register-success' &&
              (!company.consentAccepted ||
                  company.consentVersion.isEmpty ||
                  company.corporateEmail.isEmpty))) {
        return '/auth-restart/empresa';
      }
    }
    if (kIsWeb &&
        (location == '/company-force-password' ||
            location == '/company-onboarding')) {
      final extra = state.extra;
      if (extra is! Map<String, dynamic> ||
          extra['token'] is! String ||
          (extra['token'] as String).isEmpty) {
        return '/auth-restart/activacion';
      }
    }

    final sessionAsync = _ref.read(sessionProvider);
    // El reporte muestra su espera sin añadir una entrada al historial.
    if (kIsWeb && location == '/company-reports' && sessionAsync.isLoading) {
      return null;
    }
    final pending = kIsWeb ? _ref.read(webReturnTargetProvider) : null;
    if (pending != null &&
        protectedRoute &&
        !_discardPrivateDestination &&
        (sessionAsync.isLoading ||
            sessionAsync.hasError ||
            sessionAsync.asData?.value.isEmpty == true)) {
      pending.remember(state.uri);
    }

    if (sessionAsync.isLoading) {
      if (protectedRoute) return '/session-check';
      return null;
    }

    final sessionError = sessionAsync.error;
    if (sessionError != null) {
      if (protectedRoute ||
          location == '/' ||
          _sessionEntryRoutes.contains(location)) {
        return '/session-check';
      }
      return null;
    }

    final token = sessionAsync.when(
      data: (t) => t,
      loading: () => '',
      error: (_, _) => '',
    );
    final hasToken = token.isNotEmpty;
    final sessionHomeRoute = hasToken ? sessionHomeRouteForToken(token) : null;

    final role = sessionRoleFromToken(token);
    if (location == '/session-check') {
      if (sessionHomeRoute != null) {
        return _afterSession(pending, role, sessionHomeRoute);
      }
      final destination = pending?.target;
      if (destination != null) {
        return recoverableRole(destination.path) == 'COMPANY'
            ? '/company-login'
            : '/login';
      }
      return '/welcome';
    }

    // Sesión activa y vuelve a una entrada pública → dashboard de su rol.
    if (sessionHomeRoute != null && _sessionEntryRoutes.contains(location)) {
      _discardPrivateDestination = false;
      return _afterSession(pending, role, sessionHomeRoute);
    }

    // Sin sesión y quiere una ruta protegida → login
    if (!hasToken && protectedRoute) {
      _discardPrivateDestination = false;
      return location.startsWith('/company-') || location == '/create-vacancy'
          ? '/company-login'
          : '/login';
    }
    if (hasToken && protectedRoute) {
      final participantRoute = location.startsWith('/student-');
      if (participantRoute && role != 'STUDENT' && role != 'ALUMNI') {
        return kIsWeb ? '/route-denied' : sessionHomeRoute ?? '/login';
      }
      if (!participantRoute && role != 'COMPANY') {
        return kIsWeb ? '/route-denied' : sessionHomeRoute ?? '/login';
      }
    }

    return null;
  }
}

/// Provider del router — consumido por main.dart con ref.watch(routerProvider)
final routerProvider = Provider<GoRouter>((ref) {
  final notifier = RouterNotifier(ref);
  return GoRouter(
    initialLocation: '/',
    refreshListenable: notifier,
    redirect: notifier.redirect,
    extraCodec: kIsWeb ? const VolatileRouteExtraCodec() : null,
    errorBuilder: kIsWeb
        ? (context, state) => RouteFeedback(
            kind: AppFeedbackKind.removed,
            fallback:
                sessionHomeRouteForToken(
                  ref.read(sessionProvider).asData?.value ?? '',
                ) ??
                '/welcome',
          )
        : null,
    routes: [
      MotionRoute(
        path: '/route-denied',
        builder: (context, state) => RouteFeedback(
          kind: AppFeedbackKind.denied,
          fallback:
              sessionHomeRouteForToken(
                ref.read(sessionProvider).asData?.value ?? '',
              ) ??
              '/welcome',
        ),
      ),
      MotionRoute(
        path: '/auth-restart/:step',
        builder: (_, state) =>
            AuthRestartScreen(step: state.pathParameters['step']!),
      ),
      MotionRoute(
        path: '/register-email-verification',
        builder: (context, state) {
          final extra = state.extra;
          final requestId = extra is String
              ? extra
              : extra is Map
              ? extra['requestId'] as String? ?? ''
              : '';
          final reviewRegistration =
              extra is Map && extra['reviewRegistration'] == true;
          if (requestId.isEmpty) {
            return const RegisterEmailVerificationFallback();
          }
          return RegisterEmailVerificationScreen(
            requestId: requestId,
            reviewRegistration: reviewRegistration,
          );
        },
      ),
      // ── Splash / landing ──────────────────────────────────────────────
      MotionRoute(
        path: '/session-check',
        builder: (context, state) => const SessionRecoveryScreen(),
      ),
      MotionRoute(path: '/', builder: (context, state) => const SplashScreen()),
      MotionRoute(
        path: '/welcome',
        pageBuilder: (context, state) {
          final arrival = state.extra is SplashArrival
              ? state.extra as SplashArrival
              : null;
          return MotionPage(
            key: state.pageKey,
            child: const WelcomePageView(),
            transitionDuration: arrival == null
                ? AppMotion.duration
                : BrandMotion.landingDuration,
            reverseTransitionDuration: AppMotion.reverseDuration,
            transitionsBuilder: (context, animation, secondary, child) =>
                arrival == null
                ? AppPageTransition(
                    animation: animation,
                    secondary: secondary,
                    kind: MotionKind.root,
                    child: child,
                  )
                : WelcomeTransition(
                    animation: animation,
                    arrival: arrival,
                    child: child,
                  ),
          );
        },
      ),
      MotionRoute(
        path: '/role-selection',
        builder: (context, state) => const NavigationBackScope(
          fallback: '/welcome',
          child: RoleSelectionScreen(),
        ),
      ),

      StatefulShellRoute(
        pageBuilder: (context, state, shell) => MotionPage(
          key: state.pageKey,
          kind: MotionKind.root,
          child: CompanyOperationGate(
            location: state.uri.path,
            child: CompanyNavigationShell(
              location: state.uri.path,
              child: shell,
            ),
          ),
        ),
        navigatorContainerBuilder: (context, shell, children) =>
            RetainedTabStack(
              index: shell.currentIndex,
              count: children.length,
              builder: (context, index) => children[index],
            ),
        branches: [
          StatefulShellBranch(
            routes: [
              MotionRoute(
                path: '/company-dashboard',
                pageBuilder: (context, state) => MotionPage(
                  key: state.pageKey,
                  kind: MotionKind.tab,
                  transitionDuration: Duration.zero,
                  reverseTransitionDuration: Duration.zero,
                  child: const CompanyDashboardScreen(showNavigationBar: false),
                ),
              ),
              MotionRoute(
                path: '/company-internships',
                builder: (context, state) => CompanySessionContent(
                  child: CompanyInternshipsScreen(
                    key: ValueKey(state.uri),
                    applicationId: state.uri.queryParameters['application'],
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              MotionRoute(
                path: '/company-vacancies',
                pageBuilder: (context, state) => MotionPage(
                  key: state.pageKey,
                  kind: MotionKind.tab,
                  transitionDuration: Duration.zero,
                  reverseTransitionDuration: Duration.zero,
                  child: const CompanyVacanciesScreen(showNavigationBar: false),
                ),
                routes: [
                  MotionRoute(
                    path: ':jobId/applicants',
                    singleSurface: kIsWeb,
                    builder: (context, state) => CompanyResourceRoute(
                      jobId: state.pathParameters['jobId']!,
                      resource: CompanyResource.applicants,
                    ),
                    routes: [
                      MotionRoute(
                        path: ':applicationId',
                        singleSurface: kIsWeb,
                        builder: (context, state) => CompanyResourceRoute(
                          jobId: state.pathParameters['jobId']!,
                          applicationId: state.pathParameters['applicationId'],
                          resource: CompanyResource.applicant,
                        ),
                      ),
                    ],
                  ),
                  for (final resource in [
                    CompanyResource.compare,
                    CompanyResource.edit,
                    CompanyResource.preview,
                  ])
                    MotionRoute(
                      path: ':jobId/${resource.name}',
                      builder: (context, state) => CompanyResourceRoute(
                        jobId: state.pathParameters['jobId']!,
                        resource: resource,
                        compareIds: comparisonIds(
                          state.uri.queryParameters['ids'],
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              MotionRoute(
                path: '/company-notifications',
                pageBuilder: (context, state) => MotionPage(
                  key: state.pageKey,
                  kind: MotionKind.tab,
                  transitionDuration: Duration.zero,
                  reverseTransitionDuration: Duration.zero,
                  child: const CompanySessionContent(
                    child: CompanyNotificationsScreen(showNavigationBar: false),
                  ),
                ),
                routes: [
                  MotionRoute(
                    path: ':notificationId',
                    builder: (context, state) => CompanySessionContent(
                      child: CompanyNoticeScreen(
                        id: state.pathParameters['notificationId']!,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              MotionRoute(
                path: '/company-profile',
                pageBuilder: (context, state) => MotionPage(
                  key: state.pageKey,
                  kind: MotionKind.tab,
                  transitionDuration: Duration.zero,
                  reverseTransitionDuration: Duration.zero,
                  child: const CompanySessionContent(
                    child: CompanyProfileScreen(showNavigationBar: false),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              MotionRoute(
                path: '/company-reports',
                builder: (context, state) {
                  final page = reportPageFromUri(state.uri);
                  if (!kIsWeb) return CompanyReportsScreen(initialPage: page);
                  return Consumer(
                    builder: (context, ref, _) {
                      final session = ref.watch(sessionProvider);
                      final token = session.asData?.value ?? '';
                      if (session.isLoading ||
                          session.hasError ||
                          sessionRoleFromToken(token) != 'COMPANY') {
                        return const Center(
                          child: CircularProgressIndicator(
                            semanticsLabel: 'Comprobando la sesión',
                          ),
                        );
                      }
                      return CompanyReportsScreen(initialPage: page);
                    },
                  );
                },
              ),
            ],
          ),
        ],
      ),
      // ── Empresa ───────────────────────────────────────────────────────
      MotionRoute(
        path: '/company-welcome',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const NavigationBackScope(
            fallback: '/role-selection',
            child: CompanyWelcomeScreen(),
          ),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/company-gallery',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: CompanyOperationGate(
            location: state.uri.path,
            child: webAuthWorkspace(
              AuthTrack.company,
              const CompanySessionContent(child: CompanyGalleryScreen()),
            ),
          ),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/company-terms',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const CompanyTermsScreen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/company-register-step1',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const CompanyRegisterStep1Screen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/company-register-step2',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const CompanyRegisterStep2Screen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/company-register-success',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const CompanyRegisterSuccessScreen(),
          transitionsBuilder: _scaleUpPage,
        ),
      ),
      MotionRoute(
        path: '/company-login',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const NavigationBackScope(
            fallback: '/company-welcome',
            child: CompanyLoginScreen(),
          ),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _authLandingPage,
        ),
      ),
      MotionRoute(
        path: '/company-force-password',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final accessToken = extra is Map<String, dynamic>
              ? (extra['token'] as String? ?? '')
              : '';
          return MotionPage(
            key: state.pageKey,
            child: CompanyForcePasswordScreen(accessToken: accessToken),
            transitionDuration: const Duration(milliseconds: 350),
            // En web, la pantalla saliente puede liberar el foco del correo
            // después de que la persona ya empezó a escribir en el login.
            reverseTransitionDuration: kIsWeb
                ? Duration.zero
                : const Duration(milliseconds: 280),
            transitionsBuilder: _fadeSlidePage,
          );
        },
      ),
      MotionRoute(
        path: '/company-onboarding',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final accessToken = extra is Map<String, dynamic>
              ? (extra['token'] as String? ?? '')
              : '';
          return MotionPage(
            key: state.pageKey,
            child: CompanyOnboardingScreen(accessToken: accessToken),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _fadeSlidePage,
          );
        },
      ),

      MotionRoute(
        path: '/company-applicants',
        redirect: (context, state) {
          final job = state.extra;
          return kIsWeb && job is CompanyJob && isRouteId(job.id)
              ? '/company-vacancies/${job.id}/applicants'
              : null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra;
          return MotionPage(
            key: state.pageKey,
            child: CompanyOperationGate(
              location: state.uri.path,
              child: extra is CompanyJob
                  ? CompanyApplicantsScreen(job: extra)
                  : const CompanyApplicantsFallbackScreen(),
            ),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _slideRight,
          );
        },
      ),
      MotionRoute(
        path: '/company-applicant-detail',
        redirect: (context, state) {
          final args = state.extra;
          return kIsWeb &&
                  args is CompanyApplicantDetailArgs &&
                  isRouteId(args.job.id) &&
                  isRouteId(args.applicant.id)
              ? '/company-vacancies/${args.job.id}/applicants/${args.applicant.id}'
              : null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra;
          return MotionPage(
            key: state.pageKey,
            child: CompanyOperationGate(
              location: state.uri.path,
              child: extra is CompanyApplicantDetailArgs
                  ? CompanyApplicantDetailScreen(args: extra)
                  : const CompanyApplicantDetailFallbackScreen(),
            ),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),

      MotionRoute(
        path: '/company-review-outcome',
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? {};
          return MotionPage(
            key: state.pageKey,
            child: CompanyReviewOutcomeScreen(
              approved: extra['approved'] as bool? ?? false,
              message: extra['message'] as String? ?? '',
            ),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _fadeSlidePage,
          );
        },
      ),
      MotionRoute(
        path: '/create-vacancy',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final draft = extra is Map<String, dynamic>
              ? (extra['draft'] as Map<String, dynamic>?)
              : null;
          final startFresh = extra is Map<String, dynamic>
              ? (extra['startFresh'] as bool? ?? false)
              : false;
          return MotionPage(
            key: state.pageKey,
            child: CompanyOperationGate(
              location: state.uri.path,
              child: CreateVacancyScreen(
                initialDraft: draft,
                startFresh: startFresh,
              ),
            ),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _fadeSlidePage,
          );
        },
      ),
      MotionRoute(
        path: '/company-vacancy-preview',
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? {};
          final payloadData = extra['payload'] as Map<String, dynamic>? ?? {};
          final jobId = extra['jobId'] as String?;
          final isReadOnly = extra['readOnly'] as bool? ?? false;

          return MotionPage(
            key: state.pageKey,
            child: CompanyOperationGate(
              location: state.uri.path,
              child: kIsWeb && payloadData.isEmpty
                  ? const RouteFeedback(
                      kind: AppFeedbackKind.removed,
                      fallback: '/company-vacancies',
                    )
                  : CompanyVacancyPreviewScreen(
                      payload: CreateVacancyPayload.fromJson(payloadData),
                      draftJobId: jobId,
                      isReadOnly: isReadOnly,
                    ),
            ),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),

      MotionRoute(
        path: '/company-settings',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final companyName = !kIsWeb && extra is Map<String, dynamic>
              ? (extra['companyName'] as String?)
              : null;
          return MotionPage(
            key: state.pageKey,
            child: CompanyOperationGate(
              location: state.uri.path,
              child: CompanySessionContent(
                child: CompanySettingsScreen(initialCompanyName: companyName),
              ),
            ),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),
      MotionRoute(
        path: '/company-security-verify',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: webAuthWorkspace(
            AuthTrack.recovery,
            const CompanySessionContent(child: CompanySecurityVerifyScreen()),
          ),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/company-security-change',
        redirect: (context, state) {
          if (!kIsWeb) return null;
          final extra = state.extra;
          final token = ref.read(sessionProvider).asData?.value ?? '';
          final account = sessionAccountIdFromToken(token);
          if (account == null ||
              extra is! Map<String, dynamic> ||
              extra['account'] != account ||
              extra['currentPassword'] is! String) {
            return '/auth-restart/seguridad';
          }
          return null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra;
          final currentPassword = extra is Map<String, dynamic>
              ? (extra['currentPassword'] as String? ?? '')
              : '';
          return MotionPage(
            key: state.pageKey,
            child: webAuthWorkspace(
              AuthTrack.recovery,
              CompanySessionContent(
                child: CompanySecurityChangePasswordScreen(
                  currentPassword: currentPassword,
                ),
              ),
            ),
            transitionsBuilder: _slideRight,
          );
        },
      ),
      MotionRoute(
        path: '/company-security-success',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final fromRecovery = extra is Map<String, dynamic>
              ? (extra['fromRecovery'] as bool? ?? false)
              : false;
          return MotionPage(
            key: state.pageKey,
            child: CompanySecuritySuccessScreen(
              fromRecovery: fromRecovery,
              participant:
                  extra is Map<String, dynamic> && extra['participant'] == true,
            ),
            transitionsBuilder: _scaleUpPage,
          );
        },
      ),
      MotionRoute(
        path: '/company-forgot-password',
        pageBuilder: (context, state) {
          final extra = state.extra;
          final fromSettings = extra is Map<String, dynamic>
              ? (extra['fromSettings'] as bool? ?? false)
              : false;
          return MotionPage(
            key: state.pageKey,
            child: CompanyForgotPasswordScreen(
              fromSettings: fromSettings,
              participant:
                  extra is Map<String, dynamic> && extra['participant'] == true,
            ),
            transitionsBuilder: _slideRight,
          );
        },
      ),
      MotionRoute(
        path: '/company-otp-verify',
        redirect: (context, state) =>
            kIsWeb && state.extra == null ? '/auth-restart/recuperacion' : null,
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? {};
          return MotionPage(
            key: state.pageKey,
            child: CompanyOtpVerifyScreen(
              email: extra['email'] as String? ?? '',
              fromSettings: extra['fromSettings'] as bool? ?? false,
              participant: extra['participant'] == true,
            ),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),
      MotionRoute(
        path: '/company-reset-password',
        redirect: (context, state) =>
            kIsWeb && state.extra == null ? '/auth-restart/recuperacion' : null,
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? {};
          return MotionPage(
            key: state.pageKey,
            child: CompanyResetPasswordScreen(
              email: extra['email'] as String? ?? '',
              otp: extra['otp'] as String? ?? '',
              fromSettings: extra['fromSettings'] as bool? ?? false,
              participant: extra['participant'] == true,
            ),
            transitionsBuilder: _slideRight,
          );
        },
      ),

      // ── Estudiante ────────────────────────────────────────────────────
      MotionRoute(
        path: '/student-account-security',
        builder: (context, state) => const StudentAccountSecurityScreen(),
      ),
      MotionRoute(
        path: '/student-notification-preferences',
        builder: (_, _) => const StudentNotificationPreferencesScreen(),
      ),
      MotionRoute(
        path: '/student-settings',
        builder: (_, _) => const StudentSettingsScreen(),
      ),
      MotionRoute(
        path: '/student-account',
        builder: (_, _) => const StudentAccountScreen(),
      ),
      MotionRoute(
        path: '/student-preferences',
        builder: (_, _) => const StudentPreferencesScreen(),
      ),
      MotionRoute(
        path: '/student-help',
        builder: (_, _) => const StudentHelpScreen(),
      ),
      MotionRoute(
        path: '/student-welcome',
        builder: (context, state) => const NavigationBackScope(
          fallback: '/role-selection',
          child: StudentWelcomeScreen(),
        ),
      ),
      MotionRoute(
        path: '/register-name',
        builder: (context, state) => const RegisterNameScreen(),
      ),
      MotionRoute(
        path: '/register-cif',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const RegisterCifScreen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/register-info',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const RegisterInfoScreen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/register-auth',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const RegisterAuthScreen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/registration-complete',
        builder: (context, state) => const RegistrationCompleteScreen(),
      ),
      MotionRoute(
        path: '/register-result',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const RegisterResultScreen(),
          transitionsBuilder: _slideRight,
        ),
      ),
      MotionRoute(
        path: '/login',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const NavigationBackScope(
            fallback: '/student-welcome',
            child: LoginScreenStudent(),
          ),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _authLandingPage,
        ),
      ),
      MotionRoute(
        path: '/student-skills',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const StudentSkillsScreen(),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/student-dashboard',
        pageBuilder: (context, state) {
          final tab = state.uri.queryParameters['tab'];
          final initialIndex = switch (tab) {
            'vacancies' => 1,
            'apps' => 2,
            'profile' => 3,
            _ => 0,
          };
          return MotionPage(
            key: state.pageKey,
            child: StudentDashboardScreen(
              initialIndex: initialIndex,
              webCatalogQuery: kIsWeb ? catalogFiltersFromUri(state.uri) : null,
              initialCatalogView:
                  const {
                    'explore',
                    'recommended',
                    'saved',
                  }.contains(state.uri.queryParameters['view'])
                  ? state.uri.queryParameters['view']!
                  : 'explore',
            ),
            transitionDuration: const Duration(milliseconds: 350),
            reverseTransitionDuration: const Duration(milliseconds: 280),
            transitionsBuilder: _heroFadePage,
          );
        },
      ),
      MotionRoute(
        path: '/student-profile-completion',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const StudentProfileCompletionScreen(),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/student-profile-edit',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const StudentEditProfileScreen(),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/student-profile-experience-projects',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const StudentExperienceProjectsScreen(),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/student-profile-experience-projects/new',
        builder: (context, state) => const StudentExperienceProjectFormScreen(),
      ),
      MotionRoute(
        path: '/student-profile-experience-projects/:id/edit',
        builder: (context, state) =>
            StudentProjectEditRoute(projectId: state.pathParameters['id']!),
      ),
      MotionRoute(
        path: '/student-profile-experience-projects/edit',
        pageBuilder: (context, state) {
          final extra = state.extra;
          return MotionPage(
            key: state.pageKey,
            child: kIsWeb && extra is! StudentExperienceProject
                ? const RouteFeedback(
                    kind: AppFeedbackKind.removed,
                    fallback: '/student-profile-experience-projects',
                  )
                : StudentExperienceProjectFormScreen(
                    initialProject: extra is StudentExperienceProject
                        ? extra
                        : null,
                  ),
            transitionDuration: const Duration(milliseconds: 340),
            reverseTransitionDuration: const Duration(milliseconds: 260),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),
      MotionRoute(
        path: '/student-notifications',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: const StudentNotificationsScreen(),
          transitionDuration: const Duration(milliseconds: 350),
          reverseTransitionDuration: const Duration(milliseconds: 280),
          transitionsBuilder: _fadeSlidePage,
        ),
      ),
      MotionRoute(
        path: '/student-job-compare',
        builder: (context, state) => StudentJobCompareRoute(
          ids: comparisonIds(state.uri.queryParameters['ids']),
        ),
      ),
      MotionRoute(
        path: '/student-application-detail/:id',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: StudentApplicationDetailRoute(
            applicationId: state.pathParameters['id']!,
          ),
          transitionsBuilder: _slideUpModal,
        ),
      ),
      MotionRoute(
        path: '/student-company/:id',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: StudentCompanyScreen(companyId: state.pathParameters['id']!),
          transitionsBuilder: _slideUpModal,
        ),
      ),
      MotionRoute(
        path: '/student-job-detail/:id',
        pageBuilder: (context, state) => MotionPage(
          key: state.pageKey,
          child: StudentJobDetailRoute(jobId: state.pathParameters['id']!),
          transitionsBuilder: _slideUpModal,
        ),
      ),
      MotionRoute(
        path: '/student-application-detail',
        redirect: (context, state) {
          final app = state.extra;
          return kIsWeb && app is StudentApplication && isRouteId(app.id)
              ? '/student-application-detail/${app.id}'
              : null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra;
          return MotionPage(
            key: state.pageKey,
            child: extra is StudentApplication
                ? StudentApplicationDetailScreen(app: extra)
                : const StudentApplicationDetailFallbackScreen(),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),
      MotionRoute(
        path: '/student-job-detail',
        redirect: (context, state) {
          final job = state.extra;
          return kIsWeb && job is StudentRecommendedJob && isRouteId(job.id)
              ? '/student-job-detail/${job.id}'
              : null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra;
          final job = extra is StudentRecommendedJob ? extra : null;
          return MotionPage(
            key: state.pageKey,
            child: job == null
                ? const Scaffold(
                    body: Center(
                      child: Text('Esta oportunidad ya no está disponible.'),
                    ),
                  )
                : StudentJobDetailScreen(job: job),
            transitionsBuilder: _slideUpModal,
          );
        },
      ),
    ],
  );
});

// ── Transiciones: misma gramática para entradas, retornos y movimiento reducido.
Widget _authLandingPage(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.fade,
  child: child,
);

Widget _fadeSlidePage(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.form,
  child: child,
);

Widget _slideRight(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.forward,
  child: child,
);

Widget _scaleUpPage(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.success,
  child: child,
);

Widget _heroFadePage(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.root,
  child: child,
);

Widget _slideUpModal(
  BuildContext context,
  Animation<double> animation,
  Animation<double> secondary,
  Widget child,
) => AppPageTransition(
  animation: animation,
  secondary: secondary,
  kind: MotionKind.sheet,
  child: child,
);

class RegisterEmailVerificationFallback extends StatelessWidget {
  const RegisterEmailVerificationFallback({super.key});
  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2AuthRecoveryCardView(
        icon: Icons.mark_email_unread_outlined,
        eyebrow: 'VERIFICACIÓN DE CORREO',
        title: 'Solicitud no disponible',
        subtitle:
            'No encontramos un identificador activo de verificación. Inicia sesión para generar o continuar tu proceso.',
        primaryLabel: 'Iniciar sesión',
        onPrimary: () => context.go('/login'),
        secondaryLabel: 'Volver al inicio',
        onSecondary: () => context.go('/welcome'),
        onLogoTap: () => context.go('/welcome'),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Verificación de correo')),
      body: Center(
        child: TextButton(
          onPressed: () => context.go('/login'),
          child: const Text(
            'Solicitud no disponible. Inicia sesión para continuar.',
          ),
        ),
      ),
    );
  }
}
