import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/widgets/retained_tab_stack.dart';
import '../../../../core/web_route_policy.dart';
import '../widgets/student_opportunity_card.dart';
import '../widgets/v2_participant_dashboard.dart';
import '../widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import '../../../../core/services/auth_error_handler.dart';
import 'student_vacancies_screen.dart';
import '../../providers/job_catalog_provider.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/utils/major_display.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_my_apps_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_profile_tab.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_profile_photo.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_bottom_nav_bar.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_preferences_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_profile_completion.dart';

class StudentDashboardScreen extends ConsumerStatefulWidget {
  const StudentDashboardScreen({
    super.key,
    this.initialIndex = 0,
    this.initialCatalogView = 'explore',
    this.webCatalogQuery,
    this.useWebV2,
  });

  final int initialIndex;
  final String initialCatalogView;
  final Map<String, String>? webCatalogQuery;
  final bool? useWebV2;

  @override
  ConsumerState<StudentDashboardScreen> createState() =>
      _StudentDashboardScreenState();
}

class _StudentDashboardScreenState
    extends ConsumerState<StudentDashboardScreen> {
  late int _currentIndex;
  String _catalogView = "explore";
  bool get _useWebV2 =>
      widget.useWebV2 ?? (kIsWeb || widget.webCatalogQuery != null);

  void _openCatalog(String view, {Map<String, String> filters = const {}}) {
    if (_useWebV2 && GoRouter.maybeOf(context) != null) {
      context.go(
        participantLocation(1, view: view, filters: filters).toString(),
      );
      return;
    }
    setState(() {
      _catalogView = view;
      _currentIndex = 1;
    });
  }

  void _openTab(int index) {
    if (_useWebV2 && GoRouter.maybeOf(context) != null) {
      context.go(participantLocation(index, view: _catalogView).toString());
      return;
    }
    setState(() => _currentIndex = index.clamp(0, 3));
  }

  void _pushWebRoute(String route, {Object? extra}) {
    if (GoRouter.maybeOf(context) != null) {
      context.push(route, extra: extra);
    }
  }

  bool _profileCompletionAnimationInFlight = false;
  String? _profileCompletionAnimationAttemptedProfileId;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex.clamp(0, 3);
    _catalogView = widget.initialCatalogView;
  }

  @override
  void didUpdateWidget(StudentDashboardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialIndex != widget.initialIndex ||
        oldWidget.initialCatalogView != widget.initialCatalogView) {
      setState(() {
        _currentIndex = widget.initialIndex.clamp(0, 3);
        _catalogView = widget.initialCatalogView;
      });
    }
  }

  final String _selectedFilter = 'Para mi';
  String? _detectedCity;

  String get _locationFilterLabel =>
      _detectedCity == null ? 'Por departamento' : 'En ${_detectedCity!}';

  List<String> get _filters => <String>[
    'Todas',
    'Para mi',
    'Recientes',
    'Remotas',
    _locationFilterLabel,
  ];

  List<StudentRecommendedJob> _filteredJobs(
    List<StudentRecommendedJob> source,
  ) => source;
  Future<void> _selectFilter(String filter) async {
    final view = filter == 'Para mi' ? 'recommended' : 'explore';
    final query = <String, String>{};
    if (filter == 'Recientes') query['sort'] = 'recent';
    if (filter == 'Remotas') query['modality'] = 'REMOTE';
    if (filter == _locationFilterLabel) {
      final city = await DepartmentLocationField.pick(context);
      if (!mounted || city == null) return;
      query['location'] = city;
    }
    if (widget.webCatalogQuery != null) {
      _openCatalog(view, filters: query);
      return;
    }
    await ref.read(jobCatalogProvider.notifier).load(view, query: query);
    if (mounted) _openCatalog(view);
  }

  void _maybeScheduleProfileCompletionAnimation(StudentProfileData? profile) {
    if (_currentIndex != 0 || profile == null) return;
    if (_profileCompletionAnimationInFlight) return;
    if (profile.profileCompletionAnimationShownAt != null) return;
    if (profileCompletionPercent(profile) != 100) return;

    final String profileKey = profile.id.isNotEmpty
        ? profile.id
        : profile.userId;
    if (_profileCompletionAnimationAttemptedProfileId == profileKey) return;

    _profileCompletionAnimationInFlight = true;
    _profileCompletionAnimationAttemptedProfileId = profileKey;

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _currentIndex != 0) {
        _profileCompletionAnimationInFlight = false;
        return;
      }
      _showProfileCompletionAnimation();
    });
  }

  Future<void> _showProfileCompletionAnimation() async {
    try {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => const _ProfileCompletionSuccessDialog(),
      );
      if (!mounted) return;
      await ref
          .read(studentProfileProvider.notifier)
          .markProfileCompletionAnimationShown();
    } catch (_) {
      // The session guard stays set so a failed mark call does not spam dialogs.
    } finally {
      _profileCompletionAnimationInFlight = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final StudentPreferencesState preferences = ref.watch(
      studentPreferencesProvider,
    );
    final recommendationsAsync = ref.watch(studentRecommendationsProvider);
    final profileAsync = ref.watch(studentProfileProvider);
    final recommendations = recommendationsAsync.value;
    final profile = profileAsync.value;
    final List<StudentRecommendedJob> jobs = _filteredJobs(
      recommendations?.jobs ?? const <StudentRecommendedJob>[],
    );
    final int savedCount = recommendations?.savedCount ?? 0;
    final int unreadNotifCount = ref.watch(
      unreadStudentNotificationsCountProvider,
    );
    final int activeApplications =
        recommendations?.activeApplicationsCount ?? 0;
    final List<StudentApplication> activeApplicationItems =
        recommendations?.activeApplications ?? const <StudentApplication>[];
    final int recommendedCount =
        recommendations?.recommendedCount ?? jobs.length;
    // Cadena de prioridad para nombre: recomendaciones → perfil guardado → estado sin datos.
    // Esto garantiza que el dashboard muestre el nombre real incluso tras reiniciar backend o app.
    final String firstName =
        recommendations?.profileFirstName.isNotEmpty == true
        ? recommendations!.profileFirstName
        : profile?.firstName.isNotEmpty == true
        ? profile!.firstName
        : 'Estudiante';
    final String lastName = recommendations?.profileLastName.isNotEmpty == true
        ? recommendations!.profileLastName
        : profile?.lastName ?? '';
    final String? pictureUrl = profile?.profilePictureUrl?.isNotEmpty == true
        ? profile!.profilePictureUrl
        : recommendations?.profilePictureUrl.isNotEmpty == true
        ? recommendations!.profilePictureUrl
        : null;
    final String major = recommendations?.profileMajor.isNotEmpty == true
        ? recommendations!.profileMajor
        : profile?.major.isNotEmpty == true
        ? profile!.major
        : 'Carrera no disponible';
    final String displayMajor = compactMajorName(major);
    _maybeScheduleProfileCompletionAnimation(profile);

    Future<void> refreshDashboard() => Future.wait(<Future<void>>[
      ref.read(studentRecommendationsProvider.notifier).refresh(),
      ref.read(studentProfileProvider.notifier).refresh(),
    ]);

    Widget buildCatalogTab() => StudentVacanciesScreen(
      initialView: _catalogView,
      initialQuery: widget.webCatalogQuery,
      useWebV2: _useWebV2,
      onViewChanged: (v) {
        if (!_useWebV2 || GoRouter.maybeOf(context) == null) {
          _catalogView = v;
        } else {
          _openCatalog(v);
        }
      },
      onShareableQuery: (!_useWebV2 || GoRouter.maybeOf(context) == null)
          ? null
          : (view, filters) {
              final target = participantLocation(
                1,
                view: view,
                filters: filters,
              );
              if (GoRouterState.of(context).uri == target) {
                return false;
              }
              context.go(target.toString());
              return true;
            },
    );

    if (_useWebV2) {
      final breadcrumbSection = switch (_currentIndex) {
        1 => 'VACANTES',
        2 => 'POSTULACIONES',
        3 => 'MI PERFIL',
        _ => 'INICIO',
      };
      return V2ParticipantWorkspaceShell(
        selectedSection: _currentIndex.clamp(0, 3),
        onSelectSection: _openTab,
        onSelectNotifications: () => _pushWebRoute('/student-notifications'),
        onSelectSettings: () => _pushWebRoute('/student-settings'),
        onSelectHelp: () => _pushWebRoute('/student-help'),
        breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  $breadcrumbSection',
        userFirstName: firstName == 'Estudiante' ? '' : firstName,
        userLastName: lastName,
        userPictureUrl: pictureUrl,
        unreadNotifications: unreadNotifCount,
        savedCount: savedCount,
        child: RetainedTabStack(
          index: _currentIndex,
          count: 4,
          builder: (context, tab) => tab == 1
              ? buildCatalogTab()
              : tab == 2
              ? StudentMyAppsScreen(
                  useWebV2: _useWebV2,
                  wrapWithShell: false,
                )
              : tab == 3
              ? StudentProfileTab(onOpenSaved: () => _openCatalog('saved'))
              : V2ParticipantDashboardView(
                  firstName: firstName,
                  savedCount: savedCount,
                  activeApplications: activeApplications,
                  recommendedCount: recommendedCount,
                  jobs: jobs,
                  activeApplicationItems: activeApplicationItems,
                  profile: profile,
                  isLoading:
                      recommendationsAsync.isLoading && recommendations == null,
                  errorMessage: recommendationsAsync.hasError
                      ? recommendationsAsync.error.toString()
                      : null,
                  onRetry: () =>
                      ref.read(studentRecommendationsProvider.notifier).refresh(),
                  onRefresh: refreshDashboard,
                  onExploreVacancies: () => _openCatalog('explore'),
                  onOpenRecommended: () => _openCatalog('recommended'),
                  onOpenSaved: () => _openCatalog('saved'),
                  onOpenApplications: () => _openTab(2),
                  onOpenProfile: () => _openTab(3),
                  onOpenJobDetail: _openJobDetail,
                  onOpenApplicationDetail: (app) => _pushWebRoute(
                    '/student-application-detail/${app.id}',
                    extra: app,
                  ),
                  onToggleSaved: _toggleSaved,
                ),
        ),
      );
    }

    final body = SectionBackdrop(
      figure: SectionFigure.subtle,
      child: RetainedTabStack(
        index: _currentIndex,
        count: 4,
        builder: (context, tab) => tab == 1
            ? buildCatalogTab()
            : tab == 2
            ? const StudentMyAppsScreen()
            : tab == 3
            ? SafeArea(
                child: StudentProfileTab(
                  onOpenSaved: () => _openCatalog('saved'),
                ),
              )
            : SafeArea(
                child: RefreshIndicator(
                  onRefresh: refreshDashboard,
                  color: AppColors.primary,
                  child:
                      recommendationsAsync.isLoading && recommendations == null
                      ? const ContentSkeleton(layout: SkeletonLayout.home)
                      : CustomScrollView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          slivers: <Widget>[
                            _buildAppBar(savedCount, profile, unreadNotifCount),
                            SliverToBoxAdapter(
                              child: Padding(
                                padding: EdgeInsets.fromLTRB(
                                  20.w,
                                  8.h,
                                  20.w,
                                  34.h,
                                ),
                                child: AnimatedSwitcher(
                                  duration: const Duration(milliseconds: 260),
                                  child: _buildHomeContent(
                                    firstName: firstName,
                                    major: displayMajor,
                                    savedCount: savedCount,
                                    activeApplications: activeApplications,
                                    activeApplicationItems:
                                        activeApplicationItems,
                                    recommendedCount: recommendedCount,
                                    profile: profile,
                                    preferences: preferences,
                                    jobs: jobs,
                                    selectedFilter: _selectedFilter,
                                    error: recommendationsAsync.hasError
                                        ? recommendationsAsync.error.toString()
                                        : null,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                ),
              ),
      ),
    );
    final compact = StudentBottomNavBar(
      currentIndex: _currentIndex,
      onTap: (index) {
        if (widget.webCatalogQuery != null) {
          context.go(participantLocation(index, view: _catalogView).toString());
        } else {
          setState(() => _currentIndex = index);
        }
      },
      badgeCount: savedCount,
    );
    return Scaffold(
      backgroundColor: AppColors.background,
      body: body,
      // Sprint 1+2: 4 tabs con expanding labels.
      // Para Sprint 3 (floating), ver student_bottom_nav_bar_floating.dart.
      bottomNavigationBar: compact,
    );
  }

  SliverAppBar _buildAppBar(
    int savedCount,
    StudentProfileData? profile,
    int unreadNotifCount,
  ) {
    final int completionPercent = profile == null
        ? 0
        : profileCompletionPercent(profile);
    final double completion = completionPercent / 100;

    return SliverAppBar(
      backgroundColor: AppColors.background,
      floating: true,
      pinned: false,
      elevation: 0,
      automaticallyImplyLeading: false,
      titleSpacing: 20.w,
      title: Row(
        children: <Widget>[
          // Avatar con progress ring de completitud de perfil
          GestureDetector(
            onTap: () => context.push('/student-profile-edit'),
            child: SizedBox(
              width: 42.r,
              height: 42.r,
              child: Stack(
                alignment: Alignment.center,
                children: <Widget>[
                  SizedBox(
                    width: 42.r,
                    height: 42.r,
                    child: CircularProgressIndicator(
                      value: completion,
                      strokeWidth: 2.5,
                      color: completionPercent >= 100
                          ? AppColors.success
                          : AppColors.primary,
                      backgroundColor: AppColors.border,
                      strokeCap: StrokeCap.round,
                    ),
                  ),
                  StudentProfilePhoto(
                    radius: 17.r,
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    imageUrl: profile?.profilePictureUrl,
                  ),
                ],
              ),
            ),
          ),
          SizedBox(width: 12.w),
          Text(
            'UAM Connect',
            style: AppTextStyles.title.copyWith(color: AppColors.primary),
          ),
        ],
      ),
      actions: <Widget>[
        // Notificaciones
        Stack(
          clipBehavior: Clip.none,
          children: <Widget>[
            IconButton(
              icon: Icon(
                unreadNotifCount > 0
                    ? Icons.notifications_rounded
                    : Icons.notifications_none_rounded,
                color: AppColors.textPrimary,
              ),
              onPressed: () => context.push('/student-notifications'),
            ),
            if (unreadNotifCount > 0)
              Positioned(
                right: 6.w,
                top: 8.h,
                child: Container(
                  constraints: BoxConstraints(minWidth: 16.w, minHeight: 16.w),
                  padding: EdgeInsets.symmetric(horizontal: 3.w),
                  decoration: BoxDecoration(
                    color: AppColors.error,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Center(
                    child: Text(
                      unreadNotifCount > 9 ? '9+' : '$unreadNotifCount',
                      style: TextStyle(
                        fontSize: 9.sp,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                        height: 1.2,
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        SizedBox(width: 8.w),
      ],
    );
  }

  Widget _buildHomeContent({
    required String firstName,
    required String major,
    required int savedCount,
    required int activeApplications,
    required List<StudentApplication> activeApplicationItems,
    required int recommendedCount,
    required StudentProfileData? profile,
    required StudentPreferencesState preferences,
    required List<StudentRecommendedJob> jobs,
    required String selectedFilter,
    required String? error,
  }) {
    final overview = StudentHomeBento(
      recommendedCount: recommendedCount,
      skills: preferences.selectedSkills,
      savedCount: savedCount,
      activeApplications: activeApplications,
      onRecommended: () => _openCatalog('recommended'),
      onSaved: () => _openCatalog('saved'),
      onApplications: () {
        if (widget.webCatalogQuery != null) {
          context.go(participantLocation(2).toString());
        } else {
          setState(() => _currentIndex = 2);
        }
      },
      onEditSkills: () => context.push('/student-profile-edit'),
    );
    final discovery = <Widget>[
      _buildSectionHeader(),
      SizedBox(height: 12.h),
      _buildFilterPills(),
      SizedBox(height: 18.h),
      if (error != null)
        _DashboardMessage(
          icon: Icons.wifi_off_rounded,
          title: 'No pudimos cargar recomendaciones',
          message: error.replaceFirst('Exception: ', ''),
        )
      else if (jobs.isEmpty)
        _DashboardMessage(
          icon: Icons.work_off_outlined,
          title: selectedFilter == 'Todas' || selectedFilter == 'Para mi'
              ? 'Sin vacantes abiertas por ahora'
              : 'Sin resultados para $selectedFilter',
          message: selectedFilter == 'Todas' || selectedFilter == 'Para mi'
              ? 'Cuando una empresa publique una vacante OPEN, aparecera aqui ordenada por compatibilidad.'
              : 'Este filtro no tiene vacantes abiertas en este momento. Prueba con Todas para ver el feed completo.',
        )
      else
        _buildHomeView(jobs),
    ];
    final activity = <Widget>[
      SizedBox(height: 28.h),
      if (activeApplicationItems.isNotEmpty) ...<Widget>[
        _buildActiveProcessesRail(activeApplicationItems),
        SizedBox(height: 28.h),
      ],
    ];
    if (widget.webCatalogQuery != null) {
      return AdaptiveContent(
        maxWidth: 1200,
        withGutter: false,
        child: Column(
          key: const ValueKey('student-home'),
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _buildGreeting(firstName, major),
            const SizedBox(height: AppAdaptiveTokens.xl),
            SectionEntry(
              identity: 'home-overview',
              adaptive: true,
              child: overview,
            ),
            const SizedBox(height: AppAdaptiveTokens.xxl),
            if (activeApplicationItems.isEmpty &&
                (profile == null || !_shouldShowCompletionCard(profile)))
              ...discovery
            else
              AdaptiveColumns(
                primary: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: discovery,
                ),
                secondary: SectionEntry(
                  identity: 'home-activity',
                  adaptive: true,
                  order: 1,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (profile != null && _shouldShowCompletionCard(profile))
                        _ProfileCompletionCard(profile: profile),
                      ...activity,
                    ],
                  ),
                ),
              ),
          ],
        ),
      );
    }
    return Column(
      key: const ValueKey<String>('student-home'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _buildGreeting(firstName, major),
        // Card de completitud ANTES del bento para máxima visibilidad
        if (profile != null && _shouldShowCompletionCard(profile)) ...<Widget>[
          SizedBox(height: 16.h),
          _ProfileCompletionCard(profile: profile),
        ],
        SizedBox(height: 20.h),
        // Bento: hero card (izq) + métricas apiladas (der)
        overview,
        ...activity,
        ...discovery,
      ],
    );
  }

  Widget _buildGreeting(String firstName, String major) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _PillBadge(
          icon: Icons.school_rounded,
          label: 'Perfil academico · $major',
        ),
        SizedBox(height: 12.h),
        Text('Hola, $firstName', style: AppTextStyles.heading1),
        SizedBox(height: 4.h),
        Text(
          'Tu proxima oportunidad puede sentirse mas cercana y mas clara.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
      ],
    );
  }

  Widget _buildActiveProcessesRail(List<StudentApplication> applications) {
    final visible = applications.take(5).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Container(
              width: 34.w,
              height: 34.w,
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: BorderRadius.circular(12.r),
              ),
              child: Icon(
                Icons.route_rounded,
                color: AppColors.primary,
                size: 17.sp,
              ),
            ),
            SizedBox(width: 10.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text('Procesos activos', style: AppTextStyles.heading2),
                  SizedBox(height: 2.h),
                  Text(
                    'Tus postulaciones ya enviadas viven aqui, no mezcladas con nuevas vacantes.',
                    style: AppTextStyles.poppins(
                      size: 11.5.sp,
                      color: AppColors.textSecondary,
                      height: 1.25,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        SizedBox(height: 12.h),
        SizedBox(
          height: 128.h,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: visible.length,
            separatorBuilder: (_, _) => SizedBox(width: 10.w),
            itemBuilder: (context, index) {
              final app = visible[index];
              return _ActiveProcessCard(
                application: app,
                onTap: () => context.push(
                  '/student-application-detail/${Uri.encodeComponent(app.id)}',
                  extra: app,
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  bool _shouldShowCompletionCard(StudentProfileData profile) {
    return profileCompletionPercent(profile) < 100;
  }

  Widget _buildSectionHeader() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text('Descubrir', style: AppTextStyles.heading2),
        SizedBox(height: 4.h),
        Text(
          'Ordena las oportunidades que se ven mas prometedoras.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
      ],
    );
  }

  Widget _buildFilterPills() {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const BouncingScrollPhysics(),
      child: Row(
        children: _filters.map((String filter) {
          final bool isSelected = filter == _selectedFilter;
          return Padding(
            padding: EdgeInsets.only(right: 8.w),
            child: GestureDetector(
              onTap: () {
                _selectFilter(filter);
              },
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 10.h),
                decoration: BoxDecoration(
                  color: isSelected ? AppColors.primary : AppColors.surface,
                  border: Border.all(
                    color: isSelected ? AppColors.primary : AppColors.border,
                  ),
                  borderRadius: BorderRadius.circular(999.r),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    if (filter == _locationFilterLabel) ...<Widget>[
                      Icon(
                        Icons.location_on_outlined,
                        size: 14.sp,
                        color: isSelected
                            ? Colors.white
                            : AppColors.textSecondary,
                      ),
                      SizedBox(width: 5.w),
                    ],
                    Text(
                      filter,
                      style: AppTextStyles.poppins(
                        size: 12.sp,
                        weight: FontWeight.w600,
                        color: isSelected
                            ? Colors.white
                            : AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _buildHomeView(List<StudentRecommendedJob> jobs) {
    // Muestra hasta 5 vacantes en home; el resto se accede desde Vacantes.
    const int maxHomeJobs = 5;
    final List<StudentRecommendedJob> visible = jobs.take(maxHomeJobs).toList();
    final bool hasMore = jobs.length > maxHomeJobs;

    return Column(
      key: const ValueKey<String>('home-tab'),
      children: <Widget>[
        for (int i = 0; i < visible.length; i++) ...<Widget>[
          StudentOpportunityCard(
            job: visible[i],
            onPrimaryTap: () => _openJobDetail(visible[i]),
            onToggleSaved: () => _toggleSaved(visible[i]),
          ),
          SizedBox(height: 16.h),
        ],
        if (hasMore && widget.webCatalogQuery != null)
          OutlinedButton(
            onPressed: () => _openCatalog('recommended'),
            child: const Text('Ver más vacantes'),
          )
        else if (hasMore)
          GestureDetector(
            onTap: () => _openCatalog('recommended'),
            child: Container(
              width: double.infinity,
              padding: EdgeInsets.symmetric(vertical: 14.h),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(20.r),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  Text(
                    'Ver mas vacantes',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  SizedBox(width: 6.w),
                  Icon(
                    Icons.arrow_forward_rounded,
                    size: 16.sp,
                    color: AppColors.primaryDark,
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Future<void> _openJobDetail(StudentRecommendedJob job) async {
    if (widget.webCatalogQuery != null) {
      await context.push('/student-job-detail/${Uri.encodeComponent(job.id)}');
      return;
    }
    try {
      final fresh = await ref
          .read(jobCatalogProvider.notifier)
          .fetchDetail(job.id);
      if (!mounted) return;
      if (fresh == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Esta oportunidad ya no está disponible.'),
          ),
        );
        return;
      }
      await context.push(
        '/student-job-detail/${Uri.encodeComponent(fresh.id)}',
        extra: fresh,
      );
      if (mounted) ref.invalidate(studentRecommendationsProvider);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              authAwareMessage(
                e,
                fallback: 'No se pudo actualizar la oportunidad.',
              ),
            ),
          ),
        );
      }
    }
  }

  Future<void> _toggleSaved(StudentRecommendedJob job) async {
    try {
      await ref
          .read(studentRecommendationsProvider.notifier)
          .toggleSaved(job.id);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }
}

class _ProfileCompletionSuccessDialog extends StatefulWidget {
  const _ProfileCompletionSuccessDialog();

  @override
  State<_ProfileCompletionSuccessDialog> createState() =>
      _ProfileCompletionSuccessDialogState();
}

class _ProfileCompletionSuccessDialogState
    extends State<_ProfileCompletionSuccessDialog>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _fade;
  late final Animation<double> _cardScale;
  late final Animation<double> _checkScale;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 720),
    )..forward();
    _fade = CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);
    _cardScale = Tween<double>(
      begin: 0.94,
      end: 1,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutBack));
    _checkScale = Tween<double>(
      begin: 0.55,
      end: 1,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.elasticOut));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _fade,
      child: ScaleTransition(
        scale: _cardScale,
        child: Dialog(
          insetPadding: EdgeInsets.symmetric(horizontal: 24.w, vertical: 24.h),
          backgroundColor: Colors.transparent,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: 360.w),
            child: Container(
              padding: EdgeInsets.fromLTRB(22.w, 24.h, 22.w, 20.h),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(28.r),
                border: Border.all(color: AppColors.primaryLight),
                boxShadow: AppDecorations.cardShadow,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Stack(
                      alignment: Alignment.center,
                      children: <Widget>[
                        Container(
                          width: 92.w,
                          height: 92.w,
                          decoration: BoxDecoration(
                            color: AppColors.primarySurface,
                            shape: BoxShape.circle,
                          ),
                        ),
                        ScaleTransition(
                          scale: _checkScale,
                          child: Container(
                            width: 66.w,
                            height: 66.w,
                            decoration: const BoxDecoration(
                              color: AppColors.primary,
                              shape: BoxShape.circle,
                            ),
                            child: Icon(
                              Icons.check_rounded,
                              color: Colors.white,
                              size: 38.sp,
                            ),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 18.h),
                    Text(
                      '¡Perfil completado!',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.poppins(
                        size: 22.sp,
                        weight: FontWeight.w800,
                        color: AppColors.textPrimary,
                        height: 1.12,
                      ),
                    ),
                    SizedBox(height: 10.h),
                    Text(
                      'Tu perfil está al 100%. Ahora tienes más posibilidades de destacar ante las empresas.',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        color: AppColors.textSecondary,
                        height: 1.42,
                      ),
                    ),
                    SizedBox(height: 22.h),
                    SizedBox(
                      width: double.infinity,
                      height: 48.h,
                      child: ElevatedButton(
                        onPressed: () => Navigator.of(context).pop(),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16.r),
                          ),
                        ),
                        child: Text(
                          'Genial',
                          style: AppTextStyles.poppins(
                            size: 15.sp,
                            weight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ProfileCompletionCard extends StatelessWidget {
  const _ProfileCompletionCard({required this.profile});

  final StudentProfileData profile;

  @override
  Widget build(BuildContext context) {
    final int completionPercent = profileCompletionPercent(profile);
    final List<String> missing = missingCompletionReasons(profile);
    final List<String> visibleMissing = missing.take(3).toList();

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 34.w,
                height: 34.w,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Icon(
                  Icons.auto_awesome_rounded,
                  color: AppColors.primaryDark,
                  size: 18.sp,
                ),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: Text(
                  'Completa tu perfil',
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w800,
                  ),
                ),
              ),
              SizedBox(width: 8.w),
              Text(
                '$completionPercent%',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w800,
                  color: AppColors.primaryDark,
                ),
              ),
            ],
          ),
          SizedBox(height: 10.h),
          ClipRRect(
            borderRadius: BorderRadius.circular(999.r),
            child: LinearProgressIndicator(
              value: completionPercent / 100,
              minHeight: 5.h,
              backgroundColor: AppColors.primarySurface,
              valueColor: const AlwaysStoppedAnimation<Color>(
                AppColors.primary,
              ),
            ),
          ),
          SizedBox(height: 10.h),
          Text(
            'Tu perfil esta al $completionPercent%. Mejora tus datos para aumentar tus oportunidades.',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: AppColors.textSecondary,
              height: 1.35,
            ),
          ),
          if (visibleMissing.isNotEmpty) ...<Widget>[
            SizedBox(height: 10.h),
            Wrap(
              spacing: 6.w,
              runSpacing: 6.h,
              children: <Widget>[
                for (final reason in visibleMissing)
                  Container(
                    constraints: BoxConstraints(maxWidth: 220.w),
                    padding: EdgeInsets.symmetric(
                      horizontal: 8.w,
                      vertical: 4.h,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                    child: Text(
                      reason,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.poppins(
                        size: 10.5.sp,
                        weight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                  ),
                if (missing.length > visibleMissing.length)
                  Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 8.w,
                      vertical: 4.h,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(999.r),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      '+${missing.length - visibleMissing.length}',
                      style: AppTextStyles.poppins(
                        size: 10.5.sp,
                        weight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
              ],
            ),
          ],
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: () => context.push('/student-profile-edit'),
              child: Text(
                'Mejorar perfil',
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w800,
                  color: AppColors.primaryDark,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DashboardMessage extends StatelessWidget {
  const _DashboardMessage({
    required this.icon,
    required this.title,
    required this.message,
  });

  final IconData icon;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(22.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 48.w,
            height: 48.w,
            decoration: BoxDecoration(
              color: AppColors.primarySurface,
              borderRadius: BorderRadius.circular(16.r),
            ),
            child: Icon(icon, color: AppColors.primaryDark, size: 24.sp),
          ),
          SizedBox(height: 16.h),
          Text(
            title,
            style: AppTextStyles.poppins(size: 18.sp, weight: FontWeight.w700),
          ),
          SizedBox(height: 8.h),
          Text(
            message,
            style: AppTextStyles.poppins(
              size: 13.sp,
              color: AppColors.textSecondary,
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }
}

class _ActiveProcessCard extends StatelessWidget {
  const _ActiveProcessCard({required this.application, required this.onTap});

  final StudentApplication application;
  final VoidCallback onTap;

  Color get _statusColor => switch (application.status) {
    'PENDING' => AppColors.primary,
    'REVIEWING' => AppColors.warning,
    'ACCEPTED' => AppColors.success,
    'REJECTED' => AppColors.error,
    'WITHDRAWN' => AppColors.textSecondary,
    _ => AppColors.primary,
  };

  int get _stageIndex => switch (application.status) {
    'PENDING' => 0,
    'REVIEWING' => 1,
    'ACCEPTED' || 'REJECTED' || 'WITHDRAWN' => 2,
    _ => 0,
  };

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 248.w,
        padding: EdgeInsets.all(14.w),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(22.r),
          border: Border.all(color: _statusColor.withValues(alpha: 0.18)),
          boxShadow: AppDecorations.cardShadow,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 4.w,
              height: double.infinity,
              decoration: BoxDecoration(
                color: _statusColor,
                borderRadius: BorderRadius.circular(999.r),
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          application.companyName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppTextStyles.poppins(
                            size: 10.5.sp,
                            weight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                      Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 8.w,
                          vertical: 4.h,
                        ),
                        decoration: BoxDecoration(
                          color: _statusColor.withValues(alpha: 0.10),
                          borderRadius: BorderRadius.circular(999.r),
                        ),
                        child: Text(
                          application.statusLabel,
                          style: AppTextStyles.poppins(
                            size: 9.5.sp,
                            weight: FontWeight.w800,
                            color: _statusColor,
                            height: 1,
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    application.jobTitle,
                    style: AppTextStyles.poppins(
                      size: 15.sp,
                      weight: FontWeight.w800,
                      color: AppColors.textPrimary,
                      height: 1.12,
                    ),
                  ),
                  const Spacer(),
                  Row(
                    children: List.generate(3, (index) {
                      final active = index <= _stageIndex;
                      return Expanded(
                        child: Container(
                          height: 5.h,
                          margin: EdgeInsets.only(right: index == 2 ? 0 : 5.w),
                          decoration: BoxDecoration(
                            color: active
                                ? _statusColor
                                : AppColors.border.withValues(alpha: 0.75),
                            borderRadius: BorderRadius.circular(999.r),
                          ),
                        ),
                      );
                    }),
                  ),
                  SizedBox(height: 8.h),
                  Row(
                    children: <Widget>[
                      Icon(
                        Icons.touch_app_rounded,
                        size: 12.sp,
                        color: _statusColor,
                      ),
                      SizedBox(width: 4.w),
                      Text(
                        'Ver detalle',
                        style: AppTextStyles.poppins(
                          size: 10.5.sp,
                          weight: FontWeight.w700,
                          color: _statusColor,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PillBadge extends StatelessWidget {
  const _PillBadge({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final double maxWidth = MediaQuery.sizeOf(context).width - 40.w;

    return Container(
      constraints: BoxConstraints(maxWidth: maxWidth),
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon, size: 14.sp, color: AppColors.primaryDark),
          SizedBox(width: 6.w),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 11.sp,
                weight: FontWeight.w700,
                color: AppColors.primaryDark,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Tarjetas de inicio: su altura crece con el contenido y la escala de texto.
class StudentHomeBento extends StatelessWidget {
  const StudentHomeBento({
    super.key,
    required this.recommendedCount,
    required this.savedCount,
    required this.activeApplications,
    required this.skills,
    required this.onRecommended,
    required this.onSaved,
    required this.onApplications,
    required this.onEditSkills,
  });

  final int recommendedCount, savedCount, activeApplications;
  final List<String> skills;
  final VoidCallback onRecommended, onSaved, onApplications, onEditSkills;

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(1);
    final stacked = MediaQuery.sizeOf(context).width < 360 || scale >= 1.3;
    Widget applicationsCard() => _SmallMetricCard(
      icon: Icons.send_rounded,
      color: AppColors.info,
      value: '$activeApplications',
      label: 'Postulaciones',
      hint: activeApplications == 0
          ? '¡Postúlate hoy!'
          : '$activeApplications activa${activeApplications == 1 ? '' : 's'}',
      onTap: onApplications,
    );
    Widget savedCard() => _SmallMetricCard(
      icon: Icons.bookmark_rounded,
      color: AppColors.warning,
      value: '$savedCount',
      label: 'Guardadas',
      hint: savedCount == 0 ? 'Guarda vacantes' : 'Ver guardadas →',
      onTap: onSaved,
    );
    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _buildCompactHeroCard(context),
          SizedBox(height: 10.h),
          if (scale >= 1.6) ...[
            applicationsCard(),
            SizedBox(height: 10.h),
            savedCard(),
          ] else
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: applicationsCard()),
                  SizedBox(width: 10.w),
                  Expanded(child: savedCard()),
                ],
              ),
            ),
        ],
      );
    }
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(flex: 3, child: _buildCompactHeroCard(context)),
          SizedBox(width: 10.w),
          Expanded(
            flex: 2,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: applicationsCard()),
                SizedBox(height: 10.h),
                Expanded(child: savedCard()),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCompactHeroCard(BuildContext context) {
    final int totalJobs = recommendedCount;
    final String heroText = totalJobs == 1
        ? '1 vacante recomendada'
        : '$totalJobs vacantes recomendadas';
    final bool hasSkills = skills.isNotEmpty;

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
      decoration: BoxDecoration(
        gradient: AppDecorations.primaryGradient,
        borderRadius: BorderRadius.circular(24.r),
        boxShadow: AppDecorations.glowShadow,
      ),
      child: Stack(
        children: <Widget>[
          // Círculo decorativo de fondo
          Positioned(
            top: -8.h,
            right: -10.w,
            child: Container(
              width: 70.w,
              height: 70.w,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.07),
              ),
            ),
          ),
          Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              // Bloque superior: ícono + título + skills
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  // Ícono ✦
                  Container(
                    padding: EdgeInsets.all(7.w),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(10.r),
                    ),
                    child: Icon(
                      Icons.auto_awesome_rounded,
                      color: Colors.white,
                      size: 15.sp,
                    ),
                  ),
                  SizedBox(height: 6.h),
                  // Título principal
                  Text(
                    heroText,
                    style: AppTextStyles.poppins(
                      size: 16.sp,
                      weight: FontWeight.w700,
                      color: Colors.white,
                      height: 1.1,
                    ),
                  ),
                  SizedBox(height: 5.h),
                  // Skills reales o CTA para agregarlas
                  if (hasSkills)
                    Wrap(
                      spacing: 6.w,
                      runSpacing: 6.h,
                      children: skills
                          .take(2)
                          .map(
                            (String item) => Container(
                              padding: EdgeInsets.symmetric(
                                horizontal: 9.w,
                                vertical: 5.h,
                              ),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(999.r),
                              ),
                              child: Text(
                                item,
                                style: AppTextStyles.poppins(
                                  size: 10.sp,
                                  weight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    )
                  else
                    // Sin skills: CTA real en lugar de datos falsos
                    GestureDetector(
                      onTap: onEditSkills,
                      child: Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 10.w,
                          vertical: 6.h,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(999.r),
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.30),
                            width: 1,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Icon(
                              Icons.add_rounded,
                              size: 12.sp,
                              color: Colors.white,
                            ),
                            SizedBox(width: 4.w),
                            Text(
                              'Agregar skills',
                              style: AppTextStyles.poppins(
                                size: 10.sp,
                                weight: FontWeight.w600,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
              SizedBox(height: 10.h),
              Align(
                alignment: Alignment.centerRight,
                child: GestureDetector(
                  onTap: onRecommended,
                  child: Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 10.w,
                      vertical: 6.h,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          'Vacantes',
                          style: AppTextStyles.caption.copyWith(
                            color: AppColors.primary,
                          ),
                        ),
                        SizedBox(width: 4.w),
                        Icon(
                          Icons.arrow_forward_rounded,
                          size: 11.sp,
                          color: AppColors.primaryDark,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

// ── Métrica compacta para el bento grid ─────────────────────────────────────

class _SmallMetricCard extends StatelessWidget {
  const _SmallMetricCard({
    required this.icon,
    required this.color,
    required this.value,
    required this.label,
    required this.hint,
    required this.onTap,
  });

  final IconData icon;
  final Color color;
  final String value;
  final String label;

  /// Texto contextual bajo el label (ej. "¡Postúlate hoy!" o "Ver guardadas →").
  final String hint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(20.r),
          border: Border.all(color: color.withValues(alpha: 0.15)),
          boxShadow: AppDecorations.cardShadow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: <Widget>[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Container(
                  padding: EdgeInsets.all(7.w),
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: Icon(icon, color: color, size: 16.sp),
                ),
                Text(
                  value,
                  style: AppTextStyles.poppins(
                    size: 18.sp,
                    weight: FontWeight.w800,
                    height: 1.0,
                  ),
                ),
              ],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  label,
                  style: AppTextStyles.poppins(
                    size: 11.sp,
                    weight: FontWeight.w600,
                    color: AppColors.textSecondary,
                    height: 1.2,
                  ),
                ),
                Text(
                  hint,
                  style: AppTextStyles.poppins(
                    size: 9.sp,
                    weight: FontWeight.w700,
                    color: color,
                    height: 1.2,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
