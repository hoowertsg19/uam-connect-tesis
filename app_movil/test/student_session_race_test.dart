import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_applications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_saved_jobs_provider.dart';

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'a';
  void switchToB() => state = const AsyncData('b');
  @override
  Future<void> logout() async => state = const AsyncData('');
}

class DelayedAdapter implements HttpClientAdapter {
  final Completer<ResponseBody> mutation = Completer();
  final Completer<void> started = Completer();
  @override
  Future<ResponseBody> fetch(
    RequestOptions request,
    Stream<Uint8List>? stream,
    Future<void>? cancel,
  ) {
    if (request.method != 'GET') {
      started.complete();
      return mutation.future;
    }
    final isB = request.headers['Authorization'] == 'Bearer b';
    final data =
        request.path.contains('applications') ||
            request.path.contains('jobs/saved')
        ? <Object>[]
        : <String, dynamic>{'userId': isB ? 'b' : 'a'};
    return Future.value(jsonBody({'success': true, 'data': data}));
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonBody(Object body, [int status = 200]) =>
    ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );

void main() {
  test('respuesta antigua de guardadas no modifica cuenta nueva', () async {
    final adapter = DelayedAdapter();
    final dio = Dio()..httpClientAdapter = adapter;
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(TestSession.new),
        studentSavedJobsDioProvider.overrideWithValue(dio),
      ],
    );
    addTearDown(container.dispose);
    await container.read(studentSavedJobsProvider.future);
    final future = container
        .read(studentSavedJobsProvider.notifier)
        .toggleSaved('1');
    final assertion = expectLater(future, throwsA(isA<Exception>()));
    await adapter.started.future;
    (container.read(sessionProvider.notifier) as TestSession).switchToB();
    await container.read(studentSavedJobsProvider.future);
    adapter.mutation.complete(
      jsonBody({
        'success': true,
        'data': {'jobId': '1', 'saved': true},
      }),
    );
    await assertion;
    expect(container.read(studentSavedJobsProvider).value, isEmpty);
  });
  test('respuesta antigua de perfil no sustituye cuenta nueva', () async {
    final adapter = DelayedAdapter();
    final dio = Dio()..httpClientAdapter = adapter;
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(TestSession.new),
        studentProfileDioProvider.overrideWithValue(dio),
      ],
    );
    addTearDown(container.dispose);
    await container.read(studentProfileProvider.future);
    final future = container
        .read(studentProfileProvider.notifier)
        .updateProfile(skills: ['Dart']);
    final assertion = expectLater(future, throwsA(isA<Exception>()));
    await adapter.started.future;
    (container.read(sessionProvider.notifier) as TestSession).switchToB();
    await container.read(studentProfileProvider.future);
    adapter.mutation.complete(
      jsonBody({
        'success': true,
        'data': {'userId': 'a'},
      }),
    );
    await assertion;
    expect(container.read(studentProfileProvider).value?.userId, 'b');
  });

  test('401 tardío de retiro no cierra la cuenta nueva', () async {
    final adapter = DelayedAdapter();
    final dio = Dio()..httpClientAdapter = adapter;
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(TestSession.new),
        studentApplicationsDioProvider.overrideWithValue(dio),
      ],
    );
    addTearDown(container.dispose);
    await container.read(studentApplicationsProvider.future);
    final future = container
        .read(studentApplicationsProvider.notifier)
        .withdrawApplication('1');
    final assertion = expectLater(future, throwsA(isA<Exception>()));
    await adapter.started.future;
    (container.read(sessionProvider.notifier) as TestSession).switchToB();
    await container.read(studentApplicationsProvider.future);
    adapter.mutation.complete(jsonBody({'message': 'expired'}, 401));
    await assertion;
    expect(container.read(sessionProvider).value, 'b');
  });

  for (final useProfile in [false, true]) {
    test('CV usa el contrato correcto y descarta la sesión anterior ($useProfile)', () async {
      final adapter = DelayedAdapter();
      RequestOptions? outgoing;
      final dio = Dio()..httpClientAdapter = adapter;
      dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
        if (options.method == 'PATCH') outgoing = options;
        handler.next(options);
      }));
      final container = ProviderContainer(overrides: [
        sessionProvider.overrideWith(TestSession.new),
        studentApplicationsDioProvider.overrideWithValue(dio),
      ]);
      addTearDown(container.dispose);
      await container.read(studentApplicationsProvider.future);
      final response = container.read(studentApplicationsProvider.notifier)
          .replaceApplicationCv(
            applicationId: '1',
            cvDocumentId: useProfile ? 'perfil-propio' : null,
            bytes: useProfile ? null : Uint8List.fromList([1, 2]),
          );
      final assertion = expectLater(response, throwsA(isA<Exception>()));
      await adapter.started.future;
      expect(outgoing?.path, 'participants/applications/1/cv');
      expect(outgoing?.headers['Authorization'], 'Bearer a');
      if (useProfile) {
        expect(outgoing?.data, {'cvDocumentId': 'perfil-propio'});
      } else {
        expect((outgoing?.data as FormData).files.single.key, 'cv');
      }
      (container.read(sessionProvider.notifier) as TestSession).switchToB();
      await container.read(studentApplicationsProvider.future);
      adapter.mutation.complete(jsonBody({'success': true, 'data': {'id': '1', 'status': 'PENDING'}}));
      await assertion;
      expect(container.read(studentApplicationsProvider).value, isEmpty);
    });
  }
}
