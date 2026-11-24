library;

import 'dart:async';

import '../widgets/company_workspace_content.dart';

import '../../providers/company_applicants_provider.dart';
import 'company_applicant_detail_screen.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'company_reports_screen.dart';

/// lib/features/company/presentation/pages/company_dashboard_screen.dart
///
/// Home Screen para el reclutador/empresa en UAM Connect.
/// Diseño actualizado según nueva captura:
///   • Header blanco con logo
///   • ¡Hola, [Empresa]! en negro y badge GOLD
///   • Tarjeta grande (Vacantes Activas)
///   • Dos tarjetas cuadradas (Candidatos Nuevos y En Revisión)
///   • Acciones Rápidas sólidas
///   • bottom nav funcional para Perfil

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/web_route_policy.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import '../../../../core/widgets/content_skeleton.dart';
import 'package:go_router/go_router.dart';
import 'package:skeletonizer/skeletonizer.dart';
import 'package:bolsa_trabajo_uam/core/utils/participant_photo.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_dashboard_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_dashboard_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';

// ── Theme Aliases ─────────────────────────────────────────────────────────────
class _C {
  static const primary = AppColors.primary;
  static const background = AppColors.background;
  static const textDark = AppColors.textPrimary;
  static const textMuted = AppColors.textSecondary;
  static const white = AppColors.surface;
  static const buttonGrey = AppColors.buttonGrey;
}

TextStyle _poppins({
  double? size,
  FontWeight weight = FontWeight.w400,
  Color? color,
  double? letterSpacing,
  double height = 1.4,
}) => AppTextStyles.poppins(
  size: size,
  weight: weight,
  color: color ?? AppColors.textPrimary,
  letterSpacing: letterSpacing,
  height: height,
);

// ═══════════════════════════════════════════════════════════════════════════
class CompanyDashboardScreen extends ConsumerStatefulWidget {
  const CompanyDashboardScreen({super.key, this.showNavigationBar = true});
  final bool showNavigationBar;

  @override
  ConsumerState<CompanyDashboardScreen> createState() =>
      _CompanyDashboardScreenState();
}

class _CompanyDashboardScreenState
    extends ConsumerState<CompanyDashboardScreen> {
  final int _navIndex = 0; // 0 = Home

  void _onNavTap(int index) {
    if (index == 0) return; // ya estamos en Inicio
    if (index == 1) {
      context.go('/company-vacancies');
      return;
    }
    if (index == 2) {
      context.go('/create-vacancy', extra: {'startFresh': true});
      return;
    }
    if (index == 3) {
      context.go('/company-notifications');
      return;
    }
    if (index == 4) {
      context.go('/company-profile');
    }
  }

  @override
  Widget build(BuildContext context) {
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.dark);
    final dashAsync = ref.watch(companyDashboardProvider);
    final draftCount = ref.watch(draftJobsCountProvider);

    return NativePageScale(
      builder: (context, child) {
        final profileAsync = ref.watch(companyProfileProvider);
        return Scaffold(
          backgroundColor: _C.background,
          appBar: AppBar(
            flexibleSpace: SectionBackdrop(
              figure: SectionFigure.subtle,
              child: const SizedBox.expand(),
            ),
            automaticallyImplyLeading: false,
            backgroundColor: _C.background,
            elevation: 0,
            scrolledUnderElevation: 0,
            title: Row(
              children: [
                GestureDetector(
                  onTap: () => context.go('/company-profile'),
                  child: Hero(
                    tag: 'company_avatar',
                    child: CircleAvatar(
                      radius: 17.r,
                      backgroundColor: _C.primary.withValues(alpha: 0.1),
                      backgroundImage:
                          (profileAsync.value?.profilePictureUrl != null &&
                              profileAsync.value!.profilePictureUrl!.isNotEmpty)
                          ? NetworkImage(profileAsync.value!.profilePictureUrl!)
                          : null,
                      child:
                          (profileAsync.value?.profilePictureUrl == null ||
                              profileAsync.value!.profilePictureUrl!.isEmpty)
                          ? Icon(
                              Icons.business_rounded,
                              color: _C.primary,
                              size: 20.sp,
                            )
                          : null,
                    ),
                  ),
                ),
                SizedBox(width: 8.w),
                Text(
                  'UAM Connect',
                  style: _poppins(
                    size: 16.sp,
                    weight: FontWeight.w600,
                    color: _C.primary,
                  ),
                ),
              ],
            ),
          ),
          body: CompanyWorkspaceContent(
            maxWidth: 1200,
            child: SectionBackdrop(
              figure: SectionFigure.subtle,
              child: RefreshIndicator(
                color: _C.primary,
                onRefresh: () =>
                    ref.read(companyDashboardProvider.notifier).refresh(),
                child: dashAsync.when(
                  loading: () => _buildSkeleton(),
                  error: (e, _) => _buildError(e),
                  data: (data) => _buildBody(data),
                ),
              ),
            ),
          ),
          bottomNavigationBar: widget.showNavigationBar
              ? AnimatedBottomNavBar(
                  currentIndex: _navIndex,
                  onTap: _onNavTap,
                  badgeCount: draftCount,
                )
              : null,
        );
      },
    );
  }

  bool _paging = false;
  String? _candidateStatus, _openingId;
  final _candidateAnchor = GlobalKey();
  Future<void> _loadCandidates(int page, {String? status}) async {
    if (_paging) return;
    setState(() => _paging = true);
    try {
      await ref
          .read(companyDashboardProvider.notifier)
          .loadCandidatePage(page, status: status);
      if (!mounted) return;
      setState(() => _candidateStatus = status);
      final anchor = _candidateAnchor.currentContext;
      if (anchor != null && anchor.mounted) {
        Scrollable.ensureVisible(
          anchor,
          duration: const Duration(milliseconds: 300),
          alignment: .1,
        );
      }
    } catch (error) {
      if (mounted) {
        final message = error is CompanyDashboardRateLimit
            ? error.toString()
            : 'No pudimos actualizar los candidatos. Tu listado anterior sigue disponible.';
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(message)),
        );
      }
    } finally {
      if (mounted) setState(() => _paging = false);
    }
  }

  Future<void> _openCandidate(RecentCandidate candidate) async {
    if (_openingId != null) return;
    if (kIsWeb &&
        isRouteId(candidate.jobId) &&
        isRouteId(candidate.applicationId)) {
      await context.push(
        '/company-vacancies/${candidate.jobId}/applicants/${candidate.applicationId}',
      );
      return;
    }
    final token = ref.read(sessionProvider).asData?.value;
    setState(() => _openingId = candidate.applicationId);
    try {
      final jobs = await ref.read(companyJobsProvider.future);
      final job = jobs.where((job) => job.id == candidate.jobId).firstOrNull;
      if (job == null) throw StateError('Oferta no disponible');
      final applicants = await ref.read(
        companyApplicantsProvider(job.id).future,
      );
      final applicant = applicants
          .where((row) => row.id == candidate.applicationId)
          .firstOrNull;
      if (applicant == null) throw StateError('Postulación no disponible');
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        await context.push(
          '/company-applicant-detail',
          extra: CompanyApplicantDetailArgs(job: job, applicant: applicant),
        );
      }
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No pudimos abrir esta postulación. Actualiza los candidatos y vuelve a intentarlo.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _openingId = null);
    }
  }

  void _openJobs(CompanyJobFilter filter) {
    ref.read(companyJobFilterProvider.notifier).setFilter(filter);
    context.go('/company-vacancies');
  }

  Widget _metric(String label, int value, IconData icon, VoidCallback onTap) =>
      Card(
        elevation: 0,
        color: Colors.white.withValues(alpha: .85),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: AppColors.border),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icon, color: AppColors.primary),
                const SizedBox(height: 9),
                Text('$value', style: AppTextStyles.heading1),
                Text(label, style: AppTextStyles.title),
                const SizedBox(height: 7),
                const Icon(
                  Icons.arrow_forward_rounded,
                  size: 18,
                  color: AppColors.primary,
                ),
              ],
            ),
          ),
        ),
      );
  Widget _buildBody(CompanyDashboardData data) => SingleChildScrollView(
    physics: const AlwaysScrollableScrollPhysics(),
    padding: const EdgeInsets.fromLTRB(18, 10, 18, 32),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Hola, ${data.companyName}', style: AppTextStyles.pageTitle),
        const SizedBox(height: 8),
        Text(
          'Organiza tus ofertas y da seguimiento a cada candidato desde aquí.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
        const SizedBox(height: 20),
        LayoutBuilder(
          builder: (context, constraints) {
            final vertical =
                constraints.maxWidth < 340 ||
                MediaQuery.textScalerOf(context).scale(14) > 21;
            final panels = [
              _metric(
                'Ofertas activas',
                data.activeJobs,
                Icons.work_outline,
                () => _openJobs(CompanyJobFilter.active),
              ),
              _metric(
                'Por revisar',
                data.newCandidates,
                Icons.person_search_outlined,
                () => _loadCandidates(1, status: 'PENDING'),
              ),
              _metric(
                'En revisión',
                data.reviewing,
                Icons.fact_check_outlined,
                () => _loadCandidates(1, status: 'REVIEWING'),
              ),
            ];
            return vertical
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: panels,
                  )
                : Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final panel in panels) Expanded(child: panel),
                    ],
                  );
          },
        ),
        const SizedBox(height: 14),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (data.employmentEnabled)
              OutlinedButton.icon(
                onPressed: () => context.push('/company-internships'),
                icon: const Icon(Icons.groups_outlined),
                label: const Text('Mis pasantes'),
              ),
            FilledButton.icon(
              onPressed: () =>
                  context.push('/create-vacancy', extra: {'startFresh': true}),
              icon: const Icon(Icons.add),
              label: const Text('Nueva oferta'),
            ),
            OutlinedButton.icon(
              onPressed: () {
                if (kIsWeb) {
                  context.push('/company-reports');
                } else {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const CompanyReportsScreen(),
                    ),
                  );
                }
              },
              icon: const Icon(Icons.bar_chart),
              label: const Text('Reportes'),
            ),
            if (data.draftJobs > 0)
              OutlinedButton.icon(
                onPressed: () => _openJobs(CompanyJobFilter.drafts),
                icon: const Icon(Icons.edit_note),
                label: Text('${data.draftJobs} borradores'),
              ),
          ],
        ),
        const SizedBox(height: 26),
        Text(
          'Candidatos recientes',
          key: _candidateAnchor,
          style: AppTextStyles.heading2,
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final filter in const <String?, String>{
              null: 'Todos',
              'PENDING': 'Por revisar',
              'REVIEWING': 'En revisión',
            }.entries)
              ChoiceChip(
                label: Text(filter.value),
                selected: _candidateStatus == filter.key,
                onSelected: _paging
                    ? null
                    : (_) => _loadCandidates(1, status: filter.key),
              ),
          ],
        ),
        const SizedBox(height: 12),
        if (_paging) const LinearProgressIndicator(),
        if (data.recentCandidates.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 22),
            child: Text(
              _candidateStatus == null
                  ? 'Cuando lleguen postulaciones podrás abrir cada perfil desde este espacio.'
                  : 'No hay candidatos en este estado.',
            ),
          ),
        for (final candidate in data.recentCandidates)
          _CandidateCard(
            candidate: candidate,
            onTap: _openingId != null ? null : () => _openCandidate(candidate),
            opening: _openingId == candidate.applicationId,
          ),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            IconButton(
              tooltip: 'Candidatos anteriores',
              onPressed: !_paging && data.candidatePage > 1
                  ? () => _loadCandidates(
                      data.candidatePage - 1,
                      status: _candidateStatus,
                    )
                  : null,
              icon: const Icon(Icons.chevron_left),
            ),
            Flexible(
              child: Text(
                'Página ${data.candidatePage} de ${data.candidatePages} · ${data.candidateTotal} candidatos',
                textAlign: TextAlign.center,
                style: AppTextStyles.caption,
              ),
            ),
            IconButton(
              tooltip: 'Siguientes candidatos',
              onPressed: !_paging && data.candidatePage < data.candidatePages
                  ? () => _loadCandidates(
                      data.candidatePage + 1,
                      status: _candidateStatus,
                    )
                  : null,
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
      ],
    ),
  );

  // ── SKELETON (loading) ──────────────────────────────────────────────────
  Widget _buildSkeleton() {
    if (kIsWeb) {
      return const ContentSkeleton(
        layout: SkeletonLayout.home,
        adaptiveMotion: true,
      );
    }
    return Skeletonizer(
      enabled: true,
      child: _buildBody(
        CompanyDashboardData(
          companyName: 'Tech Solutions S.A.',
          activeJobs: 12,
          draftJobs: 3,
          newCandidates: 48,
          reviewing: 6,
          recentCandidates: List.generate(
            3,
            (_) => RecentCandidate(
              applicationId: 'x',
              fullName: 'Sofía Rodríguez',
              major: 'Ingeniería en Sistemas',
              jobTitle: 'Web Dev Sr.',
              jobId: 'x',
              status: 'PENDING',
              appliedAt: DateTime.now(),
            ),
          ),
        ),
      ),
    );
  }

  // ── ERROR ────────────────────────────────────────────────────────────────
  Widget _buildError(Object error) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.cloud_off_rounded, size: 64.sp, color: _C.textMuted),
            SizedBox(height: 16.h),
            Text(
              'No pudimos cargar el dashboard',
              style: _poppins(size: 18.sp, weight: FontWeight.w600),
              textAlign: TextAlign.center,
            ),
            SizedBox(height: 8.h),
            Text(
              error is CompanyDashboardRateLimit
                  ? error.toString()
                  : 'Comprueba tu conexión y vuelve a intentarlo.',
              style: _poppins(size: 13.sp, color: _C.textMuted),
              textAlign: TextAlign.center,
            ),
            SizedBox(height: 24.h),
            _DashboardRetryButton(
              retryAt: error is CompanyDashboardRateLimit ? error.retryAt : null,
              onRetry: () => ref.read(companyDashboardProvider.notifier).refresh(),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// TARJETA CUADRADA
// ═══════════════════════════════════════════════════════════════════════════
class _DashboardRetryButton extends StatefulWidget {
  const _DashboardRetryButton({required this.retryAt, required this.onRetry});

  final DateTime? retryAt;
  final VoidCallback onRetry;

  @override
  State<_DashboardRetryButton> createState() => _DashboardRetryButtonState();
}

class _DashboardRetryButtonState extends State<_DashboardRetryButton> {
  Timer? _timer;

  Duration get _remaining =>
      widget.retryAt?.difference(DateTime.now()) ?? Duration.zero;

  @override
  void initState() {
    super.initState();
    _schedule();
  }

  @override
  void didUpdateWidget(_DashboardRetryButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.retryAt != widget.retryAt) _schedule();
  }

  void _schedule() {
    _timer?.cancel();
    final remaining = _remaining;
    if (remaining > Duration.zero) {
      _timer = Timer(remaining, () {
        if (mounted) setState(() {});
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FilledButton.icon(
      style: FilledButton.styleFrom(backgroundColor: _C.primary),
      onPressed: _remaining > Duration.zero ? null : widget.onRetry,
      icon: const Icon(Icons.refresh_rounded),
      label: const Text('Reintentar'),
    );
  }
}

class _CandidateCard extends ConsumerWidget {
  const _CandidateCard({
    required this.candidate,
    this.onTap,
    this.opening = false,
  });
  final VoidCallback? onTap;
  final bool opening;
  final RecentCandidate candidate;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final photo = candidate.profilePicture == null
        ? null
        : participantPhoto(
            candidate.profilePicture,
            ref.watch(sessionProvider).asData?.value,
            cache: false,
          );
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.dark);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          margin: EdgeInsets.only(bottom: 12.h),
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: _C.white,
            borderRadius: BorderRadius.circular(16.r),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.03),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 24.w,
                backgroundColor: _C.buttonGrey,
                foregroundImage: photo,
                onForegroundImageError: photo == null ? null : (_, _) {},
                child: Icon(Icons.person_rounded, color: _C.textMuted, size: 26.sp),
              ),
              SizedBox(width: 14.w),
              // Info
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      candidate.fullName,
                      style: _poppins(
                        size: 14.sp,
                        weight: FontWeight.w600,
                        color: _C.textDark,
                      ),
                      softWrap: true,
                    ),
                    SizedBox(height: 2.h),
                    Text(
                      candidate.major,
                      style: _poppins(size: 12.sp, color: _C.textMuted),
                      softWrap: true,
                    ),
                    SizedBox(height: 4.h),
                    Row(
                      children: [
                        Container(
                          width: 6.w,
                          height: 6.w,
                          decoration: const BoxDecoration(
                            color: Color(0xFFB45309),
                            shape: BoxShape.circle,
                          ),
                        ),
                        SizedBox(width: 6.w),
                        Expanded(
                          child: Text(
                            'Aplicó para: ${candidate.jobTitle}',
                            style: _poppins(size: 11.sp, color: _C.textMuted),
                            softWrap: true,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              SizedBox(width: 8.w),
              // Flecha indicadora
              opening
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Icon(Icons.chevron_right, color: _C.textMuted, size: 20.sp),
            ],
          ),
        ),
      ),
    );
  }
}
