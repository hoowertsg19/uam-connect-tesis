import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';

class StudentExperienceProjectsScreen extends ConsumerWidget {
  const StudentExperienceProjectsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(studentProfileProvider);
    final profile = profileAsync.value;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: StudentDetailContent(
        maxWidth: 1120,
        child: SafeArea(
          child: RefreshIndicator(
            color: AppColors.primary,
            onRefresh: () =>
                ref.read(studentProfileProvider.notifier).refresh(),
            child: CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(
                parent: BouncingScrollPhysics(),
              ),
              slivers: <Widget>[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 18.h),
                    child: _ExperienceProjectsHeader(profile: profile),
                  ),
                ),
                if (profile == null && profileAsync.isLoading)
                  const SliverToBoxAdapter(
                    child: ContentSkeleton(scrollable: false),
                  )
                else if (profile == null)
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 34.h),
                      child: _ExperienceStateMessage(
                        loading: profileAsync.isLoading,
                        icon: profileAsync.hasError
                            ? Icons.wifi_off_rounded
                            : Icons.work_history_rounded,
                        title: profileAsync.hasError
                            ? 'No pudimos cargar tu perfil'
                            : 'Cargando experiencias',
                        message: profileAsync.hasError
                            ? _cleanError(profileAsync.error!)
                            : 'Estamos preparando tu experiencia academica.',
                        onRetry: profileAsync.hasError
                            ? () => ref
                                  .read(studentProfileProvider.notifier)
                                  .refresh()
                            : null,
                      ),
                    ),
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 34.h),
                    sliver: SliverList.list(
                      children: _experienceContentFor(profile),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ExperienceProjectsHeader extends StatelessWidget {
  const _ExperienceProjectsHeader({required this.profile});

  final StudentProfileData? profile;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _RoundIconButton(
          tooltip: 'Volver',
          icon: Icons.arrow_back_rounded,
          onTap: () => context.popOrGo('/student-profile-edit'),
        ),
        SizedBox(width: 14.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                'Experiencia y proyectos académicos',
                style: AppTextStyles.poppins(
                  size: 27.sp,
                  weight: FontWeight.w800,
                  height: 1.08,
                ),
              ),
              SizedBox(height: 6.h),
              Text(
                _headerSubtitle(profile),
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.body.copyWith(
                  color: AppColors.textSecondary,
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

List<Widget> _experienceContentFor(StudentProfileData profile) {
  final List<StudentExperienceProject> projects = sortStudentExperienceProjects(
    profile.experienceProjects,
  );
  final String legacyExperience = profile.experience?.trim() ?? '';

  if (projects.isEmpty && legacyExperience.isEmpty) {
    return <Widget>[const _EmptyExperienceState()];
  }

  if (projects.isEmpty) {
    return <Widget>[_LegacyExperienceCard(experience: legacyExperience)];
  }

  return projects.indexed
      .map(
        (entry) => Padding(
          padding: EdgeInsets.only(
            bottom: entry.$1 == projects.length - 1 ? 0 : 12.h,
          ),
          child: _AnimatedEntry(
            index: entry.$1,
            child: _ExperienceProjectCard(project: entry.$2),
          ),
        ),
      )
      .toList();
}

class _ExperienceProjectCard extends StatelessWidget {
  const _ExperienceProjectCard({required this.project});

  final StudentExperienceProject project;

  @override
  Widget build(BuildContext context) {
    final String title = project.title.trim().isEmpty
        ? 'Proyecto sin titulo'
        : project.title.trim();
    final String organization = project.organization.trim().isEmpty
        ? 'Organizacion por confirmar'
        : project.organization.trim();
    final String description = project.description.trim();
    final String location = project.location?.trim() ?? '';
    final String projectUrl = project.projectUrl?.trim() ?? '';

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 16.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(26.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 44.w,
                height: 44.w,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(16.r),
                ),
                child: Icon(
                  _iconForProjectType(project.type),
                  color: AppColors.primaryDark,
                  size: 22.sp,
                ),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Wrap(
                      spacing: 7.w,
                      runSpacing: 7.h,
                      children: <Widget>[
                        _MiniPill(
                          label: studentExperienceProjectTypeLabel(
                            project.type,
                          ),
                          strong: true,
                        ),
                        if (project.isCurrent) const _MiniPill(label: 'Actual'),
                      ],
                    ),
                    SizedBox(height: 9.h),
                    Text(
                      title,
                      style: AppTextStyles.poppins(
                        size: 17.sp,
                        weight: FontWeight.w800,
                        color: AppColors.textPrimary,
                        height: 1.18,
                      ),
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      organization,
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        weight: FontWeight.w700,
                        color: AppColors.primaryDark,
                        height: 1.25,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),
          Wrap(
            spacing: 10.w,
            runSpacing: 8.h,
            children: <Widget>[
              _MetaText(
                icon: Icons.schedule_rounded,
                label: _formatProjectPeriod(project),
              ),
              if (location.isNotEmpty)
                _MetaText(icon: Icons.location_on_outlined, label: location),
            ],
          ),
          if (description.isNotEmpty) ...<Widget>[
            SizedBox(height: 14.h),
            Text(
              description,
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
                height: 1.45,
              ),
            ),
          ],
          if (project.skills.isNotEmpty) ...<Widget>[
            SizedBox(height: 14.h),
            Wrap(
              spacing: 7.w,
              runSpacing: 7.h,
              children: project.skills
                  .map((skill) => _SkillChip(label: skill))
                  .toList(),
            ),
          ],
          if (projectUrl.isNotEmpty) ...<Widget>[
            SizedBox(height: 14.h),
            _ProjectUrlLine(url: projectUrl),
          ],
        ],
      ),
    );
  }
}

class _LegacyExperienceCard extends StatelessWidget {
  const _LegacyExperienceCard({required this.experience});

  final String experience;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 18.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(26.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 44.w,
            height: 44.w,
            decoration: BoxDecoration(
              color: AppColors.primarySurface,
              borderRadius: BorderRadius.circular(16.r),
            ),
            child: Icon(
              Icons.notes_rounded,
              color: AppColors.primaryDark,
              size: 22.sp,
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const _MiniPill(label: 'Resumen anterior', strong: true),
                SizedBox(height: 10.h),
                Text(
                  experience,
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    color: AppColors.textPrimary,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyExperienceState extends StatelessWidget {
  const _EmptyExperienceState();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 20.w, vertical: 22.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(26.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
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
            child: Icon(
              Icons.work_history_rounded,
              color: AppColors.primaryDark,
              size: 23.sp,
            ),
          ),
          SizedBox(height: 16.h),
          Text(
            'Sin experiencias registradas',
            style: AppTextStyles.poppins(
              size: 18.sp,
              weight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Cuando agregues proyectos, practicas o experiencias relevantes apareceran aqui.',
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

class _ExperienceStateMessage extends StatelessWidget {
  const _ExperienceStateMessage({
    required this.loading,
    required this.icon,
    required this.title,
    required this.message,
    this.onRetry,
  });

  final bool loading;
  final IconData icon;
  final String title;
  final String message;
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 22.w, vertical: 24.h),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(26.r),
          border: Border.all(color: AppColors.border),
          boxShadow: AppDecorations.cardShadow,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 50.w,
              height: 50.w,
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: BorderRadius.circular(16.r),
              ),
              child: loading
                  ? Padding(
                      padding: EdgeInsets.all(13.w),
                      child: CircularProgressIndicator(
                        strokeWidth: 2.4,
                        color: AppColors.primary,
                      ),
                    )
                  : Icon(icon, color: AppColors.primaryDark, size: 24.sp),
            ),
            SizedBox(height: 16.h),
            Text(
              title,
              style: AppTextStyles.poppins(
                size: 18.sp,
                weight: FontWeight.w800,
              ),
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
            if (onRetry != null) ...<Widget>[
              SizedBox(height: 16.h),
              TextButton.icon(
                onPressed: onRetry,
                icon: Icon(Icons.refresh_rounded, size: 18.sp),
                label: Text(
                  'Reintentar',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _AnimatedEntry extends StatelessWidget {
  const _AnimatedEntry({required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final int delay = (index * 45).clamp(0, 220).toInt();

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: 240 + delay),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, (1 - value) * 14.h),
            child: child,
          ),
        );
      },
      child: child,
    );
  }
}

class _MiniPill extends StatelessWidget {
  const _MiniPill({required this.label, this.strong = false});

  final String label;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: strong ? AppColors.primarySurface : AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: AppTextStyles.poppins(
          size: 11.sp,
          weight: FontWeight.w800,
          color: strong ? AppColors.primaryDark : AppColors.textSecondary,
        ),
      ),
    );
  }
}

class _MetaText extends StatelessWidget {
  const _MetaText({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: 280.w),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 7.h),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(999.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Icon(icon, size: 14.sp, color: AppColors.textSecondary),
            SizedBox(width: 5.w),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 11.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SkillChip extends StatelessWidget {
  const _SkillChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: 170.w),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 6.h),
        decoration: BoxDecoration(
          color: AppColors.primarySurface,
          borderRadius: BorderRadius.circular(999.r),
        ),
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
    );
  }
}

class _ProjectUrlLine extends StatelessWidget {
  const _ProjectUrlLine({required this.url});

  final String url;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 10.h),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: <Widget>[
          Icon(Icons.link_rounded, size: 17.sp, color: AppColors.primaryDark),
          SizedBox(width: 8.w),
          Expanded(
            child: Text(
              url,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w600,
                color: AppColors.primaryDark,
                height: 1.3,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RoundIconButton extends StatelessWidget {
  const _RoundIconButton({
    required this.tooltip,
    required this.icon,
    required this.onTap,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(999.r),
          child: Container(
            width: 42.w,
            height: 42.w,
            decoration: BoxDecoration(
              color: AppColors.surface,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.border),
            ),
            child: Icon(icon, size: 20.sp),
          ),
        ),
      ),
    );
  }
}

String _headerSubtitle(StudentProfileData? profile) {
  if (profile == null) {
    return 'Consulta tus practicas, proyectos e investigaciones en un solo lugar.';
  }

  final int count = profile.experienceProjects.length;
  final String legacyExperience = profile.experience?.trim() ?? '';
  if (count == 1) return '1 registro estructurado visible en tu perfil.';
  if (count > 1) return '$count registros estructurados visibles en tu perfil.';
  if (legacyExperience.isNotEmpty) {
    return 'Mostrando el resumen guardado en tu perfil.';
  }
  return 'Tus practicas, proyectos e investigaciones apareceran aqui.';
}

IconData _iconForProjectType(String type) {
  return switch (type) {
    'ACADEMIC_PROJECT' => Icons.school_rounded,
    'INTERNSHIP' => Icons.business_center_rounded,
    'VOLUNTEERING' => Icons.volunteer_activism_rounded,
    'PRACTICE' => Icons.handyman_rounded,
    'RESEARCH' => Icons.biotech_rounded,
    'WORK' => Icons.work_rounded,
    _ => Icons.auto_awesome_rounded,
  };
}

String _formatProjectPeriod(StudentExperienceProject project) {
  final String start = _formatProjectMonth(project.startDate);
  final String end = project.isCurrent
      ? 'Actualidad'
      : _formatOptionalProjectMonth(project.endDate);

  if (end.isEmpty) return start;
  return '$start - $end';
}

String _formatOptionalProjectMonth(DateTime? date) {
  if (date == null) return '';
  return _formatProjectMonth(date);
}

String _formatProjectMonth(DateTime date) {
  if (date.millisecondsSinceEpoch == 0) return 'Fecha por confirmar';
  const List<String> months = <String>[
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return '${months[date.month - 1]} ${date.year}';
}

String _cleanError(Object error) {
  final message = error.toString().replaceFirst('Exception: ', '').trim();
  return message.isEmpty ? 'No se pudo cargar tu perfil.' : message;
}
