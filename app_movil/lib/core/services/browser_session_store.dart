import 'dart:convert';
import 'dart:math';
import 'session_store_contract.dart';

/// D02: un único registro por pestaña y una marca de control SIN credenciales.
/// La marca en window.name sobrevive al refresh aunque Web Storage esté denegado.
/// Se invalida ANTES de borrar: un registro residual no puede restaurarse.
/// No es una defensa contra JavaScript malicioso del mismo origen (XSS).
class BrowserSessionStore implements SessionStore {
  BrowserSessionStore({
    required this.readRecord,
    required this.writeRecord,
    required this.removeRecord,
    required this.readControl,
    required this.writeControl,
    required this.retireLegacy,
    String Function()? newBinding,
  }) : _newBinding = newBinding ?? _randomBinding;

  static const key = 'uam.session.v2';
  static const controlPrefix = 'uam.session.v2:';
  final String? Function() readRecord;
  final void Function(String) writeRecord;
  final void Function() removeRecord;
  final String Function() readControl;
  final void Function(String) writeControl;
  final void Function() retireLegacy;
  final String Function() _newBinding;

  static String _randomBinding() {
    final random = Random.secure();
    return base64UrlEncode(List<int>.generate(24, (_) => random.nextInt(256)));
  }

  void _invalidate() {
    writeControl('');
    if (readControl().isNotEmpty) throw const SessionStorageUnavailable();
  }

  void _remove() {
    removeRecord();
    if (readRecord() != null) throw const SessionStorageUnavailable();
  }

  @override
  Future<String?> read() async {
    try {
      // Nunca descifrar, reutilizar o copiar JWT del almacenamiento anterior.
      retireLegacy();
      final raw = readRecord();
      if (raw == null) return null;
      Map? record;
      try {
        final decoded = jsonDecode(raw);
        if (decoded is Map) record = decoded;
      } catch (_) {
        // Registro incompleto/corrupto: descartar, no recuperar parcialmente.
      }
      final binding = record?['binding'];
      final token = record?['jwt'];
      if (record?['v'] != 2 ||
          binding is! String ||
          !RegExp(r'^[A-Za-z0-9_-]{32}$').hasMatch(binding) ||
          readControl() != '$controlPrefix$binding' ||
          token is! String ||
          token.isEmpty) {
        _invalidate();
        _remove();
        return null;
      }
      return token;
    } catch (_) {
      throw const SessionStorageUnavailable();
    }
  }

  @override
  Future<void> write(String token) async {
    try {
      // Invalida la cuenta previa incluso si la siguiente escritura falla.
      _invalidate();
      retireLegacy();
      if (token.isEmpty) {
        _remove();
        return;
      }
      final binding = _newBinding();
      final encoded = jsonEncode({'v': 2, 'binding': binding, 'jwt': token});
      writeRecord(encoded);
      if (readRecord() != encoded) throw const SessionStorageUnavailable();
      writeControl('$controlPrefix$binding');
      if (readControl() != '$controlPrefix$binding') {
        throw const SessionStorageUnavailable();
      }
    } catch (_) {
      // No conservar la sesión anterior en memoria tras una escritura fallida.
      throw const SessionStorageUnavailable();
    }
  }

  @override
  Future<void> delete() async {
    var failed = false;
    try {
      _invalidate();
    } catch (_) {
      failed = true;
    }
    try {
      _remove();
    } catch (_) {
      failed = true;
    }
    try {
      retireLegacy();
    } catch (_) {
      failed = true;
    }
    // Intentar ambos mecanismos aunque uno esté denegado. Sin borrado confirmado
    // no anunciar éxito; la marca inválida impide reutilizar un registro residual.
    if (failed) throw const SessionStorageUnavailable();
  }
}
