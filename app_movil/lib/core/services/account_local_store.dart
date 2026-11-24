import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Datos locales vinculados a un dueño capturado; nunca lee claves globales legacy.
class AccountLocalStore {
  AccountLocalStore({
    required this.ownerId,
    required this.isCurrent,
    Future<String?> Function(String)? read,
    Future<void> Function(String, String)? write,
    Future<void> Function(String)? remove,
  }) : _read = read ?? ((key) => _storage.read(key: key)),
       _write =
           write ?? ((key, value) => _storage.write(key: key, value: value)),
       _remove = remove ?? ((key) => _storage.delete(key: key));
  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );
  final String ownerId;
  final bool Function() isCurrent;
  final Future<String?> Function(String) _read;
  final Future<void> Function(String, String) _write;
  final Future<void> Function(String) _remove;
  String _key(String name) =>
      'company.local.v2.${Uri.encodeComponent(ownerId)}.$name';
  bool get available => ownerId.isNotEmpty && isCurrent();
  Future<String?> read(String name) async {
    if (!available) return null;
    try {
      final raw = await _read(_key(name));
      if (!available || raw == null) return null;
      final envelope = jsonDecode(raw);
      if (envelope is! Map || envelope['owner'] != ownerId) return null;
      return envelope['value'] is String ? envelope['value'] as String : null;
    } catch (_) {
      return null;
    }
  }

  Future<bool> write(String name, String value) async {
    if (!available) return false;
    try {
      await _write(_key(name), jsonEncode({'owner': ownerId, 'value': value}));
      return available;
    } catch (_) {
      return false;
    }
  }

  Future<void> remove(String name) async {
    if (!available) return;
    try {
      await _remove(_key(name));
    } catch (_) {
      /* Sin datos en logs. */
    }
  }
}
