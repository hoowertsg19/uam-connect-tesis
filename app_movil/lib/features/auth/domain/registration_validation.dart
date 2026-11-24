/// El dispositivo comprueba el formato; la API consulta el padrón importado.
String? validateRegistrationCif(String? value) {
  final cif = value?.trim() ?? '';
  if (cif.isEmpty) {
    return 'Ingresa tu CIF.';
  }
  if (!RegExp(r'^\d{8}$').hasMatch(cif)) {
    return 'El CIF debe contener exactamente 8 dígitos.';
  }
  return null;
}

const int maxRegistrationEmailLength = 254;
const String institutionalEmailDomain = 'uamv.edu.ni';
const String invalidRegistrationEmailMessage =
    'Ingresa un correo electrónico válido al que tengas acceso.';
const String invalidInstitutionalEmailMessage =
    'Debes utilizar tu correo institucional @uamv.edu.ni';

final RegExp _emailLocalPartRegex = RegExp(
  r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$",
);
final RegExp _emailDomainLabelRegex = RegExp(
  r'^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$',
);
final RegExp _emailDomainTldRegex = RegExp(
  r'^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$',
);
final RegExp _emailWhitespaceRegex = RegExp(r'\s');

/// Normaliza un correo electrónico sin eliminar alias `+` ni puntos locales.
String normalizeRegistrationEmail(String value) => value.trim().toLowerCase();

/// Valida cualquier correo electrónico sintácticamente válido sin restringir dominio.
bool isValidRegistrationEmail(String value) {
  final email = normalizeRegistrationEmail(value);
  if (email.length < 3 || email.length > maxRegistrationEmailLength) {
    return false;
  }
  if (_emailWhitespaceRegex.hasMatch(email)) return false;
  if (email.codeUnits.any((c) => c <= 0x20 || c == 0x7f || c == 0x3c || c == 0x3e)) {
    return false;
  }

  final atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex != email.lastIndexOf('@')) return false;

  final local = email.substring(0, atIndex);
  final domain = email.substring(atIndex + 1);

  if (local.isEmpty || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.contains('..')) {
    return false;
  }
  if (!_emailLocalPartRegex.hasMatch(local)) return false;

  if (domain.length < 3 || domain.length > 253) return false;
  final labels = domain.split('.');
  if (labels.length < 2) return false;
  for (final label in labels) {
    if (!_emailDomainLabelRegex.hasMatch(label)) return false;
  }
  return _emailDomainTldRegex.hasMatch(labels.last);
}

/// Valida sintaxis y exige exactamente el dominio institucional `@uamv.edu.ni`.
bool isValidInstitutionalRegistrationEmail(String value) {
  if (!isValidRegistrationEmail(value)) return false;
  final email = normalizeRegistrationEmail(value);
  final atIndex = email.indexOf('@');
  return atIndex > 0 && email.substring(atIndex + 1) == institutionalEmailDomain;
}

/// Validador de formulario para correos institucionales de estudiantes y egresados.
String? validateRegistrationEmail(String? value) {
  if (value == null || !isValidInstitutionalRegistrationEmail(value)) {
    return invalidInstitutionalEmailMessage;
  }
  return null;
}

final RegExp _nicaraguaNifRegex = RegExp(
  r'^([JNRE]\d{13}|(?!0000)\d{13}[A-Z])$',
);

/// Normaliza el RUC/NIF nicaragüense eliminando espacios externos y usando mayúsculas.
String normalizeNicaraguaNif(String value) => value.trim().toUpperCase();

/// Valida el RUC/NIF vigente de la DGI en Nicaragua (14 caracteres alfanuméricos).
String? validateNicaraguaNif(String? value) {
  final nif = normalizeNicaraguaNif(value ?? '');
  if (nif.isEmpty) {
    return 'El NIF es obligatorio.';
  }
  if (!_nicaraguaNifRegex.hasMatch(nif)) {
    return 'Formato inválido. Ej: J0310000004340';
  }
  return null;
}
