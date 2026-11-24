import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:bolsa_trabajo_uam/core/services/session_store.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test(
    'adaptador nativo conserva clave legacy y lectura compartida con CV',
    () async {
      FlutterSecureStorage.setMockInitialValues({'company_jwt': 'legacy'});
      expect(await currentSessionStore.read(), 'legacy');
      expect(await readStoredSessionToken(), 'legacy');
      await currentSessionStore.write('updated');
      expect(
        await const FlutterSecureStorage().read(key: 'company_jwt'),
        'updated',
      );
      await currentSessionStore.delete();
      expect(await readStoredSessionToken(), '');
    },
  );
  test('identificador local soporta roles sin tratarlo como autorización', () {
    expect(sessionAccountIdFromToken('invalid'), isNull);
  });
}
