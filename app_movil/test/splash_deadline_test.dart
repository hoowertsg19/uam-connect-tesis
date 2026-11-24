import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/auth/splash_deadline.dart';

void main() {
  testWidgets('el límite desbloquea el inicio aunque el vídeo no termine', (
    tester,
  ) async {
    var completed = 0;
    final deadline = SplashDeadline(() => completed++);
    await tester.pump(const Duration(seconds: 7));
    expect(completed, 0);
    await tester.pump(const Duration(seconds: 1));
    expect(completed, 1);
    deadline.dispose();
  });
  testWidgets('cancelar el límite evita el callback', (tester) async {
    var completed = 0;
    final deadline = SplashDeadline(() => completed++);
    deadline.dispose();
    await tester.pump(const Duration(seconds: 9));
    expect(completed, 0);
  });
}
