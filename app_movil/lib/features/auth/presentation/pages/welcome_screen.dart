import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import '../widgets/auth_entrance.dart';
import '../widgets/uam_connect_mark.dart';

/// Conserva la portada y sus acciones; el video se revela después del zoom del splash.
class WelcomeScreen extends StatelessWidget {
  final VoidCallback onScrollDown;
  const WelcomeScreen({super.key, required this.onScrollDown});
  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final markSize = (size.height * .20).clamp(100.0, 180.0);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: AuthEntrance(
        followRoute: true,
        duration: const Duration(milliseconds: 1400),
        child: Stack(
          fit: StackFit.expand,
          children: [
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    AppColors.primaryDark.withValues(alpha: .6),
                    AppColors.primary.withValues(alpha: .3),
                    Colors.black.withValues(alpha: .85),
                  ],
                  stops: const [0, .4, 1],
                ),
              ),
            ),
            SafeArea(
              child: CustomScrollView(
                physics: const BouncingScrollPhysics(),
                slivers: [
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 24),
                      child: Column(
                        children: [
                          const Spacer(flex: 2),
                          AuthEntranceItem(
                            order: 0,
                            interval: const Interval(
                              0,
                              .48,
                              curve: Curves.easeOutCubic,
                            ),
                            distance: 24,
                            child: Text(
                              'UAM\nConnect',
                              textAlign: TextAlign.center,
                              style: AppTextStyles.poppins(
                                color: Colors.white,
                                size: (size.width * .112).clamp(32.0, 48.0),
                                weight: FontWeight.w800,
                                height: 1.04,
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                          AuthEntranceItem(
                            order: 1,
                            interval: const Interval(
                              .13,
                              .61,
                              curve: Curves.easeOutCubic,
                            ),
                            distance: 20,
                            child: Text(
                              'Conectando el talento jaguar\ncon las mejores oportunidades.',
                              textAlign: TextAlign.center,
                              style: AppTextStyles.poppins(
                                size: 14,
                                color: Colors.white.withValues(alpha: .85),
                                height: 1.4,
                                letterSpacing: .5,
                              ),
                            ),
                          ),
                          const SizedBox(height: 24),
                          AuthEntranceItem(
                            order: 2,
                            interval: const Interval(
                              .26,
                              .74,
                              curve: Curves.easeOutCubic,
                            ),
                            distance: 18,
                            beginScale: .94,
                            child: UamConnectMark(size: markSize),
                          ),
                          const SizedBox(height: 28),
                          AuthEntranceItem(
                            order: 3,
                            interval: const Interval(
                              .39,
                              .87,
                              curve: Curves.easeOutCubic,
                            ),
                            distance: 16,
                            beginScale: .98,
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(maxWidth: 300),
                              child: SizedBox(
                                width: double.infinity,
                                child: DecoratedBox(
                                  decoration: BoxDecoration(
                                    borderRadius: AppDecorations.authButton,
                                    gradient: AppDecorations.primaryGradient,
                                    boxShadow: AppDecorations.glowShadow,
                                  ),
                                  child: Material(
                                    color: Colors.transparent,
                                    child: InkWell(
                                      borderRadius: AppDecorations.authButton,
                                      onTap: () =>
                                          context.push('/role-selection'),
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 32,
                                          vertical: 16,
                                        ),
                                        child: Text(
                                          'Ingresar',
                                          textAlign: TextAlign.center,
                                          style: AppTextStyles.poppins(
                                            size: 16,
                                            weight: FontWeight.w600,
                                            color: Colors.white,
                                            letterSpacing: 1,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const Spacer(flex: 2),
                          AuthEntranceItem(
                            order: 4,
                            interval: const Interval(
                              .52,
                              1,
                              curve: Curves.easeOutCubic,
                            ),
                            distance: 12,
                            child: TextButton(
                              onPressed: onScrollDown,
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.keyboard_arrow_down,
                                    color: AppColors.primaryLight,
                                    size: 32,
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    'SOBRE NOSOTROS',
                                    style: AppTextStyles.poppins(
                                      size: 10,
                                      color: Colors.white,
                                      letterSpacing: 1.5,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 24),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (kDebugMode)
              const Positioned(
                top: 0,
                right: 0,
                child: SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
                    child: DevConnectionTriggerChip(darkSurface: true),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
