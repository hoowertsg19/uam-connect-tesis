import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/api_config.dart';

/// Comparte la inicialización entre la app y la sesión sin bloquear el dibujo.
final startupProvider = FutureProvider<void>((ref) async {
  await ApiConfig.determineBaseUrl();
});
