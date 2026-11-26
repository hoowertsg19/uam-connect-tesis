import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';

void main() {
  test('empresa requiere consentimiento explícito y conserva rechazo', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final notifier = container.read(companyRegistrationProvider.notifier);
    expect(
      container.read(companyRegistrationProvider).toMap()['consentAccepted'],
      false,
    );
    notifier.updateStep2(
      contactName: 'Contacto',
      corporateEmail: 'empresa@example.org',
      contactPhone: '+505 88887777',
      recruiterAcademicLevel: 'MASTERS',
      recruiterJobTitle: 'Gerente de Recursos Humanos',
      corporatePhone: '+505 22550000',
      phoneExtension: '0042',
      location: 'Departamento',
      officeAddress: 'Oficina',
      consentAccepted: true,
    );
    expect(
      container.read(companyRegistrationProvider).toMap()['consentAccepted'],
      true,
    );
    final data = container.read(companyRegistrationProvider).toMap();
    expect(data['contactPhone'], '+505 88887777');
    expect(data['corporatePhone'], '+505 22550000');
    expect(data['recruiterAcademicLevel'], 'MASTERS');
    expect(data['recruiterJobTitle'], 'Gerente de Recursos Humanos');
    expect(data['phoneExtension'], '0042');
    notifier.updateStep2(
      contactName: 'Contacto',
      corporateEmail: 'empresa@example.org',
      contactPhone: '+505 88887777',
      recruiterAcademicLevel: 'MASTERS',
      recruiterJobTitle: 'Gerente de Recursos Humanos',
      corporatePhone: '+505 22550000',
      phoneExtension: '0042',
      location: 'Departamento',
      officeAddress: 'Oficina',
      consentAccepted: false,
    );
    expect(
      container.read(companyRegistrationProvider).toMap()['consentAccepted'],
      false,
    );
  });
  test('consentimiento está desmarcado y no se infiere del registro', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final notifier = container.read(studentRegistrationProvider.notifier);
    notifier.updateAuth(email: 'prueba@uamv.edu.ni', password: 'Ejemplo123!');
    expect(
      container
          .read(studentRegistrationProvider)
          .toRegistrationPayload()['consentAccepted'],
      false,
    );
  });
  test('acepta CIF de ocho dígitos sin depender de una lista fija', () {
    expect(validateRegistrationCif('00000001'), isNull);
    expect(validateRegistrationCif('00000011'), isNull);
    expect(validateRegistrationCif('98765432'), isNull);
    expect(validateRegistrationCif('22010713'), isNull);
    expect(validateRegistrationCif('16010843'), isNull);
    expect(validateRegistrationCif('1234567'), isNotNull);
    expect(validateRegistrationCif('abcdefgh'), isNotNull);
    expect(validateRegistrationCif(''), isNotNull);
  });

  test('conserva la condición de egresado en el payload del registro', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    final notifier = container.read(studentRegistrationProvider.notifier);
    notifier.updateCif(cif: '00000011');
    notifier.updateInfo(major: 'Arquitectura', role: 'ALUMNI');
    notifier.updateAuth(
      email: 'prueba@uamv.edu.ni',
      password: 'UamPrueba2026!',
    );
    final data = container.read(studentRegistrationProvider);
    expect(data.toRegistrationPayload()['role'], 'ALUMNI');
    expect(data.toRegistrationPayload()['cif'], '00000011');
    expect(data.toRegistrationPayload().containsKey('graduationYear'), isFalse);
    expect(data.toString(), isNot(contains('UamPrueba2026!')));
  });
}
