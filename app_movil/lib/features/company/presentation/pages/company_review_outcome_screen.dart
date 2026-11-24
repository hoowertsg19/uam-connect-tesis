library;

import '../widgets/company_workspace_content.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';

class _C {
  static const background = Color(0xFFF3F6F8);
  static const card = Color(0xFFFFFFFF);
  static const border = Color(0xFFE5E7EB);
  static const textDark = Color(0xFF111827);
  static const textMuted = Color(0xFF6B7280);
  static const approved = Color(0xFF059669);
  static const approvedSoft = Color(0xFFD1FAE5);
  static const rejected = Color(0xFFDC2626);
  static const rejectedSoft = Color(0xFFFEE2E2);
  static const approvedBgTop = Color(0xFFEAF9F2);
  static const approvedBgBottom = Color(0xFFF7FCFA);
  static const rejectedBgTop = Color(0xFFFDEEEF);
  static const rejectedBgBottom = Color(0xFFFFFAFA);
}

TextStyle _poppins({
  double? size,
  FontWeight weight = FontWeight.w400,
  Color color = _C.textDark,
  double height = 1.35,
}) {
  return GoogleFonts.poppins(
    fontSize: size,
    fontWeight: weight,
    color: color,
    height: height,
  );
}

class CompanyReviewOutcomeScreen extends ConsumerStatefulWidget {
  const CompanyReviewOutcomeScreen({
    super.key,
    required this.approved,
    required this.message,
  });

  final bool approved;
  final String message;

  @override
  ConsumerState<CompanyReviewOutcomeScreen> createState() =>
      _CompanyReviewOutcomeScreenState();
}

class _CompanyReviewOutcomeScreenState
    extends ConsumerState<CompanyReviewOutcomeScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulseController;

  @override
  void initState() {
    super.initState();
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _pulseController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final approved = widget.approved;
    final accent = approved ? _C.approved : _C.rejected;
    final accentSoft = approved ? _C.approvedSoft : _C.rejectedSoft;
    final topBg = approved ? _C.approvedBgTop : _C.rejectedBgTop;
    final bottomBg = approved ? _C.approvedBgBottom : _C.rejectedBgBottom;
    final icon = approved ? Icons.verified_rounded : Icons.cancel_rounded;
    final title = approved
        ? 'Tu vacante fue aprobada'
        : 'Tu vacante fue rechazada';
    final subtitle = approved
        ? 'Excelente noticia. Ya esta activa y visible para el talento UAM.'
        : 'No te preocupes. Ajustala y vuelve a enviarla para revision.';
    final actionLabel = approved
        ? 'Ver vacantes activas'
        : 'Corregir y reenviar';
    final fallbackMessage = approved
        ? 'Tu vacante ya se encuentra publicada en la plataforma.'
        : 'El equipo administrativo ha actualizado el estado de tu vacante.';
    final outcomeMessage = widget.message.trim().isEmpty
        ? fallbackMessage
        : widget.message.trim();
    final tips = approved
        ? const [
            'Monitorea candidaturas nuevas desde Mis Vacantes.',
            'Responde rapido para aumentar conversion de candidatos.',
          ]
        : const [
            'Revisa descripcion, requisitos y modalidad.',
            'Corrige y vuelve a enviar para aprobacion administrativa.',
          ];

    return NativePageScale(
      builder: (context, _) {
        return TweenAnimationBuilder<double>(
          duration: const Duration(milliseconds: 450),
          curve: Curves.easeOutCubic,
          tween: Tween(begin: 0, end: 1),
          builder: (context, value, child) {
            return Opacity(
              opacity: value,
              child: Transform.translate(
                offset: Offset(0, (1 - value) * 26),
                child: child,
              ),
            );
          },
          child: Scaffold(
            backgroundColor: _C.background,
            body: CompanyWorkspaceContent(
              maxWidth: 960,
              child: SafeArea(
                child: Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: 16.w,
                    vertical: 14.h,
                  ),
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [topBg, bottomBg],
                      ),
                      borderRadius: BorderRadius.circular(24.r),
                      border: Border.all(color: _C.border),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.04),
                          blurRadius: 18,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 18.h),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: EdgeInsets.symmetric(
                                  horizontal: 10.w,
                                  vertical: 6.h,
                                ),
                                decoration: BoxDecoration(
                                  color: accentSoft,
                                  borderRadius: BorderRadius.circular(999.r),
                                ),
                                child: Text(
                                  'Revision administrativa completada',
                                  style: _poppins(
                                    size: 10.sp,
                                    weight: FontWeight.w700,
                                    color: accent,
                                    height: 1,
                                  ),
                                ),
                              ),
                              const Spacer(),
                              IconButton(
                                onPressed: () =>
                                    context.go('/company-notifications'),
                                icon: Icon(
                                  Icons.close_rounded,
                                  color: _C.textMuted,
                                  size: 22.sp,
                                ),
                              ),
                            ],
                          ),
                          const Spacer(),

                          Center(
                            child: AnimatedBuilder(
                              animation: _pulseController,
                              builder: (context, child) {
                                final pulse =
                                    0.94 + (_pulseController.value * 0.10);
                                return Transform.scale(
                                  scale: pulse,
                                  child: child,
                                );
                              },
                              child: Stack(
                                alignment: Alignment.center,
                                children: [
                                  Container(
                                    width: 130.w,
                                    height: 130.w,
                                    decoration: BoxDecoration(
                                      color: accentSoft,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  Container(
                                    width: 70.w,
                                    height: 70.w,
                                    decoration: BoxDecoration(
                                      color: accent,
                                      shape: BoxShape.circle,
                                      boxShadow: [
                                        BoxShadow(
                                          color: accent.withValues(alpha: 0.30),
                                          blurRadius: 16,
                                          offset: const Offset(0, 6),
                                        ),
                                      ],
                                    ),
                                    child: Icon(
                                      icon,
                                      color: Colors.white,
                                      size: 36.sp,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          SizedBox(height: 24.h),

                          Text(
                            title,
                            style: _poppins(
                              size: 27.sp,
                              weight: FontWeight.w800,
                              height: 1.15,
                            ),
                            textAlign: TextAlign.center,
                          ),
                          SizedBox(height: 10.h),
                          Text(
                            subtitle,
                            style: _poppins(
                              size: 14.sp,
                              color: _C.textMuted,
                              height: 1.45,
                            ),
                            textAlign: TextAlign.center,
                          ),

                          SizedBox(height: 16.h),
                          Container(
                            padding: EdgeInsets.all(12.r),
                            decoration: BoxDecoration(
                              color: _C.card,
                              borderRadius: BorderRadius.circular(14.r),
                              border: Border.all(color: _C.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Mensaje del equipo administrador',
                                  style: _poppins(
                                    size: 11.sp,
                                    weight: FontWeight.w700,
                                    color: _C.textMuted,
                                  ),
                                ),
                                SizedBox(height: 6.h),
                                Text(
                                  outcomeMessage,
                                  style: _poppins(
                                    size: 12.sp,
                                    color: _C.textDark,
                                    height: 1.45,
                                  ),
                                ),
                              ],
                            ),
                          ),

                          SizedBox(height: 12.h),
                          Container(
                            padding: EdgeInsets.all(12.r),
                            decoration: BoxDecoration(
                              color: _C.card.withValues(alpha: 0.85),
                              borderRadius: BorderRadius.circular(14.r),
                              border: Border.all(color: _C.border),
                            ),
                            child: Column(
                              children: tips
                                  .map(
                                    (tip) => Padding(
                                      padding: EdgeInsets.symmetric(
                                        vertical: 3.h,
                                      ),
                                      child: Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Icon(
                                            approved
                                                ? Icons.check_circle_outline
                                                : Icons.info_outline,
                                            color: accent,
                                            size: 14.sp,
                                          ),
                                          SizedBox(width: 8.w),
                                          Expanded(
                                            child: Text(
                                              tip,
                                              style: _poppins(
                                                size: 12.sp,
                                                color: _C.textDark,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ),

                          const Spacer(),
                          SizedBox(
                            height: 54.h,
                            child: FilledButton.icon(
                              onPressed: () {
                                ref
                                    .read(companyJobFilterProvider.notifier)
                                    .setFilter(
                                      approved
                                          ? CompanyJobFilter.active
                                          : CompanyJobFilter.rejected,
                                    );
                                ref
                                    .read(companyJobsProvider.notifier)
                                    .refresh();
                                context.go('/company-vacancies');
                              },
                              style: FilledButton.styleFrom(
                                backgroundColor: accent,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14.r),
                                ),
                              ),
                              icon: Icon(
                                approved
                                    ? Icons.work_outline_rounded
                                    : Icons.edit_rounded,
                                size: 20.sp,
                                color: Colors.white,
                              ),
                              label: Text(
                                actionLabel,
                                style: _poppins(
                                  size: 15.sp,
                                  weight: FontWeight.w700,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                          SizedBox(height: 10.h),
                          SizedBox(
                            height: 52.h,
                            child: OutlinedButton(
                              onPressed: () =>
                                  context.go('/company-notifications'),
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: _C.border),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14.r),
                                ),
                              ),
                              child: Text(
                                'Volver a notificaciones',
                                style: _poppins(
                                  size: 14.sp,
                                  weight: FontWeight.w700,
                                  color: _C.textDark,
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
          ),
        );
      },
    );
  }
}
