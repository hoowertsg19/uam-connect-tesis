import 'package:web/web.dart' as web;
import 'browser_session_store.dart';
import 'session_store_contract.dart';

SessionStore createSessionStore() => BrowserSessionStore(
  readRecord: () => web.window.sessionStorage.getItem(BrowserSessionStore.key),
  writeRecord: (value) =>
      web.window.sessionStorage.setItem(BrowserSessionStore.key, value),
  removeRecord: () =>
      web.window.sessionStorage.removeItem(BrowserSessionStore.key),
  readControl: () => web.window.name,
  writeControl: (value) => web.window.name = value,
  retireLegacy: () {
    // Prefijo confirmado en flutter_secure_storage_web 1.2.1. No deleteAll:
    // conserva borradores por dueño, preferencias y datos del panel Next.js.
    final storage = web.window.localStorage;
    for (final key in const [
      'FlutterSecureStorage.company_jwt',
      'company_jwt',
    ]) {
      storage.removeItem(key);
      if (storage.getItem(key) != null) {
        throw const SessionStorageUnavailable();
      }
    }
  },
);
