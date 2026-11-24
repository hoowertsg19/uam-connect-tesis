import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/utils/participant_photo.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const route = '/api/profile/photos/student-1/123';

  test(
    'solo la API configurada puede recibir la sesión para una foto privada',
    () {
      expect(participantPhoto(route, null), isNull);
      expect(
        participantPhoto('https://other.example.invalid$route', 'a'),
        isNull,
      );
      final public = participantPhoto(
        'https://example.invalid/avatar.jpg',
        'a',
      );
      expect(public, isA<NetworkImage>());
      expect(
        (public as NetworkImage).headers,
        isNot(contains('Authorization')),
      );
    },
  );

  test('una foto privada diferencia la sesión y la versión en caché', () {
    final api = Uri.parse(ApiConfig.baseUrl);
    final absolute = api.replace(path: route).toString();
    final first = participantPhoto(route, 'a');
    expect(first, isNotNull);
    expect(first, participantPhoto(absolute, 'a'));
    expect(first, isNot(participantPhoto(route, 'b')));
    expect(
      first,
      isNot(participantPhoto('/api/profile/photos/student-1/124', 'a')),
    );
  });

  test('una foto migrada solicita la sesión sin usar un servidor externo', () {
    const migrated = '/api/profile/photos/student-1/legacy-123';
    expect(participantPhoto(migrated, null), isNull);
    expect(
      participantPhoto('https://other.example.invalid$migrated', 'a'),
      isNull,
    );
    final photo = participantPhoto(migrated, 'a');
    expect(photo, isNotNull);
    expect(photo, isNot(isA<NetworkImage>()));
    expect(photo, isNot(participantPhoto(route, 'a')));
  });
}
