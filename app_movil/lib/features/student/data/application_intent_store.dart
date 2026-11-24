import 'dart:convert';
import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApplicationIntent {
  final String id;
  final String jobVersionId;
  const ApplicationIntent(this.id, this.jobVersionId);
}

class PendingApplicationIntent {
  const PendingApplicationIntent(this.jobId, this.intent);
  final String jobId;
  final ApplicationIntent? intent;
}

/// Solo metadatos de operación. Nunca persiste archivos, token ni datos de perfil.
class ApplicationIntentStore {
  final Future<String?> Function(String) read;
  final Future<void> Function(String, String) write;
  final Future<void> Function(String) remove;
  final Future<Map<String, String>> Function()? readAll;
  final Map<String, Future<ApplicationIntent>> _pending = {};
  ApplicationIntentStore({
    required this.read,
    required this.write,
    required this.remove,
    this.readAll,
  });
  factory ApplicationIntentStore.secure() {
    const storage = FlutterSecureStorage(
      aOptions: AndroidOptions(encryptedSharedPreferences: true),
    );
    return ApplicationIntentStore(
      read: (key) => storage.read(key: key),
      write: (key, value) => storage.write(key: key, value: value),
      remove: (key) => storage.delete(key: key),
      readAll: () => storage.readAll(),
    );
  }
  String _key(String userId, String jobId) =>
      'application_intent_${userId}_$jobId';
  Future<List<PendingApplicationIntent>> listForUser(String userId) async {
    final all = await readAll?.call() ?? {};
    final prefix = 'application_intent_${userId}_';
    return all.entries.where((entry) => entry.key.startsWith(prefix)).map((
      entry,
    ) {
      final jobId = entry.key.substring(prefix.length);
      try {
        final data = jsonDecode(entry.value) as Map<String, dynamic>;
        final id = data['id'] as String;
        final version = data['jobVersionId'] as String;
        if (id.isEmpty || version.isEmpty || jobId.isEmpty) {
          throw const FormatException();
        }
        return PendingApplicationIntent(jobId, ApplicationIntent(id, version));
      } catch (_) {
        return PendingApplicationIntent(jobId, null);
      }
    }).toList();
  }

  Future<ApplicationIntent> begin(String userId, String jobId, String version) {
    final key = _key(userId, jobId);
    return _pending.putIfAbsent(key, () => _restoreOrCreate(key, version));
  }

  Future<ApplicationIntent> _restoreOrCreate(String key, String version) async {
    final raw = await read(key);
    if (raw != null) {
      final data = jsonDecode(raw) as Map<String, dynamic>;
      return ApplicationIntent(
        data['id'] as String,
        data['jobVersionId'] as String,
      );
    }
    final random = Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    final id =
        '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
    await write(key, jsonEncode({'id': id, 'jobVersionId': version}));
    return ApplicationIntent(id, version);
  }

  Future<ApplicationIntent?> existing(String userId, String jobId) async {
    final raw = await read(_key(userId, jobId));
    if (raw == null) return null;
    final data = jsonDecode(raw) as Map<String, dynamic>;
    return ApplicationIntent(
      data['id'] as String,
      data['jobVersionId'] as String,
    );
  }

  Future<void> finish(String userId, String jobId) async {
    final key = _key(userId, jobId);
    await remove(key);
    _pending.remove(key);
  }
}
