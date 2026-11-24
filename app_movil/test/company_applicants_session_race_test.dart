import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_applicants_provider.dart';
import 'company_jobs_session_race_test.dart' show Session;

void main() {
  for (final operation in ['refresh', 'quiet refresh', 'status']) {
    for (final code in [200, 401]) {
      test(
        '$operation tardío $code no muestra candidatos ni cierra la empresa nueva',
        () async {
          final held = Completer<RequestInterceptorHandler>();
          RequestOptions? old;
          int aReads = 0;
          Map<String, dynamic> envelope(String owner) => {
            'success': true,
            'data': {
              'applications': [
                {
                  'id': owner,
                  'jobId': 'job',
                  'status': 'PENDING',
                  'user': {'id': owner, 'email': '$owner@example.invalid'},
                },
              ],
            },
          };
          final dio = Dio()
            ..interceptors.add(
              InterceptorsWrapper(
                onRequest: (r, h) {
                  final a = r.headers['Authorization'] == 'Bearer A';
                  if (a &&
                      ((operation == 'status' && r.method == 'PATCH') ||
                          (operation != 'status' && ++aReads == 2))) {
                    old = r;
                    held.complete(h);
                    return;
                  }
                  h.resolve(
                    Response(
                      requestOptions: r,
                      statusCode: 200,
                      data: envelope(a ? 'A' : 'B'),
                    ),
                  );
                },
              ),
            );
          final c = ProviderContainer(
            overrides: [
              sessionProvider.overrideWith(Session.new),
              companyApplicantsHttpProvider.overrideWithValue(dio),
            ],
          );
          addTearDown(c.dispose);
          final p = companyApplicantsProvider('job');
          await c.read(p.future);
          final notifier = c.read(p.notifier);
          final pending = operation == 'status'
              ? notifier.updateStatus('A', 'REVIEWING')
              : notifier.refresh(showLoading: operation == 'refresh');
          final settled = pending.then<Object?>(
            (_) => null,
            onError: (Object e) => e,
          );
          final handler = await held.future;
          if (operation == 'quiet refresh') {
            expect(c.read(p).isLoading, isFalse);
            expect(c.read(p).requireValue.single.id, 'A');
          }
          (c.read(sessionProvider.notifier) as Session).switchAccount();
          await c.read(p.future);
          if (code == 401) {
            handler.reject(
              DioException(
                requestOptions: old!,
                response: Response(requestOptions: old!, statusCode: 401),
              ),
            );
          } else {
            handler.resolve(
              Response(
                requestOptions: old!,
                statusCode: 200,
                data: envelope('old-A'),
              ),
            );
          }
          await settled;
          expect(c.read(sessionProvider).requireValue, 'B');
          expect(c.read(p).requireValue.single.id, 'B');
          expect((c.read(sessionProvider.notifier) as Session).logouts, 0);
        },
      );
    }
  }
}
