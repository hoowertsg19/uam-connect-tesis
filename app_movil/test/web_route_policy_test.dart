import 'package:bolsa_trabajo_uam/core/web_route_policy.dart';
import 'package:flutter_test/flutter_test.dart';

const job = '11111111-1111-4111-8111-111111111111';
const app = '22222222-2222-4222-8222-222222222222';

void main() {
  test('las secciones privadas de perfil recuperan solo la ruta', () {
    for (final path in [
      '/student-preferences',
      '/student-notification-preferences',
      '/student-account',
      '/student-account-security',
      '/student-help',
      '/student-profile-completion',
    ]) {
      expect(recoverableRole(path), 'STUDENT');
      expect(
        canonicalWebLocation(Uri.parse('$path?otp=synthetic')).toString(),
        path,
      );
    }
  });
  test('un destino protegido se consume una vez y exige el rol correcto', () {
    final target = WebReturnTarget()
      ..remember(Uri.parse('/student-job-detail/$job'));
    expect(target.take('ALUMNI'), '/student-job-detail/$job');
    expect(target.take('STUDENT'), isNull);
    target.remember(Uri.parse('/company-vacancies/$job/applicants/$app'));
    expect(target.take('STUDENT'), isNull);
    expect(target.take('COMPANY'), isNull);
  });

  test(
    'destinos externos, recursivos, codificados o con secretos no se guardan',
    () {
      for (final value in [
        'https://other.invalid/student-dashboard',
        '//other.invalid/student-dashboard',
        '/company-vacancies%2F$job/applicants',
        '/company-vacancies/$job%252Fapplicants',
        r'/\other.invalid',
        '/company-login',
        '/session-check',
        '/company-reports?token=secret',
        '/student-dashboard?tab=vacancies&view=saved&q=qa@example.invalid',
        '/student-dashboard?tab=vacancies&view=saved&view=explore',
        '/student-job-detail/$job#private',
      ]) {
        expect(safeReturnLocation(value), isNull, reason: value);
      }
    },
  );

  test('los filtros públicos vuelven al contrato real del catálogo', () {
    final url = participantLocation(
      1,
      view: 'saved',
      filters: {
        'opportunityType': 'INTERNSHIP',
        'modality': 'REMOTE',
        'location': 'Managua',
        'acceptingOnly': 'true',
        'publishedWithinDays': '7',
        'sort': 'saved',
        'search': 'private@example.invalid',
        'sector': 'private@example.invalid',
      },
    );
    expect(url.queryParameters, {
      'tab': 'vacancies',
      'view': 'saved',
      'type': 'INTERNSHIP',
      'modality': 'REMOTE',
      'location': 'Managua',
      'published': '7',
      'acceptingOnly': 'true',
    });
    expect(catalogFiltersFromUri(url), {
      'opportunityType': 'INTERNSHIP',
      'modality': 'REMOTE',
      'location': 'Managua',
      'publishedWithinDays': '7',
      'acceptingOnly': 'true',
    });
    expect(safeReturnLocation(url.toString()), url);
    expect(
      canonicalWebLocation(Uri.parse('/company-reports?otp=secret')).toString(),
      '/company-reports',
    );
  });

  test(
    'T14 devuelve los sectores públicos nuevos y conserva enlaces antiguos',
    () {
      for (final label in [
        'Administración pública',
        'Transporte y almacenamiento',
        'Comercio y Retail',
      ]) {
        final link = participantLocation(1, filters: {'sector': label});
        expect(catalogFiltersFromUri(link)['sector'], label);
        expect(canonicalWebLocation(link), link);
      }
      expect(
        participantLocation(
          1,
          filters: {'sector': 'No labora'},
        ).queryParameters.containsKey('sector'),
        isFalse,
      );
    },
  );

  test('solo dos IDs diferentes y un CUID de proyecto válido', () {
    expect(comparisonIds('$job,$app'), [job, app]);
    expect(comparisonIds('$job,$job'), isEmpty);
    expect(comparisonIds('$job,private@example.invalid'), isEmpty);
    expect(
      recoverableRole(
        '/student-profile-experience-projects/cabcdefghijklmnopqrstuvwx/edit',
      ),
      'STUDENT',
    );
    expect(
      recoverableRole('/company-vacancies/$job/applicants/$app'),
      'COMPANY',
    );
  });

  test('el historial no codifica ni rehidrata extras de memoria', () {
    const codec = VolatileRouteExtraCodec();
    expect(
      codec.encode({
        'currentPassword': 'synthetic',
        'cv': [1, 2],
      }),
      isNull,
    );
    expect(codec.decode({'otp': 'synthetic'}), isNull);
  });
}
