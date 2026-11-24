import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import '../widgets/auth_entrance.dart';
import '../widgets/auth_workspace.dart';

class RoleSelectionScreen extends StatelessWidget {
  const RoleSelectionScreen({super.key});

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) return _buildWeb(context);
    final viewport = MediaQuery.sizeOf(context);
    final compact = viewport.height < 700;
    final heroHeight = compact
        ? (viewport.height * .34).clamp(180.0, 235.0)
        : (viewport.height * .40).clamp(210.0, 390.0);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: const Color(0xFFF8FCFD),
        body: Stack(
          children: [
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: heroHeight,
              child: Image.asset(
                'assets/images/role_campus.png',
                fit: BoxFit.cover,
                alignment: const Alignment(0, .05),
              ),
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: 130 + MediaQuery.paddingOf(context).top,
              child: const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Color(0xFFE8F9FF),
                      Color(0xDDE8F9FF),
                      Color(0x00E8F9FF),
                    ],
                    stops: [0, .55, 1],
                  ),
                ),
              ),
            ),
            LayoutBuilder(
              builder: (context, constraints) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Column(
                        children: [
                          SizedBox(height: heroHeight - 32),
                          ClipPath(
                            clipper: const _PanelClipper(),
                            child: Container(
                              color: const Color(0xFFF8FCFD),
                              padding: EdgeInsets.fromLTRB(
                                24,
                                compact ? 38 : 54,
                                24,
                                16,
                              ),
                              child: Center(
                                child: ConstrainedBox(
                                  constraints: const BoxConstraints(
                                    maxWidth: 460,
                                  ),
                                  child: AuthEntrance(
                                    child: Column(
                                      children: [
                                        AuthEntranceItem(
                                          order: 0,
                                          child: Stack(
                                            clipBehavior: Clip.none,
                                            children: [
                                              Padding(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 16,
                                                    ),
                                                child: Column(
                                                  children: [
                                                    Text(
                                                      '¿Cómo quieres',
                                                      textAlign:
                                                          TextAlign.center,
                                                      style: AppTextStyles
                                                          .pageTitle
                                                          .copyWith(
                                                            fontSize: compact
                                                                ? 28
                                                                : 32,
                                                            color: const Color(
                                                              0xFF004D60,
                                                            ),
                                                          ),
                                                    ),
                                                    Text(
                                                      'ingresar?',
                                                      textAlign:
                                                          TextAlign.center,
                                                      style: AppTextStyles
                                                          .pageTitle
                                                          .copyWith(
                                                            fontSize: compact
                                                                ? 28
                                                                : 32,
                                                            color: const Color(
                                                              0xFF00AFB8,
                                                            ),
                                                          ),
                                                    ),
                                                    const SizedBox(height: 3),
                                                    CustomPaint(
                                                      size: const Size(130, 8),
                                                      painter: _TitleAccent(
                                                        underline: true,
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                              const Positioned(
                                                right: -4,
                                                top: -18,
                                                child: CustomPaint(
                                                  size: Size(36, 30),
                                                  painter: _TitleAccent(),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(height: 14),
                                        AuthEntranceItem(
                                          order: 1,
                                          child: Text(
                                            'Elige tu perfil y accede a oportunidades,\ntalento y crecimiento en la UAM.',
                                            textAlign: TextAlign.center,
                                            style: AppTextStyles.poppins(
                                              size: 14,
                                              color: const Color(0xFF42536A),
                                              height: 1.4,
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 22),
                                        AuthEntranceItem(
                                          order: 2,
                                          child: _RoleButton(
                                            label: 'Participante UAM',
                                            description:
                                                'Estudiantes y egresados UAM',
                                            icon: Icons.school_outlined,
                                            onPressed: () =>
                                                context.push('/login'),
                                          ),
                                        ),
                                        const SizedBox(height: 14),
                                        AuthEntranceItem(
                                          order: 3,
                                          child: _RoleButton(
                                            label: 'Empresa',
                                            description:
                                                'Publica vacantes y encuentra talento',
                                            icon:
                                                Icons.business_center_outlined,
                                            onPressed: () =>
                                                context.push('/company-login'),
                                          ),
                                        ),
                                        if (kDebugMode) ...[
                                          const SizedBox(height: 14),
                                          const Center(
                                            child: DevConnectionTriggerChip(),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(
                        height:
                            (compact ? 90 : 130) +
                            MediaQuery.paddingOf(context).bottom,
                        child: Stack(
                          children: [
                            const Positioned.fill(
                              child: CustomPaint(painter: _FooterWaves()),
                            ),
                            Align(
                              alignment: Alignment.topCenter,
                              child: Padding(
                                padding: const EdgeInsets.only(top: 12),
                                child: Image.asset(
                                  'assets/logos/uamletras.png',
                                  width: 82,
                                  height: 30,
                                  fit: BoxFit.contain,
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
            ),
            SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Row(
                  children: [
                    Material(
                      color: const Color(0xCDE9FBFF),
                      shape: const CircleBorder(),
                      elevation: 2,
                      shadowColor: const Color(0x22006C7A),
                      child: IconButton(
                        tooltip: 'Volver',
                        color: const Color(0xFF006E7C),
                        onPressed: () => context.popOrGo('/welcome'),
                        icon: const Icon(Icons.arrow_back_rounded),
                      ),
                    ),
                    Expanded(
                      child: Center(
                        heightFactor: 1,
                        child: Image.asset(
                          'assets/logos/logo_secundario.png',
                          width: 180,
                          height: 92,
                          fit: BoxFit.cover,
                        ),
                      ),
                    ),
                    const SizedBox(width: 48),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildWeb(BuildContext context) => WebRoleSelectionView(
    onSelectParticipant: () => context.push('/login'),
    onSelectCompany: () => context.push('/company-login'),
    onBack: () => context.popOrGo('/welcome'),
  );
}

class _RoleButton extends StatelessWidget {
  const _RoleButton({
    required this.label,
    required this.description,
    required this.icon,
    required this.onPressed,
  });
  final String label;
  final String description;
  final IconData icon;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      borderRadius: AppDecorations.authButton,
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFFF0FBFD), Color(0xFFE5F5F8)],
      ),
      border: Border.all(color: const Color(0xFFCEEAF0), width: 1.3),
    ),
    child: Material(
      color: Colors.transparent,
      borderRadius: AppDecorations.authButton,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: AppDecorations.authButton,
        onTap: onPressed,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 80),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(icon, color: const Color(0xFF00A5B1), size: 30),
                Container(
                  width: 1,
                  height: 38,
                  margin: const EdgeInsets.symmetric(horizontal: 16),
                  color: const Color(0xFFD2E8ED),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        label,
                        style: AppTextStyles.poppins(
                          size: 16,
                          weight: FontWeight.w700,
                          color: const Color(0xFF004D60),
                          height: 1.2,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        description,
                        style: AppTextStyles.poppins(
                          size: 12,
                          color: const Color(0xFF42536A),
                          height: 1.25,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                const Icon(
                  Icons.chevron_right_rounded,
                  color: Color(0xFF008A98),
                  size: 24,
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _PanelClipper extends CustomClipper<Path> {
  const _PanelClipper();
  @override
  Path getClip(Size size) => Path()
    ..moveTo(0, 20)
    ..cubicTo(size.width * .25, -35, size.width * .44, 66, size.width, 8)
    ..lineTo(size.width, size.height)
    ..lineTo(0, size.height)
    ..close();
  @override
  bool shouldReclip(_PanelClipper oldClipper) => false;
}

class _TitleAccent extends CustomPainter {
  const _TitleAccent({this.underline = false});
  final bool underline;
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFF12B9C1)
      ..style = PaintingStyle.stroke
      ..strokeWidth = underline ? 3 : 4
      ..strokeCap = StrokeCap.round;
    if (underline) {
      canvas.drawPath(
        Path()
          ..moveTo(4, 5)
          ..quadraticBezierTo(size.width * .5, 0, size.width - 4, 5),
        paint,
      );
    } else {
      canvas.drawLine(const Offset(6, 10), const Offset(5, 2), paint);
      canvas.drawLine(const Offset(17, 14), const Offset(22, 7), paint);
      canvas.drawLine(const Offset(23, 24), const Offset(32, 22), paint);
    }
  }

  @override
  bool shouldRepaint(_TitleAccent oldDelegate) =>
      underline != oldDelegate.underline;
}

class _FooterWaves extends CustomPainter {
  const _FooterWaves();
  @override
  void paint(Canvas canvas, Size s) {
    canvas.drawPath(
      Path()
        ..moveTo(0, s.height * .55)
        ..cubicTo(
          s.width * .32,
          s.height * .60,
          s.width * .48,
          s.height * .12,
          s.width,
          s.height * .25,
        )
        ..lineTo(s.width, s.height)
        ..lineTo(0, s.height)
        ..close(),
      Paint()..color = const Color(0xFF9BE9F0),
    );
    canvas.drawPath(
      Path()
        ..moveTo(0, s.height * .32)
        ..cubicTo(
          s.width * .40,
          s.height * .42,
          s.width * .42,
          s.height * .90,
          s.width,
          s.height * .52,
        )
        ..lineTo(s.width, s.height)
        ..lineTo(0, s.height)
        ..close(),
      Paint()..color = const Color(0xFF0097A7),
    );
    canvas.drawPath(
      Path()
        ..moveTo(0, s.height)
        ..cubicTo(
          s.width * .40,
          s.height * .75,
          s.width * .72,
          s.height * .45,
          s.width,
          s.height * .37,
        )
        ..lineTo(s.width, s.height)
        ..close(),
      Paint()..color = const Color(0xFF00BDCB),
    );
  }

  @override
  bool shouldRepaint(_FooterWaves oldDelegate) => false;
}
