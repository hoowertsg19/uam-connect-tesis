import 'dart:math';
import 'package:flutter/material.dart';

class LightDustOverlay extends StatefulWidget {
  final Color color;
  const LightDustOverlay({super.key, required this.color});

  @override
  State<LightDustOverlay> createState() => _LightDustOverlayState();
}

class _LightDustOverlayState extends State<LightDustOverlay>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  final List<_Particle> _particles = [];
  final Random _random = Random();

  @override
  void initState() {
    super.initState();
    _controller =
        AnimationController(vsync: this, duration: const Duration(seconds: 10))
          ..addListener(() {
            _updateParticles();
            setState(() {});
          });

    // Initialize random particles
    for (int i = 0; i < 20; i++) {
      _particles.add(_createParticle());
    }

    _controller.repeat();
  }

  _Particle _createParticle() {
    return _Particle(
      x: _random.nextDouble(), // 0.0 to 1.0 (percent of screen width)
      y: _random.nextDouble(),
      speedX: (_random.nextDouble() - 0.5) * 0.001,
      speedY:
          (_random.nextDouble() - 0.5) * 0.001 - 0.0005, // Slight upward drift
      size: _random.nextDouble() * 3 + 1,
      opacity: _random.nextDouble() * 0.4 + 0.1,
    );
  }

  void _updateParticles() {
    for (var particle in _particles) {
      particle.x += particle.speedX;
      particle.y += particle.speedY;

      // Wrap around screen
      if (particle.y < -0.1) particle.y = 1.1;
      if (particle.y > 1.1) particle.y = -0.1;
      if (particle.x < -0.1) particle.x = 1.1;
      if (particle.x > 1.1) particle.x = -0.1;
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.infinite,
      painter: _DustPainter(particles: _particles, color: widget.color),
    );
  }
}

class _Particle {
  double x, y;
  double speedX, speedY;
  double size;
  double opacity;

  _Particle({
    required this.x,
    required this.y,
    required this.speedX,
    required this.speedY,
    required this.size,
    required this.opacity,
  });
}

class _DustPainter extends CustomPainter {
  final List<_Particle> particles;
  final Color color;

  _DustPainter({required this.particles, required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..style = PaintingStyle.fill;

    for (var p in particles) {
      paint.color = color.withValues(alpha: p.opacity);
      // Removed expensive MaskFilter.blur here for fluid 60fps performance on mobile
      canvas.drawCircle(
        Offset(p.x * size.width, p.y * size.height),
        p.size,
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DustPainter oldDelegate) => true; // Always repaint for animation
}
