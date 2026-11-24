import 'dart:async';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../widgets/v2_public_welcome.dart';

class CompanyWelcomeScreen extends StatefulWidget {
  const CompanyWelcomeScreen({super.key});

  @override
  State<CompanyWelcomeScreen> createState() => _CompanyWelcomeScreenState();
}

class _CompanyWelcomeScreenState extends State<CompanyWelcomeScreen> {
  final PageController _pageController = PageController();
  int _currentPage = 0;
  Timer? _timer;

  // Corporate carousel images.
  final List<String> _carouselImages = [
    'assets/carrousel/carrousel_empresa1.png',
    'assets/carrousel/carrousel_empresa2.png',
    'assets/carrousel/carrousel_empresa3.png',
  ];

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) _startTimer();
  }

  void _startTimer() {
    _timer = Timer.periodic(const Duration(seconds: 5), (timer) {
      if (_currentPage < _carouselImages.length - 1) {
        _currentPage++;
      } else {
        _currentPage = 0;
      }

      if (_pageController.hasClients) {
        _pageController.animateToPage(
          _currentPage,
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
        track: V2PublicTrack.company,
        isCompanyBrand: true,
        railBadge: 'ESPACIO EMPRESA',
        railTitle: 'El próximo talento de tu equipo está aquí.',
        railDescription:
            'Conecta con estudiantes y egresados UAM desde un entorno corporativo diseñado para publicar y evaluar con agilidad.',
        railBullets: const [
          'Solicitud de alta empresarial con revisión institucional.',
          'Publicación de vacantes sujeta a validación de calidad.',
          'Gestión privada de postulantes por pestaña.',
        ],
        eyebrow: 'PORTAL DE EMPRESAS',
        title: 'Conecta tu organización con talento UAM',
        subtitle:
            'Solicita acceso corporativo o inicia sesión con tu cuenta empresarial autorizada.',
        highlights: const [
          V2FeatureHighlight(
            icon: Icons.domain_verification_rounded,
            title: 'Alta empresarial validada',
            description:
                'Completa los datos fiscales, contacto y aviso vigente para activar la evaluación de tu empresa.',
          ),
          V2FeatureHighlight(
            icon: Icons.campaign_outlined,
            title: 'Publicación estructurada de vacantes',
            description:
                'Define requisitos, modalidad y fechas clave con trazabilidad desde el tablero.',
          ),
          V2FeatureHighlight(
            icon: Icons.groups_outlined,
            title: 'Revisión de postulaciones y CVs',
            description:
                'Evalúa candidatos por estado y descarga currículums dentro del flujo autorizado.',
          ),
        ],
        primaryLabel: 'Solicitar Acceso Corporativo',
        onPrimaryTap: () => context.push('/company-terms'),
        secondaryLabel: 'Iniciar sesión',
        onSecondaryTap: () => context.push('/company-login'),
        onBack: () {
          final router = GoRouter.of(context);
          if (router.canPop()) {
            router.pop();
            return;
          }
          context.go('/role-selection');
        },
        onLogoTap: () => context.go('/welcome'),
        onParticipantTap: () => context.go('/student-welcome'),
        onCompanyTap: () {},
        onLoginTap: () => context.push('/company-login'),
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
                  Stack(
                    children: [
                      Padding(
                        padding: EdgeInsets.only(left: 12.w, top: 8.h),
                        child: Align(
                          alignment: Alignment.topLeft,
                          child: Material(
                            color: Colors.transparent,
                            child: InkWell(
                              onTap: () {
                                final router = GoRouter.of(context);
                                if (router.canPop()) {
                                  router.pop();
                                  return;
                                }
                                context.go('/role-selection');
                              },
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
                          ),
                        ),
                      ),
                      IgnorePointer(
                        child: Padding(
                          padding: EdgeInsets.only(top: 24.h),
                          child: Center(
                            child: Image.asset(
                              'assets/logos/logo_for_business.png',
                              width: 320.w,
                              height: 220.h,
                              fit: BoxFit.contain,
                              errorBuilder: (context, error, stackTrace) {
                                return Image.asset(
                                  'assets/logos/logo_secundario.png',
                                  width: 320.w,
                                  height: 220.h,
                                  fit: BoxFit.contain,
                                );
                              },
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),

                  SizedBox(height: 24.h),
                  SizedBox(
                    height: 280.h,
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
                            borderRadius: BorderRadius.circular(16.r),
                            child: Image.asset(
                              _carouselImages[index],
                              fit: BoxFit.cover,
                              errorBuilder: (context, error, stackTrace) {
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
                  SizedBox(height: 1.h),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(
                      _carouselImages.length,
                      (index) => AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        margin: EdgeInsets.symmetric(horizontal: 4.w),
                        height: 8.h,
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
                  Padding(
                    padding: EdgeInsets.fromLTRB(24.w, 0, 24.w, 32.h),
                    child: Column(
                      children: [
                        SizedBox(
                          width: double.infinity,
                          height: 52.h,
                          child: ElevatedButton(
                            onPressed: () {
                              context.push('/company-terms');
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
                              'Solicitar Acceso Corporativo',
                              style: GoogleFonts.poppins(
                                fontSize: 16.sp,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                        SizedBox(height: 16.h),
                        SizedBox(
                          width: double.infinity,
                          height: 52.h,
                          child: ElevatedButton(
                            onPressed: () {
                              context.push('/company-login');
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
                                fontWeight: FontWeight.bold,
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
