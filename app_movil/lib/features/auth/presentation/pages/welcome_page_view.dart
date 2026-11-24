import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/welcome_video_provider.dart';
import '../widgets/v2_public_welcome.dart';
import 'welcome_screen.dart';
import 'about_us_screen.dart';

/// Root widget for the Welcome/AboutUs vertical PageView.
/// Mantiene el video precargado por el splash y el desplazamiento del fondo.
class WelcomePageView extends ConsumerStatefulWidget {
  const WelcomePageView({super.key});

  @override
  ConsumerState<WelcomePageView> createState() => _WelcomePageViewState();
}

class _WelcomePageViewState extends ConsumerState<WelcomePageView> {
  final PageController _pageController = PageController();
  late VideoPlayerController _videoController;
  double _scrollOffset = 0.0;
  bool _reduceMotion = false;

  @override
  void initState() {
    super.initState();
    if (kIsWeb) return;

    _videoController = ref.read(welcomeVideoProvider);
    _initializeBackground();

    // Listen to page scroll for parallax
    _pageController.addListener(_onScroll);
  }

  Future<void> _initializeBackground() async {
    try {
      await ref.read(welcomeVideoReadyProvider.future);
      if (!mounted) return;
      setState(() {});
      if (!_reduceMotion) await _videoController.play();
    } catch (error) {
      debugPrint('No se pudo cargar el fondo: $error');
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (kIsWeb) return;
    if (_videoController.value.isInitialized) {
      if (_reduceMotion) {
        _videoController.pause();
      } else {
        _videoController.play();
      }
    }
  }

  void _onScroll() {
    if (_pageController.hasClients) {
      setState(() => _scrollOffset = _pageController.page ?? 0);
    }
  }

  void _scrollToPage(int page) {
    if (_reduceMotion) {
      _pageController.jumpToPage(page);
      return;
    }
    _pageController.animateToPage(
      page,
      duration: const Duration(milliseconds: 600),
      curve: Curves.easeInOut,
    );
  }

  @override
  void dispose() {
    _pageController.removeListener(_onScroll);
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2PublicLandingView(
        onEnterRoleSelection: () => context.push('/role-selection'),
        onSelectParticipant: () => context.push('/student-welcome'),
        onSelectCompany: () => context.push('/company-welcome'),
      );
    }
    ref.watch(welcomeVideoReadyProvider);
    final screenHeight = MediaQuery.of(context).size.height;

    return Scaffold(
      body: Stack(
        children: [
          // ── Persistent video background with parallax ──
          if (_videoController.value.isInitialized)
            Transform.translate(
              offset: Offset(
                0,
                _reduceMotion ? 0 : -_scrollOffset * screenHeight * 0.3,
              ),
              child: SizedBox(
                width: MediaQuery.of(context).size.width,
                height: screenHeight * 1.3, // extra height for parallax travel
                child: FittedBox(
                  fit: BoxFit.cover,
                  child: SizedBox(
                    width: _videoController.value.size.width,
                    height: _videoController.value.size.height,
                    child: VideoPlayer(_videoController),
                  ),
                ),
              ),
            )
          else
            const ColoredBox(color: Color(0xFF1E1E1E)),

          // ── Sophisticated Rim Lighting (Screen Edges) ──
          IgnorePointer(
            child: Container(
              decoration: BoxDecoration(
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.15),
                  width: 1.0,
                ),
                gradient: RadialGradient(
                  center: Alignment.center,
                  radius: 1.5,
                  colors: [
                    Colors.transparent,
                    Colors.white.withValues(alpha: 0.03),
                  ],
                  stops: const [0.8, 1.0],
                ),
              ),
            ),
          ),

          // ── PageView (overlay screens) ──
          PageView(
            controller: _pageController,
            scrollDirection: Axis.vertical,
            children: [
              WelcomeScreen(onScrollDown: () => _scrollToPage(1)),
              AboutUsScreen(onScrollUp: () => _scrollToPage(0)),
            ],
          ),
        ],
      ),
    );
  }
}
