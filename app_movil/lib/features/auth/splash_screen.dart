import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'presentation/widgets/uam_connect_mark.dart';
import 'presentation/widgets/brand_logo_data.dart';
import 'presentation/widgets/brand_motion.dart';
import 'presentation/widgets/splash_blueprint.dart';
import 'presentation/widgets/welcome_transition.dart';
import 'presentation/providers/welcome_video_provider.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});
  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(
    vsync: this,
    duration: BrandMotion.drawDuration,
  )..addStatusListener(_onStatus);
  late final _name = BrandMotion.wordmark(_controller);
  late final _caption = BrandMotion.caption(_controller);
  late final _holdName = _controller.drive(
    CurveTween(curve: const Interval(.59, .74, curve: Curves.easeOutCubic)),
  );
  late final _holdCaption = _controller.drive(
    CurveTween(curve: const Interval(.65, .79, curve: Curves.easeOutCubic)),
  );
  late final _namePosition = Tween<Offset>(
    begin: const Offset(0, .15),
    end: Offset.zero,
  ).animate(_name);
  final _brandKey = GlobalKey();
  bool _started = false;
  bool _resourcesReady = false;
  bool _reduceMotion = false;
  bool _animationCompleted = false;
  bool _navigated = false;
  String? _targetLocation;

  @override
  void initState() {
    super.initState();
    unawaited(_resolveTargetLocation());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (_reduceMotion && _resourcesReady) _controller.value = 1;
    if (!_started) {
      _started = true;
      unawaited(_start());
    }
  }

  Future<void> _start() async {
    try {
      await Future.wait([
        precacheImage(uamConnectLogo, context),
        ref.read(brandLogoProvider.future),
        GoogleFonts.pendingFonts([
          AppTextStyles.poppins(weight: FontWeight.w800),
        ]),
      ]);
    } catch (_) {
      // El ProviderScope puede desmontarse durante la precarga.
      if (!mounted) return;
    }
    if (!mounted || _animationCompleted) return;
    _resourcesReady = true;
    if (_reduceMotion) {
      _controller.value = 1;
    } else {
      _controller.forward();
    }
  }

  Future<void> _resolveTargetLocation() async {
    try {
      // La sesión espera la configuración de red en paralelo al movimiento.
      final token = await ref.read(sessionProvider.future);
      if (!mounted) return;
      if (token.isEmpty) unawaited(_warmBackground());
      _targetLocation = token.isEmpty
          ? '/welcome'
          : sessionHomeRouteForToken(token) ?? '/welcome';
      _maybeNavigate();
    } catch (_) {
      // El router conserva la recuperación/reintento de sesión existente.
    }
  }

  Future<void> _warmBackground() async {
    try {
      await ref.read(welcomeVideoReadyProvider.future);
      if (!mounted || _reduceMotion) return;
      // Decodifica fotogramas bajo el splash para revelar video ya en marcha.
      await ref.read(welcomeVideoProvider).play();
    } catch (_) {
      // La portada mantiene su fondo de respaldo si el recurso no está listo.
    }
  }

  void _onStatus(AnimationStatus status) {
    if (status != AnimationStatus.completed) return;
    _animationCompleted = true;
    if (!_reduceMotion && _targetLocation == null && mounted) setState(() {});
    _maybeNavigate();
  }

  void _maybeNavigate() {
    if (_navigated || !_animationCompleted || _targetLocation == null) return;
    _navigated = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final box = _brandKey.currentContext?.findRenderObject() as RenderBox?;
      final arrival = _targetLocation == '/welcome' && box != null
          ? SplashArrival(box.localToGlobal(Offset.zero) & box.size)
          : null;
      context.go(_targetLocation!, extra: arrival);
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final session = ref.watch(sessionProvider);
    final restoring = session.isLoading;
    if (session.asData?.value.isEmpty == true) {
      ref.watch(welcomeVideoReadyProvider);
    }
    final staticBrand =
        _reduceMotion || (_animationCompleted && _targetLocation == null);
    final markSize = (size.shortestSide * .55).clamp(156.0, 230.0);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: Stack(
          fit: StackFit.expand,
          children: [
            if (!_reduceMotion) SplashBlueprint(timeline: _controller),
            SafeArea(
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    UamConnectMark(
                      key: _brandKey,
                      size: markSize,
                      timeline: _controller,
                    ),
                    const SizedBox(height: 20),
                    FadeTransition(
                      opacity: staticBrand
                          ? const AlwaysStoppedAnimation(1.0)
                          : restoring
                          ? _holdName
                          : _name,
                      child: SlideTransition(
                        position: staticBrand
                            ? const AlwaysStoppedAnimation(Offset.zero)
                            : _namePosition,
                        child: Text(
                          'UAM Connect',
                          textAlign: TextAlign.center,
                          style: AppTextStyles.poppins(
                            size: (size.width * .075).clamp(24.0, 32.0),
                            weight: FontWeight.w700,
                            color: const Color(0xFF006B78),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 7),
                    FadeTransition(
                      opacity: staticBrand
                          ? const AlwaysStoppedAnimation(1.0)
                          : restoring
                          ? _holdCaption
                          : _caption,
                      child: Text(
                        'Conectando el talento jaguar',
                        textAlign: TextAlign.center,
                        style: AppTextStyles.poppins(
                          size: 11.5,
                          color: const Color(0xFF6B8186),
                          letterSpacing: .25,
                        ),
                      ),
                    ),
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
