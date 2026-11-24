import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum ProfilePhotoTarget { participant, company }

/// Recupera la selección de Android sin transferirla a otra cuenta.
class ProfilePhotoPicker {
  ProfilePhotoPicker({ImagePicker? picker}) : _picker = picker ?? ImagePicker();

  static final instance = ProfilePhotoPicker();
  static const _pendingKey = 'profile_photo.pending_picker.v1';
  final ImagePicker _picker;
  Future<void>? _recovery;
  ({String owner, String target, XFile file})? _recovered;
  bool _picking = false;

  bool get _android =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> recoverAtStartup() => _recovery ??= _recover();

  Future<void> _recover() async {
    if (!_android) return;
    try {
      final preferences = await SharedPreferences.getInstance();
      final marker = preferences.getString(_pendingKey);
      final cleared = marker == null || await preferences.remove(_pendingKey);
      final lost = await _picker.retrieveLostData();
      if (marker == null || !cleared) return;
      final file = lost.files?.firstOrNull;
      if (lost.exception != null || file == null) return;
      final pending = jsonDecode(marker);
      if (pending is Map<String, dynamic> &&
          pending['owner'] is String &&
          pending['target'] is String) {
        _recovered = (
          owner: pending['owner'] as String,
          target: pending['target'] as String,
          file: file,
        );
      }
    } catch (_) {
      // El perfil sigue disponible si el selector o su caché no se recuperan.
    }
  }

  Future<XFile?> select({
    required String owner,
    required ProfilePhotoTarget target,
    required ImageSource source,
    required Future<bool> Function() confirmRecovered,
  }) async {
    if (_picking || owner.isEmpty) return null;
    _picking = true;
    SharedPreferences? preferences;
    try {
      await recoverAtStartup();
      final recovered = _recovered;
      if (recovered != null) {
        if (recovered.owner != owner) {
          _recovered = null;
        } else if (recovered.target == target.name) {
          _recovered = null;
          if (await confirmRecovered()) return recovered.file;
          return null;
        }
      }
      if (_android) {
        preferences = await SharedPreferences.getInstance();
        await preferences.setString(
          _pendingKey,
          jsonEncode({'owner': owner, 'target': target.name}),
        );
      }
      return await _picker.pickImage(
        source: source,
        imageQuality: 86,
        maxWidth: 1600,
        maxHeight: 1600,
        requestFullMetadata: false,
      );
    } finally {
      try {
        await preferences?.remove(_pendingKey);
      } catch (_) {
        // La limpieza no cambia el resultado de la selección.
      } finally {
        _picking = false;
      }
    }
  }
}
