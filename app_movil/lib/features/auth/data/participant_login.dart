final _cifPattern = RegExp(r'^[0-9]{8}$');

String? participantCifError(String value) => _cifPattern.hasMatch(value.trim())
    ? null
    : 'Ingresa tu CIF de ocho dígitos.';

Map<String, String> participantLoginPayload({
  required String identifier,
  required String password,
  required bool useCif,
}) => {(useCif ? 'cif' : 'email'): identifier.trim(), 'password': password};
