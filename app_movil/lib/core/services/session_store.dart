import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'session_store_contract.dart';
import 'session_store_native.dart'
    if (dart.library.js_interop) 'session_store_web.dart'
    as platform;
export 'session_store_contract.dart';
export 'session_store_native.dart' show LegacySessionStore;

// CV y SessionNotifier comparten adaptador; no hay segunda caché de JWT.
final SessionStore currentSessionStore = platform.createSessionStore();
final sessionStoreProvider = Provider<SessionStore>(
  (ref) => currentSessionStore,
);
