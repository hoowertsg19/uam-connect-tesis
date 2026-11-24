import 'dart:async';

import 'package:bolsa_trabajo_uam/features/company/providers/company_dashboard_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http_parser/http_parser.dart';

class _Session extends SessionNotifier {
  @override
  Future<String> build() async => 'dashboard-session';
}

const _dashboard = {
  'success': true,
  'data': {'companyName': 'Empresa sintética'},
};

ProviderContainer _container(Dio dio) => ProviderContainer(
  overrides: [
    sessionProvider.overrideWith(_Session.new),
    companyDashboardHttpProvider.overrideWithValue(dio),
  ],
);

void main() {
  test(
    'carga inicial y varias recargas comparten una sola consulta equivalente',
    () async {
      final started = Completer<void>();
      final completion = Completer<void>();
      var requests = 0;
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) async {
              requests++;
              if (!started.isCompleted) started.complete();
              await completion.future;
              handler.resolve(
                Response(
                  requestOptions: request,
                  statusCode: 200,
                  data: _dashboard,
                ),
              );
            },
          ),
        );
      final container = _container(dio);
      addTearDown(container.dispose);
      final initial = container.read(companyDashboardProvider.future);
      await started.future;
      final notifier = container.read(companyDashboardProvider.notifier);
      final manual = Future.wait([
        notifier.refresh(),
        notifier.refresh(),
        notifier.loadCandidatePage(1),
      ]);
      completion.complete();
      await initial;
      await manual;
      expect(requests, 1);
      expect(
        container.read(companyDashboardProvider).requireValue.companyName,
        'Empresa sintética',
      );
    },
  );

  for (final header in [
    '2',
    formatHttpDate(DateTime.now().toUtc().add(const Duration(minutes: 2))),
  ]) {
    test(
      'respeta Retry-After y evita reintentos automáticos o manuales durante la ventana ($header)',
      () async {
        var requests = 0;
        final dio = Dio()
          ..interceptors.add(
            InterceptorsWrapper(
              onRequest: (request, handler) {
                requests++;
                handler.reject(
                  DioException(
                    requestOptions: request,
                    response: Response(
                      requestOptions: request,
                      statusCode: 429,
                      headers: Headers.fromMap({
                        'Retry-After': [header],
                      }),
                    ),
                  ),
                );
              },
            ),
          );
        final container = _container(dio);
        addTearDown(container.dispose);
        final subscription = container.listen(
          companyDashboardProvider,
          (_, _) {},
        );
        addTearDown(subscription.close);
        await expectLater(
          container.read(companyDashboardProvider.future),
          throwsA(
            isA<CompanyDashboardRateLimit>().having(
              (e) => e.waiting,
              'espera',
              true,
            ),
          ),
        );
        final notifier = container.read(companyDashboardProvider.notifier);
        await notifier.refresh();
        await expectLater(
          notifier.loadCandidatePage(2),
          throwsA(isA<CompanyDashboardRateLimit>()),
        );
        await Future<void>.delayed(const Duration(milliseconds: 240));
        expect(requests, 1);
      },
    );
  }

  test('permite un nuevo intento cuando vence Retry-After', () async {
    var requests = 0;
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            if (++requests == 1) {
              handler.reject(
                DioException(
                  requestOptions: request,
                  response: Response(
                    requestOptions: request,
                    statusCode: 429,
                    headers: Headers.fromMap({
                      'Retry-After': ['1'],
                    }),
                  ),
                ),
              );
            } else {
              handler.resolve(
                Response(
                  requestOptions: request,
                  statusCode: 200,
                  data: _dashboard,
                ),
              );
            }
          },
        ),
      );
    final container = _container(dio);
    addTearDown(container.dispose);
    await expectLater(
      container.read(companyDashboardProvider.future),
      throwsA(isA<CompanyDashboardRateLimit>()),
    );
    await Future<void>.delayed(const Duration(milliseconds: 1050));
    await container.read(companyDashboardProvider.notifier).refresh();
    expect(requests, 2);
    expect(container.read(companyDashboardProvider).hasValue, true);
  });
}
