import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';

/// About Us overlay — transparent so the shared video shows through.
class AboutUsScreen extends StatelessWidget {
  final VoidCallback onScrollUp;
  const AboutUsScreen({super.key, required this.onScrollUp});

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        // ── 4-stop symmetric gradient: UAM → black → black → UAM ──
        Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                AppTheme.primaryColor.withValues(alpha: 0.85),
                Colors.black.withValues(alpha: 0.88),
                Colors.black.withValues(alpha: 0.88),
                AppTheme.primaryColor.withValues(alpha: 0.85),
              ],
              stops: const [0.0, 0.3, 0.7, 1.0],
            ),
          ),
        ),

        // ── Backdrop blur for premium legibility ──
        BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 5, sigmaY: 5),
          child: Container(color: Colors.transparent),
        ),

        // ── Content ──
        SafeArea(
          child: CustomScrollView(
            physics: const BouncingScrollPhysics(),
            slivers: [
              SliverFillRemaining(
                hasScrollBody: false,
                child: Column(
                  children: [
                    // Reduced top spacing to move logo up slightly
                    SizedBox(height: 30.h),

                    // ── Logo with softer glow effect and increased size ──
                    Container(
                      decoration: BoxDecoration(
                        boxShadow: [
                          BoxShadow(
                            color: Colors.white.withValues(
                              alpha: 0.10,
                            ), // Softer glow
                            blurRadius: 50,
                            spreadRadius: 15,
                          ),
                        ],
                      ),
                      child: Image.asset(
                        'assets/logos/logo_secundario.png',
                        width: 350.w, // User's preferred size
                        height: 280.h,
                        errorBuilder: (context, error, stackTrace) => Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              'BOLSA\nDE\nTRABAJO',
                              style: GoogleFonts.poppins(
                                color: AppTheme.primaryColor,
                                fontWeight: FontWeight.bold,
                                fontSize: 16.sp, // Larger fallback text too
                                height: 1.1,
                              ),
                            ),
                            SizedBox(width: 8.w),
                            Container(
                              padding: EdgeInsets.symmetric(
                                horizontal: 20.w,
                                vertical: 10.h,
                              ),
                              decoration: BoxDecoration(
                                color: AppTheme.primaryColor,
                                borderRadius: BorderRadius.circular(4.r),
                              ),
                              child: Text(
                                'UAM',
                                style: GoogleFonts.poppins(
                                  color: Colors.white,
                                  fontWeight: FontWeight.bold,
                                  fontSize: 28.sp,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Fixed spacing instead of Spacer to bring text closer to the logo
                    SizedBox(height: 0.h),

                    // ── Description text ──
                    Padding(
                      padding: EdgeInsets.symmetric(horizontal: 35.w),
                      child: Text(
                        'En respuesta a la necesidad de una plataforma centralizada '
                        'para la gestión de oportunidades laborales, la Universidad '
                        'Americana (UAM) ha desarrollado la Bolsa de Trabajo UAM. '
                        'Este sistema facilita la conexión entre empresas, '
                        'estudiantes y egresados, mejorando el acceso a vacantes y '
                        'optimizando el proceso de reclutamiento. La Bolsa de '
                        'Trabajo UAM busca incrementar la empleabilidad de la '
                        'comunidad universitaria y fortalecer la colaboración entre '
                        'la universidad y el sector empresarial, creando un '
                        'ecosistema laboral más inclusivo y eficiente.',
                        textAlign: TextAlign.center,
                        style: GoogleFonts.poppins(
                          color: Colors.white,
                          fontSize: 13.sp,
                          height: 1.6,
                          shadows: [
                            Shadow(
                              color: Colors.black.withValues(alpha: 0.6),
                              blurRadius: 8,
                            ),
                          ],
                        ),
                      ),
                    ),

                    const Spacer(),

                    // ── Animated scroll-up indicator with tighter arrows ──
                    GestureDetector(
                      onTap: onScrollUp,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Stack(
                                alignment: Alignment.center,
                                children: [
                                  Transform.translate(
                                    offset: Offset(
                                      0,
                                      12.h,
                                    ), // Tighten spacing natively
                                    child: Icon(
                                      Icons.keyboard_arrow_up,
                                      color: AppTheme.primaryColor,
                                      size: 32.sp,
                                    ),
                                  ),
                                  Icon(
                                    Icons.keyboard_arrow_up,
                                    color: AppTheme.primaryColor,
                                    size: 32.sp,
                                  ),
                                ],
                              )
                              .animate(
                                onPlay: (controller) =>
                                    controller.repeat(reverse: true),
                              )
                              .moveY(
                                begin: 0,
                                end: -6.h,
                                duration: 800.ms,
                                curve: Curves.easeInOut,
                              ),
                          SizedBox(height: 14.h),
                          Text(
                            'VOLVER A INICIO',
                            style: GoogleFonts.poppins(
                              color: Colors.white,
                              fontSize: 12.sp,
                              fontWeight: FontWeight.w600,
                              letterSpacing: 1.5,
                            ),
                          ),
                        ],
                      ),
                    ),

                    SizedBox(height: 40.h),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
