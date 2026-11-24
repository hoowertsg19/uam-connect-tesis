import 'dart:async';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/widgets/company_identity_changes.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'company_jobs_session_race_test.dart' show Session;

final _profile = CompanyProfileData.fromJson({
  'companyName': 'Empresa verificada QA',
  'nif': 'J0310000004340',
  'contactName': 'Persona original',
  'revision': 0,
});

void main() {
  Future<void> tap(WidgetTester tester, String name) async {
    final target = find.text(name).last;
    await tester.ensureVisible(target);
    await tester.pumpAndSettle();
    await tester.tap(target);
    await tester.pumpAndSettle();
  }

  Finder input(String label) => find.byWidgetPredicate(
    (widget) => widget is TextField && widget.decoration?.labelText == label,
  );

  Future<ProviderContainer> mount(WidgetTester tester, Dio dio) async {
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith(Session.new),
        companyProfileHttpProvider.overrideWithValue(dio),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          home: Scaffold(
            body: Consumer(
              builder: (context, ref, _) {
                final owner = ref.watch(sessionProvider).asData?.value;
                return SingleChildScrollView(
                  child: CompanyIdentityChanges(
                    key: ValueKey(owner),
                    profile: _profile,
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return container;
  }

  testWidgets(
    'crea con confirmación y conserva la clave al reintentar; puede retirar en 320 px',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 840));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      String? state;
      final keys = <String>[];
      final record = {
        'id': 'fixture',
        'fields': ['companyName'],
        'createdAt': '2026-11-21T14:00:00.000Z',
        'reason': 'Corrección de prueba',
        'previous': {'companyName': 'Empresa verificada QA'},
        'current': {'companyName': 'Empresa verificada QA'},
        'proposed': {'companyName': 'Empresa propuesta Ñ'},
      };
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              expect(request.headers['Authorization'], 'Bearer A');
              Map<String, dynamic> data;
              if (request.method == 'POST' &&
                  !request.path.endsWith('/cancel')) {
                final body = request.data as Map;
                keys.add(body['requestKey'] as String);
                expect(body['proposed'], {
                  'companyName': 'Empresa propuesta Ñ',
                });
                expect(body['revision'], 0);
                if (keys.length == 1) {
                  handler.reject(
                    DioException(
                      requestOptions: request,
                      response: Response(
                        requestOptions: request,
                        statusCode: 503,
                        data: {'message': 'Error sintético temporal'},
                      ),
                    ),
                  );
                  return;
                }
                state = 'PENDING';
                data = {...record, 'status': state};
              } else if (request.path.endsWith('/cancel')) {
                state = 'CANCELLED';
                data = {
                  ...record,
                  'status': state,
                  'resolvedAt': '2026-11-21T15:00:00.000Z',
                };
              } else {
                data = {
                  'rows': state == null
                      ? []
                      : [
                          {...record, 'status': state},
                        ],
                  'pendingId': state == 'PENDING' ? 'fixture' : null,
                  'pagination': {'totalPages': 1},
                };
              }
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: {'success': true, 'data': data},
                ),
              );
            },
          ),
        );
      addTearDown(dio.close);
      await mount(tester, dio);
      await tap(tester, 'Solicitar modificación');
      await tap(tester, 'Nueva solicitud');
      await tap(tester, 'Revisar envío');
      expect(find.textContaining('al menos 3 caracteres'), findsOneWidget);
      await tap(tester, 'Cambiar Razón social');
      await tester.enterText(
        input('Valor propuesto para Razón social'),
        'Empresa propuesta Ñ',
      );
      await tester.ensureVisible(input('Motivo de la solicitud'));
      await tester.enterText(
        input('Motivo de la solicitud'),
        'Corrección de prueba',
      );
      await tap(tester, 'Revisar envío');
      expect(keys, isEmpty);
      await tap(tester, 'Confirmar envío');
      expect(find.text('Error sintético temporal'), findsOneWidget);
      await tap(tester, 'Revisar envío');
      await tap(tester, 'Confirmar envío');
      expect(keys.length, 2);
      expect(keys.toSet().length, 1);
      expect(find.text('Solicitud registrada.'), findsOneWidget);
      expect(find.text('Vigente · Empresa verificada QA'), findsOneWidget);
      expect(find.text('Nueva solicitud'), findsNothing);
      await tap(tester, 'Retirar solicitud');
      await tap(tester, 'Confirmar retirada');
      expect(find.text('Solicitud cancelada.'), findsOneWidget);
      expect(find.text('Nueva solicitud'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('descarta una lectura tardía al cambiar de cuenta', (
    tester,
  ) async {
    final permit = Completer<void>();
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) async {
            if (request.headers['Authorization'] == 'Bearer A') {
              await permit.future;
            }
            handler.resolve(
              Response(
                requestOptions: request,
                data: {
                  'success': true,
                  'data': {
                    'rows': [],
                    'pendingId': 'privado',
                    'pagination': {'totalPages': 1},
                  },
                },
              ),
            );
          },
        ),
      );
    addTearDown(dio.close);
    final container = await mount(tester, dio);
    await tester.tap(find.text('Solicitar modificación'));
    await tester.pump(const Duration(milliseconds: 250));
    (container.read(sessionProvider.notifier) as Session).switchAccount();
    permit.complete();
    await tester.pumpAndSettle();
    expect(find.textContaining('solicitud pendiente'), findsNothing);
  });
}
