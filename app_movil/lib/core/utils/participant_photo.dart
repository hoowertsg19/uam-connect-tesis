import 'dart:ui' show ImmutableBuffer;

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';

import '../config/api_config.dart';
import 'network_image_url.dart';

final _profilePhoto = RegExp(
  r'^/api/profile/photos/[a-zA-Z0-9_-]+/(?:(?:legacy-)?[1-9][0-9]{0,15}|r2-[a-f0-9-]{36})$',
);

ImageProvider? participantPhoto(
  String? value,
  String? session, {
  bool cache = true,
}) {
  final url = normalizeNetworkImageUrl(value);
  if (url.isEmpty) return null;
  final uri = Uri.tryParse(url);
  if (uri == null || !_profilePhoto.hasMatch(uri.path)) {
    return NetworkImage(url, headers: flutterImageHeaders);
  }
  final api = Uri.parse(ApiConfig.baseUrl);
  if (session == null ||
      session.isEmpty ||
      uri.scheme != api.scheme ||
      uri.host != api.host ||
      uri.port != api.port) {
    return null;
  }
  final endpoint = Uri(
    scheme: api.scheme,
    host: api.host,
    port: api.port,
    path: uri.path,
  );
  return _PrivateParticipantPhoto(endpoint.toString(), session, cache);
}

class _PrivateParticipantPhoto extends ImageProvider<_PrivateParticipantPhoto> {
  const _PrivateParticipantPhoto(this._url, this._session, this._cache);

  final String _url;
  final String _session;
  final bool _cache;

  @override
  Future<_PrivateParticipantPhoto> obtainKey(
    ImageConfiguration configuration,
  ) => SynchronousFuture(this);

  @override
  void resolveStreamForKey(
    ImageConfiguration configuration,
    ImageStream stream,
    _PrivateParticipantPhoto key,
    ImageErrorListener handleError,
  ) {
    if (_cache) {
      super.resolveStreamForKey(configuration, stream, key, handleError);
      return;
    }
    // Al volver a abrir una candidatura, la API debe comprobar su permiso actual.
    if (stream.completer == null) {
      stream.setCompleter(
        loadImage(key, PaintingBinding.instance.instantiateImageCodecWithSize),
      );
    }
  }

  @override
  ImageStreamCompleter loadImage(
    _PrivateParticipantPhoto key,
    ImageDecoderCallback decode,
  ) {
    return MultiFrameImageStreamCompleter(
      codec: () async {
        final dio = ApiConfig.createDio();
        try {
          final response = await dio.get<List<int>>(
            key._url,
            options: Options(
              headers: {
                ...flutterImageHeaders,
                'Authorization': 'Bearer ${key._session}',
              },
              responseType: ResponseType.bytes,
              followRedirects: false,
            ),
          );
          final bytes = response.data;
          if (bytes == null || bytes.isEmpty) {
            throw StateError('Foto no disponible.');
          }
          return await decode(
            await ImmutableBuffer.fromUint8List(Uint8List.fromList(bytes)),
          );
        } on DioException {
          throw StateError('Foto no disponible.');
        } finally {
          dio.close();
        }
      }(),
      scale: 1,
    );
  }

  // El caché de imágenes diferencia sesiones aunque ambas usen la misma ruta.
  @override
  bool operator ==(Object other) =>
      other is _PrivateParticipantPhoto &&
      _url == other._url &&
      _session == other._session &&
      _cache == other._cache;

  @override
  int get hashCode => Object.hash(_url, _session, _cache);
}
