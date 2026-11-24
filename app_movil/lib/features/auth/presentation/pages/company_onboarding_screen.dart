import 'dart:async';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:bolsa_trabajo_uam/core/widgets/typewriter_text.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../widgets/v2_public_welcome.dart';

class CompanyOnboardingScreen extends ConsumerStatefulWidget {
  const CompanyOnboardingScreen({required this.accessToken, super.key});

  final String accessToken;

  @override
  ConsumerState<CompanyOnboardingScreen> createState() =>
      _CompanyOnboardingScreenState();
}

class _CompanyOnboardingScreenState
    extends ConsumerState<CompanyOnboardingScreen> {
  static const int _totalPages = 4;

  final PageController _pageController = PageController();

  final List<_CompanySlideData> _slides = <_CompanySlideData>[
    const _CompanySlideData(
      title: 'Publica oportunidades para impulsar tu marca empleadora.',
      subtitle:
          'Conecta con estudiantes y egresados de la UAM para cubrir posiciones clave en menor tiempo.',
      imagePath: 'assets/bienvenida/bienvenida_business1.png',
      icon: Icons.campaign_rounded,
      featureTitleLeft: 'Marca',
      featureTitleRight: 'Empleadora',
      featureSubtitle:
          'Comparte vacantes con informacion clara para atraer mejores perfiles.',
    ),
    const _CompanySlideData(
      title: 'Encuentra al mejor talento de manera rapida y sencilla.',
      subtitle: '',
      imagePath: 'assets/bienvenida/bienvenida_business2.png',
      icon: Icons.search_rounded,
      featureTitleLeft: 'Talento',
      featureTitleRight: 'UAM',
      featureSubtitle: 'Revisa perfiles, experiencias y habilidades claves.',
    ),
    const _CompanySlideData(
      title: 'Gestiona postulaciones desde un solo flujo de trabajo.',
      subtitle:
          'Gestiona tus oportunidades y revisa postulaciones desde la app.',
      imagePath: '',
      icon: Icons.fact_check_rounded,
      featureTitleLeft: 'Flujo',
      featureTitleRight: 'Eficiente',
      featureSubtitle:
          'Prioriza candidatos por etapa y acelera la toma de decisiones.',
    ),
    const _CompanySlideData(
      title: 'Activa tu empresa y comienza a contratar hoy.',
      subtitle: 'Mantén el seguimiento de tus procesos de selección.',
      imagePath: '',
      icon: Icons.rocket_launch_rounded,
      featureTitleLeft: 'Comienza',
      featureTitleRight: 'Ahora',
      featureSubtitle:
          'Completa tu onboarding y publica tu primera oportunidad laboral.',
    ),
  ];

  int _currentPage = 0;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  // Navega al Dashboard guardando el token en Riverpod
  Future<void> _navigateToDashboard() async {
    await ref.read(sessionProvider.notifier).setToken(widget.accessToken);
    if (!mounted) return;
    context.go('/company-dashboard');
  }

  Future<void> _onSkip() => _navigateToDashboard();

  Future<void> _onNextPressed() async {
    if (_currentPage == _totalPages - 1) {
      await _navigateToDashboard();
      return;
    }
    if (kIsWeb) {
      setState(() => _currentPage++);
      return;
    }

    await _pageController.animateToPage(
      _currentPage + 1,
      duration: const Duration(milliseconds: 500),
      curve: Curves.easeInOut,
    );
  }

  Widget _buildIndicatorDot(int index) {
    final bool isActive = index == _currentPage;

    return AnimatedContainer(
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeInOut,
      margin: EdgeInsets.only(right: index == _totalPages - 1 ? 0 : 8.w),
      height: 8.h,
      width: isActive ? 22.w : 8.w,
      decoration: BoxDecoration(
        color: isActive ? const Color(0xFF0099A8) : const Color(0xFFD5DADD),
        borderRadius: BorderRadius.circular(50.r),
      ),
    );
  }

  Widget _buildGraphicCard(_CompanySlideData slide, int index) {
    if (index == 1) {
      return ClipRRect(
            borderRadius: BorderRadius.circular(30.r),
            child: Image.asset(
              'assets/bienvenida/bienvenida_business2.png',
              width: 1.sw,
              height: 270.h,
              fit: BoxFit.cover,
            ),
          )
          .animate(key: ValueKey<String>('slide-$index-graphic'))
          .fadeIn(duration: 420.ms, curve: Curves.easeOut)
          .slideY(begin: 0.06, end: 0, duration: 420.ms, curve: Curves.easeOut);
    }

    if (slide.imagePath.isNotEmpty) {
      return ClipRRect(
            borderRadius: BorderRadius.circular(30.r),
            child: Image.asset(
              slide.imagePath,
              width: 1.sw,
              height: 270.h,
              fit: BoxFit.cover,
            ),
          )
          .animate(key: ValueKey<String>('slide-$index-graphic'))
          .fadeIn(duration: 420.ms, curve: Curves.easeOut)
          .slideY(begin: 0.06, end: 0, duration: 420.ms, curve: Curves.easeOut);
    }

    return Container(
          width: 1.sw,
          height: 270.h,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(30.r),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: <Color>[Color(0xFFE7F4F4), Color(0xFFD2ECEB)],
            ),
          ),
          child: Center(
            child: Icon(
              slide.icon,
              size: 56.sp,
              color: const Color(0xFF0099A8),
            ),
          ),
        )
        .animate(key: ValueKey<String>('slide-$index-graphic'))
        .fadeIn(duration: 420.ms, curve: Curves.easeOut)
        .slideY(begin: 0.06, end: 0, duration: 420.ms, curve: Curves.easeOut);
  }

  Widget _buildFeatureCard(_CompanySlideData slide, int index) {
    return Container(
          width: 1.sw,
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: const Color(0xFFF5F5F5),
            borderRadius: BorderRadius.circular(16.r),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                width: 42.w,
                height: 42.w,
                decoration: BoxDecoration(
                  color: const Color(0xFF70D6D1),
                  borderRadius: BorderRadius.circular(12.r),
                  border: Border.all(
                    color: const Color(0xFF4CBAB4),
                    width: 1.w,
                  ),
                ),
                child: Icon(
                  slide.icon,
                  color: const Color(0xFF0E4E4B),
                  size: 22.sp,
                ),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    RichText(
                      text: TextSpan(
                        children: <TextSpan>[
                          TextSpan(
                            text: slide.featureTitleLeft,
                            style: GoogleFonts.poppins(
                              fontSize: 14.sp,
                              fontWeight: FontWeight.w600,
                              color: const Color(0xFF202A2D),
                            ),
                          ),
                          const TextSpan(text: ' '),
                          TextSpan(
                            text: slide.featureTitleRight,
                            style: GoogleFonts.poppins(
                              fontSize: 14.sp,
                              fontWeight: FontWeight.w600,
                              color: const Color(0xFF0099A8),
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(height: 6.h),
                    Text(
                      slide.featureSubtitle,
                      style: GoogleFonts.poppins(
                        fontSize: 12.sp,
                        fontWeight: FontWeight.w400,
                        color: const Color(0xFF6E7A80),
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        )
        .animate(key: ValueKey<String>('slide-$index-feature'))
        .fadeIn(delay: 120.ms, duration: 420.ms, curve: Curves.easeOut)
        .slideY(begin: 0.05, end: 0, duration: 420.ms, curve: Curves.easeOut);
  }

  Widget _buildQuickActionCard({
    required IconData icon,
    required String label,
  }) {
    return Expanded(
      child: Container(
        height: 80.h,
        decoration: BoxDecoration(
          color: const Color(0xFFF5F5F5),
          borderRadius: BorderRadius.circular(16.r),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Icon(icon, color: const Color(0xFF0099A8), size: 23.sp),
            SizedBox(height: 7.h),
            Text(
              label,
              textAlign: TextAlign.center,
              style: GoogleFonts.poppins(
                fontSize: 9.sp,
                fontWeight: FontWeight.w700,
                color: const Color(0xFF2E3C43),
                height: 1.2,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFloatingIconCard({required IconData icon, double? size}) {
    final double cardSize = size ?? 62.w;

    return Container(
      width: cardSize,
      height: cardSize,
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.88),
        borderRadius: BorderRadius.circular(20.r),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 14.r,
            offset: Offset(0, 4.h),
          ),
        ],
      ),
      child: Center(
        child: Icon(
          icon,
          size: cardSize * 0.42,
          color: const Color(0xFF0099A8),
        ),
      ),
    );
  }

  Widget _buildSlideThree() {
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        return SingleChildScrollView(
          physics: const ClampingScrollPhysics(),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 24.w),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  Container(
                        width: double.infinity,
                        padding: EdgeInsets.all(8.w),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(30.r),
                          boxShadow: <BoxShadow>[
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.05),
                              blurRadius: 20.r,
                              offset: Offset(0, 8.h),
                            ),
                          ],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(24.r),
                          child: Image.asset(
                            'assets/bienvenida/bienvenida_business3.png',
                            height: 188.h,
                            fit: BoxFit.cover,
                          ),
                        ),
                      )
                      .animate(key: const ValueKey<String>('slide-2-main-card'))
                      .fadeIn(duration: 420.ms, curve: Curves.easeOut)
                      .slideY(begin: 0.06, end: 0, duration: 420.ms),
                  SizedBox(height: 24.h),
                  TypewriterText(
                    key: const ValueKey<String>('slide-2-title'),
                    text: 'Gestionar\nCandidatos',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 28.sp,
                      fontWeight: FontWeight.w700,
                      color: const Color(0xFF0F1E2A),
                      height: 1.1,
                    ),
                    charactersPerSecond: 32,
                  ),
                  SizedBox(height: 12.h),
                  TypewriterText(
                    key: const ValueKey<String>('slide-2-subtitle'),
                    text:
                        'Evalúa perfiles, revisa CVs y gestiona\ntus procesos en tiempo real.',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 14.sp,
                      fontWeight: FontWeight.w400,
                      color: const Color(0xFF2F3D47),
                      height: 1.42,
                    ),
                    charactersPerSecond: 44,
                    startDelay: 320,
                  ),
                  SizedBox(height: 32.h),
                  Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: <Widget>[
                          _buildQuickActionCard(
                            icon: Icons.description_outlined,
                            label: 'REVISIÓN\nCV',
                          ),
                          SizedBox(width: 10.w),
                          _buildQuickActionCard(
                            icon: Icons.assignment_turned_in_outlined,
                            label: 'ESTADO',
                          ),
                          SizedBox(width: 10.w),
                          _buildQuickActionCard(
                            icon: Icons.contact_mail_outlined,
                            label: 'CONTACTO',
                          ),
                        ],
                      )
                      .animate(key: const ValueKey<String>('slide-2-actions'))
                      .fadeIn(
                        delay: 170.ms,
                        duration: 420.ms,
                        curve: Curves.easeOut,
                      )
                      .slideY(begin: 0.04, end: 0, duration: 420.ms),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildSlideFour() {
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        return SingleChildScrollView(
          physics: const ClampingScrollPhysics(),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 24.w),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  SizedBox(
                        width: double.infinity,
                        height: 308.h,
                        child: Stack(
                          clipBehavior: Clip.none,
                          alignment: Alignment.center,
                          children: <Widget>[
                            Positioned(
                              top: 2.h,
                              left: 2.w,
                              child: _buildFloatingIconCard(
                                icon: Icons.hub_outlined,
                                size: 70.w,
                              ),
                            ),
                            Positioned(
                              top: 10.h,
                              right: 6.w,
                              child: _buildFloatingIconCard(
                                icon: Icons.location_on,
                                size: 64.w,
                              ),
                            ),
                            Positioned(
                              right: 8.w,
                              top: 116.h,
                              child: _buildFloatingIconCard(
                                icon: Icons.auto_awesome,
                                size: 72.w,
                              ),
                            ),
                            Positioned(
                              left: 10.w,
                              bottom: 12.h,
                              child: _buildFloatingIconCard(
                                icon: Icons.verified_outlined,
                                size: 66.w,
                              ),
                            ),
                            Positioned(
                              right: 20.w,
                              bottom: 4.h,
                              child: Row(
                                children: <Widget>[
                                  _buildFloatingIconCard(
                                    icon: Icons.handshake,
                                    size: 64.w,
                                  ),
                                ],
                              ),
                            ),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4.r),
                              child: Image.asset(
                                'assets/bienvenida/bienvenida_business4.png',
                                width: 252.w,
                                height: 252.w,
                                fit: BoxFit.cover,
                              ),
                            ),
                          ],
                        ),
                      )
                      .animate(key: const ValueKey<String>('slide-3-main-card'))
                      .fadeIn(duration: 420.ms, curve: Curves.easeOut)
                      .slideY(begin: 0.06, end: 0, duration: 420.ms),
                  SizedBox(height: 24.h),
                  TypewriterText(
                    key: const ValueKey<String>('slide-3-title'),
                    text: 'Todo listo.',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 24.sp,
                      fontWeight: FontWeight.w700,
                      color: const Color(0xFF202A2D),
                      height: 1.18,
                    ),
                    charactersPerSecond: 30,
                  ),
                  SizedBox(height: 12.h),
                  TypewriterText(
                    key: const ValueKey<String>('slide-3-subtitle'),
                    text: '¡Empieza a conectar con el futuro\nhoy!',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 21.sp,
                      fontWeight: FontWeight.w600,
                      color: const Color(0xFF0B6F7A),
                      height: 1.35,
                    ),
                    charactersPerSecond: 42,
                    startDelay: 240,
                  ),
                  SizedBox(height: 22.h),
                  Container(
                        width: 0.88.sw,
                        padding: EdgeInsets.symmetric(
                          horizontal: 16.w,
                          vertical: 12.h,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFFE6F5F6),
                          borderRadius: BorderRadius.circular(24.r),
                          border: Border.all(
                            color: const Color(
                              0xFF0099A8,
                            ).withValues(alpha: 0.16),
                            width: 1.w,
                          ),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: <Widget>[
                            Icon(
                              Icons.verified,
                              size: 16.sp,
                              color: const Color(0xFF1D2A31),
                            ),
                            SizedBox(width: 8.w),
                            Text(
                              'PERFIL DE EMPRESA ACTIVO',
                              style: GoogleFonts.poppins(
                                fontSize: 10.5.sp,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 0.6,
                                color: const Color(0xFF3E555E),
                              ),
                            ),
                          ],
                        ),
                      )
                      .animate(key: const ValueKey<String>('slide-3-pill'))
                      .fadeIn(
                        delay: 160.ms,
                        duration: 420.ms,
                        curve: Curves.easeOut,
                      )
                      .slideY(begin: 0.04, end: 0, duration: 420.ms),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildSlide(int index) {
    if (index == 2) {
      return _buildSlideThree();
    }

    if (index == 3) {
      return _buildSlideFour();
    }

    final _CompanySlideData slide = _slides[index];

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        return SingleChildScrollView(
          physics: const ClampingScrollPhysics(),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 24.w),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  _buildGraphicCard(slide, index),
                  SizedBox(height: 26.h),
                  TypewriterText(
                    key: ValueKey<String>('slide-$index-title'),
                    text: slide.title,
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 24.sp,
                      fontWeight: FontWeight.w700,
                      color: const Color(0xFF202A2D),
                      height: 1.18,
                    ),
                    charactersPerSecond: 34,
                  ),
                  if (slide.subtitle.isNotEmpty) ...<Widget>[
                    SizedBox(height: 12.h),
                    TypewriterText(
                      key: ValueKey<String>('slide-$index-subtitle'),
                      text: slide.subtitle,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(
                        fontSize: 13.sp,
                        fontWeight: FontWeight.w400,
                        color: const Color(0xFF5B6A70),
                        height: 1.45,
                      ),
                      charactersPerSecond: 44,
                      startDelay: 240,
                    ),
                  ],
                  SizedBox(height: 22.h),
                  _buildFeatureCard(slide, index),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2OnboardingStepView(
        track: V2PublicTrack.company,
        isCompanyBrand: true,
        railBadge: 'BIENVENIDA EMPRESARIAL',
        railTitle: 'Activa tu espacio corporativo',
        railDescription:
            'Revisa los pasos clave para publicar vacantes y gestionar postulantes en UAM Connect.',
        slides: [
          for (final slide in _slides)
            V2OnboardingSlideItem(
              eyebrow: '${slide.featureTitleLeft} ${slide.featureTitleRight}',
              title: slide.title,
              subtitle: slide.subtitle,
              highlightTitle:
                  '${slide.featureTitleLeft} ${slide.featureTitleRight}',
              highlightSubtitle: slide.featureSubtitle,
              icon: slide.icon,
            ),
        ],
        currentIndex: _currentPage,
        onSelectSlide: (index) => setState(() => _currentPage = index),
        onNext: _onNextPressed,
        onPrevious: _currentPage > 0
            ? () => setState(() => _currentPage--)
            : null,
        onSkip: _onSkip,
        continueLabel: 'Siguiente',
        finishLabel: 'Ir al panel empresarial',
        skipLabel: 'Saltar',
        onLogoTap: () => context.go('/welcome'),
      );
    }

    final bool isLastPage = _currentPage == _totalPages - 1;

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Container(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment.center,
            radius: 1.12,
            colors: <Color>[Colors.white, Color(0xFFE6F5F6)],
          ),
        ),
        child: Stack(
          children: <Widget>[
            Positioned(
              top: -110.h,
              right: -80.w,
              child: _SoftGlow(
                size: 250.r,
                color: const Color(0xFF0099A8).withValues(alpha: 0.10),
              ),
            ),
            Positioned(
              bottom: -120.h,
              left: -90.w,
              child: _SoftGlow(
                size: 280.r,
                color: const Color(0xFF2E7D32).withValues(alpha: 0.06),
              ),
            ),
            SafeArea(
              child: Padding(
                padding: EdgeInsets.fromLTRB(24.w, 16.h, 24.w, 20.h),
                child: Column(
                  children: <Widget>[
                    Row(
                      children: <Widget>[
                        Image.asset(
                          'assets/logos/logo_for_business.png',
                          width: 250.w,
                          height: 90.h,
                          fit: BoxFit.contain,
                          errorBuilder: (context, error, stackTrace) {
                            return Image.asset(
                              'assets/logos/logo_secundario.png',
                              width: 250.w,
                              height: 90.h,
                              fit: BoxFit.contain,
                            );
                          },
                        ),
                        const Spacer(),
                        TextButton(
                          onPressed: _onSkip,
                          style: TextButton.styleFrom(
                            padding: EdgeInsets.symmetric(
                              horizontal: 6.w,
                              vertical: 6.h,
                            ),
                            minimumSize: Size(0.w, 0.h),
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: Text(
                            'Saltar',
                            style: GoogleFonts.poppins(
                              fontSize: 14.sp,
                              fontWeight: FontWeight.w500,
                              color: const Color(0xFF0099A8),
                            ),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 16.h),
                    Expanded(
                      child: PageView.builder(
                        controller: _pageController,
                        itemCount: _totalPages,
                        onPageChanged: (int index) {
                          setState(() {
                            _currentPage = index;
                          });
                        },
                        itemBuilder: (BuildContext context, int index) {
                          return _buildSlide(index);
                        },
                      ),
                    ),
                    if (isLastPage)
                      Container(
                        margin: EdgeInsets.only(top: 4.h),
                        padding: EdgeInsets.fromLTRB(16.w, 14.h, 16.w, 14.h),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.92),
                          borderRadius: BorderRadius.circular(22.r),
                          boxShadow: <BoxShadow>[
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.04),
                              blurRadius: 18.r,
                              offset: Offset(0, 6.h),
                            ),
                          ],
                        ),
                        child: Column(
                          children: <Widget>[
                            Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: <Widget>[
                                Row(
                                  children: List<Widget>.generate(
                                    _totalPages,
                                    _buildIndicatorDot,
                                  ),
                                ),
                                SizedBox(width: 14.w),
                                Text(
                                  '${_currentPage + 1} / $_totalPages',
                                  style: GoogleFonts.poppins(
                                    fontSize: 13.sp,
                                    fontWeight: FontWeight.w500,
                                    color: const Color(0xFF8B969B),
                                  ),
                                ),
                              ],
                            ),
                            SizedBox(height: 14.h),
                            SizedBox(
                              width: double.infinity,
                              height: 56.h,
                              child: ElevatedButton(
                                onPressed: _onNextPressed,
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: const Color(0xFF0099A8),
                                  foregroundColor: Colors.white,
                                  elevation: 0,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(16.r),
                                  ),
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 16.w,
                                  ),
                                ),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: <Widget>[
                                    Text(
                                      'Empezar ahora',
                                      style: GoogleFonts.poppins(
                                        fontSize: 17.sp,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    SizedBox(width: 10.w),
                                    Icon(
                                      Icons.arrow_forward_rounded,
                                      size: 24.sp,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      )
                    else ...<Widget>[
                      SizedBox(height: 18.h),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: <Widget>[
                          Row(
                            children: List<Widget>.generate(
                              _totalPages,
                              _buildIndicatorDot,
                            ),
                          ),
                          SizedBox(width: 14.w),
                          Text(
                            '${_currentPage + 1} / $_totalPages',
                            style: GoogleFonts.poppins(
                              fontSize: 13.sp,
                              fontWeight: FontWeight.w500,
                              color: const Color(0xFF8B969B),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(height: 14.h),
                      SizedBox(
                        width: double.infinity,
                        height: 52.h,
                        child: ElevatedButton(
                          onPressed: _onNextPressed,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF0099A8),
                            foregroundColor: Colors.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14.r),
                            ),
                            padding: EdgeInsets.symmetric(horizontal: 16.w),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: <Widget>[
                              Text(
                                'Siguiente',
                                style: GoogleFonts.poppins(
                                  fontSize: 15.sp,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              SizedBox(width: 8.w),
                              Icon(Icons.arrow_forward_rounded, size: 22.sp),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SoftGlow extends StatelessWidget {
  const _SoftGlow({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(
            colors: <Color>[color, Colors.transparent],
            stops: const <double>[0.0, 1.0],
          ),
        ),
      ),
    );
  }
}

class _CompanySlideData {
  const _CompanySlideData({
    required this.title,
    required this.subtitle,
    required this.imagePath,
    required this.icon,
    required this.featureTitleLeft,
    required this.featureTitleRight,
    required this.featureSubtitle,
  });

  final String title;
  final String subtitle;
  final String imagePath;
  final IconData icon;
  final String featureTitleLeft;
  final String featureTitleRight;
  final String featureSubtitle;
}
