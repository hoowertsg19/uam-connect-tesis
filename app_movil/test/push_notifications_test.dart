import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/services/push_notifications.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

String jwt(String id, String role) =>
    'header.${base64Url.encode(utf8.encode(jsonEncode({'userId': id, 'role': role})))}.signature';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => jwt('alice', 'STUDENT');
  void change(String value) {
    state = AsyncData(value);
  }
}

class Adapter implements HttpClientAdapter {
  final entered = Completer<void>();
  int reads = 0;
  int marks = 0;
  bool unavailable = false;
  Completer<void>? gate;
  Map<String, dynamic> notice = {
    'id': 'notice',
    'type': 'APPLICATION_STATUS',
    'metadata': {'applicationId': 'application'},
    'isRead': false,
  };
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? stream,
    Future<void>? cancelFuture,
  ) async {
    if (options.method == 'GET') {
      reads++;
      if (!entered.isCompleted) entered.complete();
      if (gate != null) await gate!.future;
    } else {
      marks++;
    }
    return ResponseBody.fromString(
      jsonEncode({'success': true, 'data': notice}),
      unavailable ? 404 : 200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  for (final scenario in [
    'normal',
    'duplicate',
    'reassigned',
    'missing',
    'cold',
  ]) {
    testWidgets('push apertura $scenario', (tester) async {
      final adapter = Adapter();
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          pushServiceProvider.overrideWith(
            (ref) => PushService(
              ref,
              apiFactory: (session) =>
                  Dio(BaseOptions(baseUrl: 'http://localhost/api/'))
                    ..httpClientAdapter = adapter,
            ),
          ),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      final router = GoRouter(
        initialLocation: '/student-dashboard',
        routes: [
          for (final path in [
            '/login',
            '/role-selection',
            '/student-dashboard',
            '/student-notifications',
            '/student-application-detail/:id',
          ])
            GoRoute(
              path: path,
              builder: (_, _) => Scaffold(body: Text(path)),
            ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(MaterialApp.router(routerConfig: router));
      final service = container.read(pushServiceProvider);
      service.attach(router);
      final session = container.read(sessionProvider.notifier) as Session;
      if (scenario == 'missing') adapter.unavailable = true;
      if (scenario == 'cold') {
        session.change('');
        await service.open('notice');
        expect(adapter.reads, 0);
        session.change(jwt('alice', 'STUDENT'));
        router.go('/login');
        await tester.pumpAndSettle();
        expect(adapter.reads, 0);
        router.go('/student-notifications');
        await tester.pumpAndSettle();
      } else {
        adapter.gate = Completer<void>();
        final pending = service.open('notice');
        await tester.pumpAndSettle();
        expect(adapter.reads, 1);
        if (scenario == 'duplicate') await service.open('notice');
        if (scenario == 'reassigned') session.change(jwt('bob', 'STUDENT'));
        adapter.gate!.complete();
        await tester.pumpAndSettle();
        await pending;
      }
      expect(adapter.reads, 1);
      expect(
        adapter.marks,
        scenario == 'missing' || scenario == 'reassigned' ? 0 : 1,
      );
      expect(
        router.routerDelegate.currentConfiguration.last.matchedLocation,
        scenario == 'reassigned'
            ? '/student-dashboard'
            : scenario == 'missing'
            ? '/student-notifications'
            : '/student-application-detail/application',
      );
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 3));
    });
  }
}
