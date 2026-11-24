import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';

void main() {
  test(
    'CV privado sólo permite ruta de la API con mismo protocolo y puerto',
    () {
      const base = 'https://api.example.invalid/api/';
      expect(
        isTrustedCvUrl(
          'https://api.example.invalid/api/participants/applications/a1/cv',
          base,
        ),
        isTrue,
      );
      expect(
        isTrustedCvUrl('https://evil.invalid/api/profile/student/cv', base),
        isFalse,
      );
      expect(isTrustedCvUrl('https://api.example.invalid/api/%2e%2e/outside.pdf', base), isFalse);
      expect(
        isTrustedCvUrl(
          'http://api.example.invalid/api/profile/student/cv',
          base,
        ),
        isFalse,
      );
      expect(
        isTrustedCvUrl(
          'https://api.example.invalid:444/api/profile/student/cv',
          base,
        ),
        isFalse,
      );
      expect(
        isTrustedCvUrl(
          'https://user@api.example.invalid/api/profile/student/cv',
          base,
        ),
        isFalse,
      );
      expect(
        isTrustedCvUrl('https://api.example.invalid/unrelated.pdf', base),
        isFalse,
      );
      expect(
        isTrustedCvUrl(
          'https://api.example.invalid/api/profile/student/cv?token=secret',
          base,
        ),
        isFalse,
      );
    },
  );
}
