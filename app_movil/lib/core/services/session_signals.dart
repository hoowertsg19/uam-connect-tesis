import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'session_signals_stub.dart'
    if (dart.library.js_interop) 'session_signals_web.dart'
    as platform;

/// Sólo una señal de invalidación. Nunca contiene identidad, JWT o documentos.
abstract interface class SessionSignals {
  Stream<void> get changes;
  void notifyChange();
  void dispose();
}

final sessionSignalsProvider = Provider<SessionSignals>((ref) {
  final signals = platform.createSessionSignals();
  ref.onDispose(signals.dispose);
  return signals;
});
