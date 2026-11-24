import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'session_store_contract.dart';

SessionStore createSessionStore() => const LegacySessionStore();

/// Una sola escritura segura publica el par rotado en Android e iOS.
class LegacySessionStore implements SessionStore {
  const LegacySessionStore();
  static const _key = 'company_jwt';
  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );
  static final _rotations = StreamController<(String, String)>.broadcast();
  static Stream<(String, String)> get rotations => _rotations.stream;
  static Future<void> _tail = Future.value();

  Future<T> _exclusive<T>(Future<T> Function() action) async {
    final previous = _tail;
    final done = Completer<void>();
    _tail = done.future;
    await previous;
    try {
      return await action();
    } finally {
      done.complete();
    }
  }

  Future<Map<String, dynamic>> _record() async {
    final raw = await _storage.read(key: _key);
    if (raw == null) return {};
    if (!raw.startsWith('{')) return {'token': raw};
    return jsonDecode(raw) as Map<String, dynamic>;
  }

  @override
  Future<String?> read() async => (await _record())['token'] as String?;

  @override
  Future<void> write(String token) => _exclusive(() async {
    if (await read() != token) await _storage.write(key: _key, value: token);
  });

  @override
  Future<void> delete() => _exclusive(() => _storage.delete(key: _key));

  Future<void> savePair(String token, String refresh, String origin) =>
      _exclusive(() => _save(token, refresh, origin));

  Future<void> _save(String token, String refresh, String origin) =>
      _storage.write(
        key: _key,
        value: jsonEncode({
          'token': token,
          'refreshToken': refresh,
          'origin': origin,
        }),
      );

  static Map<String, dynamic> _claims(String token) {
    try {
      return jsonDecode(
            utf8.decode(
              base64Url.decode(base64Url.normalize(token.split('.')[1])),
            ),
          )
          as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }

  static bool hasSession(String token) => _claims(token)['sid'] is String;

  Future<String> accessFor(String requested, String base, Dio transport) =>
      _exclusive(() async {
        final record = await _record();
        final current = record['token'] as String?;
        final refresh = record['refreshToken'] as String?;
        if (current == null || refresh == null) {
          return requested;
        }
        final claims = _claims(current);
        if (requested != current &&
            (claims['sid'] == null ||
                _claims(requested)['sid'] != claims['sid'])) {
          return requested;
        }
        if (record['origin'] != base) throw const SessionStorageUnavailable();
        final exp = claims['exp'];
        if (exp is int &&
            exp > DateTime.now().millisecondsSinceEpoch ~/ 1000 + 30) {
          return current;
        }
        final response = await transport.post(
          'auth/refresh',
          data: {'refreshToken': refresh},
          options: Options(headers: {'Authorization': 'Bearer $current'}),
        );
        final pair = response.data['data'];
        final token = pair['token'] as String;
        final next = pair['refreshToken'] as String;
        if (next.isEmpty ||
            claims['sid'] == null ||
            _claims(token)['sid'] != claims['sid']) {
          throw const SessionStorageUnavailable();
        }
        await _save(token, next, base);
        _rotations.add((current, token));
        if (defaultTargetPlatform == TargetPlatform.android ||
            defaultTargetPlatform == TargetPlatform.iOS) {
          await const MethodChannel(
            'uam_connect/cv_opener',
          ).invokeMethod<void>('setSession', {'token': token});
        }
        return token;
      });

  Future<void> revoke(String base, Dio transport) => _exclusive(() async {
    final record = await _record();
    if (record['refreshToken'] == null || record['origin'] != base) return;
    try {
      await transport.post(
        'auth/logout',
        data: {'refreshToken': record['refreshToken']},
        options: Options(
          headers: {'Authorization': 'Bearer ${record["token"]}'},
        ),
      );
    } on DioException catch (error) {
      if (error.response?.statusCode != 401) rethrow;
    }
  });
}
