import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_dashboard_provider.dart';

class Session extends SessionNotifier {
  int logouts = 0;
  @override
  Future<String> build() async => 'A';
  void switchAccount() => state = const AsyncData('B');
  @override
  Future<void> logout() async {
    logouts++;
    state = const AsyncData('');
  }
}

void main() {
  for (final unauthorized in [false, true]) {
    test(
      'respuesta tardía de A no ${unauthorized ? 'cierra sesión B' : 'sustituye vacantes B'}',
      () async {
        final dio = Dio();
        final held = Completer<RequestInterceptorHandler>();
        RequestOptions? oldRequest;
        int aCalls = 0;
        dio.interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              final a = request.headers['Authorization'] == 'Bearer A';
              if (a && ++aCalls == 2) {
                oldRequest = request;
                held.complete(handler);
                return;
              }
              handler.resolve(
                Response(
                  requestOptions: request,
                  statusCode: 200,
                  data: {
                    'success': true,
                    'data': {'companyName': a ? 'A' : 'B'},
                  },
                ),
              );
            },
          ),
        );
        final container = ProviderContainer(
          overrides: [
            sessionProvider.overrideWith(Session.new),
            companyDashboardHttpProvider.overrideWithValue(dio),
          ],
        );
        addTearDown(container.dispose);
        final sub = container.listen(companyDashboardProvider, (_, _) {});
        addTearDown(sub.close);
        await container.read(companyDashboardProvider.future);
        final pending = container
            .read(companyDashboardProvider.notifier)
            .refresh();
        final handler = await held.future;
        (container.read(sessionProvider.notifier) as Session).switchAccount();
        await container.read(companyDashboardProvider.future);
        if (unauthorized) {
          handler.reject(
            DioException(
              requestOptions: oldRequest!,
              response: Response(requestOptions: oldRequest!, statusCode: 401),
            ),
          );
        } else {
          handler.resolve(
            Response(
              requestOptions: oldRequest!,
              statusCode: 200,
              data: {
                'success': true,
                'data': {'companyName': 'old-A'},
              },
            ),
          );
        }
        await pending;
        expect(container.read(sessionProvider).requireValue, 'B');
        expect(
          container.read(companyDashboardProvider).requireValue.companyName,
          'B',
        );
        expect(
          (container.read(sessionProvider.notifier) as Session).logouts,
          0,
        );
      },
    );
  }
}
