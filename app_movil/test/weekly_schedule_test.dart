import 'dart:async';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/weekly_schedule.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _Session extends SessionNotifier {
  @override
  Future<String> build() async => 'account-a';

  void switchAccount() => state = const AsyncData('account-b');
}

void main() {
  Future<void> mount(WidgetTester tester, ProviderContainer container) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 730);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: Scaffold(body: SingleChildScrollView(child: WeeklySchedule())),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> press(WidgetTester tester, String label) async {
    final control = find.text(label).first;
    await tester.ensureVisible(control);
    await tester.tap(control);
    await tester.pumpAndSettle();
  }

  Map<String, Object?> response(
    List<Map<String, Object?>> classes, [
    int revision = 0,
  ]) => {
    'data': {
      'revision': revision,
      'timeZone': 'America/Managua',
      'legacyMajor': 'Carrera sintética',
      'classes': classes,
      'document': null,
      'enrollments': [],
      'availability': {'declared': false, 'shared': false, 'intervals': []},
    },
  };

  ProviderContainer containerFor(Dio dio) => ProviderContainer(
    overrides: [
      sessionProvider.overrideWith(_Session.new),
      scheduleDioProvider.overrideWithValue(dio),
    ],
  );

  testWidgets(
    'crea, edita y elimina clases con confirmación del servidor en 320 px',
    (tester) async {
      final classes = <Map<String, Object?>>[];
      var revision = 0;
      final mutations = <String>[];
      final dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api/'))
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              if (request.method != 'GET') {
                expect(request.headers['X-Schedule-Revision'], '$revision');
                mutations.add(request.method);
                revision++;
                classes.clear();
                if (request.method != 'DELETE') {
                  classes.add({
                    ...request.data as Map<String, Object?>,
                    'id': 'qa-class',
                    'inEffect': true,
                    'enrollmentName': 'Carrera sintética',
                  });
                }
              }
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: response(classes.toList(), revision),
                ),
              );
            },
          ),
        );
      await mount(tester, containerFor(dio));
      await press(tester, 'Horarios y disponibilidad');
      expect(find.text('Aún no has registrado clases.'), findsOneWidget);
      await press(tester, 'Agregar clase');
      await press(tester, 'Elegir hora de inicio');
      await press(tester, 'OK');
      await press(tester, 'Elegir hora de fin');
      final mode = find.byIcon(Icons.keyboard_outlined);
      expect(mode, findsOneWidget);
      await tester.tap(mode);
      await tester.pumpAndSettle();
      final inputs = find.descendant(
        of: find.byType(TimePickerDialog),
        matching: find.byType(EditableText),
      );
      await tester.enterText(inputs.first, '09');
      await tester.enterText(inputs.last, '30');
      await press(tester, 'OK');
      final title = find.widgetWithText(
        TextField,
        'Asignatura o actividad (opcional)',
      );
      await tester.ensureVisible(title);
      await tester.enterText(title, 'Clase de prueba');
      await press(tester, 'Guardar clase');
      expect(classes.single['title'], 'Clase de prueba');
      expect(classes.single['end'], '09:30');
      await press(tester, 'Editar clase');
      await tester.ensureVisible(title);
      await tester.enterText(title, 'Clase corregida');
      await press(tester, 'Guardar clase');
      expect(classes.single['title'], 'Clase corregida');
      await press(tester, 'Eliminar clase');
      await press(tester, 'Confirmar retirada');
      expect(classes, isEmpty);
      expect(mutations, ['POST', 'PATCH', 'DELETE']);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('descarta una consulta privada de la cuenta anterior', (
    tester,
  ) async {
    final waiting = Completer<void>();
    final started = Completer<void>();
    final dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api/'))
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) async {
            if (request.headers['Authorization'] == 'Bearer account-a') {
              started.complete();
              await waiting.future;
              handler.resolve(
                Response(
                  requestOptions: request,
                  data: response([
                    {
                      'id': 'a',
                      'day': 1,
                      'start': '08:00',
                      'end': '09:00',
                      'title': 'Clase privada A',
                      'inEffect': true,
                    },
                  ]),
                ),
              );
            } else {
              handler.resolve(
                Response(requestOptions: request, data: response([])),
              );
            }
          },
        ),
      );
    final container = containerFor(dio);
    await mount(tester, container);
    await tester.tap(find.text('Horarios y disponibilidad'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(started.isCompleted, isTrue);
    (container.read(sessionProvider.notifier) as _Session).switchAccount();
    await tester.pumpAndSettle();
    waiting.complete();
    await tester.pumpAndSettle();
    expect(find.textContaining('Clase privada A'), findsNothing);
    await press(tester, 'Horarios y disponibilidad');
    expect(find.text('Aún no has registrado clases.'), findsOneWidget);
  });
}
