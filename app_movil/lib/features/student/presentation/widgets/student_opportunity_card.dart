import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/theme.dart';
import '../../../../core/utils/network_image_url.dart';
import '../../data/student_recommendation_model.dart';
import 'public_company_link.dart';

class StudentOpportunityCard extends StatelessWidget {
  const StudentOpportunityCard({
    super.key,
    this.showCompanyLogo = true,
    required this.job,
    required this.onPrimaryTap,
    required this.onToggleSaved,
  });

  final StudentRecommendedJob job;
  final VoidCallback? onPrimaryTap;
  final bool showCompanyLogo;
  final VoidCallback? onToggleSaved;

  @override
  Widget build(BuildContext context) {
    final String companyLine = job.companyName.isEmpty
        ? 'Empresa verificada'
        : job.companyName;
    final String companySector = job.companySector.isEmpty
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
              if (showCompanyLogo) ...<Widget>[
                Container(
                  width: 52.w,
                  height: 52.w,
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(12.r),
                  ),
                  child: PublicCompanyLink(
                    companyId: job.companyId,
                    name: job.companyName,
                    child: job.companyLogoUrl.isNotEmpty
                        ? Image.network(
                            job.companyLogoUrl,
                            fit: BoxFit.cover,
                            headers: flutterImageHeaders,
                            errorBuilder: (_, _, _) =>
                                _CompanyInitials(initials: job.companyInitials),
                          )
                        : _CompanyInitials(initials: job.companyInitials),
                  ),
                ),
                SizedBox(width: 12.w),
              ],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Row(
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            companyLine,
                            style: AppTextStyles.poppins(
                              size: 11.sp,
                              weight: FontWeight.w600,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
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
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  GestureDetector(
                    onTap: onToggleSaved,
                    child: Container(
                      width: 36.w,
                      height: 36.w,
                      decoration: BoxDecoration(
                        color: AppColors.background,
                        borderRadius: BorderRadius.circular(12.r),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Icon(
                        job.saved
                            ? Icons.bookmark_rounded
                            : Icons.bookmark_border_rounded,
                        color: job.saved
                            ? AppColors.warning
                            : AppColors.textSecondary,
                        size: 20.sp,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
          SizedBox(height: 14.h),
          _JobInlineInfo(
            icon: Icons.location_on_rounded,
            text: '${job.location}  •  ${job.modality}',
          ),
          SizedBox(height: 8.h),
          _CapacitySignal(job: job),
          SizedBox(height: 12.h),
          GestureDetector(
            onTap: () => _showMatchDetails(context, job),
            child: Container(
              padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 10.h),
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: BorderRadius.circular(16.r),
              ),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: <Widget>[
                  Icon(
                    Icons.school_rounded,
                    size: 15.sp,
                    color: AppColors.primaryDark,
                  ),
                  SizedBox(width: 8.w),
                  Text(
                    job.opportunityTypeLabel,
                    style: AppTextStyles.poppins(
                      size: 11.5.sp,
                      weight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  Text(
                    'Ver compatibilidad',
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      weight: FontWeight.w600,
                      color: AppColors.primary,
                    ),
                  ),
                  SizedBox(width: 4.w),
                  Icon(
                    Icons.info_outline_rounded,
                    size: 14.sp,
                    color: AppColors.primary,
                  ),
                ],
              ),
            ),
          ),
          SizedBox(height: 14.h),
          Row(
            children: <Widget>[
              Expanded(
                child: Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 12.w,
                    vertical: 6.h,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.primary.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(999.r),
                    border: Border.all(
                      color: AppColors.primary.withValues(alpha: 0.20),
                    ),
                  ),
                  child: Text(
                    companySector.toUpperCase(),
                    style: AppTextStyles.poppins(
                      size: 10.sp,
                      weight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                  ),
                ),
              ),
              SizedBox(width: 12.w),
              GestureDetector(
                onTap: onPrimaryTap,
                child: Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 16.w,
                    vertical: 11.h,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    borderRadius: BorderRadius.circular(999.r),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        'Ver más',
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          weight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                      SizedBox(width: 4.w),
                      Icon(
                        Icons.keyboard_arrow_down_rounded,
                        size: 14.sp,
                        color: Colors.white,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _showMatchDetails(BuildContext context, StudentRecommendedJob job) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (BuildContext context) => _MatchDetailSheet(job: job),
    );
  }
}

class _CapacitySignal extends StatelessWidget {
  const _CapacitySignal({required this.job});
  final StudentRecommendedJob job;
  @override
  Widget build(BuildContext context) {
    final urgent = job.isAlmostFull;
    final color = urgent ? AppColors.warning : AppColors.primary;
    final label = !job.isAcceptingApplications
        ? 'No recibe nuevas postulaciones'
        : urgent
        ? 'Alta demanda'
        : '${job.availableSlots} cupo${job.availableSlots == 1 ? '' : 's'} disponible${job.availableSlots == 1 ? '' : 's'}';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .08),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withValues(alpha: .16)),
      ),
      child: Wrap(
        spacing: 12,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                urgent
                    ? Icons.local_fire_department_rounded
                    : Icons.event_seat_rounded,
                size: 15,
                color: color,
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  style: AppTextStyles.caption.copyWith(
                    color: color,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          if (job.isAcceptingApplications)
            Text(
              '${job.remainingApplicationSlots} postulaciones restantes',
              style: AppTextStyles.caption,
            ),
        ],
      ),
    );
  }
}

class _JobInlineInfo extends StatelessWidget {
  const _JobInlineInfo({required this.icon, required this.text});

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

class _MatchDetailSheet extends StatelessWidget {
  const _MatchDetailSheet({required this.job});

  final StudentRecommendedJob job;

  @override
  Widget build(BuildContext context) {
    final List<String> reasons = job.matchReasons.isNotEmpty
        ? job.matchReasons
        : <String>[
            'No se identificaron puntos en común con la información disponible.',
          ];
    final List<String> matchedSkills = job.matchedSkills.isNotEmpty
        ? job.matchedSkills
        : reasons
              .where((reason) => reason.toLowerCase().contains('habil'))
              .toList();

    return DraggableScrollableSheet(
      initialChildSize: 0.72,
      minChildSize: 0.48,
      maxChildSize: 0.90,
      expand: false,
      builder: (BuildContext context, ScrollController scrollController) {
        return Container(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(30.r)),
          ),
          child: ListView(
            controller: scrollController,
            padding: EdgeInsets.fromLTRB(
              20.w,
              12.h,
              20.w,
              MediaQuery.paddingOf(context).bottom + 56.h,
            ),
            children: <Widget>[
              Center(
                child: Container(
                  width: 46.w,
                  height: 5.h,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(999.r),
                  ),
                ),
              ),
              SizedBox(height: 18.h),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Container(
                    width: 56.w,
                    height: 56.w,
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(16.r),
                    ),
                    child: Icon(
                      Icons.fact_check_rounded,
                      color: AppColors.primary,
                      size: 26.sp,
                    ),
                  ),
                  SizedBox(width: 14.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          'Compatibilidad con tu perfil',
                          style: AppTextStyles.poppins(
                            size: 18.sp,
                            weight: FontWeight.w800,
                            height: 1.15,
                          ),
                        ),
                        SizedBox(height: 6.h),
                        Text(
                          job.title,
                          style: AppTextStyles.poppins(
                            size: 13.sp,
                            color: AppColors.textSecondary,
                            height: 1.25,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              SizedBox(height: 22.h),
              _MatchSignalGrid(job: job),
              SizedBox(height: 18.h),
              _MatchSection(
                title: 'Te suma',
                icon: Icons.check_circle_rounded,
                color: AppColors.success,
                children: <Widget>[
                  for (final String reason in reasons)
                    _MatchReasonTile(label: reason),
                ],
              ),
              SizedBox(height: 14.h),
              _MatchSection(
                title: 'Skills que conectan',
                icon: Icons.bolt_rounded,
                color: AppColors.primaryDark,
                children: matchedSkills.isEmpty
                    ? <Widget>[
                        _EmptyMatchNote(
                          text:
                              'No detectamos una skill exacta, pero la vacante sigue cercana por carrera o contexto.',
                        ),
                      ]
                    : <Widget>[
                        Wrap(
                          spacing: 8.w,
                          runSpacing: 8.h,
                          children: <Widget>[
                            for (final String skill in matchedSkills)
                              _MatchPill(
                                label: skill,
                                color: AppColors.primaryDark,
                              ),
                          ],
                        ),
                      ],
              ),
              SizedBox(height: 14.h),
              _MatchSection(
                title: 'Para subir el match',
                icon: Icons.trending_up_rounded,
                color: AppColors.warning,
                children: job.missingSkills.isEmpty
                    ? <Widget>[
                        const _EmptyMatchNote(
                          text:
                              'No hay brechas claras detectadas para esta vacante.',
                        ),
                      ]
                    : <Widget>[
                        Wrap(
                          spacing: 8.w,
                          runSpacing: 8.h,
                          children: <Widget>[
                            for (final String skill in job.missingSkills)
                              _MatchPill(
                                label: skill,
                                color: AppColors.warning,
                              ),
                          ],
                        ),
                      ],
              ),
            ],
          ),
        );
      },
    );
  }
}

class _MatchSignalGrid extends StatelessWidget {
  const _MatchSignalGrid({required this.job});

  final StudentRecommendedJob job;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        Expanded(
          child: _MatchSignalCard(
            label: 'Sector',
            value: job.sector.isEmpty ? 'Por confirmar' : job.sector,
            icon: Icons.apartment_rounded,
          ),
        ),
        SizedBox(width: 10.w),
        Expanded(
          child: _MatchSignalCard(
            label: 'Modalidad',
            value: job.modality,
            icon: Icons.work_outline_rounded,
          ),
        ),
      ],
    );
  }
}

class _MatchSignalCard extends StatelessWidget {
  const _MatchSignalCard({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String value;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(18.r),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon, color: AppColors.primaryDark, size: 18.sp),
          SizedBox(height: 10.h),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 10.sp,
              weight: FontWeight.w700,
              color: AppColors.textSecondary,
            ),
          ),
          SizedBox(height: 2.h),
          Text(
            value,
            style: AppTextStyles.poppins(
              size: 12.sp,
              weight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _MatchSection extends StatelessWidget {
  const _MatchSection({
    required this.title,
    required this.icon,
    required this.color,
    required this.children,
  });

  final String title;
  final IconData icon;
  final Color color;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: AppColors.border.withValues(alpha: 0.7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 28.w,
                height: 28.w,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 16.sp, color: color),
              ),
              SizedBox(width: 9.w),
              Text(
                title,
                style: AppTextStyles.poppins(
                  size: 14.sp,
                  weight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
          SizedBox(height: 12.h),
          ...children,
        ],
      ),
    );
  }
}

class _MatchReasonTile extends StatelessWidget {
  const _MatchReasonTile({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: 8.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 6.w,
            height: 6.w,
            margin: EdgeInsets.only(top: 7.h),
            decoration: const BoxDecoration(
              color: AppColors.primaryDark,
              shape: BoxShape.circle,
            ),
          ),
          SizedBox(width: 9.w),
          Expanded(
            child: Text(
              label,
              style: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.textSecondary,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MatchPill extends StatelessWidget {
  const _MatchPill({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final double maxWidth = MediaQuery.sizeOf(context).width - 72.w;

    return Container(
      constraints: BoxConstraints(maxWidth: maxWidth),
      padding: EdgeInsets.symmetric(horizontal: 11.w, vertical: 7.h),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.11),
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 11.sp,
          weight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}

class _EmptyMatchNote extends StatelessWidget {
  const _EmptyMatchNote({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: AppTextStyles.poppins(
        size: 12.sp,
        color: AppColors.textSecondary,
        height: 1.35,
      ),
    );
  }
}

class _CompanyInitials extends StatelessWidget {
  const _CompanyInitials({required this.initials});

  final String initials;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Text(
        initials,
        style: AppTextStyles.poppins(
          size: 16.sp,
          weight: FontWeight.w700,
          color: AppColors.primaryDark,
        ),
      ),
    );
  }
}
