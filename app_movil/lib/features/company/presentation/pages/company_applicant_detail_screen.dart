library;

import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import '../widgets/authorized_grades.dart';

import 'package:flutter/material.dart';
import '../../../student/presentation/widgets/weekly_schedule.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/utils/participant_photo.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../student/presentation/widgets/application_history_section.dart';
import '../widgets/company_applicant_workspace.dart';
import '../../../student/presentation/widgets/internship_panel.dart';

// ── Args ──────────────────────────────────────────────────────────────────────
class CompanyApplicantDetailArgs {
  const CompanyApplicantDetailArgs({
    required this.job,
    required this.applicant,
  });
  final CompanyJob job;
  final CompanyApplicant applicant;
}

// ── Top-level helpers ─────────────────────────────────────────────────────────
(Color, Color) _pillStyle(String status) => switch (status) {
  'PENDING' => (const Color(0xFFFFF7ED), const Color(0xFFD97706)),
  'REVIEWING' => (const Color(0xFFEFF6FF), const Color(0xFF2563EB)),
  'ACCEPTED' => (const Color(0xFFF0FDF4), const Color(0xFF16A34A)),
  'REJECTED' => (const Color(0xFFFEF2F2), const Color(0xFFDC2626)),
  'WITHDRAWN' => (const Color(0xFFF3F4F6), const Color(0xFF6B7280)),
  _ => (const Color(0xFFF3F4F6), const Color(0xFF6B7280)),
};

const _statusLabels = {
  'PENDING': 'Recibida',
  'REVIEWING': 'En revisión',
  'ACCEPTED': 'Seleccionada',
  'REJECTED': 'No seleccionada',
  'WITHDRAWN': 'Retirada',
};

const _transitionActionLabels = {
  'REVIEWING': 'Pasar a En revisión',
  'ACCEPTED': 'Seleccionar',
  'REJECTED': 'No seleccionar',
};

const _statusDescriptions = {
  'REVIEWING':
      'La postulación pasará a revisión formal y el participante ya no podrá reemplazar su CV ni retirarla.',
  'ACCEPTED': 'Seleccionar candidato para esta oportunidad.',
  'REJECTED': 'No seleccionar candidato y cerrar su proceso.',
};

const _allowedTransitions = {
  'PENDING': ['REVIEWING'],
  'REVIEWING': ['ACCEPTED', 'REJECTED'],
  'ACCEPTED': <String>[],
  'REJECTED': <String>[],
  'WITHDRAWN': <String>[],
};

String _relDate(DateTime? dt) {
  if (dt == null) return 'Sin fecha';
  final diff = DateTime.now().difference(dt.toLocal());
  if (diff.inDays == 0) return 'Hoy';
  if (diff.inDays == 1) return 'Ayer';
  if (diff.inDays < 7) return 'Hace ${diff.inDays} días';
  if (diff.inDays < 30) return 'Hace ${(diff.inDays / 7).floor()} semanas';
  return 'Hace ${(diff.inDays / 30).floor()} mes';
}

String _fmtModality(String m) {
  final u = m.toUpperCase();
  if (u.contains('REMOTE') || u.contains('REMOTO')) return 'Remoto';
  if (u.contains('HYBRID') ||
      u.contains('HIBRIDO') ||
      u.contains('H') && u.contains('BRIDO')) {
    return 'Híbrido';
  }
  if (u.contains('ON_SITE') ||
      u.contains('PRESENCIAL') ||
      u.contains('ON SITE')) {
    return 'Presencial';
  }
  return m;
}

// ── Fallback ──────────────────────────────────────────────────────────────────
class CompanyApplicantDetailFallbackScreen extends StatelessWidget {
  const CompanyApplicantDetailFallbackScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return NativePageScale(
      builder: (context, _) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: AppBar(
          backgroundColor: AppColors.surface,
          elevation: 0,
          leading: IconButton(
            icon: Icon(
              Icons.arrow_back_ios_new_rounded,
              size: 18.sp,
              color: AppColors.primary,
            ),
            onPressed: () => context.canPop()
                ? context.pop()
                : context.go('/company-dashboard'),
          ),
          title: Text(
            'Evaluar perfil',
            style: AppTextStyles.poppins(
              size: 18.sp,
              weight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ),
        body: Center(
          child: Padding(
            padding: EdgeInsets.all(32.r),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.error_outline_rounded,
                  size: 48.sp,
                  color: AppColors.textSecondary,
                ),
                SizedBox(height: 16.h),
                Text(
                  'No pudimos abrir el perfil',
                  style: AppTextStyles.poppins(
                    size: 17.sp,
                    weight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                  textAlign: TextAlign.center,
                ),
                SizedBox(height: 24.h),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => context.canPop()
                        ? context.pop()
                        : context.go('/company-dashboard'),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12.r),
                      ),
                      padding: EdgeInsets.symmetric(vertical: 14.h),
                    ),
                    child: Text(
                      'Volver a postulantes',
                      style: AppTextStyles.poppins(
                        size: 14.sp,
                        weight: FontWeight.w700,
                        color: AppColors.surface,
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
  }
}

// ── Status Change Bottom Sheet ────────────────────────────────────────────────
class _StatusChangeSheet extends ConsumerStatefulWidget {
  const _StatusChangeSheet({
    required this.job,
    required this.applicant,
    required this.onSuccess,
  });

  final CompanyJob job;
  final CompanyApplicant applicant;
  final void Function(String newStatus) onSuccess;

  @override
  ConsumerState<_StatusChangeSheet> createState() => _StatusChangeSheetState();
}

class _StatusChangeSheetState extends ConsumerState<_StatusChangeSheet> {
  String? _selected;
  bool _loading = false;
  String? _error;
  final _cancelFocus = FocusNode(debugLabel: 'Cancelar cambio de estado');
  final _confirmFocus = FocusNode(debugLabel: 'Confirmar cambio de estado');
  final _destinationFocus = FocusNode(debugLabel: 'Estado de destino');

  @override
  void dispose() {
    _cancelFocus.dispose();
    _confirmFocus.dispose();
    _destinationFocus.dispose();
    super.dispose();
  }

  List<String> get _allowed =>
      _allowedTransitions[widget.applicant.status] ?? [];

  bool get _requiresInternshipCheck =>
      widget.applicant.internshipEnabled && _allowed.contains('ACCEPTED');

  @override
  void initState() {
    super.initState();
    final allowed = _allowed;
    if (allowed.length == 1) {
      _selected = allowed.first;
    }
  }

  Future<void> _confirm() async {
    if (_selected == null || _loading) return;
    final internship = internshipCaseProvider((true, widget.applicant.id));
    if (_requiresInternshipCheck &&
        _selected == 'ACCEPTED' &&
        ref.read(internship).asData?.value['eligible'] != true) {
      return;
    }
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref
          .read(companyApplicantsProvider(widget.job.id).notifier)
          .updateStatus(widget.applicant.id, _selected!);
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        if (widget.applicant.internshipEnabled) ref.invalidate(internship);
        ref.invalidate(
          applicationHistoryProvider(
            'company/applications/${widget.applicant.id}',
          ),
        );
        Navigator.of(context).pop();
        widget.onSuccess(_selected!);
      }
    } catch (e) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        if (_requiresInternshipCheck) ref.invalidate(internship);
        setState(() {
          _loading = false;
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  Color _optionAccent(String status) => switch (status) {
    'REVIEWING' => const Color(0xFF2563EB),
    'ACCEPTED' => const Color(0xFF16A34A),
    'REJECTED' => const Color(0xFFDC2626),
    _ => AppColors.primary,
  };

  @override
  Widget build(BuildContext context) {
    final query = internshipCaseProvider((true, widget.applicant.id));
    final eligibility = _requiresInternshipCheck ? ref.watch(query) : null;
    final checked =
        !_requiresInternshipCheck ||
        eligibility?.asData?.value['eligible'] == true;
    final allowed = checked
        ? _allowed
        : _allowed.where((status) => status != 'ACCEPTED').toList();
    final selected = allowed.contains(_selected) ? _selected : null;
    final eligibilityMessage = eligibility?.asData?.value['message'] as String?;
    if (kIsWeb) {
      return PopScope(
        canPop: !_loading,
        child: AlertDialog(
          scrollable: true,
          title: const Text('Cambiar estado'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.applicant.fullName),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                focusNode: _destinationFocus,
                initialValue: selected,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Estado de destino',
                ),
                items: [
                  for (final status in allowed)
                    DropdownMenuItem(
                      value: status,
                      child: Text(_transitionActionLabels[status] ?? status),
                    ),
                ],
                onChanged: _loading
                    ? null
                    : (value) => setState(() => _selected = value),
              ),
              const SizedBox(height: 16),
              Text(
                _statusDescriptions[_selected] ?? 'Elige un estado permitido.',
              ),
              if (eligibilityMessage != null) Text(eligibilityMessage),
              if (eligibility?.isLoading == true)
                const Text('Comprobando elegibilidad…'),
              if (eligibility?.hasError == true)
                TextButton(
                  onPressed: () => ref.invalidate(query),
                  child: const Text('Reintentar elegibilidad'),
                ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 16),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      _error!,
                      style: const TextStyle(color: Color(0xFFA32121)),
                    ),
                  ),
                ),
            ],
          ),
          actions: [
            AppActionButton(
              label: 'Cancelar',
              secondary: true,
              focusNode: _cancelFocus,
              synchronizeFocus: true,
              autofocus: true,
              onPressed: _loading ? null : () => Navigator.pop(context),
            ),
            AppActionButton(
              label: 'Confirmar cambio',
              loadingLabel: 'Actualizando…',
              loading: _loading,
              focusNode: _confirmFocus,
              synchronizeFocus: true,
              onPressed: _loading || selected == null ? null : _confirm,
            ),
          ],
        ),
      );
    }
    final (currentBg, currentText) = _pillStyle(widget.applicant.status);

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24.r)),
      ),
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Drag handle
          Center(
            child: Container(
              margin: EdgeInsets.only(top: 12.h, bottom: 16.h),
              width: 40.w,
              height: 4.h,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(999.r),
              ),
            ),
          ),

          // Header
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 20.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                RichText(
                  text: TextSpan(
                    children: [
                      TextSpan(
                        text: 'Cambiar estado',
                        style: AppTextStyles.poppins(
                          size: 18.sp,
                          weight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      TextSpan(
                        text: '.',
                        style: AppTextStyles.poppins(
                          size: 18.sp,
                          weight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    ],
                  ),
                ),
                SizedBox(height: 3.h),
                Text(
                  '${widget.applicant.firstName} · ${widget.job.displayTitle}',
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
                SizedBox(height: 12.h),
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 12.w,
                    vertical: 8.h,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF1F3F4),
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'ESTADO ACTUAL',
                        style: AppTextStyles.poppins(
                          size: 10.sp,
                          weight: FontWeight.w700,
                          color: const Color(0xFF6F7C85),
                          letterSpacing: 0.5,
                          height: 1,
                        ),
                      ),
                      SizedBox(width: 10.w),
                      Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 9.w,
                          vertical: 3.h,
                        ),
                        decoration: BoxDecoration(
                          color: currentBg,
                          borderRadius: BorderRadius.circular(999.r),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 6.w,
                              height: 6.w,
                              decoration: BoxDecoration(
                                color: currentText,
                                shape: BoxShape.circle,
                              ),
                            ),
                            SizedBox(width: 5.w),
                            Text(
                              _statusLabels[widget.applicant.status] ??
                                  widget.applicant.statusLabel,
                              style: AppTextStyles.poppins(
                                size: 11.sp,
                                weight: FontWeight.w700,
                                color: currentText,
                                height: 1,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          SizedBox(height: 16.h),
          Divider(height: 1, color: AppColors.border),
          SizedBox(height: 8.h),

          // Options
          if (allowed.isEmpty)
            Padding(
              padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 4.h),
              child: Container(
                padding: EdgeInsets.all(14.r),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.info_outline_rounded,
                      color: AppColors.primary,
                      size: 18.sp,
                    ),
                    SizedBox(width: 10.w),
                    Expanded(
                      child: Text(
                        widget.applicant.status == 'WITHDRAWN'
                            ? 'El participante retiró esta postulación de forma permanente.'
                            : 'Este proceso ya fue cerrado y no puede modificarse.',
                        style: AppTextStyles.poppins(
                          size: 12.5.sp,
                          color: AppColors.primary,
                          height: 1.4,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            )
          else ...[
            if (widget.applicant.status == 'PENDING')
              Padding(
                padding: EdgeInsets.fromLTRB(16.w, 0, 16.w, 8.h),
                child: Container(
                  padding: EdgeInsets.all(11.r),
                  decoration: BoxDecoration(
                    color: const Color(0xFFEFF6FF),
                    borderRadius: BorderRadius.circular(12.r),
                    border: Border.all(color: const Color(0xFFBFDBFE)),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.rule_rounded,
                        size: 16.sp,
                        color: const Color(0xFF2563EB),
                      ),
                      SizedBox(width: 8.w),
                      Expanded(
                        child: Text(
                          'Paso obligatorio (CA-06): antes de decidir si seleccionar o no al candidato, primero debes pasar la postulación a En revisión.',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            color: const Color(0xFF1E40AF),
                            height: 1.35,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ...allowed.map((status) {
              final isSelected = _selected == status;
              final accent = _optionAccent(status);
              final isSuggested =
                  widget.applicant.status == 'PENDING' && status == 'REVIEWING';

              return GestureDetector(
                onTap: _loading
                    ? null
                    : () => setState(() => _selected = status),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  margin: EdgeInsets.symmetric(horizontal: 16.w, vertical: 4.h),
                  padding: EdgeInsets.symmetric(
                    horizontal: 14.w,
                    vertical: 12.h,
                  ),
                  decoration: BoxDecoration(
                    color: isSelected
                        ? const Color(0xFFF2FAFB)
                        : AppColors.surface,
                    borderRadius: BorderRadius.circular(14.r),
                    border: Border.all(
                      color: isSelected ? AppColors.primary : AppColors.border,
                      width: isSelected ? 1.5 : 1,
                    ),
                  ),
                  child: Row(
                    children: [
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        width: 11.w,
                        height: 11.w,
                        decoration: BoxDecoration(
                          color: accent,
                          shape: BoxShape.circle,
                          boxShadow: isSelected
                              ? [
                                  BoxShadow(
                                    color: AppColors.primaryLight,
                                    blurRadius: 0,
                                    spreadRadius: 4,
                                  ),
                                ]
                              : [],
                        ),
                      ),
                      SizedBox(width: 12.w),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Text(
                                  _transitionActionLabels[status] ??
                                      _statusLabels[status] ??
                                      status,
                                  style: AppTextStyles.poppins(
                                    size: 13.5.sp,
                                    weight: FontWeight.w700,
                                    color: isSelected
                                        ? AppColors.primary
                                        : AppColors.textPrimary,
                                    letterSpacing: -0.2,
                                  ),
                                ),
                                if (isSuggested) ...[
                                  SizedBox(width: 8.w),
                                  Container(
                                    padding: EdgeInsets.symmetric(
                                      horizontal: 7.w,
                                      vertical: 2.h,
                                    ),
                                    decoration: BoxDecoration(
                                      color: AppColors.primary,
                                      borderRadius: BorderRadius.circular(
                                        999.r,
                                      ),
                                    ),
                                    child: Text(
                                      'Paso 1',
                                      style: AppTextStyles.poppins(
                                        size: 8.sp,
                                        weight: FontWeight.w700,
                                        color: Colors.white,
                                        height: 1,
                                      ),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            SizedBox(height: 2.h),
                            Text(
                              _statusDescriptions[status] ?? '',
                              style: AppTextStyles.poppins(
                                size: 11.5.sp,
                                weight: FontWeight.w500,
                                color: const Color(0xFF6F7C85),
                                height: 1.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                      SizedBox(width: 12.w),
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        width: 22.w,
                        height: 22.w,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: isSelected
                              ? AppColors.primary
                              : AppColors.surface,
                          border: isSelected
                              ? null
                              : Border.all(
                                  color: const Color(0xFFDCDFE0),
                                  width: 1.5,
                                ),
                        ),
                        child: isSelected
                            ? Center(
                                child: Container(
                                  width: 8.w,
                                  height: 8.w,
                                  decoration: const BoxDecoration(
                                    color: Colors.white,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              )
                            : null,
                      ),
                    ],
                  ),
                ),
              );
            }),

            // Error
            if (_error != null) ...[
              SizedBox(height: 8.h),
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 20.w),
                child: Container(
                  padding: EdgeInsets.all(12.r),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(10.r),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.error_outline_rounded,
                        size: 16.sp,
                        color: const Color(0xFFDC2626),
                      ),
                      SizedBox(width: 8.w),
                      Expanded(
                        child: Text(
                          _error!,
                          style: AppTextStyles.poppins(
                            size: 12.sp,
                            color: const Color(0xFFDC2626),
                            height: 1.3,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],

            SizedBox(height: 16.h),
            Padding(
              padding: EdgeInsets.symmetric(horizontal: 16.w),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: (selected == null || _loading) ? null : _confirm,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    disabledBackgroundColor: AppColors.border,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14.r),
                    ),
                    padding: EdgeInsets.symmetric(vertical: 14.h),
                  ),
                  child: _loading
                      ? SizedBox(
                          width: 20.w,
                          height: 20.h,
                          child: CircularProgressIndicator(
                            color: AppColors.surface,
                            strokeWidth: 2,
                          ),
                        )
                      : Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'Confirmar cambio',
                              style: AppTextStyles.poppins(
                                size: 14.sp,
                                weight: FontWeight.w700,
                                color: AppColors.surface,
                              ),
                            ),
                            SizedBox(width: 8.w),
                            Icon(
                              Icons.arrow_forward_rounded,
                              size: 16.sp,
                              color: AppColors.surface,
                            ),
                          ],
                        ),
                ),
              ),
            ),
          ],

          SizedBox(height: 8.h),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 16.w),
            child: SizedBox(
              width: double.infinity,
              child: TextButton(
                onPressed: _loading ? null : () => Navigator.of(context).pop(),
                child: Text(
                  'Cancelar',
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w600,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          ),
          SizedBox(height: 16.h + MediaQuery.of(context).padding.bottom),
        ],
      ),
    );
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Main Detail Screen
// ═════════════════════════════════════════════════════════════════════════════
class CompanyApplicantDetailScreen extends ConsumerStatefulWidget {
  const CompanyApplicantDetailScreen({super.key, required this.args});
  final CompanyApplicantDetailArgs args;

  @override
  ConsumerState<CompanyApplicantDetailScreen> createState() =>
      _CompanyApplicantDetailScreenState();
}

class _CompanyApplicantDetailScreenState
    extends ConsumerState<CompanyApplicantDetailScreen> {
  String? _successStatus;
  late final String _owner;
  final _statusFocus = FocusNode(debugLabel: 'Cambiar estado del candidato');
  @override
  void initState() {
    super.initState();
    _owner = ref.read(sessionProvider).asData?.value ?? '';
  }

  @override
  void dispose() {
    _statusFocus.dispose();
    super.dispose();
  }

  (String, String) _getSuccessCopy(String status, String firstName) =>
      switch (status) {
        'ACCEPTED' => (
          '¡Seleccionaste a $firstName!',
          'Su postulación ya aparece como seleccionada.',
        ),
        'REJECTED' => (
          'Proceso cerrado',
          'El resultado queda disponible para el candidato.',
        ),
        'REVIEWING' => (
          'Perfil en revisión',
          'Marcaste esta postulación como En revisión.',
        ),
        _ => (
          'Estado actualizado',
          'El nuevo estado ya aparece en el seguimiento de la postulación.',
        ),
      };

  List<Color> _bannerGradient(String status) => switch (status) {
    'ACCEPTED' => [const Color(0xFF117A4D), const Color(0xFF0D6040)],
    'REJECTED' => [const Color(0xFF475569), const Color(0xFF334155)],
    _ => [const Color(0xFF0099A8), const Color(0xFF006771)],
  };

  IconData _bannerIcon(String status) => switch (status) {
    'ACCEPTED' => Icons.check_circle_rounded,
    'REJECTED' => Icons.info_rounded,
    _ => Icons.manage_search_rounded,
  };

  Future<void> _openSheet(CompanyApplicant applicant) async {
    if (kIsWeb) {
      await showDialog<void>(
        context: context,
        requestFocus: true,
        builder: (_) => _StatusChangeSheet(
          job: widget.args.job,
          applicant: applicant,
          onSuccess: (status) {
            if (mounted && ref.read(sessionProvider).asData?.value == _owner) {
              setState(() => _successStatus = status);
            }
          },
        ),
      );
      if (mounted && ref.read(sessionProvider).asData?.value == _owner) {
        _statusFocus.requestFocus();
      }
      return;
    }
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _StatusChangeSheet(
        job: widget.args.job,
        applicant: applicant,
        onSuccess: (newStatus) {
          if (!mounted) return;
          setState(() => _successStatus = newStatus);
        },
      ),
    );
  }

  Future<void> _openCv(CompanyApplicant applicant) async {
    final result = await openCvUrl(
      applicant.appliedCvUrl ??
          '${ApiConfig.baseUrl}company/applications/${applicant.id}/cv',
      filename: applicant.cvFilename,
      downloadUrl:
          '${ApiConfig.baseUrl}company/applications/${applicant.id}/cv',
    );
    if (!mounted ||
        ref.read(sessionProvider).asData?.value != _owner ||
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

  // ── Avatar ─────────────────────────────────────────────────────────────────

  Color _avatarColor(String name) {
    const colors = [
      Color(0xFF0099A8),
      Color(0xFF7C3AED),
      Color(0xFFD97706),
      Color(0xFF2563EB),
      Color(0xFF16A34A),
      Color(0xFFDC2626),
    ];
    if (name.isEmpty) return colors[0];
    return colors[name.codeUnitAt(0) % colors.length];
  }

  String _initials(CompanyApplicant a) {
    final f = a.firstName.isNotEmpty ? a.firstName[0] : '';
    final l = a.lastName.isNotEmpty ? a.lastName[0] : '';
    final r = '$f$l'.toUpperCase();
    return r.isNotEmpty ? r : '?';
  }

  Widget _buildAvatar(CompanyApplicant a, double radius) {
    final color = _avatarColor(a.fullName);
    final image = participantPhoto(a.profilePictureUrl, _owner, cache: false);
    return CircleAvatar(
      radius: radius,
      backgroundColor: color,
      backgroundImage: image,
      child: image != null
          ? null
          : Text(
              _initials(a),
              style: AppTextStyles.poppins(
                size: radius * 0.55,
                weight: FontWeight.w700,
                color: AppColors.surface,
                height: 1,
              ),
            ),
    );
  }

  // ── Section wrapper ────────────────────────────────────────────────────────

  Widget _sectionCard({required String header, required Widget child}) {
    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            header,
            style: AppTextStyles.poppins(
              size: 10.sp,
              weight: FontWeight.w700,
              color: AppColors.textSecondary,
              height: 1,
            ),
          ),
          SizedBox(height: 12.h),
          child,
        ],
      ),
    );
  }

  // ── Build: Success banner ──────────────────────────────────────────────────

  Widget _buildSuccessBanner(String status, String firstName) {
    final (title, body) = _getSuccessCopy(status, firstName);
    final colors = _bannerGradient(status);
    return Container(
          margin: EdgeInsets.fromLTRB(20.w, 16.h, 20.w, 0),
          padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 14.h),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              colors: colors,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(16.r),
            boxShadow: [
              BoxShadow(
                color: colors[0].withValues(alpha: 0.35),
                blurRadius: 24,
                spreadRadius: -10,
                offset: const Offset(0, 12),
              ),
            ],
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 38.w,
                height: 38.w,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.20),
                  borderRadius: BorderRadius.circular(11.r),
                ),
                child: Icon(
                  _bannerIcon(status),
                  color: Colors.white,
                  size: 16.sp,
                ),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: AppTextStyles.poppins(
                        size: 13.5.sp,
                        weight: FontWeight.w700,
                        color: Colors.white,
                        height: 1.2,
                        letterSpacing: -0.2,
                      ),
                    ),
                    SizedBox(height: 3.h),
                    Text(
                      body,
                      style: AppTextStyles.poppins(
                        size: 11.5.sp,
                        weight: FontWeight.w500,
                        color: Colors.white.withValues(alpha: 0.9),
                        height: 1.4,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        )
        .animate()
        .fadeIn(duration: 350.ms)
        .slideY(begin: -0.08, end: 0, curve: Curves.easeOutCubic);
  }

  // ── Build: Hero section ────────────────────────────────────────────────────

  Widget _buildHeroSection(CompanyApplicant a) {
    final (pillBg, pillText) = _pillStyle(a.status);
    return Padding(
          padding: EdgeInsets.fromLTRB(20.w, 24.h, 20.w, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Job context chip
              if (widget.args.job.displayTitle.isNotEmpty)
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 10.w,
                    vertical: 4.h,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(8.r),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.work_outline_rounded,
                        size: 11.sp,
                        color: AppColors.primary,
                      ),
                      SizedBox(width: 5.w),
                      Flexible(
                        child: Text(
                          widget.args.job.displayTitle,
                          style: AppTextStyles.poppins(
                            size: 10.5.sp,
                            weight: FontWeight.w600,
                            color: AppColors.primary,
                            height: 1,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              SizedBox(height: 16.h),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildAvatar(a, 40.r),
                  SizedBox(height: 14.h),
                  RichText(
                    text: TextSpan(
                      children: [
                        TextSpan(
                          text: a.fullName,
                          style: AppTextStyles.poppins(
                            size: 24.sp,
                            weight: FontWeight.w800,
                            color: AppColors.textPrimary,
                            height: 1.15,
                          ),
                        ),
                        TextSpan(
                          text: '.',
                          style: AppTextStyles.poppins(
                            size: 24.sp,
                            weight: FontWeight.w800,
                            color: AppColors.primary,
                            height: 1.15,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (a.major != null && a.major!.isNotEmpty) ...[
                    SizedBox(height: 4.h),
                    Text(
                      a.major!,
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        color: AppColors.textSecondary,
                        height: 1.2,
                      ),
                    ),
                  ],
                  if (a.graduationYear != null) ...[
                    SizedBox(height: 2.h),
                    Text(
                      'Egresado ${a.graduationYear}',
                      style: AppTextStyles.poppins(
                        size: 11.5.sp,
                        color: AppColors.textSecondary,
                        height: 1.2,
                      ),
                    ),
                  ],
                ],
              ),
              SizedBox(height: 12.h),
              Row(
                children: [
                  Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 12.w,
                      vertical: 5.h,
                    ),
                    decoration: BoxDecoration(
                      color: pillBg,
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                    child: Text(
                      _statusLabels[a.status] ?? a.statusLabel,
                      style: AppTextStyles.poppins(
                        size: 11.sp,
                        weight: FontWeight.w700,
                        color: pillText,
                        height: 1,
                      ),
                    ),
                  ),
                  SizedBox(width: 10.w),
                  Icon(
                    Icons.schedule_rounded,
                    size: 12.sp,
                    color: AppColors.textSecondary,
                  ),
                  SizedBox(width: 3.w),
                  Text(
                    'Postulado ${_relDate(a.appliedAt)}',
                    style: AppTextStyles.poppins(
                      size: 11.5.sp,
                      color: AppColors.textSecondary,
                      height: 1,
                    ),
                  ),
                ],
              ),
              SizedBox(height: 20.h),
              Divider(height: 1, color: AppColors.border),
            ],
          ),
        )
        .animate()
        .fadeIn(duration: 280.ms)
        .slideY(begin: 0.06, end: 0, curve: Curves.easeOutCubic);
  }

  // ── Build: Skills section ──────────────────────────────────────────────────

  Widget _buildSkillsSection(CompanyApplicant a) {
    return _sectionCard(
      header: 'HABILIDADES',
      child: Wrap(
        spacing: 8.w,
        runSpacing: 6.h,
        children: a.skills
            .map(
              (s) => Container(
                padding: EdgeInsets.symmetric(horizontal: 11.w, vertical: 6.h),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(999.r),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.20),
                  ),
                ),
                child: Text(
                  s,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    weight: FontWeight.w600,
                    color: const Color(0xFF006771),
                    height: 1,
                  ),
                ),
              ),
            )
            .toList(),
      ),
    ).animate().fadeIn(delay: 80.ms, duration: 280.ms);
  }

  // ── Build: Preferences section ─────────────────────────────────────────────

  Widget _buildPreferencesSection(CompanyApplicant a) {
    final rows = <Widget>[];

    if (a.preferredCity != null && a.preferredCity!.isNotEmpty) {
      rows.add(
        _prefRow(Icons.location_on_outlined, 'Departamento', a.preferredCity!),
      );
    }

    if (a.preferredModalities.isNotEmpty) {
      final modStr = a.preferredModalities.map(_fmtModality).join(', ');
      rows.add(_prefRow(Icons.work_outline_rounded, 'Modalidad', modStr));
    }

    if (rows.isEmpty) return const SizedBox.shrink();

    return _sectionCard(
      header: 'PREFERENCIAS',
      child: Column(
        children: rows.expand((w) => [w, SizedBox(height: 10.h)]).toList()
          ..removeLast(),
      ),
    ).animate().fadeIn(delay: 100.ms, duration: 280.ms);
  }

  Widget _prefRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Container(
          padding: EdgeInsets.all(6.r),
          decoration: BoxDecoration(
            color: AppColors.primaryLight,
            shape: BoxShape.circle,
          ),
          child: Icon(icon, size: 13.sp, color: AppColors.primary),
        ),
        SizedBox(width: 10.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: AppTextStyles.poppins(
                  size: 10.sp,
                  weight: FontWeight.w700,
                  color: AppColors.textSecondary,
                  height: 1,
                ),
              ),
              SizedBox(height: 1.h),
              Text(
                value,
                style: AppTextStyles.poppins(
                  size: 12.5.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                  height: 1,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  // ── Build: CV section ──────────────────────────────────────────────────────

  Widget _buildCvSection(CompanyApplicant a) {
    return _sectionCard(
      header: 'CURRÍCULUM',
      child: Container(
        padding: EdgeInsets.all(14.r),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(14.r),
          border: Border.all(color: const Color(0xFFECEEEE)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.03),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: a.hasCv
            ? Row(
                children: [
                  Container(
                    width: 42.w,
                    height: 42.w,
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(11.r),
                    ),
                    child: Icon(
                      Icons.description_outlined,
                      color: AppColors.primary,
                      size: 20.sp,
                    ),
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          a.cvFilename,
                          style: AppTextStyles.poppins(
                            size: 13.sp,
                            weight: FontWeight.w600,
                            color: AppColors.textPrimary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          a.cvDocument?.description ??
                              'CV adjuntado por el candidato',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            color: const Color(0xFF6F7C85),
                            height: 1,
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(width: 8.w),
                  TextButton(
                    onPressed: () => _openCv(a),
                    style: TextButton.styleFrom(
                      backgroundColor: AppColors.primaryLight,
                      foregroundColor: AppColors.primary,
                      padding: EdgeInsets.symmetric(
                        horizontal: 12.w,
                        vertical: 7.h,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10.r),
                        side: BorderSide(
                          color: AppColors.primary.withValues(alpha: 0.20),
                        ),
                      ),
                    ),
                    child: Text(
                      'Ver',
                      style: AppTextStyles.poppins(
                        size: 11.sp,
                        weight: FontWeight.w700,
                        color: AppColors.primary,
                        height: 1,
                      ),
                    ),
                  ),
                ],
              )
            : Row(
                children: [
                  Container(
                    width: 42.w,
                    height: 42.w,
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1F3F4),
                      borderRadius: BorderRadius.circular(11.r),
                    ),
                    child: Icon(
                      Icons.description_outlined,
                      color: const Color(0xFF6F7C85),
                      size: 20.sp,
                    ),
                  ),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Sin currículum adjunto',
                          style: AppTextStyles.poppins(
                            size: 13.sp,
                            weight: FontWeight.w600,
                            color: const Color(0xFF6F7C85),
                          ),
                        ),
                        SizedBox(height: 2.h),
                        Text(
                          'El candidato no adjuntó CV',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            color: const Color(0xFFA3ADB3),
                            height: 1,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
      ),
    ).animate().fadeIn(delay: 120.ms, duration: 280.ms);
  }

  // ── Main build ────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    if (_owner.isEmpty || ref.watch(sessionProvider).asData?.value != _owner) {
      return const Scaffold(
        body: Center(
          child: Text(
            'La sesión cambió. Abre de nuevo los candidatos desde tu cuenta.',
          ),
        ),
      );
    }
    final applicantsAsync = ref.watch(
      companyApplicantsProvider(widget.args.job.id),
    );
    final applicant = applicantsAsync.maybeWhen(
      data: (list) => list.firstWhere(
        (a) => a.id == widget.args.applicant.id,
        orElse: () => widget.args.applicant,
      ),
      orElse: () => widget.args.applicant,
    );

    final isFinal = applicant.isClosed;
    final hasPrefs =
        (applicant.preferredCity != null &&
            applicant.preferredCity!.isNotEmpty) ||
        applicant.preferredModalities.isNotEmpty;

    final String primaryCtaText = switch (applicant.status) {
      'PENDING' => 'Pasar a En revisión',
      'REVIEWING' => 'Seleccionar / No seleccionar',
      'WITHDRAWN' => 'Postulación retirada',
      _ => 'Proceso cerrado',
    };

    if (kIsWeb) {
      return CompanyApplicantWorkspace(
        job: widget.args.job,
        applicant: applicant,
        statusFocus: _statusFocus,
        successStatus: _successStatus,
        onBack: () => context.popOrGo(
          '/company-vacancies/${widget.args.job.id}/applicants',
        ),
        onCv: () => _openCv(applicant),
        onChange: () => _openSheet(applicant),
      );
    }
    return NativePageScale(
      builder: (context, _) {
        return Scaffold(
          backgroundColor: Colors.white,
          appBar: AppBar(
            backgroundColor: AppColors.surface,
            elevation: 0,
            scrolledUnderElevation: 0.5,
            shadowColor: AppColors.border,
            leading: IconButton(
              icon: Icon(
                Icons.arrow_back_ios_new_rounded,
                size: 18.sp,
                color: AppColors.primary,
              ),
              onPressed: () => context.popOrGo('/company-dashboard'),
            ),
            title: Text(
              'Evaluar perfil',
              style: AppTextStyles.poppins(
                size: 18.sp,
                weight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ),

          // ── Sticky CTA ──────────────────────────────────────────────────
          bottomNavigationBar: SafeArea(
            child: Container(
              color: AppColors.surface,
              padding: EdgeInsets.fromLTRB(16.w, 10.h, 16.w, 12.h),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (isFinal) ...[
                    Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 14.w,
                        vertical: 9.h,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.border.withValues(alpha: 0.3),
                        borderRadius: BorderRadius.circular(10.r),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.lock_outline_rounded,
                            size: 14.sp,
                            color: AppColors.textSecondary,
                          ),
                          SizedBox(width: 7.w),
                          Text(
                            applicant.status == 'WITHDRAWN'
                                ? 'El participante retiró esta postulación.'
                                : 'Este proceso ya fue cerrado.',
                            style: AppTextStyles.poppins(
                              size: 12.sp,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(height: 8.h),
                  ],
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: isFinal ? null : () => _openSheet(applicant),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        disabledBackgroundColor: const Color(0xFFE5E7EB),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14.r),
                        ),
                        padding: EdgeInsets.symmetric(vertical: 14.h),
                        shadowColor: AppColors.primary.withValues(alpha: 0.35),
                        elevation: isFinal ? 0 : 6,
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            primaryCtaText,
                            style: AppTextStyles.poppins(
                              size: 14.sp,
                              weight: FontWeight.w700,
                              color: isFinal
                                  ? AppColors.textSecondary
                                  : AppColors.surface,
                            ),
                          ),
                          if (!isFinal) ...[
                            SizedBox(width: 8.w),
                            Icon(
                              Icons.arrow_forward_rounded,
                              size: 16.sp,
                              color: AppColors.surface,
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          body: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Hero section
                _buildHeroSection(applicant),
                if (applicant.internshipEnabled)
                  SliverToBoxAdapter(
                    child: InternshipPanel(
                      key: ValueKey(applicant.id),
                      applicationId: applicant.id,
                      company: true,
                    ),
                  ),
                if (applicant.academicGradesEnabled &&
                    applicant.status != 'WITHDRAWN')
                  Padding(
                    padding: EdgeInsets.only(top: 16.h),
                    child: AuthorizedGrades(
                      key: ValueKey(applicant.id),
                      jobId: widget.args.job.id,
                      applicationId: applicant.id,
                    ),
                  ),

                if (applicant.status != 'WITHDRAWN')
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 20.w),
                    child: CompanyDeclaredAvailability(applicationId: applicant.id),
                  ),

                // Success banner
                if (_successStatus != null)
                  _buildSuccessBanner(_successStatus!, applicant.firstName),

                SizedBox(height: 20.h),

                // Skills
                if (applicant.skills.isNotEmpty) ...[
                  _buildSkillsSection(applicant),
                  SizedBox(height: 16.h),
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 20.w),
                    child: Divider(height: 1, color: AppColors.border),
                  ),
                  SizedBox(height: 16.h),
                ],

                // Preferences
                if (hasPrefs) ...[
                  _buildPreferencesSection(applicant),
                  SizedBox(height: 16.h),
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 20.w),
                    child: Divider(height: 1, color: AppColors.border),
                  ),
                  SizedBox(height: 16.h),
                ],

                // CV
                _buildCvSection(applicant),
                SizedBox(height: 32.h),
              ],
            ),
          ),
        );
      },
    );
  }
}
