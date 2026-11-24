import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/personal_information_editor.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Session extends SessionNotifier {
  @override
  Future<String> build() async => 'synthetic-first-session';
  void switchAccount() => state = const AsyncData('synthetic-second-session');
}

class _Adapter implements HttpClientAdapter {
  final requests = <RequestOptions>[];
  Future<ResponseBody>? pendingRead;
  var values = <String, Object?>{
    for (final name in [
      'originCountry',
      'nationality',
      'departmentCode',
      'municipalityCode',
      'identityNumber',
      'passportNumber',
      'maritalStatus',
      'ethnicity',
      'disability',
    ])
      name: null,
  };

  ResponseBody response(Map<String, Object?> data) => ResponseBody.fromString(
    jsonEncode({'success': true, 'data': data}),
    200,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );

  ResponseBody profile() => response({
    'enabled': true,
    'revision': 0,
    'values': values,
    'purposes': {
      'ethnicity': null,
      'disability': 'Finalidad ficticia de pruebas.',
    },
    'catalogs': {
      'countries': [
        {'code': 'NI', 'name': 'Nicaragua'},
        {'code': 'CR', 'name': 'Costa Rica'},
      ],
      'departments': [
        {
          'code': '55',
          'name': 'Managua',
          'municipalities': [
            {'code': '5522', 'name': 'Ciudad Sandino'},
          ],
        },
        {
          'code': '25',
          'name': 'Estelí',
          'municipalities': [
            {'code': '2515', 'name': 'Pueblo Nuevo'},
          ],
        },
      ],
      'maritalStatuses': [
        {'code': 'SINGLE', 'name': 'Soltero/a'},
      ],
    },
  });

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    if (options.method == 'GET') {
      return pendingRead == null ? profile() : pendingRead!;
    }
    values = {
      ...values,
      ...Map<String, Object?>.from((options.data as Map)['changes'] as Map),
    };
    return response({'revision': 1, 'values': values});
  }

  @override
  void close({bool force = false}) {}
}

Future<ProviderContainer> _mount(WidgetTester tester, _Adapter adapter) async {
  final dio = Dio(BaseOptions(baseUrl: 'https://test.invalid/api/'))
    ..httpClientAdapter = adapter;
  final container = ProviderContainer(
    overrides: [
      sessionProvider.overrideWith(_Session.new),
      studentProfileDioProvider.overrideWithValue(dio),
    ],
  );
  addTearDown(container.dispose);
  await container.read(sessionProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            padding: EdgeInsets.all(16),
            child: PersonalInformationEditor(),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return container;
}

Future<void> _tap(WidgetTester tester, Finder target) async {
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
  await tester.pumpAndSettle();
}

Future<void> _choose(WidgetTester tester, String field, String option) async {
  await _tap(tester, find.byKey(ValueKey(field)));
  await tester.tap(find.text(option).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'formulario adaptativo de 320 px con municipio dependiente, documento enmascarado y actualización parcial',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 740);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final adapter = _Adapter();
      await _mount(tester, adapter);
      expect(adapter.requests, isEmpty);
      await _tap(tester, find.text('Consultar y editar información personal'));
      await _choose(tester, 'originCountry', 'Costa Rica');
      expect(find.byKey(const ValueKey('passportNumber')), findsNothing);
      await _choose(tester, 'nationality', 'Costa Rica');
      await _tap(tester, find.text('Guardar información'));
      expect(
        find.text('Indica tu pasaporte para la nacionalidad declarada.'),
        findsOneWidget,
      );
      final passport = find.byKey(const ValueKey('passportNumber'));
      expect(
        tester
            .widget<TextField>(
              find.descendant(of: passport, matching: find.byType(TextField)),
            )
            .obscureText,
        true,
      );
      await tester.ensureVisible(passport);
      await tester.enterText(passport, '000-QA-PASS');
      await _choose(tester, 'originCountry', 'Nicaragua');
      await _choose(tester, 'departmentCode', 'Managua');
      await _choose(tester, 'municipalityCode', 'Ciudad Sandino');
      await _choose(tester, 'departmentCode', 'Estelí');
      await _tap(tester, find.text('Guardar información'));
      expect(
        find.text('Selecciona un municipio compatible o retira el anterior.'),
        findsOneWidget,
      );
      await _choose(tester, 'municipalityCode', 'Pueblo Nuevo');
      await _choose(tester, 'ethnicity', 'Prefiero no declarar');
      expect(find.textContaining('Finalidad ficticia'), findsOneWidget);
      await _tap(tester, find.text('Guardar información'));
      expect(find.text('Información personal guardada.'), findsOneWidget);
      expect(adapter.requests.last.data, {
        'revision': 0,
        'changes': {
          'originCountry': 'NI',
          'nationality': 'CR',
          'departmentCode': '25',
          'municipalityCode': '2515',
          'passportNumber': '000-QA-PASS',
          'ethnicity': {'state': 'DECLINED'},
        },
      });
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('descarta una lectura que termina después del cambio de cuenta', (
    tester,
  ) async {
    final adapter = _Adapter();
    final pending = Completer<ResponseBody>();
    adapter.pendingRead = pending.future;
    final container = await _mount(tester, adapter);
    await tester.tap(find.text('Consultar y editar información personal'));
    await tester.pump();
    expect(find.text('Cargando información personal…'), findsOneWidget);
      for (var i = 0; adapter.requests.isEmpty && i < 20; i++) {
        await tester.pump(const Duration(milliseconds: 20));
      }
      expect(adapter.requests, hasLength(1));
    (container.read(sessionProvider.notifier) as _Session).switchAccount();
    adapter.values['identityNumber'] = '000-DATO-FICTICIO';
    pending.complete(adapter.profile());
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('identityNumber')), findsNothing);
    expect(find.text('Cargar información personal'), findsOneWidget);
    expect(
      adapter.requests.single.headers['Authorization'],
      'Bearer synthetic-first-session',
    );
  });
}
