import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

/// Splash y portada comparten el recurso: la primera imagen se carga mientras
/// se dibuja la marca. Al salir de ambas pantallas se libera el controlador.
final welcomeVideoProvider = Provider.autoDispose<VideoPlayerController>((ref) {
  final controller = VideoPlayerController.asset('assets/videos/fondo_uam.mp4');
  ref.onDispose(() => unawaited(controller.dispose()));
  return controller;
});

final welcomeVideoReadyProvider = FutureProvider.autoDispose<void>((ref) async {
  final controller = ref.watch(welcomeVideoProvider);
  await controller.initialize();
  await controller.setVolume(0);
  await controller.setLooping(true);
});
