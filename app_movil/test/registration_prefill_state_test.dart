import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';

void main() {
  test('CIF distinto limpia datos y secretos; el mismo mantiene revisión', () {
    final c = ProviderContainer();
    addTearDown(c.dispose);
    final n = c.read(studentRegistrationProvider.notifier);
    n.updateInstitutionalCheck(cif: '22010001', role: 'STUDENT');
    n.updateAuth(
      email: 'test@uamv.edu.ni',
      password: 'Secret1!',
      consentAccepted: true,
    );
    n.applyVerifiedProfile('review-token', {
      'cif': '22010001',
      'role': 'STUDENT',
      'email': 'test@uamv.edu.ni',
      'firstName': 'Ana María',
      'lastName': 'López Pérez',
      'major': 'Sistemas',
      'gender': 'Femenino',
      'graduationYear': 2027,
    });
    expect(c.read(studentRegistrationProvider).firstName, 'Ana María');
    expect(c.read(studentRegistrationProvider).password, isEmpty);
    n.updateInstitutionalCheck(cif: '22010001', role: 'STUDENT');
    expect(c.read(studentRegistrationProvider).reviewToken, 'review-token');
    n.updateInstitutionalCheck(cif: '22010002', role: 'ALUMNI');
    final state = c.read(studentRegistrationProvider);
    expect(state.firstName, isEmpty);
    expect(state.email, isEmpty);
    expect(state.reviewToken, isEmpty);
    expect(state.graduationYear, isNull);
  });
  test(
    'no acepta perfil confirmado de otro CIF y no registra datos privados antes de OTP',
    () {
      final c = ProviderContainer();
      addTearDown(c.dispose);
      final n = c.read(studentRegistrationProvider.notifier);
      n.updateInstitutionalCheck(cif: '22010001', role: 'STUDENT');
      n.updateAuth(
        email: 'test@uamv.edu.ni',
        password: 'Secret1!',
        consentAccepted: true,
      );
      final payload = c
          .read(studentRegistrationProvider)
          .toRegistrationPayload();
      expect(payload['prefillFromRoster'], true);
      expect(payload.containsKey('firstName'), false);
      expect(
        () => n.applyVerifiedProfile('token', {
          'cif': '22010002',
          'role': 'STUDENT',
        }),
        throwsStateError,
      );
      n.markAwaitingVerification();
      expect(c.read(studentRegistrationProvider).password, isEmpty);
      expect(c.read(studentRegistrationProvider).cif, '22010001');
    },
  );
}
