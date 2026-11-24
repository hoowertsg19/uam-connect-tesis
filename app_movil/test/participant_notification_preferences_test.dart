import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_notification_preferences_screen.dart';

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'first';
  void change() => state = const AsyncData('second');
}

void main() {
  test(
    'carga, guarda y revierte una preferencia si falla el servidor',
    () async {
      final dio = Dio(BaseOptions(baseUrl: 'https://example.invalid/api/'));
      var fail = false;
      var stored = true;
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            expect(request.headers['Authorization'], 'Bearer first');
            if (request.method == 'PATCH') {
              if (fail) {
                handler.reject(DioException(requestOptions: request));
                return;
              }
              stored = request.data['applicationEmail'] as bool;
            }
            handler.resolve(
              Response(
                requestOptions: request,
                statusCode: 200,
                data: {
                  'data': {
                    'applicationUpdates': true,
                    'applicationEmail': stored,
                  },
                },
              ),
            );
          },
        ),
      );
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(TestSession.new),
          participantPreferencesDioProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(container.dispose);
      expect(
        (await container.read(
          participantNotificationPreferencesProvider.future,
        ))['applicationEmail'],
        true,
      );
      final notifier = container.read(
        participantNotificationPreferencesProvider.notifier,
      );
      await notifier.save('applicationEmail', false);
      expect(
        container
            .read(participantNotificationPreferencesProvider)
            .requireValue['applicationEmail'],
        false,
      );
      fail = true;
      await expectLater(
        notifier.save('applicationEmail', true),
        throwsA(isA<DioException>()),
      );
      expect(
        container
            .read(participantNotificationPreferencesProvider)
            .requireValue['applicationEmail'],
        false,
      );
    },
  );

  test(
    'respuesta de guardado anterior no modifica la siguiente cuenta',
    () async {
      final dio = Dio(BaseOptions(baseUrl: 'https://example.invalid/api/'));
      final pending = Completer<void>();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) async {
            if (request.method == 'PATCH') await pending.future;
            final second = request.headers['Authorization'] == 'Bearer second';
            handler.resolve(
              Response(
                requestOptions: request,
                statusCode: 200,
                data: {
                  'data': {
                    'applicationUpdates': true,
                    'applicationEmail': second ? false : true,
                  },
                },
              ),
            );
          },
        ),
      );
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(TestSession.new),
          participantPreferencesDioProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(container.dispose);
      await container.read(participantNotificationPreferencesProvider.future);
      final saving = container
          .read(participantNotificationPreferencesProvider.notifier)
          .save('applicationEmail', false);
      await Future<void>.delayed(Duration.zero);
      (container.read(sessionProvider.notifier) as TestSession).change();
      await container.read(participantNotificationPreferencesProvider.future);
      pending.complete();
      await saving;
      expect(
        container
            .read(participantNotificationPreferencesProvider)
            .requireValue['applicationEmail'],
        false,
      );
    },
  );
}
