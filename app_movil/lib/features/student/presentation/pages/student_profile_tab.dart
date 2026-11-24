import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/utils/masked_email.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/utils/major_display.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_profile_photo.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/academic_enrollments_provider.dart';
import '../widgets/academic_grade_consents.dart';
import '../widgets/personal_information_editor.dart';
import '../widgets/weekly_schedule.dart';

class StudentProfileTab extends ConsumerWidget {
  const StudentProfileTab({super.key, this.onOpenSaved});
  final VoidCallback? onOpenSaved;
  @override
  Widget build(BuildContext context, WidgetRef ref) => SectionBackdrop(
    figure: SectionFigure.subtle,
    child: _profileContent(
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 0),
            child: Row(
              children: [
                Expanded(
                  child: Text('Mi Perfil', style: AppTextStyles.pageTitle),
                ),
                IconButton(
                  tooltip: 'Configuración',
                  onPressed: () => context.push('/student-settings'),
                  icon: const Icon(Icons.settings_outlined),
                ),
              ],
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 4.h),
            child: Material(
              color: AppColors.primarySurface.withValues(alpha: .65),
              borderRadius: BorderRadius.circular(18),
              child: ListTile(
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 5,
                ),
                leading: const Icon(
                  Icons.bookmarks_outlined,
                  color: AppColors.primary,
                ),
                title: Text('Guardadas', style: AppTextStyles.title),
                subtitle: const Text('Tus oportunidades, reunidas en Vacantes'),
                trailing: const Icon(
                  Icons.arrow_forward_rounded,
                  color: AppColors.primary,
                  size: 19,
                ),
                onTap:
                    onOpenSaved ??
                    () => context.go(
                      '/student-dashboard?tab=vacancies&view=saved',
                    ),
              ),
            ),
          ),
          Expanded(
            child: _ProfileOverview(
              profileAsync: ref.watch(studentProfileProvider),
              onRefresh: () async {
                await ref.read(studentProfileProvider.notifier).refresh();
                if (context.mounted) {
                  ref.invalidate(academicEnrollmentsProvider);
                }
              },
            ),
          ),
        ],
      ),
    ),
  );

  Widget _profileContent(Widget child) =>
      kIsWeb ? AdaptiveContent(withGutter: false, child: child) : child;
}

class _ProfileOverview extends StatelessWidget {
  const _ProfileOverview({required this.profileAsync, required this.onRefresh});

  final AsyncValue<StudentProfileData> profileAsync;
  final RefreshCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final profile = profileAsync.value;

    if (kIsWeb && profile != null) {
      void edit() => context.push('/student-profile-edit');
      return RefreshIndicator(
        onRefresh: onRefresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(AppAdaptiveTokens.xl),
          children: [
            AdaptiveColumns(
              primary: SectionEntry(
                identity: 'participant-professional-profile',
                adaptive: true,
                child: _ProfileSummaryCard(profile: profile, onEdit: edit),
              ),
              secondary: SectionEntry(
                identity: 'participant-profile-sections',
                adaptive: true,
                order: 1,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (profile.academicEnrollmentsEnabled) ...[
                      const _AcademicEnrollmentsCard(),
                      const SizedBox(height: AppAdaptiveTokens.lg),
                    ],
                    if (profile.personalInformationEnabled) ...[
                      const _ProfileSectionCard(
                        title: 'Información personal',
                        icon: Icons.lock_outline,
                        child: PersonalInformationEditor(),
                      ),
                      const SizedBox(height: AppAdaptiveTokens.lg),
                    ],
                    const WeeklySchedule(),
                    const SizedBox(height: AppAdaptiveTokens.lg),
                    _SkillsCard(profile: profile),
                    const SizedBox(height: AppAdaptiveTokens.lg),
                    _LanguagesCard(profile: profile, onEdit: edit),
                    const SizedBox(height: AppAdaptiveTokens.lg),
                    _CvCard(profile: profile, onEdit: edit),
                    const SizedBox(height: AppAdaptiveTokens.lg),
                    _ExperienceCard(profile: profile),
                    OutlinedButton.icon(
                      onPressed: () => context.push('/student-preferences'),
                      icon: const Icon(Icons.tune_rounded),
                      label: const Text('Preferencias laborales'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: onRefresh,
      color: AppColors.primary,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(
          parent: BouncingScrollPhysics(),
        ),
        slivers: <Widget>[
          SliverPadding(
            padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 34.h),
            sliver: profile == null && profileAsync.isLoading
                ? const SliverToBoxAdapter(
                    child: ContentSkeleton(
                      layout: SkeletonLayout.profile,
                      scrollable: false,
                      padding: EdgeInsets.zero,
                    ),
                  )
                : profile == null
                ? SliverFillRemaining(
                    hasScrollBody: false,
                    child: _ProfileStateMessage(
                      loading: profileAsync.isLoading,
                      icon: profileAsync.hasError
                          ? Icons.wifi_off_rounded
                          : Icons.person_search_rounded,
                      title: profileAsync.hasError
                          ? 'No pudimos cargar tu perfil'
                          : 'Cargando perfil',
                      message: profileAsync.hasError
                          ? _cleanError(profileAsync.error!)
                          : 'Estamos preparando tu informacion academica.',
                      actionLabel: profileAsync.hasError ? 'Reintentar' : null,
                      onAction: profileAsync.hasError ? onRefresh : null,
                    ),
                  )
                : SliverList.list(
                    children: <Widget>[
                      _ProfileSummaryCard(
                        profile: profile,
                        onEdit: () => context.push('/student-profile-edit'),
                      ),
                      SizedBox(height: 18.h),
                      if (profile.academicEnrollmentsEnabled) ...[
                        const _AcademicEnrollmentsCard(),
                        SizedBox(height: 18.h),
                      ],
                      if (profile.personalInformationEnabled) ...[
                        const _ProfileSectionCard(
                          title: 'Información personal',
                          icon: Icons.lock_outline,
                          child: PersonalInformationEditor(),
                        ),
                        SizedBox(height: 18.h),
                      ],
                      const WeeklySchedule(),
                      SizedBox(height: 18.h),
                      _SkillsCard(profile: profile),
                      SizedBox(height: 18.h),
                      _LanguagesCard(
                        profile: profile,
                        onEdit: () => context.push('/student-profile-edit'),
                      ),
                      SizedBox(height: 18.h),
                      _CvCard(
                        profile: profile,
                        onEdit: () => context.push('/student-profile-edit'),
                      ),
                      SizedBox(height: 18.h),
                      _ExperienceCard(profile: profile),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _AcademicEnrollmentsCard extends ConsumerWidget {
  const _AcademicEnrollmentsCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = ref.watch(academicSelectionProvider);
    final academic = ref.watch(academicEnrollmentsProvider);
    ref.listen(academicEnrollmentsProvider, (_, next) {
      final id = ref.read(academicSelectionProvider);
      final data = next.asData?.value;
      if (id != null &&
          data != null &&
          !data.enrollments.any((row) => row.id == id)) {
        ref.read(academicSelectionProvider.notifier).select(null);
      }
    });

    return _ProfileSectionCard(
      title: 'Formación académica',
      icon: Icons.school_outlined,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          academic.when(
            skipLoadingOnRefresh: false,
            loading: () => Semantics(
              liveRegion: true,
              child: const Text('Cargando formación académica…'),
            ),
            error: (_, _) => Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(
                  liveRegion: true,
                  child: const Text(
                    'No se pudo cargar tu formación académica.',
                  ),
                ),
                TextButton(
                  onPressed: () => ref.invalidate(academicEnrollmentsProvider),
                  child: const Text('Reintentar'),
                ),
              ],
            ),
            data: (profile) => switch (profile.status) {
              AcademicProfileStatus.pending => const Text(
                'Tu formación está pendiente de conciliación con el padrón institucional.',
              ),
              AcademicProfileStatus.empty => const Text(
                'Aún no tienes carreras verificadas en el padrón vigente.',
              ),
              AcademicProfileStatus.disabled => const Text(
                'La consulta académica está desactivada.',
              ),
              AcademicProfileStatus.verified => RadioGroup<String>(
                groupValue: selected,
                onChanged: (id) =>
                    ref.read(academicSelectionProvider.notifier).select(id),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Carrera para esta sesión',
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                    for (final row in profile.enrollments)
                      Material(
                        type: MaterialType.transparency,
                        child: RadioListTile<String>(
                          value: row.id,
                          contentPadding: EdgeInsets.zero,
                          controlAffinity: ListTileControlAffinity.leading,
                          title: Text(row.programName),
                          subtitle: Text(
                            '${row.programCode} · ${academicStatusLabels[row.academicStatus]}\n'
                            'Padrón verificado · ${MaterialLocalizations.of(context).formatMediumDate(row.rosterActivatedAt.toLocal())}'
                            '${profile.gradesEnabled ? '\nPromedio verificado ${row.verifiedGrade ?? 'no disponible'}' : ''}',
                          ),
                        ),
                      ),
                    if (profile.gradesEnabled &&
                        selected != null &&
                        profile.enrollments.any((row) => row.id == selected))
                      AcademicGradeConsents(
                        key: ValueKey(selected),
                        enrollmentId: selected,
                      ),
                  ],
                ),
              ),
            },
          ),
          if (academic.asData?.value.gradesEnabled == true)
            const ExpansionTile(
              title: Text('Autorizaciones vigentes'),
              tilePadding: EdgeInsets.zero,
              children: [AcademicGradeConsents(enrollmentId: 'all')],
            ),
        ],
      ),
    );
  }
}

class _ProfileSummaryCard extends StatelessWidget {
  const _ProfileSummaryCard({required this.profile, required this.onEdit});

  final StudentProfileData profile;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final String name = _fullName(profile);
    final String major = profile.major.trim().isEmpty
        ? 'Carrera por confirmar'
        : compactMajorName(profile.major);
    final List<_ProfileMetaItem> metadata = _metadataFor(profile);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 22.w, vertical: 26.h),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[
            AppColors.surface,
            AppColors.primarySurface.withValues(alpha: 0.62),
          ],
        ),
        borderRadius: BorderRadius.circular(30.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: <Widget>[
          _ProfileAvatar(profile: profile),
          SizedBox(height: 18.h),
          Text(
            name,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 27.sp,
              weight: FontWeight.w800,
              height: 1.08,
              color: AppColors.textPrimary,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            major,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: AppTextStyles.poppins(
              size: 15.sp,
              weight: FontWeight.w700,
              color: AppColors.primaryDark,
              height: 1.25,
            ),
          ),
          SizedBox(height: 14.h),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 10.w,
            runSpacing: 8.h,
            children: metadata
                .map((item) => _ProfileMetaPill(item: item))
                .toList(),
          ),
          SizedBox(height: 22.h),
          _ProfileActionButton(
            label: 'Editar Perfil',
            icon: Icons.edit_rounded,
            primary: true,
            onTap: onEdit,
          ),
        ],
      ),
    );
  }
}

class _ProfileAvatar extends StatelessWidget {
  const _ProfileAvatar({required this.profile});

  final StudentProfileData profile;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(7.r),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: AppColors.primary.withValues(alpha: 0.10),
            blurRadius: 24,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: StudentProfilePhoto(
        radius: 42.r,
        backgroundColor: AppColors.primarySurface,
        foregroundColor: AppColors.primaryDark,
        imageUrl: profile.profilePictureUrl,
        initials: _initials(profile),
      ),
    );
  }
}

class _ProfileMetaItem {
  const _ProfileMetaItem({required this.icon, required this.label});

  final IconData icon;
  final String label;
}

class _ProfileMetaPill extends StatelessWidget {
  const _ProfileMetaPill({required this.item});

  final _ProfileMetaItem item;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: 248.w),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(item.icon, size: 14.sp, color: AppColors.textSecondary),
          SizedBox(width: 5.w),
          Flexible(
            child: Text(
              item.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w600,
                color: AppColors.textSecondary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileActionButton extends StatelessWidget {
  const _ProfileActionButton({
    required this.label,
    required this.icon,
    required this.primary,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool primary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      if (primary) {
        return FilledButton.icon(
          onPressed: onTap,
          icon: Icon(icon),
          label: Text(label),
        );
      }
      return OutlinedButton.icon(
        onPressed: onTap,
        icon: Icon(icon),
        label: Text(label),
      );
    }
    final Color background = primary ? AppColors.primary : AppColors.surface;
    final Color foreground = primary ? Colors.white : AppColors.primaryDark;

    return Material(
      color: background,
      borderRadius: BorderRadius.circular(16.r),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16.r),
        child: Container(
          padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 13.h),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16.r),
            border: primary ? null : Border.all(color: AppColors.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              Icon(icon, color: foreground, size: 17.sp),
              SizedBox(width: 7.w),
              Flexible(
                child: Text(
                  label,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w800,
                    color: foreground,
                    height: 1.1,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SkillsCard extends StatelessWidget {
  const _SkillsCard({required this.profile});

  final StudentProfileData profile;

  @override
  Widget build(BuildContext context) {
    return _ProfileSectionCard(
      title: 'Habilidades',
      icon: Icons.auto_awesome_rounded,
      child: profile.skills.isEmpty
          ? const _EmptyInlineState(message: 'Aun no has agregado habilidades.')
          : Wrap(
              spacing: 8.w,
              runSpacing: 8.h,
              children: profile.skills
                  .map((skill) => _SkillChip(label: skill))
                  .toList(),
            ),
    );
  }
}

class _LanguagesCard extends StatelessWidget {
  const _LanguagesCard({required this.profile, required this.onEdit});

  final StudentProfileData profile;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    return _ProfileSectionCard(
      title: 'Idiomas',
      icon: Icons.translate_rounded,
      actionIcon: Icons.edit_rounded,
      actionTooltip: 'Editar idiomas',
      onAction: onEdit,
      child: profile.languages.isEmpty
          ? const _EmptyInlineState(message: 'Aun no has agregado idiomas.')
          : Column(
              children: profile.languages
                  .map(
                    (language) => _LanguageLine(
                      label: language.label,
                      levelLabel: language.levelLabel,
                    ),
                  )
                  .toList(),
            ),
    );
  }
}

class _CvCard extends StatelessWidget {
  const _CvCard({required this.profile, required this.onEdit});

  final StudentProfileData profile;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final bool hasCv = profile.hasCv;

    return _ProfileSectionCard(
      title: 'Mi CV',
      icon: Icons.description_rounded,
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(20.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: <Widget>[
            Container(
              width: 42.w,
              height: 42.w,
              decoration: BoxDecoration(
                color: hasCv
                    ? AppColors.primarySurface
                    : AppColors.surfaceVariant,
                borderRadius: BorderRadius.circular(14.r),
              ),
              child: Icon(
                hasCv ? Icons.description_outlined : Icons.upload_file_rounded,
                color: hasCv ? AppColors.primaryDark : AppColors.textSecondary,
                size: 21.sp,
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    hasCv ? profile.cvFilename : 'CV pendiente',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w800,
                    ),
                  ),
                  SizedBox(height: 3.h),
                  Text(
                    hasCv
                        ? profile.cvDocument?.description ??
                              'Listo para postular sin repetir pasos.'
                        : 'Sube tu CV desde Editar Perfil.',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      color: AppColors.textSecondary,
                      height: 1.25,
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(width: 10.w),
            TextButton(
              onPressed: hasCv
                  ? () async {
                      final result = await openCvUrl(
                        profile.cvUrl,
                        filename: profile.cvFilename,
                        downloadUrl:
                            '${ApiConfig.baseUrl}profile/student/cv/download',
                      );
                      if (context.mounted &&
                          !result.opened &&
                          result.message != null) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(result.message!),
                            behavior: SnackBarBehavior.floating,
                          ),
                        );
                      }
                    }
                  : onEdit,
              child: Text(
                hasCv ? 'Ver' : 'Subir',
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w800,
                  color: AppColors.primaryDark,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ExperienceCard extends StatelessWidget {
  const _ExperienceCard({required this.profile});

  final StudentProfileData profile;

  @override
  Widget build(BuildContext context) {
    final List<StudentExperienceProject> projects =
        sortStudentExperienceProjects(profile.experienceProjects);
    final List<StudentExperienceProject> previewProjects = projects
        .take(3)
        .toList();
    final String legacyExperience = profile.experience?.trim() ?? '';
    final bool hasMore = projects.length > previewProjects.length;
    final Widget experienceChild;

    if (projects.isEmpty && legacyExperience.isEmpty) {
      experienceChild = const _EmptyInlineState(
        message: 'Aun no has agregado experiencias o proyectos.',
      );
    } else if (projects.isEmpty) {
      experienceChild = _LegacyExperiencePreview(experience: legacyExperience);
    } else {
      experienceChild = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          ...previewProjects.indexed.map(
            (entry) => Padding(
              padding: EdgeInsets.only(
                bottom: entry.$1 == previewProjects.length - 1 ? 0 : 10.h,
              ),
              child: _ExperienceProjectPreviewCard(
                project: entry.$2,
                index: entry.$1,
              ),
            ),
          ),
          if (hasMore) ...<Widget>[
            SizedBox(height: 14.h),
            Align(
              alignment: Alignment.centerLeft,
              child: _InlineTextAction(
                label: 'Ver más',
                icon: Icons.arrow_forward_rounded,
                onTap: () =>
                    context.push('/student-profile-experience-projects'),
              ),
            ),
          ],
        ],
      );
    }

    return _ProfileSectionCard(
      title: 'Experiencia y proyectos académicos',
      icon: Icons.work_history_rounded,
      child: experienceChild,
    );
  }
}

class _ExperienceProjectPreviewCard extends StatelessWidget {
  const _ExperienceProjectPreviewCard({
    required this.project,
    required this.index,
  });

  final StudentExperienceProject project;
  final int index;

  @override
  Widget build(BuildContext context) {
    final String period = _formatProjectPeriod(project);
    final String location = project.location?.trim() ?? '';

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: 220 + (index * 55)),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, (1 - value) * 10.h),
            child: child,
          ),
        );
      },
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(20.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Container(
                  width: 38.w,
                  height: 38.w,
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(14.r),
                  ),
                  child: Icon(
                    _iconForProjectType(project.type),
                    color: AppColors.primaryDark,
                    size: 19.sp,
                  ),
                ),
                SizedBox(width: 12.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Wrap(
                        spacing: 6.w,
                        runSpacing: 6.h,
                        children: <Widget>[
                          _MiniPill(
                            label: studentExperienceProjectTypeLabel(
                              project.type,
                            ),
                            strong: true,
                          ),
                          if (project.isCurrent)
                            const _MiniPill(label: 'Actual'),
                        ],
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        project.title,
                        style: AppTextStyles.poppins(
                          size: 14.sp,
                          weight: FontWeight.w800,
                          color: AppColors.textPrimary,
                          height: 1.18,
                        ),
                      ),
                      SizedBox(height: 3.h),
                      Text(
                        project.organization,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          weight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            SizedBox(height: 10.h),
            Wrap(
              spacing: 10.w,
              runSpacing: 6.h,
              children: <Widget>[
                _MetaText(icon: Icons.schedule_rounded, label: period),
                if (location.isNotEmpty)
                  _MetaText(icon: Icons.location_on_outlined, label: location),
              ],
            ),
            if (project.description.trim().isNotEmpty) ...<Widget>[
              SizedBox(height: 10.h),
              Text(
                project.description.trim(),
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  color: AppColors.textSecondary,
                  height: 1.38,
                ),
              ),
            ],
            if (project.skills.isNotEmpty) ...<Widget>[
              SizedBox(height: 10.h),
              Wrap(
                spacing: 6.w,
                runSpacing: 6.h,
                children: project.skills
                    .take(4)
                    .map((skill) => _SkillMiniChip(label: skill))
                    .toList(),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _LegacyExperiencePreview extends StatelessWidget {
  const _LegacyExperiencePreview({required this.experience});

  final String experience;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 40.w,
            height: 40.w,
            decoration: BoxDecoration(
              color: AppColors.primarySurface,
              borderRadius: BorderRadius.circular(14.r),
            ),
            child: Icon(
              Icons.notes_rounded,
              color: AppColors.primaryDark,
              size: 20.sp,
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const _MiniPill(label: 'Resumen anterior', strong: true),
                SizedBox(height: 8.h),
                Text(
                  experience,
                  maxLines: 5,
                  overflow: TextOverflow.ellipsis,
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

class _MiniPill extends StatelessWidget {
  const _MiniPill({required this.label, this.strong = false});

  final String label;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 9.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: strong ? AppColors.primarySurface : AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: AppTextStyles.poppins(
          size: 10.5.sp,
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
      constraints: BoxConstraints(maxWidth: 210.w),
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
    );
  }
}

class _SkillMiniChip extends StatelessWidget {
  const _SkillMiniChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: 140.w),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 9.w, vertical: 5.h),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(999.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppTextStyles.poppins(
            size: 10.5.sp,
            weight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
      ),
    );
  }
}

class _InlineTextAction extends StatelessWidget {
  const _InlineTextAction({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primarySurface,
      borderRadius: BorderRadius.circular(999.r),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999.r),
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 13.w, vertical: 9.h),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                label,
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w800,
                  color: AppColors.primaryDark,
                ),
              ),
              SizedBox(width: 6.w),
              Icon(icon, size: 16.sp, color: AppColors.primaryDark),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProfileSectionCard extends StatelessWidget {
  const _ProfileSectionCard({
    required this.title,
    required this.icon,
    required this.child,
    this.actionIcon,
    this.actionTooltip,
    this.onAction,
  });

  final String title;
  final IconData icon;
  final Widget child;
  final IconData? actionIcon;
  final String? actionTooltip;
  final VoidCallback? onAction;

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
                child: Icon(icon, color: AppColors.primaryDark, size: 18.sp),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 18.sp,
                    weight: FontWeight.w800,
                    color: AppColors.textPrimary,
                    height: 1.12,
                  ),
                ),
              ),
              if (actionIcon != null && onAction != null)
                IconButton(
                  tooltip: actionTooltip,
                  visualDensity: VisualDensity.compact,
                  onPressed: onAction,
                  icon: Icon(
                    actionIcon,
                    color: AppColors.primaryDark,
                    size: 18.sp,
                  ),
                ),
            ],
          ),
          SizedBox(height: 16.h),
          child,
        ],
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
      constraints: BoxConstraints(maxWidth: 160.w),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
        decoration: BoxDecoration(
          color: AppColors.primarySurface,
          borderRadius: BorderRadius.circular(12.r),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppTextStyles.poppins(
            size: 12.sp,
            weight: FontWeight.w700,
            color: AppColors.primaryDark,
          ),
        ),
      ),
    );
  }
}

class _LanguageLine extends StatelessWidget {
  const _LanguageLine({required this.label, required this.levelLabel});

  final String label;
  final String levelLabel;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.symmetric(vertical: 7.h),
      child: Row(
        children: <Widget>[
          Expanded(
            flex: 5,
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 13.sp,
                weight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            flex: 4,
            child: Text(
              levelLabel,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.right,
              style: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.textSecondary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyInlineState extends StatelessWidget {
  const _EmptyInlineState({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(18.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Text(
        message,
        style: AppTextStyles.poppins(
          size: 13.sp,
          color: AppColors.textSecondary,
          height: 1.35,
        ),
      ),
    );
  }
}

class _ProfileStateMessage extends StatelessWidget {
  const _ProfileStateMessage({
    required this.loading,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final bool loading;
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final Future<void> Function()? onAction;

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
            if (actionLabel != null && onAction != null) ...<Widget>[
              SizedBox(height: 16.h),
              TextButton.icon(
                onPressed: onAction,
                icon: Icon(Icons.refresh_rounded, size: 18.sp),
                label: Text(
                  actionLabel!,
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

String _fullName(StudentProfileData profile) {
  final String name = '${profile.firstName} ${profile.lastName}'.trim();
  return name.isEmpty ? 'Estudiante UAM' : name;
}

String _initials(StudentProfileData profile) {
  final List<String> parts = <String>[
    profile.firstName.trim(),
    profile.lastName.trim(),
  ].where((part) => part.isNotEmpty).toList();

  if (parts.isEmpty) return 'UAM';
  return parts
      .take(2)
      .map((part) => part.characters.first)
      .join()
      .toUpperCase();
}

List<_ProfileMetaItem> _metadataFor(StudentProfileData profile) {
  final List<_ProfileMetaItem> items = <_ProfileMetaItem>[];

  if (profile.graduationYear > 0) {
    items.add(
      _ProfileMetaItem(
        icon: Icons.school_outlined,
        label: 'Clase de ${profile.graduationYear}',
      ),
    );
  }

  final String city = profile.preferredCity?.trim() ?? '';
  if (city.isNotEmpty) {
    items.add(_ProfileMetaItem(icon: Icons.location_on_outlined, label: city));
  }

  final String availability = profile.availability?.trim() ?? '';
  if (availability.isNotEmpty) {
    items.add(
      _ProfileMetaItem(
        icon: Icons.event_available_rounded,
        label: availability,
      ),
    );
  }

  if (items.isEmpty && profile.email.trim().isNotEmpty) {
    items.add(
      _ProfileMetaItem(
        icon: Icons.mail_outline_rounded,
        label: maskedEmail(profile.email),
      ),
    );
  }

  if (items.isEmpty) {
    items.add(
      const _ProfileMetaItem(
        icon: Icons.badge_outlined,
        label: 'Perfil academico UAM',
      ),
    );
  }

  return items;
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
