/// Único puerto de persistencia del JWT; la copia de trabajo vive en SessionNotifier.
abstract interface class SessionStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> delete();
}

/// Error público sin excepciones del navegador, valores ni credenciales.
class SessionStorageUnavailable implements Exception {
  const SessionStorageUnavailable();
}
