import 'dart:async';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'company_jobs_session_race_test.dart' show Session;

void main() {
  for (final unauthorized in [false, true]) {
    test(
      'Perfil: PATCH tardío ${unauthorized ? 401 : 200} de A respeta sesión B',
      () async {
        final dio = Dio();
        final release = Completer<void>();
        final started = Completer<void>();
        dio.interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) async {
              final owner = request.headers['Authorization'] == 'Bearer A'
                  ? 'A'
                  : 'B';
              if (request.method == 'PATCH') {
                started.complete();
                await release.future;
                if (unauthorized) {
                  handler.reject(
                    DioException(
                      requestOptions: request,
                      response: Response(
                        requestOptions: request,
                        statusCode: 401,
                      ),
                    ),
                  );
                  return;
                }
              }
              handler.resolve(
                Response(
                  requestOptions: request,
                  statusCode: 200,
                  data: {
                    'success': true,
                    'data': {
                      'id': owner,
                      'companyName': 'Perfil $owner',
                      'revision': 0,
                    },
                  },
                ),
              );
            },
          ),
        );
        final container = ProviderContainer(
          overrides: [
            sessionProvider.overrideWith(Session.new),
            companyProfileHttpProvider.overrideWithValue(dio),
          ],
        );
        addTearDown(container.dispose);
        container.listen(companyProfileProvider, (_, _) {});
        expect((await container.read(companyProfileProvider.future)).id, 'A');
        final operation = container
            .read(companyProfileProvider.notifier)
            .updateProfile(
              revision: 0,
              changes: {'description': 'Perfil A editado'},
            );
        final rejected = expectLater(operation, throwsA(anything));
        await started.future;
        (container.read(sessionProvider.notifier) as Session).switchAccount();
        expect((await container.read(companyProfileProvider.future)).id, 'B');
        release.complete();
        await rejected;
        expect(container.read(sessionProvider).requireValue, 'B');
        expect(
          container.read(companyProfileProvider).requireValue.companyName,
          'Perfil B',
        );
      },
    );
  }

  test(
    'Buzón: un borrado diferido de A no se ejecuta ni restaura en B',
    () async {
      final dio = Dio();
      final calls = <String>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            calls.add(request.method);
            final owner = request.headers['Authorization'] == 'Bearer A'
                ? 'A'
                : 'B';
            handler.resolve(
              Response(
                requestOptions: request,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': {
                    'notifications': [
                      {
                        'id': owner,
                        'message': 'Privado $owner',
                        'isRead': false,
                      },
                    ],
                  },
                },
              ),
            );
          },
        ),
      );
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          companyNotificationsHttpProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(container.dispose);
      container.listen(companyNotificationsProvider, (_, _) {});
      await container.read(companyNotificationsProvider.future);
      final notifier = container.read(companyNotificationsProvider.notifier);
      final pending = notifier.removeNotificationLocally('A')!;
      (container.read(sessionProvider.notifier) as Session).switchAccount();
      await container.read(companyNotificationsProvider.future);
      await notifier.commitDeleteNotification(pending);
      notifier.restoreNotificationLocally(pending);
      expect(
        container.read(companyNotificationsProvider).requireValue.single.id,
        'B',
      );
      expect(calls, ['GET', 'GET']);
    },
  );
}
