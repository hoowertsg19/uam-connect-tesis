import 'dart:math';
import 'package:flutter/material.dart';

class NetworkTexturePainter extends CustomPainter {
  final Color color;
  final double density; // How many nodes
  final double maxDistance; // Max connect distance
  final int seed;

  NetworkTexturePainter({
    required this.color,
    this.density = 40.0,
    this.maxDistance = 120.0,
    this.seed = 42,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final random = Random(seed);
    final paint = Paint()
      ..color = color
      ..strokeWidth = 0.5
      ..style = PaintingStyle.fill;

    // Generate random nodes
    int nodeCount = ((size.width * size.height) / (10000 / density)).round();
    List<Offset> nodes = [];

    for (int i = 0; i < nodeCount; i++) {
      nodes.add(
        Offset(
          random.nextDouble() * size.width,
          random.nextDouble() * size.height,
        ),
      );
    }

    // Draw lines between close nodes
    for (int i = 0; i < nodes.length; i++) {
      for (int j = i + 1; j < nodes.length; j++) {
        double distance = (nodes[i] - nodes[j]).distance;
        if (distance < maxDistance) {
          // Opacity fades based on distance
          double lineOpacity = 1.0 - (distance / maxDistance);
          paint.color = color.withValues(alpha: lineOpacity * color.a);
          canvas.drawLine(nodes[i], nodes[j], paint);
        }
      }
    }

    // Draw the nodes
    paint.color = color;
    for (var node in nodes) {
      canvas.drawCircle(node, 1.2, paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
