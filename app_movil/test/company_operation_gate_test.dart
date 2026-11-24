import 'dart:async';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_operation_gate.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'company_jobs_session_race_test.dart' show Session;

void main() {
  test(
    'la solicitud de habilitación usa la URL base también sin interceptores de debug',
    () {
      final container = ProviderContainer();
      addTearDown(container.dispose);
      final dio = container.read(companyOperationDioProvider);
      addTearDown(dio.close);
      expect(dio.options.baseUrl, ApiConfig.baseUrl);
      expect(dio.options.baseUrl, isNotEmpty);
    },
  );

  Future<ProviderContainer> mount(
    WidgetTester tester,
    Dio dio, {
    String location = '/company-vacancies/new',
  }) async {
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        companyOperationDioProvider.overrideWithValue(dio),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          home: CompanyOperationGate(
            location: location,
            child: const Scaffold(body: Text('Contenido de la ruta')),
          ),
        ),
      ),
    );
    return container;
  }

  void answer(
    RequestOptions request,
    RequestInterceptorHandler handler,
    bool enabled,
  ) {
    handler.resolve(
      Response(
        requestOptions: request,
        data: {
          'success': true,
          'data': {
            'operationStatus': enabled ? 'ENABLED' : 'SUSPENDED',
            'canOperate': enabled,
          },
        },
      ),
    );
  }

  testWidgets(
    'bloquea un enlace directo a 320 px y recupera operaciones al reactivar',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 720));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      var enabled = false;
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) => answer(request, handler, enabled),
          ),
        );
      await mount(tester, dio);
      await tester.pumpAndSettle();
      expect(find.text('Empresa suspendida'), findsOneWidget);
      expect(find.text('Consultar avisos'), findsOneWidget);
      expect(find.text('Contenido de la ruta'), findsNothing);
      enabled = true;
      await tester.tap(find.text('Actualizar estado'));
      await tester.pumpAndSettle();
      expect(find.text('Contenido de la ruta'), findsOneWidget);
      expect(find.text('Empresa suspendida'), findsNothing);
    },
  );

  testWidgets('los avisos siguen disponibles sin permiso para operar', (
    tester,
  ) async {
    final requests = <String>[];
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            requests.add(request.path);
            answer(request, handler, false);
          },
        ),
      );
    await mount(tester, dio, location: '/company-notifications');
    await tester.pumpAndSettle();
    expect(find.text('Contenido de la ruta'), findsOneWidget);
    expect(requests, ['company/operation-status']);
  });

  testWidgets(
    'una habilitación de otra sesión no desbloquea a la cuenta suspendida',
    (tester) async {
      final release = Completer<void>();
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) async {
              final previousAccount =
                  request.headers['Authorization'] == 'Bearer A';
              if (previousAccount) await release.future;
              answer(request, handler, previousAccount);
            },
          ),
        );
      final state = await mount(tester, dio);
      await tester.pump();
      (state.read(sessionProvider.notifier) as Session).switchAccount();
      await tester.pumpAndSettle();
      expect(find.text('Empresa suspendida'), findsOneWidget);
      release.complete();
      await tester.pumpAndSettle();
      expect(find.text('Empresa suspendida'), findsOneWidget);
      expect(find.text('Contenido de la ruta'), findsNothing);
    },
  );
}
