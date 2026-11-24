import 'package:dio/dio.dart';

const personalFieldLabels = <String, String>{
  'identityNumber': 'Cédula de identidad',
  'passportNumber': 'Pasaporte',
  'originCountry': 'País de procedencia',
  'nationality': 'Nacionalidad declarada',
  'departmentCode': 'Departamento o región de procedencia',
  'municipalityCode': 'Municipio de procedencia',
  'maritalStatus': 'Estado civil',
  'ethnicity': 'Etnicidad',
  'disability': 'Discapacidad',
};

const personalDisclosureFields = ['ethnicity', 'disability'];

bool isForeignNationality(String? country) =>
    country != null && country != 'NI';

class PersonalOption {
  const PersonalOption(this.code, this.name);
  final String code;
  final String name;

  factory PersonalOption.read(Object? value) {
    if (value is Map && value['code'] is String && value['name'] is String) {
      return PersonalOption(value['code'] as String, value['name'] as String);
    }
    throw const FormatException('Opción del perfil personal inválida.');
  }
}

class PersonalRecord {
  const PersonalRecord(this.revision, this.values);
  final int revision;
  final Map<String, Object?> values;

  factory PersonalRecord.read(Map<String, dynamic> value) {
    final revision = value['revision'];
    final values = value['values'];
    if (revision is! int || revision < 0 || values is! Map) {
      throw const FormatException('Perfil personal inválido.');
    }
    final fields = <String, Object?>{};
    for (final key in personalFieldLabels.keys) {
      final field = values[key];
      if (!values.containsKey(key)) {
        throw const FormatException('Perfil personal incompleto.');
      }
      if (personalDisclosureFields.contains(key) && field != null) {
        if (field is! Map ||
            !(field['state'] == 'DECLINED' ||
                (field['state'] == 'DECLARED' && field['value'] is String))) {
          throw const FormatException(
            'Declaración del perfil personal inválida.',
          );
        }
        fields[key] = Map<String, Object?>.from(field);
      } else {
        if (field != null && field is! String) {
          throw const FormatException('Campo del perfil personal inválido.');
        }
        fields[key] = field;
      }
    }
    return PersonalRecord(revision, fields);
  }
}

class PersonalProfile {
  const PersonalProfile({
    required this.record,
    required this.countries,
    required this.departments,
    required this.municipalities,
    required this.maritalStatuses,
    required this.purposes,
  });

  final PersonalRecord record;
  final List<PersonalOption> countries;
  final List<PersonalOption> departments;
  final Map<String, List<PersonalOption>> municipalities;
  final List<PersonalOption> maritalStatuses;
  final Map<String, String?> purposes;

  factory PersonalProfile.read(Map<String, dynamic> data) {
    final catalogs = data['catalogs'];
    final purposes = data['purposes'];
    if (data['enabled'] != true ||
        catalogs is! Map ||
        purposes is! Map ||
        catalogs['departments'] is! List) {
      throw const FormatException('Catálogos del perfil personal inválidos.');
    }
    List<PersonalOption> options(Object? rows) {
      if (rows is! List) {
        throw const FormatException('Catálogo del perfil personal inválido.');
      }
      return rows.map(PersonalOption.read).toList();
    }

    final departments = catalogs['departments'] as List;
    return PersonalProfile(
      record: PersonalRecord.read(data),
      countries: options(catalogs['countries']),
      departments: options(departments),
      municipalities: {
        for (final department in departments.cast<Map>())
          department['code'] as String: options(department['municipalities']),
      },
      maritalStatuses: options(catalogs['maritalStatuses']),
      purposes: {
        for (final field in personalDisclosureFields)
          field: purposes[field] as String?,
      },
    );
  }
}

class PersonalProfileApi {
  const PersonalProfileApi(this.dio);
  final Dio dio;
  static const _path = 'profile/student/personal-information';

  Map<String, dynamic> _data(Response<dynamic> response) {
    final body = response.data;
    if (body is Map &&
        body['success'] == true &&
        body['data'] is Map<String, dynamic>) {
      return body['data'] as Map<String, dynamic>;
    }
    throw const FormatException('Respuesta del perfil personal inválida.');
  }

  Options _options(String token) => Options(
    headers: {'Authorization': 'Bearer $token', 'Cache-Control': 'no-store'},
  );

  Future<PersonalProfile?> load(String token, CancelToken cancel) async {
    final response = _data(
      await dio.get(_path, options: _options(token), cancelToken: cancel),
    );
    return response['enabled'] == false ? null : PersonalProfile.read(response);
  }

  Future<PersonalRecord> save(
    String token,
    CancelToken cancel,
    int revision,
    Map<String, Object?> changes,
  ) async {
    return PersonalRecord.read(
      _data(
        await dio.patch(
          _path,
          data: {'revision': revision, 'changes': changes},
          options: _options(token),
          cancelToken: cancel,
        ),
      ),
    );
  }
}
