import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/create_vacancy_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_job_model.dart';
import 'company_jobs_session_race_test.dart' show Session;

void main() {
  for (final status in [200, 401]) {
    for (final operation in ['save', 'publish']) {
      test('$status tardío de $operation no cierra la nueva empresa', () async {
        final held = Completer<RequestInterceptorHandler>();
        RequestOptions? request;
        final dio = Dio()
          ..interceptors.add(
            InterceptorsWrapper(
              onRequest: (r, h) {
                request = r;
                held.complete(h);
              },
            ),
          );
        final container = ProviderContainer(
          overrides: [
            sessionProvider.overrideWith(Session.new),
            createVacancyHttpProvider.overrideWithValue(dio),
          ],
        );
        addTearDown(container.dispose);
        await container.read(sessionProvider.future);
        final notifier = container.read(createVacancyProvider.notifier);
        final future = operation == 'save'
            ? notifier.saveDraft(payload: {'title': 'S08'}, jobId: 'synthetic')
            : notifier.publishDraft(
                jobId: 'synthetic',
                payload: CompanyJob.fromJson({
                  'id': 'synthetic',
                  'title': 'S08',
                }).toPreviewPayload(),
              );
        final settled = future.then<Object?>(
          (_) => null,
          onError: (Object e) => e,
        );
        final handler = await held.future;
        (container.read(sessionProvider.notifier) as Session).switchAccount();
        await Future<void>.delayed(Duration.zero);
        if (status == 401) {
          handler.reject(
            DioException(
              requestOptions: request!,
              response: Response(requestOptions: request!, statusCode: 401),
            ),
          );
        } else {
          handler.resolve(
            Response(
              requestOptions: request!,
              statusCode: 200,
              data: {
                'success': true,
                'message': 'Operación de A',
                'data': {'jobId': 'synthetic'},
              },
            ),
          );
        }
        await settled;
        expect(container.read(sessionProvider).requireValue, 'B');
        expect(container.read(createVacancyProvider).errorMessage, isNull);
        expect(container.read(createVacancyProvider).successMessage, isNull);
        expect(
          (container.read(sessionProvider.notifier) as Session).logouts,
          0,
        );
      });
    }
  }
}
