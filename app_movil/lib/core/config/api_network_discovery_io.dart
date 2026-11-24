import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';

Future<String?> discoverApiBaseUrl() async {
  final candidates = await _buildCandidateRootUrls();
  if (candidates.isEmpty) return null;

  final dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(milliseconds: 260),
      receiveTimeout: const Duration(milliseconds: 260),
      responseType: ResponseType.plain,
    ),
  );

  try {
    const batchSize = 24;

    for (var start = 0; start < candidates.length; start += batchSize) {
      final end = (start + batchSize < candidates.length)
          ? start + batchSize
          : candidates.length;

      final discoveredBaseUrl = await _probeBatch(
        dio,
        candidates.sublist(start, end),
      );
      if (discoveredBaseUrl != null) return discoveredBaseUrl;
    }

    return null;
  } finally {
    dio.close(force: true);
  }
}

Future<String?> _probeBatch(Dio dio, List<String> candidateRootUrls) async {
  final completer = Completer<String?>();
  var remaining = candidateRootUrls.length;

  for (final candidateRootUrl in candidateRootUrls) {
    unawaited(
      _probeRootUrl(dio, candidateRootUrl)
          .then((discoveredBaseUrl) {
            if (discoveredBaseUrl != null && !completer.isCompleted) {
              completer.complete(discoveredBaseUrl);
            }
          })
          .catchError((_) {})
          .whenComplete(() {
            remaining -= 1;
            if (remaining == 0 && !completer.isCompleted) {
              completer.complete(null);
            }
          }),
    );
  }

  return completer.future;
}

Future<String?> _probeRootUrl(Dio dio, String candidateRootUrl) async {
  try {
    final response = await dio.get(
      candidateRootUrl,
      options: Options(
        validateStatus: (status) => status != null && status < 500,
      ),
    );

    if (response.statusCode == 200 || response.statusCode == 404) {
      return _apiBaseUrlFromRoot(candidateRootUrl);
    }
  } on DioException {
    return null;
  } on SocketException {
    return null;
  }

  return null;
}

Future<List<String>> _buildCandidateRootUrls() async {
  final candidates = <String>[];
  final seen = <String>{};
  final prioritizedHosts = <int>{
    1,
    2,
    10,
    12,
    20,
    50,
    100,
    101,
    102,
    110,
    120,
    150,
    200,
    254,
  };

  void addCandidate(String host) {
    final candidate = 'http://$host:5000/';
    if (seen.add(candidate)) {
      candidates.add(candidate);
    }
  }

  addCandidate('10.0.2.2');

  final interfaces = await NetworkInterface.list();

  for (final networkInterface in interfaces) {
    for (final address in networkInterface.addresses) {
      if (address.type != InternetAddressType.IPv4) continue;
      if (address.isLoopback || address.isLinkLocal) continue;

      final octets = address.address.split('.');
      if (octets.length != 4) continue;

      final prefix = '${octets[0]}.${octets[1]}.${octets[2]}';
      final currentHost = int.tryParse(octets[3]);

      if (currentHost != null) {
        addCandidate('$prefix.$currentHost');
      }

      for (final host in prioritizedHosts) {
        if (currentHost == host) continue;
        addCandidate('$prefix.$host');
      }

      for (var host = 1; host <= 254; host++) {
        if (currentHost == host || prioritizedHosts.contains(host)) continue;
        addCandidate('$prefix.$host');
      }
    }
  }

  return candidates;
}

String _apiBaseUrlFromRoot(String candidateRootUrl) {
  return Uri.parse(candidateRootUrl).replace(path: '/api/').toString();
}
