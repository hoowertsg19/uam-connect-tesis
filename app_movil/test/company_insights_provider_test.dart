import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_insights_provider.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'fixture';
}

class Repository extends CompanyInsightsRepository {
  final prefs = {'newApplicants': true, 'jobApproval': true};
  bool fail = false;
  @override
  Future<Map<String, dynamic>> request(
    String token,
    String endpoint, {
    Map<String, bool>? body,
  }) async {
    if (fail) throw Exception('offline');
    if (body != null) prefs.addAll(body);
    return {...prefs};
  }
}

void main() {
  test('preferencia persiste al recargar y fallo no simula guardado', () async {
    final repo = Repository();
    final c = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        companyInsightsRepositoryProvider.overrideWithValue(repo),
      ],
    );
    addTearDown(c.dispose);
    await c.read(companyNotificationPreferencesProvider.future);
    await c
        .read(companyNotificationPreferencesProvider.notifier)
        .saveSelection('newApplicants', false);
    c.invalidate(companyNotificationPreferencesProvider);
    expect(
      (await c.read(
        companyNotificationPreferencesProvider.future,
      ))['newApplicants'],
      false,
    );
    repo.fail = true;
    await expectLater(
      c
          .read(companyNotificationPreferencesProvider.notifier)
          .saveSelection('newApplicants', true),
      throwsException,
    );
    expect(
      c
          .read(companyNotificationPreferencesProvider)
          .requireValue['newApplicants'],
      false,
    );
  });
}
