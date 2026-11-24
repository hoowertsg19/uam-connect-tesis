import 'dart:async';

import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../providers/student_registration_provider.dart';
import '../widgets/v2_public_welcome.dart';

/// Phase 4, Step 1 - Student Welcome Screen
/// This screen is displayed after a user selects "Participante UAM" role.
class StudentWelcomeScreen extends ConsumerStatefulWidget {
  const StudentWelcomeScreen({super.key});

  @override
  ConsumerState<StudentWelcomeScreen> createState() =>
      _StudentWelcomeScreenState();
}

class _StudentWelcomeScreenState extends ConsumerState<StudentWelcomeScreen> {
  final PageController _pageController = PageController();
  int _currentPage = 0;
  Timer? _timer;

  // The images user needs to place in assets/carrousel/
  final List<String> _carouselImages = [
    'assets/carrousel/carrousel1.png',
    'assets/carrousel/carrousel2.png',
    'assets/carrousel/carrousel3.png',
  ];

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) _startTimer();
  }

  void _startTimer() {
    // ⬇️ AQUÍ AJUSTAS EL TIEMPO: Cambia 'seconds: 5' al tiempo que prefieras.
    _timer = Timer.periodic(const Duration(seconds: 5), (timer) {
      if (_currentPage < _carouselImages.length - 1) {
        _currentPage++;
      } else {
        _currentPage = 0;
      }

      if (_pageController.hasClients) {
        _pageController.animateToPage(
          _currentPage,
          // ⬇️ AQUÍ AJUSTAS LA VELOCIDAD DE DESLIZAMIENTO: Estaba en 350, ahora a 600ms (un poco más suave).
          duration: const Duration(milliseconds: 600),
          curve: Curves.easeIn,
        );
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2WelcomePortalView(
        track: V2PublicTrack.participant,
        isCompanyBrand: false,
        railBadge: 'ESTUDIANTES Y EGRESADOS',
        railTitle: 'Tu próximo capítulo profesional empieza contigo.',
        railDescription:
            'Conecta tus conocimientos académicos con vacantes verificadas, postulaciones claras y seguimiento en cada etapa.',
        railBullets: const [
          'Validación institucional con tu CIF universitario.',
          'Postulación ágil con CV y perfil académico actualizado.',
          'Sesión web privada e independiente en cada pestaña.',
        ],
        eyebrow: 'PORTAL DE PARTICIPANTES',
        title: 'Impulsa tu carrera en UAM Connect',
        subtitle:
            'Crea tu cuenta en pocos pasos o ingresa con tus credenciales para explorar oportunidades vigentes.',
        highlights: const [
          V2FeatureHighlight(
            icon: Icons.verified_outlined,
            title: 'Registro guiado y seguro',
            description:
                'Verifica tu CIF y correo antes de completar tu perfil académico o solicitud de egresado.',
          ),
          V2FeatureHighlight(
            icon: Icons.work_outline_rounded,
            title: 'Vacantes afines a tu carrera',
            description:
                'Filtra por modalidad, guarda oportunidades clave y postúlate sin pasos redundantes.',
          ),
          V2FeatureHighlight(
            icon: Icons.track_changes_rounded,
            title: 'Seguimiento transparente',
            description:
                'Consulta el avance de tus postulaciones en tiempo real desde un mismo espacio.',
          ),
        ],
        primaryLabel: 'Crea tu Cuenta',
        onPrimaryTap: () {
          ref.read(studentRegistrationProvider.notifier).clearSecrets();
          context.push('/register-cif');
        },
        secondaryLabel: 'Iniciar sesión',
        onSecondaryTap: () => context.push('/login'),
        onBack: () => context.popOrGo('/role-selection'),
        onLogoTap: () => context.go('/welcome'),
        onParticipantTap: () {},
        onCompanyTap: () => context.go('/company-welcome'),
        onLoginTap: () => context.push('/login'),
      );
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(),
          slivers: [
            SliverFillRemaining(
              hasScrollBody: false,
              child: Column(
                children: [
                  // ── TOP: Header (Back Button + Logo Secundario) ──
                  Stack(
                    children: [
                      // Back button pinned to the left
                      Positioned(
                        left: 12.w,
                        top: 8.h,
                        child: const _BackButton(),
                      ),
                      // Logo perfectly centered
                      IgnorePointer(
                        child: Padding(
                          padding: EdgeInsets.only(top: 24.h), // Top padding
                          child: Center(
                            child: Image.asset(
                              'assets/logos/logo_secundario.png',
                              height: 220.h,
                              fit: BoxFit.contain,
                              errorBuilder: (context, error, stackTrace) =>
                                  SizedBox(
                                    height: 220.h,
                                    child: const Icon(Icons.school_outlined),
                                  ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),

                  SizedBox(height: 5.h),

                  // ── CENTER: Auto-play Carousel ──
                  SizedBox(
                    height: 310.h,
                    child: PageView.builder(
                      controller: _pageController,
                      onPageChanged: (index) {
                        setState(() {
                          _currentPage = index;
                        });
                      },
                      itemCount: _carouselImages.length,
                      itemBuilder: (context, index) {
                        return Padding(
                          padding: EdgeInsets.symmetric(horizontal: 24.w),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(
                              16.r,
                            ), // Soft borders
                            child: Image.asset(
                              _carouselImages[index],
                              fit: BoxFit.cover,
                              errorBuilder: (context, error, stackTrace) {
                                // Fallback while user hasn't added the images
                                return Container(
                                  color: Colors.grey.withValues(alpha: 0.1),
                                  child: Center(
                                    child: Text(
                                      'Añade ${_carouselImages[index]}',
                                      style: GoogleFonts.poppins(
                                        color: Colors.grey,
                                        fontSize: 14.sp,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                        );
                      },
                    ),
                  ),

                  SizedBox(height: 16.h),

                  // ── INDICATORS (Dots) ──
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(
                      _carouselImages.length,
                      (index) => AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        margin: EdgeInsets.symmetric(horizontal: 4.w),
                        height: 8.h, // Circle height (for inactive)
                        // Wider size for active dot, normal for inactive
                        width: _currentPage == index ? 24.w : 8.w,
                        decoration: BoxDecoration(
                          color: _currentPage == index
                              ? AppTheme.primaryColor
                              : Colors.grey.withValues(alpha: 0.3),
                          borderRadius: BorderRadius.circular(4.r),
                        ),
                      ),
                    ),
                  ),

                  const Spacer(),

                  // ── BOTTOM: Role Selection Buttons ──
                  Padding(
                    padding: EdgeInsets.fromLTRB(24.w, 0, 24.w, 32.h),
                    child: Column(
                      children: [
                        // Button 1: Crea tu Cuenta
                        SizedBox(
                          width: double.infinity,
                          height: 52.h,
                          child: ElevatedButton(
                            onPressed: () {
                              ref
                                  .read(studentRegistrationProvider.notifier)
                                  .clearSecrets();
                              context.push('/register-cif');
                            },
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.primaryColor,
                              foregroundColor: Colors.white,
                              elevation: 0,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12.r),
                              ),
                            ),
                            child: Text(
                              'Crea tu Cuenta',
                              style: GoogleFonts.poppins(
                                fontSize: 16.sp,
                                fontWeight: FontWeight.bold, // or w600
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),

                        SizedBox(height: 16.h),

                        // Button 2: Iniciar sesión
                        SizedBox(
                          width: double.infinity,
                          height: 52.h,
                          child: ElevatedButton(
                            onPressed: () {
                              context.push('/login');
                            },
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.primaryColor.withValues(
                                alpha: 0.10,
                              ),
                              foregroundColor: AppTheme.primaryColor,
                              elevation: 0,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12.r),
                              ),
                            ),
                            child: Text(
                              'Iniciar sesión',
                              style: GoogleFonts.poppins(
                                fontSize: 16.sp,
                                fontWeight: FontWeight.bold, // or w600
                                color: AppTheme.primaryColor,
                              ),
                            ),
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
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Private sub-widgets
// ─────────────────────────────────────────────────────────────────────────────

class _BackButton extends StatelessWidget {
  const _BackButton();

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: () => context.popOrGo('/role-selection'),
        borderRadius: BorderRadius.circular(50.r),
        child: Container(
          width: 38.w,
          height: 38.w,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(
              color: Colors.grey.withValues(alpha: 0.35),
              width: 1.5,
            ),
          ),
          child: Icon(
            Icons.arrow_back_ios_new_rounded,
            size: 17.sp,
            color: Colors.black87,
          ),
        ),
      ),
    );
  }
}
