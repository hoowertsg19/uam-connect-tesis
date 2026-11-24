import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import '../widgets/v2_public_welcome.dart';

class StudentOnboardingScreen extends ConsumerStatefulWidget {
  const StudentOnboardingScreen({
    required this.accessToken,
    required this.userId,
    super.key,
  });

  final String accessToken;
  final String userId;

  @override
  ConsumerState<StudentOnboardingScreen> createState() =>
      _StudentOnboardingScreenState();
}

class _StudentOnboardingScreenState
    extends ConsumerState<StudentOnboardingScreen> {
  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  static const List<_SlideData> _slides = <_SlideData>[
    _SlideData(
      eyebrow: 'Explora con criterio',
      title: 'Descubre vacantes que si conectan con tu carrera.',
      subtitle:
          'Visualiza oportunidades abiertas, empresas verificadas y rutas que se sienten hechas para tu perfil.',
      highlight: 'Vacantes recomendadas',
      icon: Icons.auto_awesome_rounded,
      metrics: <String>['Carrera', 'Skills', 'Modalidad'],
    ),
    _SlideData(
      eyebrow: 'Postulacion simple',
      title: 'Aplica sin friccion y con una experiencia mas clara.',
      subtitle:
          'Desde una misma vista podras revisar la vacante, guardar tus favoritas y postularte con confianza.',
      highlight: 'Acciones fluidas',
      icon: Icons.send_rounded,
      metrics: <String>['Guardar', 'Comparar', 'Postular'],
    ),
    _SlideData(
      eyebrow: 'Seguimiento visual',
      title: 'Sigue cada proceso sin perder el hilo.',
      subtitle:
          'Estado de postulaciones, vacantes guardadas y señales utiles para saber que hacer despues.',
      highlight: 'Todo en una ruta',
      icon: Icons.timeline_rounded,
      metrics: <String>['Enviada', 'En revision', 'Resultado'],
    ),
    _SlideData(
      eyebrow: 'Experiencia personalizada',
      title: 'Activa tu perfil inteligente antes de entrar.',
      subtitle:
          'En el siguiente paso vas a elegir skills y preferencias para mejorar tus recomendaciones.',
      highlight: 'Perfil listo para match',
      icon: Icons.hub_rounded,
      metrics: <String>['Skills', 'Intereses', 'Modalidad'],
    ),
  ];

  final PageController _pageController = PageController();
  int _currentPage = 0;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _completeFlow({required bool personalize}) async {
    if (widget.userId.trim().isNotEmpty) {
      await _secureStorage.write(
        key: 'student_onboarding_seen_${widget.userId}',
        value: '1',
      );
    }
    await ref.read(sessionProvider.notifier).setToken(widget.accessToken);
    if (!mounted) return;
    context.go(personalize ? '/student-skills' : '/student-dashboard');
  }

  Future<void> _onNext() async {
    if (_currentPage == _slides.length - 1) {
      await _completeFlow(personalize: true);
      return;
    }
    if (kIsWeb) {
      setState(() => _currentPage++);
      return;
    }

    await _pageController.animateToPage(
      _currentPage + 1,
      duration: const Duration(milliseconds: 420),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2OnboardingStepView(
        track: V2PublicTrack.participant,
        isCompanyBrand: false,
        railBadge: 'BIENVENIDA PARTICIPANTE',
        railTitle: 'Configura tu experiencia en UAM Connect',
        railDescription:
            'Conoce los cuatro pilares del portal antes de personalizar tus habilidades clave.',
        slides: [
          for (final item in _slides)
            V2OnboardingSlideItem(
              eyebrow: item.eyebrow,
              title: item.title,
              subtitle: item.subtitle,
              highlightTitle: item.highlight,
              highlightSubtitle: item.subtitle,
              icon: item.icon,
              tags: item.metrics,
            ),
        ],
        currentIndex: _currentPage,
        onSelectSlide: (index) => setState(() => _currentPage = index),
        onNext: _onNext,
        onPrevious: _currentPage > 0
            ? () => setState(() => _currentPage--)
            : null,
        onSkip: () => _completeFlow(personalize: false),
        continueLabel: 'Continuar',
        finishLabel: 'Personalizar mi perfil',
        skipLabel: 'Saltar',
        onLogoTap: () => context.go('/welcome'),
      );
    }

    final _SlideData slide = _slides[_currentPage];
    final bool isLastPage = _currentPage == _slides.length - 1;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: Stack(
        children: <Widget>[
          Positioned(
            top: -120.h,
            right: -70.w,
            child: _SoftGlow(
              size: 250.r,
              color: AppColors.primary.withValues(alpha: 0.14),
            ),
          ),
          Positioned(
            bottom: -120.h,
            left: -50.w,
            child: _SoftGlow(
              size: 220.r,
              color: AppColors.info.withValues(alpha: 0.08),
            ),
          ),
          SafeArea(
            child: Padding(
              padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 18.h),
              child: Column(
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Image.asset(
                        'assets/logos/logo_secundario.png',
                        width: 140.w,
                        height: 38.h,
                        fit: BoxFit.contain,
                      ),
                      const Spacer(),
                      TextButton(
                        onPressed: () => _completeFlow(personalize: false),
                        child: Text(
                          'Saltar',
                          style: AppTextStyles.poppins(
                            size: 14.sp,
                            weight: FontWeight.w600,
                            color: AppColors.primaryDark,
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 14.h),
                  Expanded(
                    child: PageView.builder(
                      controller: _pageController,
                      itemCount: _slides.length,
                      onPageChanged: (int index) {
                        setState(() {
                          _currentPage = index;
                        });
                      },
                      itemBuilder: (BuildContext context, int index) {
                        return _OnboardingSlide(
                          slide: _slides[index],
                          index: index,
                        );
                      },
                    ),
                  ),
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 260),
                    padding: EdgeInsets.fromLTRB(16.w, 16.h, 16.w, 16.h),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.96),
                      borderRadius: BorderRadius.circular(26.r),
                      boxShadow: <BoxShadow>[
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.05),
                          blurRadius: 18.r,
                          offset: Offset(0, 8.h),
                        ),
                      ],
                    ),
                    child: Column(
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(
                                    slide.highlight,
                                    style: AppTextStyles.poppins(
                                      size: 14.sp,
                                      weight: FontWeight.w700,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  SizedBox(height: 4.h),
                                  Text(
                                    isLastPage
                                        ? 'Ultimo paso antes de entrar al portal.'
                                        : 'Desliza o continua para conocer la experiencia.',
                                    style: AppTextStyles.poppins(
                                      size: 12.sp,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            SizedBox(width: 12.w),
                            Text(
                              '${_currentPage + 1}/${_slides.length}',
                              style: AppTextStyles.poppins(
                                size: 13.sp,
                                weight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 16.h),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List<Widget>.generate(
                            _slides.length,
                            (int index) => _buildIndicator(index),
                          ),
                        ),
                        SizedBox(height: 18.h),
                        SizedBox(
                          width: double.infinity,
                          height: 54.h,
                          child: ElevatedButton(
                            onPressed: _onNext,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: Colors.white,
                              elevation: 0,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(18.r),
                              ),
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: <Widget>[
                                Text(
                                  isLastPage
                                      ? 'Personalizar mi perfil'
                                      : 'Continuar',
                                  style: AppTextStyles.poppins(
                                    size: 15.sp,
                                    weight: FontWeight.w700,
                                    color: Colors.white,
                                  ),
                                ),
                                SizedBox(width: 10.w),
                                Icon(Icons.arrow_forward_rounded, size: 20.sp),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildIndicator(int index) {
    final bool active = index == _currentPage;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      margin: EdgeInsets.only(right: 8.w),
      width: active ? 24.w : 8.w,
      height: 8.h,
      decoration: BoxDecoration(
        color: active ? AppColors.primary : AppColors.border,
        borderRadius: BorderRadius.circular(999.r),
      ),
    );
  }
}

class _OnboardingSlide extends StatelessWidget {
  const _OnboardingSlide({required this.slide, required this.index});

  final _SlideData slide;
  final int index;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      physics: const BouncingScrollPhysics(),
      child: Padding(
        padding: EdgeInsets.symmetric(vertical: 10.h),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            _VisualPanel(
              slide: slide,
              index: index,
            ).animate().fadeIn(duration: 320.ms).slideY(begin: 0.05, end: 0),
            SizedBox(height: 26.h),
            Container(
              padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: AppDecorations.pill,
              ),
              child: Text(
                slide.eyebrow,
                style: AppTextStyles.poppins(
                  size: 11.sp,
                  weight: FontWeight.w700,
                  color: AppColors.primaryDark,
                ),
              ),
            ).animate().fadeIn(delay: 80.ms),
            SizedBox(height: 16.h),
            Text(
              slide.title,
              style: AppTextStyles.poppins(
                size: 30.sp,
                weight: FontWeight.w700,
                color: AppColors.textPrimary,
                height: 1.12,
              ),
            ).animate().fadeIn(delay: 120.ms),
            SizedBox(height: 12.h),
            Text(
              slide.subtitle,
              style: AppTextStyles.poppins(
                size: 14.sp,
                color: AppColors.textSecondary,
                height: 1.45,
              ),
            ).animate().fadeIn(delay: 160.ms),
            SizedBox(height: 22.h),
            Wrap(
              spacing: 10.w,
              runSpacing: 10.h,
              children: slide.metrics
                  .map(
                    (String metric) => Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 14.w,
                        vertical: 10.h,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: AppDecorations.pill,
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Text(
                        metric,
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          weight: FontWeight.w600,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
          ],
        ),
      ),
    );
  }
}

class _VisualPanel extends StatelessWidget {
  const _VisualPanel({required this.slide, required this.index});

  final _SlideData slide;
  final int index;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(20.w),
      decoration: BoxDecoration(
        gradient: index.isEven
            ? AppDecorations.primaryGradient
            : LinearGradient(
                colors: <Color>[AppColors.surface, AppColors.primarySurface],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
        borderRadius: BorderRadius.circular(30.r),
        boxShadow: AppDecorations.glowShadow,
      ),
      child: Column(
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                padding: EdgeInsets.all(12.w),
                decoration: BoxDecoration(
                  color: index.isEven
                      ? Colors.white.withValues(alpha: 0.18)
                      : AppColors.surface,
                  borderRadius: BorderRadius.circular(18.r),
                ),
                child: Icon(
                  slide.icon,
                  size: 26.sp,
                  color: index.isEven ? Colors.white : AppColors.primaryDark,
                ),
              ),
              const Spacer(),
              Container(
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
                decoration: BoxDecoration(
                  color: index.isEven
                      ? Colors.white.withValues(alpha: 0.14)
                      : AppColors.surface,
                  borderRadius: AppDecorations.pill,
                ),
                child: Text(
                  slide.highlight,
                  style: AppTextStyles.poppins(
                    size: 10.5.sp,
                    weight: FontWeight.w700,
                    color: index.isEven ? Colors.white : AppColors.primaryDark,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 26.h),
          if (index == 0) _DiscoverComposition(dark: index.isEven),
          if (index == 1) _ActionsComposition(dark: index.isEven),
          if (index == 2) _TimelineComposition(dark: index.isEven),
          if (index == 3) _SkillsComposition(dark: index.isEven),
        ],
      ),
    );
  }
}

class _DiscoverComposition extends StatelessWidget {
  const _DiscoverComposition({required this.dark});

  final bool dark;

  @override
  Widget build(BuildContext context) {
    final Color panelColor = dark
        ? Colors.white.withValues(alpha: 0.12)
        : AppColors.surface;
    final Color textColor = dark ? Colors.white : AppColors.textPrimary;

    return Column(
      children: <Widget>[
        Row(
          children: <Widget>[
            Expanded(
              child: _MiniStatCard(
                title: 'Match alto',
                value: '92%',
                dark: dark,
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: _MiniStatCard(title: 'Guardadas', value: '12', dark: dark),
            ),
          ],
        ),
        SizedBox(height: 14.h),
        Container(
          width: double.infinity,
          padding: EdgeInsets.all(18.w),
          decoration: BoxDecoration(
            color: panelColor,
            borderRadius: BorderRadius.circular(24.r),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                'Pasantia Soporte Tecnico',
                style: AppTextStyles.poppins(
                  size: 18.sp,
                  weight: FontWeight.w700,
                  color: textColor,
                ),
              ),
              SizedBox(height: 8.h),
              Text(
                'Universidad Americana · Managua',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  color: dark
                      ? Colors.white.withValues(alpha: 0.82)
                      : AppColors.textSecondary,
                ),
              ),
              SizedBox(height: 14.h),
              Wrap(
                spacing: 8.w,
                runSpacing: 8.h,
                children: const <String>['Remoto', 'Ing. Sistemas', 'SQL']
                    .map((String label) => _PanelChip(label: label, dark: true))
                    .toList(),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ActionsComposition extends StatelessWidget {
  const _ActionsComposition({required this.dark});

  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        Row(
          children: <Widget>[
            Expanded(
              child: _ActionTile(
                icon: Icons.bookmark_rounded,
                label: 'Guardar',
                dark: dark,
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: _ActionTile(
                icon: Icons.visibility_rounded,
                label: 'Detalle',
                dark: dark,
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: _ActionTile(
                icon: Icons.send_rounded,
                label: 'Postular',
                dark: dark,
              ),
            ),
          ],
        ),
        SizedBox(height: 14.h),
        Container(
          width: double.infinity,
          padding: EdgeInsets.all(18.w),
          decoration: BoxDecoration(
            color: dark
                ? Colors.white.withValues(alpha: 0.12)
                : AppColors.surface,
            borderRadius: BorderRadius.circular(24.r),
          ),
          child: Row(
            children: <Widget>[
              CircleAvatar(
                radius: 24.r,
                backgroundColor: dark
                    ? Colors.white.withValues(alpha: 0.18)
                    : AppColors.primarySurface,
                child: Icon(
                  Icons.work_outline_rounded,
                  color: dark ? Colors.white : AppColors.primaryDark,
                  size: 22.sp,
                ),
              ),
              SizedBox(width: 14.w),
              Expanded(
                child: Text(
                  'Una experiencia mas clara para decidir rapido y aplicar mejor.',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    color: dark
                        ? Colors.white.withValues(alpha: 0.86)
                        : AppColors.textSecondary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _TimelineComposition extends StatelessWidget {
  const _TimelineComposition({required this.dark});

  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        _TimelineStep(
          title: 'Postulacion enviada',
          subtitle: 'Tu perfil llego a la empresa.',
          active: true,
          dark: dark,
        ),
        SizedBox(height: 12.h),
        _TimelineStep(
          title: 'En revision',
          subtitle: 'Estan evaluando tu match.',
          active: true,
          dark: dark,
        ),
        SizedBox(height: 12.h),
        _TimelineStep(
          title: 'Siguiente accion',
          subtitle: 'Recibe alertas y novedades desde un mismo lugar.',
          active: false,
          dark: dark,
        ),
      ],
    );
  }
}

class _SkillsComposition extends StatelessWidget {
  const _SkillsComposition({required this.dark});

  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        color: dark ? Colors.white.withValues(alpha: 0.12) : AppColors.surface,
        borderRadius: BorderRadius.circular(26.r),
      ),
      child: Column(
        children: <Widget>[
          Wrap(
            spacing: 10.w,
            runSpacing: 10.h,
            children:
                const <String>[
                      'Flutter',
                      'SQL',
                      'Soporte tecnico',
                      'React',
                      'Trabajo en equipo',
                    ]
                    .map(
                      (String value) => _PanelChip(label: value, dark: false),
                    )
                    .toList(),
          ),
          SizedBox(height: 16.h),
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(16.w),
            decoration: BoxDecoration(
              color: dark
                  ? Colors.white.withValues(alpha: 0.10)
                  : AppColors.primarySurface,
              borderRadius: BorderRadius.circular(20.r),
            ),
            child: Text(
              'Tus recomendaciones van a sentirse mas relevantes desde la primera vista.',
              textAlign: TextAlign.center,
              style: AppTextStyles.poppins(
                size: 13.sp,
                weight: FontWeight.w600,
                color: dark ? Colors.white : AppColors.primaryDark,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MiniStatCard extends StatelessWidget {
  const _MiniStatCard({
    required this.title,
    required this.value,
    required this.dark,
  });

  final String title;
  final String value;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: dark ? Colors.white.withValues(alpha: 0.12) : AppColors.surface,
        borderRadius: BorderRadius.circular(22.r),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            title,
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: dark
                  ? Colors.white.withValues(alpha: 0.82)
                  : AppColors.textSecondary,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            value,
            style: AppTextStyles.poppins(
              size: 22.sp,
              weight: FontWeight.w700,
              color: dark ? Colors.white : AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.label,
    required this.dark,
  });

  final IconData icon;
  final String label;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(vertical: 16.h),
      decoration: BoxDecoration(
        color: dark ? Colors.white.withValues(alpha: 0.12) : AppColors.surface,
        borderRadius: BorderRadius.circular(22.r),
      ),
      child: Column(
        children: <Widget>[
          Icon(
            icon,
            size: 20.sp,
            color: dark ? Colors.white : AppColors.primaryDark,
          ),
          SizedBox(height: 8.h),
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 11.sp,
              weight: FontWeight.w600,
              color: dark ? Colors.white : AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _TimelineStep extends StatelessWidget {
  const _TimelineStep({
    required this.title,
    required this.subtitle,
    required this.active,
    required this.dark,
  });

  final String title;
  final String subtitle;
  final bool active;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final Color panelColor = dark
        ? Colors.white.withValues(alpha: 0.12)
        : AppColors.surface;
    final Color dotColor = active ? AppColors.success : AppColors.border;
    final Color titleColor = dark ? Colors.white : AppColors.textPrimary;
    final Color bodyColor = dark
        ? Colors.white.withValues(alpha: 0.84)
        : AppColors.textSecondary;

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: panelColor,
        borderRadius: BorderRadius.circular(22.r),
      ),
      child: Row(
        children: <Widget>[
          Container(
            width: 14.w,
            height: 14.w,
            decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
          ),
          SizedBox(width: 14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w700,
                    color: titleColor,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  subtitle,
                  style: AppTextStyles.poppins(size: 12.sp, color: bodyColor),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PanelChip extends StatelessWidget {
  const _PanelChip({required this.label, required this.dark});

  final String label;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
      decoration: BoxDecoration(
        color: dark ? Colors.white.withValues(alpha: 0.12) : AppColors.surface,
        borderRadius: AppDecorations.pill,
      ),
      child: Text(
        label,
        style: AppTextStyles.poppins(
          size: 11.sp,
          weight: FontWeight.w600,
          color: dark ? Colors.white : AppColors.primaryDark,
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
          gradient: RadialGradient(colors: <Color>[color, Colors.transparent]),
        ),
      ),
    );
  }
}

class _SlideData {
  const _SlideData({
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.highlight,
    required this.icon,
    required this.metrics,
  });

  final String eyebrow;
  final String title;
  final String subtitle;
  final String highlight;
  final IconData icon;
  final List<String> metrics;
}
