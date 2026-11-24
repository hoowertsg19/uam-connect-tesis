import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_saved_job_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';

class StudentSavedJobsTab extends ConsumerStatefulWidget {
  const StudentSavedJobsTab({super.key});

  @override
  ConsumerState<StudentSavedJobsTab> createState() =>
      _StudentSavedJobsTabState();
}

class _StudentSavedJobsTabState extends ConsumerState<StudentSavedJobsTab> {
  final Set<String> _togglingJobIds = <String>{};
  final Set<String> _openingJobIds = <String>{};

  Future<void> _refresh() {
    return ref.read(studentSavedJobsProvider.notifier).refresh();
  }

  Future<void> _toggleSaved(StudentSavedJob savedJob) async {
    final jobId = savedJob.jobId.trim();
    if (jobId.isEmpty || _togglingJobIds.contains(jobId)) return;

    setState(() {
      _togglingJobIds.add(jobId);
    });

    try {
      final result = await ref
          .read(studentSavedJobsProvider.notifier)
          .toggleSaved(jobId);

      if (result.saved == false) {
        try {
          ref
              .read(studentRecommendationsProvider.notifier)
              .applyExternalSavedState(jobId: result.jobId, saved: false);
        } catch (_) {
          // La vacante ya fue quitada; la sincronizacion del badge no debe
          // convertir una accion exitosa en fallo visible.
        }
      }
    } catch (error) {
      if (!mounted) return;
      _showSnack(_cleanError(error));
    } finally {
      if (mounted) {
        setState(() {
          _togglingJobIds.remove(jobId);
        });
      }
    }
  }

  Future<void> _openJob(StudentSavedJob savedJob) async {
    final jobId = savedJob.jobId.trim();
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (jobId.isEmpty || token.isEmpty || _openingJobIds.contains(jobId)) {
      return;
    }
    setState(() => _openingJobIds.add(jobId));
    bool sameSession() =>
        mounted && ref.read(sessionProvider).asData?.value == token;
    try {
      final lookup = await _findApplicationForJob(jobId);
      if (!mounted) return;
      if (!sameSession()) return;
      if (lookup.failed) {
        _showSnack(
          'No se pudo verificar si ya postulaste a esta vacante. Inténtalo de nuevo.',
        );
        return;
      }
      if (lookup.application != null) {
        context.push(
          '/student-application-detail/${Uri.encodeComponent(lookup.application!.id)}',
          extra: lookup.application,
        );
        return;
      }
      final fresh = await ref
          .read(jobCatalogProvider.notifier)
          .fetchDetail(jobId);
      if (!mounted) return;
      if (!sameSession()) return;
      if (fresh == null) {
        _showSnack('Esta vacante ya no está disponible.');
        return;
      }
      context.push(
        '/student-job-detail/${Uri.encodeComponent(fresh.id)}',
        extra: fresh,
      );
    } catch (error) {
      if (sameSession()) {
        _showSnack(
          authAwareMessage(
            error,
            fallback: 'No se pudo actualizar la oportunidad.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _openingJobIds.remove(jobId));
    }
  }

  Future<({StudentApplication? application, bool failed})>
  _findApplicationForJob(String jobId) async {
    final normalizedJobId = jobId.trim();
    if (normalizedJobId.isEmpty) return (application: null, failed: false);

    StudentApplication? findMatch(List<StudentApplication>? applications) {
      if (applications == null) return null;
      for (final application in applications) {
        if (application.jobId.trim() == normalizedJobId) return application;
      }
      return null;
    }

    StudentApplication? found = findMatch(
      ref.read(studentApplicationsProvider).value,
    );

    if (found == null) {
      await ref.read(studentApplicationsProvider.notifier).refresh();
      final applicationsState = ref.read(studentApplicationsProvider);
      if (applicationsState.hasError) {
        return (application: null, failed: true);
      }
      found = findMatch(applicationsState.value);
    }

    return (application: found, failed: false);
  }

  void _showSnack(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        behavior: SnackBarBehavior.floating,
        margin: EdgeInsets.fromLTRB(16.w, 0, 16.w, 16.h),
      ),
    );
  }

  String _cleanError(Object error) {
    final message = error.toString().replaceFirst('Exception: ', '').trim();
    return message.isEmpty
        ? 'No se pudo quitar la vacante de guardadas.'
        : message;
  }

  @override
  Widget build(BuildContext context) {
    final savedJobsAsync = ref.watch(studentSavedJobsProvider);

    return savedJobsAsync.when(
      loading: () => const ContentSkeleton(),
      error: (error, _) => _RefreshableState(
        onRefresh: _refresh,
        child: _SavedJobsMessage(
          icon: Icons.wifi_off_rounded,
          title: 'No se pudieron cargar tus guardadas',
          message: _cleanError(error),
          actionLabel: 'Reintentar',
          onAction: _refresh,
        ),
      ),
      data: (savedJobs) {
        if (savedJobs.isEmpty) {
          return _RefreshableState(
            onRefresh: _refresh,
            child: const _SavedJobsMessage(
              icon: Icons.bookmark_border_rounded,
              title: 'Aún no tienes vacantes guardadas',
              message: 'Las vacantes que guardes aparecerán aquí.',
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: _refresh,
          color: AppColors.primary,
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: <Widget>[
              SliverPadding(
                padding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 34.h),
                sliver: SliverList.separated(
                  itemCount: savedJobs.length + 1,
                  separatorBuilder: (_, index) => index == 0
                      ? SizedBox(height: 16.h)
                      : SizedBox(height: 14.h),
                  itemBuilder: (context, index) {
                    if (index == 0) return const _SavedJobsHeader();
                    final savedJob = savedJobs[index - 1];
                    return _SavedJobCard(
                      savedJob: savedJob,
                      isToggling: _togglingJobIds.contains(savedJob.jobId),
                      onPrimaryTap: () => _openJob(savedJob),
                      onToggleSaved: () => _toggleSaved(savedJob),
                    );
                  },
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _RefreshableState extends StatelessWidget {
  const _RefreshableState({required this.onRefresh, required this.child});

  final RefreshCallback onRefresh;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: onRefresh,
      color: AppColors.primary,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: <Widget>[
          SliverFillRemaining(
            hasScrollBody: false,
            child: Padding(
              padding: EdgeInsets.fromLTRB(20.w, 24.h, 20.w, 34.h),
              child: Center(child: child),
            ),
          ),
        ],
      ),
    );
  }
}

class _SavedJobsHeader extends StatelessWidget {
  const _SavedJobsHeader();

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Container(
          padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
          decoration: BoxDecoration(
            color: AppColors.primarySurface,
            borderRadius: BorderRadius.circular(999.r),
          ),
          child: Text(
            'Guardadas',
            style: AppTextStyles.poppins(
              size: 11.sp,
              weight: FontWeight.w700,
              color: AppColors.primaryDark,
            ),
          ),
        ),
        SizedBox(height: 12.h),
        Text('Vacantes guardadas', style: AppTextStyles.heading1),
        SizedBox(height: 6.h),
        Text(
          'Revisa las oportunidades que marcaste para volver a ellas cuando quieras.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
      ],
    );
  }
}

class _SavedJobsMessage extends StatelessWidget {
  const _SavedJobsMessage({
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final Future<void> Function()? onAction;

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
        mainAxisSize: MainAxisSize.min,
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
          if (actionLabel != null && onAction != null) ...<Widget>[
            SizedBox(height: 16.h),
            TextButton.icon(
              onPressed: onAction,
              icon: Icon(Icons.refresh_rounded, size: 18.sp),
              label: Text(
                actionLabel!,
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _SavedJobCard extends StatelessWidget {
  const _SavedJobCard({
    required this.savedJob,
    required this.isToggling,
    required this.onPrimaryTap,
    required this.onToggleSaved,
  });

  final StudentSavedJob savedJob;
  final bool isToggling;
  final VoidCallback onPrimaryTap;
  final VoidCallback onToggleSaved;

  @override
  Widget build(BuildContext context) {
    final job = savedJob.job;
    final bool isOpen = _isOpen(savedJob);
    final String companyLine = job.companyName.isEmpty
        ? 'Empresa verificada'
        : job.companyName;
    final String sector = job.companySector.isEmpty
        ? (job.sector.isEmpty ? 'Sector por confirmar' : job.sector)
        : job.companySector;

    return Container(
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _SavedCompanyLogo(
                logoUrl: job.companyLogoUrl,
                initials: job.companyInitials,
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      companyLine,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.poppins(
                        size: 11.sp,
                        weight: FontWeight.w600,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      job.title,
                      style: AppTextStyles.poppins(
                        size: 18.sp,
                        weight: FontWeight.w700,
                        height: 1.16,
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(width: 10.w),
              GestureDetector(
                onTap: isToggling ? null : onToggleSaved,
                child: Container(
                  width: 36.w,
                  height: 36.w,
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(12.r),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: isToggling
                      ? Padding(
                          padding: EdgeInsets.all(10.w),
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: AppColors.primary,
                          ),
                        )
                      : Icon(
                          Icons.bookmark_rounded,
                          color: AppColors.warning,
                          size: 20.sp,
                        ),
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),
          _SavedInlineInfo(
            icon: Icons.location_on_rounded,
            text: '${job.location}  •  ${job.modality}',
          ),
          SizedBox(height: 12.h),
          Row(
            children: <Widget>[
              Expanded(
                child: _SavedPill(
                  text: sector.toUpperCase(),
                  backgroundColor: AppColors.primary.withValues(alpha: 0.10),
                  textColor: AppColors.primaryDark,
                ),
              ),
              if (!isOpen) ...<Widget>[
                SizedBox(width: 10.w),
                _SavedPill(
                  text: _statusLabel(savedJob),
                  backgroundColor: AppColors.surfaceVariant,
                  textColor: AppColors.textSecondary,
                ),
              ],
            ],
          ),
          SizedBox(height: 14.h),
          GestureDetector(
            onTap: onPrimaryTap,
            child: Container(
              width: double.infinity,
              padding: EdgeInsets.symmetric(vertical: 12.h),
              decoration: BoxDecoration(
                color: isOpen ? AppColors.primary : AppColors.surfaceVariant,
                borderRadius: BorderRadius.circular(999.r),
              ),
              child: Text(
                isOpen ? 'Ver detalle' : 'No disponible',
                textAlign: TextAlign.center,
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w700,
                  color: isOpen ? Colors.white : AppColors.textSecondary,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SavedCompanyLogo extends StatelessWidget {
  const _SavedCompanyLogo({required this.logoUrl, required this.initials});

  final String logoUrl;
  final String initials;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 52.w,
      height: 52.w,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        borderRadius: BorderRadius.circular(12.r),
      ),
      child: logoUrl.isNotEmpty
          ? Image.network(
              logoUrl,
              fit: BoxFit.cover,
              headers: flutterImageHeaders,
              errorBuilder: (_, _, _) => _SavedInitials(initials: initials),
            )
          : _SavedInitials(initials: initials),
    );
  }
}

class _SavedInitials extends StatelessWidget {
  const _SavedInitials({required this.initials});

  final String initials;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Text(
        initials.isEmpty ? 'U' : initials,
        style: AppTextStyles.poppins(
          size: 16.sp,
          weight: FontWeight.w700,
          color: AppColors.primaryDark,
        ),
      ),
    );
  }
}

class _SavedInlineInfo extends StatelessWidget {
  const _SavedInlineInfo({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        Icon(icon, size: 14.sp, color: AppColors.primary),
        SizedBox(width: 8.w),
        Expanded(
          child: Text(
            text,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: AppColors.textSecondary,
              weight: FontWeight.w500,
            ),
          ),
        ),
      ],
    );
  }
}

class _SavedPill extends StatelessWidget {
  const _SavedPill({
    required this.text,
    required this.backgroundColor,
    required this.textColor,
  });

  final String text;
  final Color backgroundColor;
  final Color textColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 7.h),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        textAlign: TextAlign.center,
        style: AppTextStyles.poppins(
          size: 10.sp,
          weight: FontWeight.w700,
          color: textColor,
        ),
      ),
    );
  }
}

bool _isOpen(StudentSavedJob savedJob) =>
    savedJob.listingAvailable ?? (savedJob.jobStatus == 'OPEN');

String _statusLabel(StudentSavedJob savedJob) {
  return switch (savedJob.jobStatus) {
    'CLOSED' => 'Cerrada',
    'OPEN' || 'DRAFT' || 'PENDING_APPROVAL' || 'REJECTED' => 'No disponible',
    _ => 'Estado no disponible',
  };
}
