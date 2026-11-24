import 'dart:async';
import 'dart:typed_data';

import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/schedule_import.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const status = {
  'enabled': true,
  'provider': 'Simulador QA',
  'consentVersion': 'schedule-extraction-v1',
  'maxPages': 4,
};
const draft = {
  'ticket': 'fixture-ticket',
  'revision': 0,
  'blocks': [
    {
      'id': '1',
      'day': 1,
      'start': null,
      'end': null,
      'title': 'Asignatura inicial',
      'warnings': ['Hora ambigua.'],
      'detected': {'start': '8:00', 'end': '9:00'},
    },
  ],
};

void main() {
  Future<void> tap(WidgetTester tester, Finder item) async {
    await tester.ensureVisible(item);
    await tester.tap(item);
    await tester.pumpAndSettle();
  }

  Widget view(
    Dio dio, {
    required void Function(Map) saved,
    bool Function()? current,
    String token = 'fixture-a',
  }) => MaterialApp(
    home: Scaffold(
      body: SingleChildScrollView(
        child: ScheduleImport(
          key: ValueKey(token),
          token: token,
          view: const {
            'revision': 0,
            'classes': [],
            'availability': {'intervals': []},
            'enrollments': [],
          },
          dio: dio,
          isCurrent: current ?? () => true,
          onSnapshot: saved,
          onUnauthorized: () async => true,
          selectFile: () async => SelectedCv(
            name: 'horario-qa.png',
            bytes: Uint8List.fromList([137, 80, 78, 71, 13, 10, 26, 10]),
          ),
        ),
      ),
    ),
  );

  Future<void> consent(WidgetTester tester) async {
    await tap(tester, find.text('Importar horario con IA'));
    await tap(tester, find.text('Seleccionar foto o PDF'));
    expect(find.textContaining('horario-qa.png'), findsOneWidget);
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Analizar horario'),
          )
          .onPressed,
      isNull,
    );
    await tap(tester, find.textContaining('el archivo muestra solo la tabla'));
    await tap(tester, find.textContaining('Autorizo el envío'));
  }

  testWidgets(
    'solicita consentimiento, conserva la propuesta y guarda solo después de editar en 320 px',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 730);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      final requests = <String>[];
      Map? sent;
      Map? snapshot;
      final dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api/'))
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (request, handler) {
              requests.add(request.path);
              Object reply = status;
              if (request.path.endsWith('/analyze')) {
                final multipart = request.data as FormData;
                expect(Map.fromEntries(multipart.fields)['consent'], 'true');
                expect(multipart.files.single.value.filename, 'horario-qa.png');
                reply = draft;
              } else if (request.path.endsWith('/confirm')) {
                sent = request.data as Map;
                reply = {'revision': 1};
              }
              handler.resolve(
                Response(requestOptions: request, data: {'data': reply}),
              );
            },
          ),
        );
      await tester.pumpWidget(view(dio, saved: (value) => snapshot = value));
      await consent(tester);
      expect(
        find.bySemanticsLabel(RegExp('Autorizo el envío')),
        findsOneWidget,
      );
      expect(find.bySemanticsLabel('Analizar horario'), findsOneWidget);
      await tap(tester, find.text('Analizar horario'));
      expect(find.text('Revisar propuesta'), findsOneWidget);
      expect(find.text('Hora ambigua.'), findsOneWidget);
      expect(sent, isNull);
      for (final (label, value) in [
        ('Inicio (HH:mm)', '08:00'),
        ('Fin (HH:mm)', '09:00'),
        ('Asignatura (opcional)', 'Clase corregida'),
      ]) {
        final input = find.byWidgetPredicate(
          (widget) =>
              widget is TextField && widget.decoration?.labelText == label,
        );
        await tester.ensureVisible(input);
        await tester.enterText(input, value);
        await tester.pumpAndSettle();
      }
      expect(find.textContaining('Editado'), findsOneWidget);
      expect(
        find.bySemanticsLabel('Guardar bloques confirmados'),
        findsOneWidget,
      );
      await tap(tester, find.text('Guardar bloques confirmados'));
      expect((sent?['blocks'] as List).single, {
        'day': 1,
        'start': '08:00',
        'end': '09:00',
        'title': 'Clase corregida',
        'enrollmentId': null,
        'period': null,
      });
      expect(snapshot?['revision'], 1);
      expect(requests.where((item) => item.endsWith('/confirm')).length, 1);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('ignora un análisis tardío al cambiar de cuenta', (tester) async {
    final started = Completer<void>();
    final pending = Completer<void>();
    var live = true;
    final dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api/'))
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) async {
            if (request.path.endsWith('/analyze')) {
              started.complete();
              await pending.future;
              handler.resolve(
                Response(requestOptions: request, data: {'data': draft}),
              );
            } else {
              handler.resolve(
                Response(requestOptions: request, data: {'data': status}),
              );
            }
          },
        ),
      );
    await tester.pumpWidget(
      view(
        dio,
        saved: (_) => fail('La sesión anterior no debe guardar'),
        current: () => live,
      ),
    );
    await consent(tester);
    await tester.ensureVisible(find.text('Analizar horario'));
    await tester.tap(find.text('Analizar horario'));
    await tester.pump(const Duration(milliseconds: 250));
    expect(started.isCompleted, isTrue);
    live = false;
    await tester.pumpWidget(view(dio, token: 'fixture-b', saved: (_) {}));
    pending.complete();
    await tester.pumpAndSettle();
    expect(find.text('Revisar propuesta'), findsNothing);
    expect(find.text('Asignatura inicial'), findsNothing);
  });
}
