import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_network_discovery.dart';
import '../services/session_store_native.dart';

/// Perfiles de red exclusivos para pruebas locales en compilaciones DEBUG.
enum DevNetworkProfile {
  predeterminado(
    'predeterminado',
    'Predeterminado',
    'Detección estándar / red de casa',
  ),
  casa('casa', 'Casa', 'Red Wi-Fi doméstica'),
  iphone('iphone', 'iPhone', 'Hotspot iPhone (172.20.10.2)'),
  hotspot('hotspot', 'Hotspot', 'Punto de acceso Windows o móvil'),
  otraRed('otra_red', 'Otra red', 'Red universitaria u otra LAN compatible');

  const DevNetworkProfile(this.id, this.label, this.description);

  final String id;
  final String label;
  final String description;

  static DevNetworkProfile fromId(String? value) {
    for (final profile in values) {
      if (profile.id == value) return profile;
    }
    return DevNetworkProfile.predeterminado;
  }
}

/// Resultado de validar y normalizar una dirección de backend en desarrollo.
class DevUrlValidationResult {
  const DevUrlValidationResult._({
    required this.isValid,
    this.normalizedUrl,
    this.errorMessage,
  });

  const DevUrlValidationResult.valid(String url)
    : this._(isValid: true, normalizedUrl: url);

  const DevUrlValidationResult.invalid(String message)
    : this._(isValid: false, errorMessage: message);

  final bool isValid;
  final String? normalizedUrl;
  final String? errorMessage;
}

class ApiConfig {
  static const String androidEmulatorUrl = 'http://10.0.2.2:5000/api/';
  static const String iphoneUrl = 'http://172.20.10.2:5000/api/';
  static const String hotspotUrl = 'http://172.20.10.2:5000/api/';
  static const String wifiUrl = 'http://192.168.1.12:5000/api/';
  static const String _cachedBaseUrlKey = 'api_base_url_cache';

  // Llaves aisladas únicamente para configuración DEBUG (nunca usadas en RELEASE).
  static const String _devOverrideUrlKey = 'api_dev_override_url';
  static const String _devActiveProfileKey = 'api_dev_active_profile';
  static const String _devProfileUrlsKey = 'api_dev_profile_urls';
  static const String _devSessionOriginKey = 'api_dev_session_origin';

  static String _currentUrl = wifiUrl;
  static String? _devOverrideUrl;
  static DevNetworkProfile _devActiveProfile = DevNetworkProfile.predeterminado;
  static Map<DevNetworkProfile, String> _devProfileUrls = {};
  static String? _memorySessionOrigin;

  static const String _definedBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );

  static String? releaseConfigurationError(String value) {
    final uri = Uri.tryParse(value);
    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment) {
      return 'Esta versión necesita una dirección HTTPS válida del servicio. Contacta al administrador.';
    }
    return null;
  }

  /// Valida esquema, host privado/local y puerto para entornos de desarrollo.
  /// Nunca permite URLs HTTP públicas ni credenciales embebidas.
  static DevUrlValidationResult validateAndNormalizeDevUrl(String rawInput) {
    final trimmed = rawInput.trim();
    if (trimmed.isEmpty) {
      return const DevUrlValidationResult.invalid(
        'Ingresa una dirección local del servidor (ej. 192.168.1.12:5000).',
      );
    }

    if (trimmed.contains(RegExp(r'\s'))) {
      return const DevUrlValidationResult.invalid(
        'La dirección no debe contener espacios.',
      );
    }

    final candidate = trimmed.contains('://') ? trimmed : 'http://$trimmed';
    final uri = Uri.tryParse(candidate);
    if (uri == null || !uri.hasAuthority || uri.host.isEmpty) {
      return const DevUrlValidationResult.invalid(
        'Formato de URL inválido. Ejemplo válido: http://192.168.1.12:5000/api/',
      );
    }

    if (uri.userInfo.isNotEmpty) {
      return const DevUrlValidationResult.invalid(
        'La dirección no debe incluir usuario ni contraseña.',
      );
    }

    if (uri.hasQuery || uri.hasFragment) {
      return const DevUrlValidationResult.invalid(
        'La dirección del servidor no debe incluir parámetros ni fragmentos.',
      );
    }

    final scheme = uri.scheme.toLowerCase();
    if (scheme != 'http' && scheme != 'https') {
      return const DevUrlValidationResult.invalid(
        'Esquema no permitido. Usa http:// en red local o https://.',
      );
    }

    // Validar puerto explícito o asignar 5000 por defecto en HTTP local.
    final explicitPortMatch = RegExp(
      r'^https?://[^/:?#]+:(\d*)(?:[/?#]|$)',
      caseSensitive: false,
    ).firstMatch(candidate);
    if (explicitPortMatch != null &&
        (explicitPortMatch.group(1)?.isEmpty ?? true)) {
      return const DevUrlValidationResult.invalid(
        'Indica un número de puerto válido después de los dos puntos.',
      );
    }

    final port = uri.hasPort ? uri.port : (scheme == 'http' ? 5000 : 443);
    if (port < 1 || port > 65535) {
      return const DevUrlValidationResult.invalid(
        'El puerto debe estar entre 1 y 65535.',
      );
    }

    final host = uri.host.toLowerCase();
    if (_looksLikeIncompleteOrInvalidNumericIpv4(host)) {
      return const DevUrlValidationResult.invalid(
        'Dirección IPv4 inválida. Usa cuatro números entre 0 y 255 (ej. 192.168.1.12).',
      );
    }

    if (scheme == 'http' && !_isLocalOrPrivateHost(host)) {
      return const DevUrlValidationResult.invalid(
        'Por seguridad, en desarrollo HTTP solo se permite hacia IPs privadas locales (192.168.x.x, 10.x.x.x, 172.16-31.x.x) o localhost.',
      );
    }

    final normalizedPath = _normalizeApiPath(uri.path);
    final normalized = Uri(
      scheme: scheme,
      host: host,
      port: (scheme == 'https' && !uri.hasPort) ? null : port,
      path: normalizedPath,
    ).toString();

    return DevUrlValidationResult.valid(normalized);
  }

  static bool _looksLikeIncompleteOrInvalidNumericIpv4(String host) {
    if (!RegExp(r'^[\d.]+$').hasMatch(host)) return false;
    final parts = host.split('.');
    if (parts.length != 4) return true;
    for (final part in parts) {
      if (part.isEmpty) return true;
      final value = int.tryParse(part);
      if (value == null || value < 0 || value > 255) return true;
    }
    return false;
  }

  static bool _isLocalOrPrivateHost(String host) {
    if (host == 'localhost' || host.endsWith('.local')) return true;
    if (!RegExp(r'^\d+\.\d+\.\d+\.\d+$').hasMatch(host)) return false;
    final parts = host.split('.').map(int.parse).toList(growable: false);
    final a = parts[0];
    final b = parts[1];
    if (a == 127) return true; // Loopback
    if (a == 10) return true; // 10.0.0.0/8 (incluye 10.0.2.2 emulador)
    if (a == 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a == 192 && b == 168) return true; // 192.168.0.0/16
    return false;
  }

  static String _normalizeApiPath(String rawPath) {
    final trimmed = rawPath.trim();
    if (trimmed.isEmpty || trimmed == '/') return '/api/';
    final withLeading = trimmed.startsWith('/') ? trimmed : '/$trimmed';
    return withLeading.endsWith('/') ? withLeading : '$withLeading/';
  }

  /// Origen normalizado `scheme://host:port` para comparar servidores sin ruta.
  static String normalizedOrigin(String url) {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || uri.host.isEmpty) return url.trim().toLowerCase();
    final port = uri.hasPort
        ? uri.port
        : (uri.scheme.toLowerCase() == 'https' ? 443 : 80);
    return '${uri.scheme.toLowerCase()}://${uri.host.toLowerCase()}:$port';
  }

  @visibleForTesting
  static String resolveEffectiveBaseUrl({
    required bool isDebugMode,
    required String definedBaseUrl,
    required bool isWeb,
    required String? devOverrideUrl,
    required String currentUrl,
  }) {
    if (!isDebugMode && releaseConfigurationError(definedBaseUrl) != null) {
      throw StateError(releaseConfigurationError(definedBaseUrl)!);
    }
    if (definedBaseUrl.isNotEmpty) {
      return definedBaseUrl.endsWith('/') ? definedBaseUrl : '$definedBaseUrl/';
    }
    if (!isDebugMode) {
      throw StateError(releaseConfigurationError('')!);
    }
    if (isWeb) return 'http://localhost:5000/api/';
    if (devOverrideUrl != null && devOverrideUrl.isNotEmpty) {
      return devOverrideUrl;
    }
    return currentUrl;
  }

  static String get baseUrl => resolveEffectiveBaseUrl(
    isDebugMode: kDebugMode,
    definedBaseUrl: _definedBaseUrl,
    isWeb: kIsWeb,
    devOverrideUrl: kDebugMode ? _devOverrideUrl : null,
    currentUrl: _currentUrl,
  );

  /// Devuelve un [Dio] que sigue dinámicamente cambios de servidor en DEBUG
  /// y conserva el comportamiento estándar exacto en RELEASE.
  static Dio createDio([BaseOptions? options]) {
    final dio = Dio(options);
    if (kDebugMode) {
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (requestOptions, handler) {
            if (!requestOptions.path.startsWith('http://') &&
                !requestOptions.path.startsWith('https://')) {
              requestOptions.baseUrl = baseUrl;
            }
            handler.next(requestOptions);
          },
        ),
      );
    }
    if (!kIsWeb) {
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) async {
            final header = request.headers['Authorization'];
            final base = baseUrl;
            if (header is! String ||
                !header.startsWith('Bearer ') ||
                !LegacySessionStore.hasSession(header.substring(7))) {
              return handler.next(request);
            }
            if (request.uri.origin != Uri.parse(base).origin) {
              return handler.reject(DioException(requestOptions: request));
            }
            final transport = sessionTransport(base);
            try {
              final token = await const LegacySessionStore().accessFor(
                header.substring(7),
                base,
                transport,
              );
              request.headers['Authorization'] = 'Bearer $token';
              handler.next(request);
            } on DioException catch (error) {
              handler.reject(
                DioException(
                  requestOptions: request,
                  response: error.response,
                  type: error.type,
                ),
              );
            } catch (_) {
              handler.reject(DioException(requestOptions: request));
            } finally {
              transport.close();
            }
          },
        ),
      );
    }
    return dio;
  }

  static Dio sessionTransport(String base) => Dio(
    BaseOptions(
      baseUrl: base,
      followRedirects: false,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 12),
    ),
  );

  static DevNetworkProfile get devActiveProfile =>
      kDebugMode ? _devActiveProfile : DevNetworkProfile.predeterminado;

  static String? get devOverrideUrl => kDebugMode ? _devOverrideUrl : null;

  static Map<DevNetworkProfile, String> get devSavedProfileUrls =>
      kDebugMode ? Map.unmodifiable(_devProfileUrls) : const {};

  static bool get hasCompileTimeOverride => _definedBaseUrl.isNotEmpty;

  /// Carga la configuración guardada en desarrollo (solo DEBUG).
  static Future<void> loadDevPreferences() async {
    if (!kDebugMode) return;
    final prefs = await _safePrefs();
    if (prefs == null) return;

    final profileId = prefs.getString(_devActiveProfileKey);
    _devActiveProfile = DevNetworkProfile.fromId(profileId);

    final rawOverride = prefs.getString(_devOverrideUrlKey);
    if (rawOverride != null && rawOverride.isNotEmpty) {
      final check = validateAndNormalizeDevUrl(rawOverride);
      _devOverrideUrl = check.isValid ? check.normalizedUrl : null;
    } else {
      _devOverrideUrl = null;
    }

    final rawMap = prefs.getString(_devProfileUrlsKey);
    if (rawMap != null && rawMap.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawMap);
        if (decoded is Map) {
          final parsed = <DevNetworkProfile, String>{};
          for (final entry in decoded.entries) {
            final profile = DevNetworkProfile.fromId(entry.key?.toString());
            final value = entry.value?.toString() ?? '';
            if (value.isNotEmpty) parsed[profile] = value;
          }
          _devProfileUrls = parsed;
        }
      } catch (_) {
        _devProfileUrls = {};
      }
    } else {
      _devProfileUrls = {};
    }

    _memorySessionOrigin = prefs.getString(_devSessionOriginKey);
  }

  /// Aplica y persiste un perfil o URL de desarrollo (exclusivo DEBUG).
  /// Devuelve `true` si cambió el origen efectivo del servidor respecto al anterior.
  static Future<bool> applyDevConnection({
    required DevNetworkProfile profile,
    String? customUrl,
  }) async {
    if (!kDebugMode) return false;
    final previousOrigin = normalizedOrigin(baseUrl);
    final prefs = await _safePrefs();

    if (profile == DevNetworkProfile.predeterminado) {
      _devActiveProfile = DevNetworkProfile.predeterminado;
      _devOverrideUrl = null;
      await prefs?.remove(_devOverrideUrlKey);
      await prefs?.setString(_devActiveProfileKey, profile.id);
      _currentUrl = wifiUrl;
      await determineBaseUrl();
      return normalizedOrigin(baseUrl) != previousOrigin;
    }

    final validation = validateAndNormalizeDevUrl(customUrl ?? '');
    if (!validation.isValid || validation.normalizedUrl == null) {
      throw ArgumentError(validation.errorMessage ?? 'URL inválida.');
    }

    final normalized = validation.normalizedUrl!;
    _devActiveProfile = profile;
    _devOverrideUrl = normalized;
    _currentUrl = normalized;
    _devProfileUrls = {..._devProfileUrls, profile: normalized};

    await prefs?.setString(_devActiveProfileKey, profile.id);
    await prefs?.setString(_devOverrideUrlKey, normalized);
    await prefs?.setString(_cachedBaseUrlKey, normalized);
    await prefs?.setString(
      _devProfileUrlsKey,
      jsonEncode({
        for (final entry in _devProfileUrls.entries) entry.key.id: entry.value,
      }),
    );

    return normalizedOrigin(baseUrl) != previousOrigin;
  }

  /// Restaura el comportamiento predeterminado limpiando el override DEBUG.
  static Future<bool> restoreDefaultDevConfig() async {
    if (!kDebugMode) return false;
    final previousOrigin = normalizedOrigin(baseUrl);
    _devActiveProfile = DevNetworkProfile.predeterminado;
    _devOverrideUrl = null;
    _currentUrl = wifiUrl;

    final prefs = await _safePrefs();
    await prefs?.remove(_devOverrideUrlKey);
    await prefs?.remove(_devActiveProfileKey);
    await prefs?.remove(_cachedBaseUrlKey);

    await determineBaseUrl();
    return normalizedOrigin(baseUrl) != previousOrigin;
  }

  /// Registra el origen al que pertenece el JWT activo (solo DEBUG, sin credenciales).
  static Future<void> recordAuthenticatedSessionOrigin() async {
    if (!kDebugMode) return;
    final origin = normalizedOrigin(baseUrl);
    _memorySessionOrigin = origin;
    final prefs = await _safePrefs();
    await prefs?.setString(_devSessionOriginKey, origin);
  }

  /// Limpia la atribución de origen de sesión al cerrar sesión o cambiar de servidor.
  static Future<void> clearAuthenticatedSessionOrigin() async {
    if (!kDebugMode) return;
    _memorySessionOrigin = null;
    final prefs = await _safePrefs();
    await prefs?.remove(_devSessionOriginKey);
  }

  /// Evita enviar un JWT emitido por un backend anterior hacia un servidor diferente.
  static Future<bool> isStoredSessionCompatibleWithCurrentServer() async {
    if (!kDebugMode) return true;
    final prefs = await _safePrefs();
    final storedOrigin =
        prefs?.getString(_devSessionOriginKey) ?? _memorySessionOrigin;
    final currentOrigin = normalizedOrigin(baseUrl);

    if (storedOrigin != null && storedOrigin.isNotEmpty) {
      return storedOrigin == currentOrigin;
    }

    // Si hay un override explícito activo sin origen de sesión registrado,
    // exigir nueva autenticación para proteger otros entornos.
    if (_devOverrideUrl != null && _devOverrideUrl!.isNotEmpty) {
      return false;
    }

    return true;
  }

  /// Prueba redes locales o aplica el override DEBUG si fue configurado.
  /// startupProvider la comparte con la sesión mientras se muestra el splash.
  static Future<void> determineBaseUrl() async {
    if (!kDebugMode) {
      final error = releaseConfigurationError(_definedBaseUrl);
      if (error != null) throw StateError(error);
      return;
    }
    if (_definedBaseUrl.isNotEmpty || kIsWeb) return;

    await loadDevPreferences();

    if (_devOverrideUrl != null && _devOverrideUrl!.isNotEmpty) {
      _currentUrl = _devOverrideUrl!;
      debugPrint('🔧 Backend DEBUG seleccionado manualmente: $_currentUrl');
      return;
    }

    final cachedBaseUrl = await _readCachedBaseUrl();
    if (cachedBaseUrl != null && await _probeBaseUrl(cachedBaseUrl)) {
      _currentUrl = cachedBaseUrl;
      debugPrint('✅ Backend detectado desde caché: $_currentUrl');
      return;
    }

    final discoveredBaseUrl = await discoverApiBaseUrl();
    if (discoveredBaseUrl != null) {
      _currentUrl = discoveredBaseUrl;
      await _saveCachedBaseUrl(discoveredBaseUrl);
      debugPrint('✅ Backend detectado automáticamente: $_currentUrl');
      return;
    }

    for (final fallbackBaseUrl in <String>[
      androidEmulatorUrl,
      wifiUrl,
      hotspotUrl,
    ]) {
      if (await _probeBaseUrl(fallbackBaseUrl)) {
        _currentUrl = fallbackBaseUrl;
        await _saveCachedBaseUrl(fallbackBaseUrl);
        debugPrint('✅ Backend detectado con fallback: $_currentUrl');
        return;
      }
    }

    _currentUrl = wifiUrl;
    debugPrint(
      '⚠️ No se detectó el backend en la red local. Usando predeterminado: $_currentUrl',
    );
  }

  @visibleForTesting
  static void resetDevStateForTesting() {
    _currentUrl = wifiUrl;
    _devOverrideUrl = null;
    _devActiveProfile = DevNetworkProfile.predeterminado;
    _devProfileUrls = {};
    _memorySessionOrigin = null;
  }

  static Future<SharedPreferences?> _safePrefs() async {
    try {
      return await SharedPreferences.getInstance();
    } catch (_) {
      return null;
    }
  }

  static Future<String?> _readCachedBaseUrl() async {
    final preferences = await _safePrefs();
    return preferences?.getString(_cachedBaseUrlKey);
  }

  static Future<void> _saveCachedBaseUrl(String baseUrl) async {
    final preferences = await _safePrefs();
    await preferences?.setString(_cachedBaseUrlKey, baseUrl);
  }

  static Future<bool> _probeBaseUrl(String apiBaseUrl) async {
    final dio = Dio(
      BaseOptions(
        connectTimeout: const Duration(milliseconds: 1200),
        receiveTimeout: const Duration(milliseconds: 1200),
        responseType: ResponseType.plain,
      ),
    );

    final rootUrl = Uri.parse(apiBaseUrl).replace(path: '/').toString();

    try {
      final response = await dio.get(
        rootUrl,
        options: Options(
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      return response.statusCode == 200 || response.statusCode == 404;
    } on DioException {
      return false;
    } finally {
      dio.close(force: true);
    }
  }
}
