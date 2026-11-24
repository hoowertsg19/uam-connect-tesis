import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/providers/session_provider.dart';
import '../widgets/application_history_section.dart';
import '../widgets/internship_panel.dart';
import '../widgets/student_detail_content.dart';
import '../widgets/public_company_link.dart';
import '../widgets/v2_participant_applications.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_application_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';

// ── Public entry points ───────────────────────────────────────────────────────

class StudentApplicationDetailScreen extends ConsumerStatefulWidget {
  const StudentApplicationDetailScreen({
    super.key,
    required this.app,
    this.useWebV2,
  });
  final StudentApplication app;
  final bool? useWebV2;

  @override
  ConsumerState<StudentApplicationDetailScreen> createState() =>
      _StudentApplicationDetailScreenState();
}

class _StudentApplicationDetailScreenState
    extends ConsumerState<StudentApplicationDetailScreen> {
  late StudentApplication _app;
  bool _isReplacingCv = false;
  bool _isWithdrawing = false;

  bool get _useWebV2 => widget.useWebV2 ?? kIsWeb;
  String? get _owner => ref.read(sessionProvider).asData?.value;
  bool _sameSession(String? token) => mounted && (!kIsWeb || token == _owner);

  void _updateApplication(StudentApplication app) {
    setState(() => _app = app);
    if (kIsWeb) {
      ref.invalidate(
        applicationHistoryProvider('participants/applications/${app.id}'),
      );
    }
  }

  @override
  void initState() {
    super.initState();
    _app = widget.app;
  }

  Future<void> _openCv() async {
    final owner = _owner;
    final result = await openCvUrl(
      _app.cvUrl,
      filename: _app.cvFilename,
      downloadUrl:
          '${ApiConfig.baseUrl}participants/applications/${_app.id}/cv',
    );
    if (!mounted ||
        !_sameSession(owner) ||
        result.opened ||
        result.message == null) {
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(result.message!),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _replaceCv({bool useProfile = false}) async {
    if (_isReplacingCv || _isWithdrawing || _app.status != 'PENDING') return;

    final owner = _owner;
    setState(() => _isReplacingCv = true);
    try {
      final documentId = useProfile
          ? (await ref.read(studentProfileProvider.future)).currentCvDocumentId
          : null;
      if (!mounted || !_sameSession(owner)) return;
      if (useProfile && documentId == null) {
        throw Exception('Tu perfil todavía no tiene un CV guardado.');
      }
      final file = useProfile ? null : await pickCv();
      if ((!useProfile && file == null) || !mounted || !_sameSession(owner)) {
        return;
      }
      if (_useWebV2) {
        final confirmed = await showV2ReplaceCvConfirmDialog(
          context,
          fileName: file?.name ?? 'CV actual del perfil',
        );
        if (confirmed != true || !mounted || !_sameSession(owner)) return;
      }
      final updated = await ref
          .read(studentApplicationsProvider.notifier)
          .replaceApplicationCv(
            applicationId: _app.id,
            fileName: file?.name ?? 'curriculum.pdf',
            bytes: file?.bytes,
            cvDocumentId: documentId,
          );
      if (!mounted || !_sameSession(owner)) return;
      _updateApplication(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('CV de la postulación actualizado.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (error) {
      if (!mounted || !_sameSession(owner)) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(error.toString().replaceFirst('Exception: ', '')),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) setState(() => _isReplacingCv = false);
    }
  }

  Future<void> _withdrawApplication() async {
    if (_isWithdrawing || _isReplacingCv || _app.status != 'PENDING') return;

    final owner = _owner;
    final confirmed = _useWebV2
        ? await showV2WithdrawConfirmDialog(context)
        : await showDialog<bool>(
            context: context,
            builder: (ctx) => AlertDialog(
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(18.r),
              ),
              title: Row(
                children: [
                  Icon(
                    Icons.warning_amber_rounded,
                    color: AppColors.error,
                    size: 22.sp,
                  ),
                  SizedBox(width: 8.w),
                  Expanded(
                    child: Text(
                      '¿Retirar postulación?',
                      style: AppTextStyles.poppins(
                        size: 16.sp,
                        weight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
              content: Text(
                'Esta acción es permanente e irreversible (RN-07). Si retiras tu postulación, no podrás volver a postularte a esta oportunidad aunque se publique una nueva versión.',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  color: AppColors.textSecondary,
                  height: 1.45,
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(ctx).pop(false),
                  child: Text(
                    'Cancelar',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w600,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
                FilledButton(
                  onPressed: () => Navigator.of(ctx).pop(true),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.error,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10.r),
                    ),
                  ),
                  child: Text(
                    'Confirmar retiro',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
              ],
            ),
          );

    if (confirmed != true ||
        !mounted ||
        !_sameSession(owner) ||
        _isWithdrawing ||
        _isReplacingCv) {
      return;
    }

    setState(() => _isWithdrawing = true);
    try {
      final updated = await ref
          .read(studentApplicationsProvider.notifier)
          .withdrawApplication(_app.id);
      if (!mounted || !_sameSession(owner)) return;
      _updateApplication(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Postulación retirada de forma permanente.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (error) {
      if (!mounted || !_sameSession(owner)) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(error.toString().replaceFirst('Exception: ', '')),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) setState(() => _isWithdrawing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_useWebV2) {
      return V2ParticipantApplicationDetailView(
        app: _app,
        replacingCv: _isReplacingCv,
        withdrawing: _isWithdrawing,
        onOpenCv: _openCv,
        onReplaceCv: _replaceCv,
        onUseProfileCv: () => _replaceCv(useProfile: true),
        onWithdraw: _withdrawApplication,
        onOpenJob: _app.jobId.trim().isNotEmpty
            ? () => GoRouter.maybeOf(
                context,
              )?.push('/student-job-detail/${Uri.encodeComponent(_app.jobId)}')
            : null,
        onBackToHistory: () {
          final router = GoRouter.maybeOf(context);
          if (router != null && router.canPop()) {
            router.pop();
          } else {
            router?.go('/student-dashboard?tab=apps');
          }
        },
        onExplore: () => GoRouter.maybeOf(
          context,
        )?.go('/student-dashboard?tab=vacancies&view=explore'),
      );
    }

    final tracking = [
      _Tracker(status: _app.status),
      SizedBox(height: 14.h),
      _StageCard(status: _app.status),
    ];
    final actions = _MyApplicationSection(
      app: _app,
      replacingCv: _isReplacingCv,
      withdrawing: _isWithdrawing,
      onOpenCv: _openCv,
      onReplaceCv: _replaceCv,
      onWithdraw: _withdrawApplication,
    );
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: true,
        leading: IconButton(
          icon: Icon(
            Icons.arrow_back_ios_new_rounded,
            size: 20.r,
            color: AppColors.textPrimary,
          ),
          onPressed: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go(
                kIsWeb ? '/student-dashboard?tab=apps' : '/student-dashboard',
              );
            }
          },
        ),
        title: Text(
          'Detalle',
          style: AppTextStyles.poppins(
            size: 16.sp,
            weight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
      ),
      body: StudentDetailContent(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 48.h),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _HeaderSection(app: _app),
              SizedBox(height: 24.h),
              if (kIsWeb)
                AdaptiveColumns(
                  primary: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      ...tracking,
                      const SizedBox(height: 24),
                      if (_app.internshipEnabled)
                        InternshipPanel(applicationId: _app.id),
                      ApplicationHistorySection(applicationId: _app.id),
                    ],
                  ),
                  secondary: actions,
                )
              else ...[
                ...tracking,
                SizedBox(height: 24.h),
                actions,
              ],
              SizedBox(height: 20.h),
              _StatusContextCard(
                status: _app.status,
                onExplore: () => context.go('/student-dashboard'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class StudentApplicationDetailFallbackScreen extends StatelessWidget {
  const StudentApplicationDetailFallbackScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: true,
        title: Text(
          'Detalle',
          style: AppTextStyles.poppins(
            size: 16.sp,
            weight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
      ),
      body: Center(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 40.w),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 72.r,
                height: 72.r,
                decoration: const BoxDecoration(
                  color: AppColors.primarySurface,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.error_outline_rounded,
                  size: 34.r,
                  color: AppColors.primary,
                ),
              ),
              SizedBox(height: 16.h),
              Text(
                'No pudimos abrir esta postulación',
                textAlign: TextAlign.center,
                style: AppTextStyles.poppins(
                  size: 15.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                  height: 1.3,
                ),
              ),
              SizedBox(height: 20.h),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => context.go('/student-dashboard'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                    minimumSize: Size(0, 46.h),
                  ),
                  child: Text(
                    'Volver al inicio',
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w600,
                      color: Colors.white,
                    ),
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

// ── Header ────────────────────────────────────────────────────────────────────

class _HeaderSection extends StatelessWidget {
  const _HeaderSection({required this.app});
  final StudentApplication app;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        PublicCompanyLink(
          companyId: app.companyId,
          name: app.companyName,
          child: _DetailAvatar(
            name: app.companyName,
            logoUrl: app.companyLogoUrl,
          ),
        ),
        SizedBox(width: 14.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      app.companyName,
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        weight: FontWeight.w400,
                        color: AppColors.textSecondary,
                        height: 1.2,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  SizedBox(width: 8.w),
                  _DetailStatusPill(status: app.status, label: app.statusLabel),
                ],
              ),
              SizedBox(height: 4.h),
              Text(
                app.jobTitle,
                style: AppTextStyles.poppins(
                  size: 20.sp,
                  weight: FontWeight.w700,
                  color: AppColors.textPrimary,
                  height: 1.25,
                ),
              ),
              if (app.jobLocation.isNotEmpty) ...[
                SizedBox(height: 5.h),
                Row(
                  children: [
                    Icon(
                      Icons.location_on_outlined,
                      size: 13.r,
                      color: AppColors.textSecondary,
                    ),
                    SizedBox(width: 3.w),
                    Expanded(
                      child: Text(
                        app.jobLocation,
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          color: AppColors.textSecondary,
                          height: 1.2,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _DetailAvatar extends StatelessWidget {
  const _DetailAvatar({required this.name, required this.logoUrl});
  final String name;
  final String logoUrl;

  @override
  Widget build(BuildContext context) {
    final initial = name.isNotEmpty ? name[0].toUpperCase() : 'E';

    final fallback = Container(
      width: 52.r,
      height: 52.r,
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(14.r),
      ),
      alignment: Alignment.center,
      child: Text(
        initial,
        style: AppTextStyles.poppins(
          size: 22.sp,
          weight: FontWeight.w700,
          color: Colors.white,
          height: 1,
        ),
      ),
    );

    if (logoUrl.isEmpty) return fallback;

    return Container(
      width: 52.r,
      height: 52.r,
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(14.r),
        border: Border.all(color: AppColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Image.network(
        logoUrl,
        width: 52.r,
        height: 52.r,
        fit: BoxFit.contain,
        headers: flutterImageHeaders,
        loadingBuilder: (_, child, progress) =>
            progress == null ? child : fallback,
        errorBuilder: (_, _, _) => fallback,
      ),
    );
  }
}

class _DetailStatusPill extends StatelessWidget {
  const _DetailStatusPill({required this.status, required this.label});
  final String status;
  final String label;

  (Color, Color) get _colors => switch (status) {
    'PENDING' => (AppColors.primary, AppColors.primarySurface),
    'REVIEWING' => (AppColors.warning, AppColors.warningSoft),
    'ACCEPTED' => (AppColors.success, AppColors.successSoft),
    'REJECTED' => (AppColors.error, AppColors.errorSoft),
    'WITHDRAWN' => (AppColors.textSecondary, AppColors.surfaceVariant),
    _ => (AppColors.textSecondary, AppColors.surfaceVariant),
  };

  @override
  Widget build(BuildContext context) {
    final (fg, bg) = _colors;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20.r),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6.r,
            height: 6.r,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          SizedBox(width: 5.w),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 11.sp,
              weight: FontWeight.w600,
              color: fg,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Tracker (3 pasos: Recibida -> En revisión -> Resultado) ───────────────────

enum _StepState { done, active, future, accepted, rejected, withdrawn }

class _Tracker extends StatelessWidget {
  const _Tracker({required this.status});
  final String status;

  List<_StepState> get _steps => switch (status) {
    'PENDING' => [_StepState.active, _StepState.future, _StepState.future],
    'REVIEWING' => [_StepState.done, _StepState.active, _StepState.future],
    'ACCEPTED' => [_StepState.done, _StepState.done, _StepState.accepted],
    'REJECTED' => [_StepState.done, _StepState.done, _StepState.rejected],
    'WITHDRAWN' => [_StepState.done, _StepState.future, _StepState.withdrawn],
    _ => [_StepState.active, _StepState.future, _StepState.future],
  };

  List<String> get _labels => [
    'Recibida',
    'En revisión',
    status == 'WITHDRAWN' ? 'Retirada' : 'Resultado',
  ];

  Color _lineColor(_StepState s) =>
      s == _StepState.done ? AppColors.primary : AppColors.border;

  @override
  Widget build(BuildContext context) {
    final steps = _steps;
    final labels = _labels;
    return Container(
      padding: EdgeInsets.fromLTRB(16.w, 16.h, 16.w, 14.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14.r),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              _StepCircle(state: steps[0]),
              Expanded(
                child: Container(
                  height: 2.5,
                  decoration: BoxDecoration(
                    color: _lineColor(steps[0]),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              _StepCircle(state: steps[1]),
              Expanded(
                child: Container(
                  height: 2.5,
                  decoration: BoxDecoration(
                    color: _lineColor(steps[1]),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              _StepCircle(state: steps[2]),
            ],
          ),
          SizedBox(height: 8.h),
          Row(
            children: List.generate(3, (i) {
              final isHighlighted =
                  steps[i] == _StepState.active ||
                  steps[i] == _StepState.accepted ||
                  steps[i] == _StepState.rejected ||
                  steps[i] == _StepState.withdrawn;
              return Expanded(
                child: Text(
                  labels[i],
                  textAlign: i == 0
                      ? TextAlign.left
                      : i == 2
                      ? TextAlign.right
                      : TextAlign.center,
                  style: AppTextStyles.poppins(
                    size: 10.sp,
                    weight: isHighlighted ? FontWeight.w600 : FontWeight.w400,
                    color: isHighlighted
                        ? AppColors.textPrimary
                        : AppColors.textSecondary,
                    height: 1.2,
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }
}

class _PulsingActiveCircle extends StatefulWidget {
  const _PulsingActiveCircle();

  @override
  State<_PulsingActiveCircle> createState() => _PulsingActiveCircleState();
}

class _PulsingActiveCircleState extends State<_PulsingActiveCircle>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _scale;
  late final Animation<double> _opacity;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    )..repeat();
    _scale = Tween<double>(
      begin: 1.0,
      end: 1.85,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOut));
    _opacity = Tween<double>(
      begin: 0.42,
      end: 0.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOut));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final circle = Container(
      width: 30.r,
      height: 30.r,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.primarySurface,
        border: Border.all(color: AppColors.primary, width: 2.5),
      ),
      child: Center(
        child: Container(
          width: 11.r,
          height: 11.r,
          decoration: const BoxDecoration(
            color: AppColors.primary,
            shape: BoxShape.circle,
          ),
        ),
      ),
    );

    return AnimatedBuilder(
      animation: _controller,
      builder: (_, child) => Stack(
        alignment: Alignment.center,
        clipBehavior: Clip.none,
        children: [
          Transform.scale(
            scale: _scale.value,
            child: Container(
              width: 30.r,
              height: 30.r,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: AppColors.primary.withValues(alpha: _opacity.value),
              ),
            ),
          ),
          child!,
        ],
      ),
      child: circle,
    );
  }
}

class _StepCircle extends StatelessWidget {
  const _StepCircle({required this.state});
  final _StepState state;

  @override
  Widget build(BuildContext context) {
    return switch (state) {
      _StepState.done => Container(
        width: 30.r,
        height: 30.r,
        decoration: BoxDecoration(
          color: AppColors.primary,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: AppColors.primary.withValues(alpha: 0.28),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Icon(Icons.check_rounded, size: 16.r, color: Colors.white),
      ),
      _StepState.active => const _PulsingActiveCircle(),
      _StepState.future => Container(
        width: 30.r,
        height: 30.r,
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          shape: BoxShape.circle,
          border: Border.all(color: AppColors.border),
        ),
      ),
      _StepState.accepted => Container(
        width: 30.r,
        height: 30.r,
        decoration: BoxDecoration(
          color: AppColors.success,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: AppColors.success.withValues(alpha: 0.28),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Icon(Icons.check_rounded, size: 16.r, color: Colors.white),
      ),
      _StepState.rejected => Container(
        width: 30.r,
        height: 30.r,
        decoration: BoxDecoration(
          color: AppColors.closedAccent,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: AppColors.closedAccent.withValues(alpha: 0.28),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Icon(Icons.close_rounded, size: 16.r, color: Colors.white),
      ),
      _StepState.withdrawn => Container(
        width: 30.r,
        height: 30.r,
        decoration: BoxDecoration(
          color: AppColors.textSecondary,
          shape: BoxShape.circle,
        ),
        child: Icon(Icons.undo_rounded, size: 15.r, color: Colors.white),
      ),
    };
  }
}

// ── Stage card ────────────────────────────────────────────────────────────────

class _StageCard extends StatelessWidget {
  const _StageCard({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final (title, subtitle, bg, fg) = switch (status) {
      'PENDING' => (
        'Etapa actual · Recibida',
        'Tu postulación fue enviada. Mientras no entre en revisión puedes reemplazar tu CV o retirarla.',
        AppColors.primarySurface,
        AppColors.primary,
      ),
      'REVIEWING' => (
        'Etapa actual · En revisión',
        'La empresa está revisando tu perfil. Ya no es posible editar el CV ni retirar la postulación.',
        AppColors.primarySurface,
        AppColors.primary,
      ),
      'ACCEPTED' => (
        '¡Felicidades! · Seleccionada',
        'Fuiste seleccionado/a para esta oportunidad. Revisa tu correo para más detalles.',
        AppColors.successSoft,
        AppColors.success,
      ),
      'REJECTED' => (
        'Proceso cerrado · No seleccionada',
        'No fuiste seleccionado/a en este proceso, pero cada postulación fortalece tu experiencia.',
        AppColors.closedSoft,
        AppColors.closedAccent,
      ),
      'WITHDRAWN' => (
        'Postulación retirada',
        'Retiraste voluntariamente tu postulación de forma permanente (RN-07).',
        AppColors.surfaceVariant,
        AppColors.textSecondary,
      ),
      _ => (
        'Etapa actual',
        'Tu postulación está siendo procesada.',
        AppColors.primarySurface,
        AppColors.primary,
      ),
    };

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 14.h),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14.r),
        border: Border.all(color: fg.withValues(alpha: 0.2)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: AppTextStyles.poppins(
              size: 13.sp,
              weight: FontWeight.w600,
              color: fg,
              height: 1.3,
            ),
          ),
          SizedBox(height: 3.h),
          Text(
            subtitle,
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: fg.withValues(alpha: 0.85),
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Mi postulación ────────────────────────────────────────────────────────────

class _MyApplicationSection extends StatelessWidget {
  const _MyApplicationSection({
    required this.app,
    required this.replacingCv,
    required this.withdrawing,
    required this.onOpenCv,
    required this.onReplaceCv,
    required this.onWithdraw,
  });
  final StudentApplication app;
  final bool replacingCv;
  final bool withdrawing;
  final VoidCallback onOpenCv;
  final VoidCallback onReplaceCv;
  final VoidCallback onWithdraw;

  String _formatDate(DateTime dt) {
    const months = [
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
    return '${dt.day} ${months[dt.month - 1]} ${dt.year}';
  }

  String _relativeDate(DateTime date) {
    final diff = DateTime.now().difference(date);
    if (diff.inDays == 0) return 'Hoy';
    if (diff.inDays == 1) return 'Ayer';
    if (diff.inDays < 7) return 'Hace ${diff.inDays} días';
    if (diff.inDays < 30) return 'Hace ${(diff.inDays / 7).floor()} sem.';
    if (diff.inDays < 365) return 'Hace ${(diff.inDays / 30).floor()} mes';
    return 'Hace ${(diff.inDays / 365).floor()} año';
  }

  bool get _isPending => app.status == 'PENDING';

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Mi postulación',
          style: AppTextStyles.poppins(
            size: 14.sp,
            weight: FontWeight.w600,
            color: AppColors.textPrimary,
            height: 1.2,
          ),
        ),
        SizedBox(height: 10.h),
        Container(
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(14.r),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.04),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            children: [
              _InfoRow(
                icon: Icons.calendar_today_outlined,
                label: 'Postulado el ${_formatDate(app.createdAt)}',
                sub: _relativeDate(app.createdAt),
              ),
              Divider(
                height: 1,
                indent: 16.w,
                endIndent: 16.w,
                color: AppColors.border,
              ),
              _InfoRow(
                icon: Icons.description_outlined,
                label: 'CV enviado',
                sub: app.cvFilename,
                lockNote: !_isPending
                    ? 'El reemplazo de CV y retiro están bloqueados tras pasar a revisión (CA-06).'
                    : null,
                trailing: _CvActions(
                  canReplace: _isPending,
                  replacing: replacingCv,
                  onOpen: onOpenCv,
                  onReplace: onReplaceCv,
                ),
              ),
              if (_isPending) ...[
                Divider(
                  height: 1,
                  indent: 16.w,
                  endIndent: 16.w,
                  color: AppColors.border,
                ),
                Padding(
                  padding: EdgeInsets.fromLTRB(16.w, 12.h, 16.w, 14.h),
                  child: SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: (withdrawing || replacingCv)
                          ? null
                          : onWithdraw,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.error,
                        side: BorderSide(
                          color: AppColors.error.withValues(alpha: 0.4),
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12.r),
                        ),
                        padding: EdgeInsets.symmetric(vertical: 11.h),
                      ),
                      icon: withdrawing
                          ? SizedBox(
                              width: 16.r,
                              height: 16.r,
                              child: const CircularProgressIndicator(
                                strokeWidth: 2,
                              ),
                            )
                          : Icon(Icons.undo_rounded, size: 17.sp),
                      label: Text(
                        withdrawing
                            ? 'Retirando postulación...'
                            : 'Retirar postulación',
                        style: AppTextStyles.poppins(
                          size: 12.5.sp,
                          weight: FontWeight.w700,
                          color: AppColors.error,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.sub,
    this.lockNote,
    this.trailing,
  });
  final IconData icon;
  final String label;
  final String sub;
  final String? lockNote;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 14.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18.r, color: AppColors.primary),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w500,
                    color: AppColors.textPrimary,
                    height: 1.3,
                  ),
                ),
                if (sub.isNotEmpty) ...[
                  SizedBox(height: 2.h),
                  Text(
                    sub,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      color: AppColors.textSecondary,
                      height: 1.3,
                    ),
                  ),
                ],
                if (lockNote != null) ...[
                  SizedBox(height: 6.h),
                  Row(
                    children: [
                      Icon(
                        Icons.lock_outline_rounded,
                        size: 12.r,
                        color: AppColors.textDisabled,
                      ),
                      SizedBox(width: 4.w),
                      Expanded(
                        child: Text(
                          lockNote!,
                          style: AppTextStyles.poppins(
                            size: 10.sp,
                            color: AppColors.textDisabled,
                            height: 1.2,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (trailing != null) ...[SizedBox(width: 10.w), trailing!],
        ],
      ),
    );
  }
}

class _CvActions extends StatelessWidget {
  const _CvActions({
    required this.canReplace,
    required this.replacing,
    required this.onOpen,
    required this.onReplace,
  });

  final bool canReplace;
  final bool replacing;
  final VoidCallback onOpen;
  final VoidCallback onReplace;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 4.w,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        TextButton(
          onPressed: replacing ? null : onOpen,
          style: TextButton.styleFrom(
            visualDensity: VisualDensity.compact,
            padding: EdgeInsets.symmetric(horizontal: 8.w),
          ),
          child: Text(
            'Ver',
            style: AppTextStyles.poppins(
              size: 11.sp,
              weight: FontWeight.w700,
              color: AppColors.primary,
            ),
          ),
        ),
        if (canReplace)
          TextButton(
            onPressed: replacing ? null : onReplace,
            style: TextButton.styleFrom(
              visualDensity: VisualDensity.compact,
              padding: EdgeInsets.symmetric(horizontal: 8.w),
            ),
            child: replacing
                ? SizedBox(
                    width: 14.r,
                    height: 14.r,
                    child: const CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(
                    'Reemplazar CV',
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      weight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
          ),
      ],
    );
  }
}

// ── Status context card ───────────────────────────────────────────────────────

class _StatusContextCard extends StatelessWidget {
  const _StatusContextCard({required this.status, required this.onExplore});
  final String status;
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    return switch (status) {
      'PENDING' => _ContextCard(
        icon: Icons.send_rounded,
        color: AppColors.primary,
        bg: AppColors.primarySurface,
        title: 'Tu postulación fue recibida',
        subtitle:
            'Cuando la empresa pase tu perfil a revisión, recibirás una notificación.',
      ),
      'REVIEWING' => _ContextCard(
        icon: Icons.manage_search_rounded,
        color: AppColors.primary,
        bg: AppColors.primarySurface,
        title: 'La empresa está revisando tu perfil',
        subtitle: 'Te notificaremos en cuanto la empresa tome una decisión.',
      ),
      'ACCEPTED' => _ContextCard(
        icon: Icons.celebration_rounded,
        color: AppColors.success,
        bg: AppColors.successSoft,
        title: '¡Fuiste seleccionado/a!',
        subtitle:
            'Este es el resultado de tu esfuerzo. Revisa tu correo para los próximos pasos.',
      ),
      'REJECTED' => _ContextCard(
        icon: Icons.favorite_border_rounded,
        color: AppColors.closedAccent,
        bg: AppColors.closedSoft,
        title: 'Esta experiencia suma.',
        subtitle:
            'No fuiste seleccionado/a en este proceso, pero cada postulación fortalece tu perfil.',
        action: SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            onPressed: onExplore,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12.r),
              ),
              minimumSize: Size(0, 44.h),
            ),
            child: Text(
              'Explorar oportunidades',
              style: AppTextStyles.poppins(
                size: 14.sp,
                weight: FontWeight.w600,
                color: Colors.white,
              ),
            ),
          ),
        ),
      ),
      'WITHDRAWN' => _ContextCard(
        icon: Icons.undo_rounded,
        color: AppColors.textSecondary,
        bg: AppColors.surfaceVariant,
        title: 'Retiraste esta postulación',
        subtitle:
            'El retiro voluntario es definitivo y permanente para esta oportunidad (RN-07).',
        action: SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            onPressed: onExplore,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12.r),
              ),
              minimumSize: Size(0, 44.h),
            ),
            child: Text(
              'Explorar oportunidades',
              style: AppTextStyles.poppins(
                size: 14.sp,
                weight: FontWeight.w600,
                color: Colors.white,
              ),
            ),
          ),
        ),
      ),
      _ => _ContextCard(
        icon: Icons.info_outline_rounded,
        color: AppColors.primary,
        bg: AppColors.primarySurface,
        title: 'Tu postulación está siendo procesada',
        subtitle: 'Te notificaremos cuando haya novedades.',
      ),
    };
  }
}

class _ContextCard extends StatelessWidget {
  const _ContextCard({
    required this.icon,
    required this.color,
    required this.bg,
    required this.title,
    required this.subtitle,
    this.action,
  });
  final IconData icon;
  final Color color;
  final Color bg;
  final String title;
  final String subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.r),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(color: color.withValues(alpha: 0.2)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 36.r,
                height: 36.r,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 18.r, color: color),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(top: 2.h),
                  child: Text(
                    title,
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w600,
                      color: color,
                      height: 1.3,
                    ),
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 10.h),
          Text(
            subtitle,
            style: AppTextStyles.poppins(
              size: 13.sp,
              color: color.withValues(alpha: 0.85),
              height: 1.5,
            ),
          ),
          if (action != null) ...[SizedBox(height: 14.h), action!],
        ],
      ),
    );
  }
}
