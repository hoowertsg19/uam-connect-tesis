import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/browser_session_store.dart';
import 'package:bolsa_trabajo_uam/core/services/session_store.dart';

class _Tab {
  String? record;
  String control = '';
  String? legacy = 'old-jwt-never-reused';
  bool blocked = false, removeBlocked = false, writeBlocked = false;
  bool legacyBlocked = false, controlBlocked = false;
  int sequence = 0;
  BrowserSessionStore store() => BrowserSessionStore(
    readRecord: () {
      if (blocked) throw StateError('denied');
      return record;
    },
    writeRecord: (value) {
      if (blocked || writeBlocked) throw StateError('denied');
      record = value;
    },
    removeRecord: () {
      if (blocked || removeBlocked) throw StateError('denied');
      record = null;
    },
    readControl: () => control,
    writeControl: (value) {
      if (controlBlocked) throw StateError('denied');
      control = value;
    },
    retireLegacy: () {
      if (legacyBlocked) throw StateError('denied');
      legacy = null;
    },
    newBinding: () => '${sequence++}'.padLeft(32, 'a'),
  );
}

void main() {
  test(
    'retira legacy sin restaurar credencial ni tocar datos de otra app',
    () async {
      final tab = _Tab();
      expect(await tab.store().read(), isNull);
      expect(tab.legacy, isNull);
      expect(tab.record, isNull);
    },
  );
  test(
    'refresh conserva una sola copia persistida y la misma pestaña',
    () async {
      final tab = _Tab();
      await tab.store().write('jwt-A');
      expect(await tab.store().read(), 'jwt-A');
      expect('jwt-A'.allMatches(tab.record!).length, 1);
      expect(tab.control, isNot(contains('jwt-A')));
    },
  );
  test('pestañas independientes no comparten login ni logout', () async {
    final a = _Tab(), b = _Tab();
    await a.store().write('jwt-A');
    expect(await b.store().read(), isNull);
    await b.store().write('jwt-B');
    await a.store().delete();
    expect(await a.store().read(), isNull);
    expect(await b.store().read(), 'jwt-B');
  });
  test(
    'copia de sessionStorage por opener sin control no inicia sesión',
    () async {
      final a = _Tab(), child = _Tab();
      await a.store().write('jwt-A');
      child.record = a.record;
      expect(await child.store().read(), isNull);
      expect(child.record, isNull);
      expect(await a.store().read(), 'jwt-A');
    },
  );
  test(
    'cambio de cuenta reemplaza registro y binding sin conservar JWT-A',
    () async {
      final tab = _Tab();
      await tab.store().write('jwt-A');
      final oldControl = tab.control;
      await tab.store().write('jwt-B');
      expect(await tab.store().read(), 'jwt-B');
      expect(tab.record, isNot(contains('jwt-A')));
      expect(tab.control, isNot(oldControl));
    },
  );
  test(
    'logout con remove bloqueado impide refresh y recuperación del JWT',
    () async {
      final tab = _Tab();
      await tab.store().write('jwt-A');
      tab.removeBlocked = true;
      await expectLater(
        tab.store().delete(),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      expect(tab.record, contains('jwt-A')); // El fallo físico no se oculta.
      expect(tab.control, isEmpty);
      await expectLater(
        tab.store().read(),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      tab.removeBlocked = false;
      expect(await tab.store().read(), isNull);
      expect(tab.record, isNull);
    },
  );
  test(
    'logout con todo Web Storage denegado conserva invalidación en refresh',
    () async {
      final tab = _Tab();
      await tab.store().write('jwt-A');
      tab.blocked = true;
      tab.legacyBlocked = true;
      await expectLater(
        tab.store().delete(),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      expect(tab.control, isEmpty);
      tab.blocked = false;
      tab.legacyBlocked = false;
      expect(await tab.store().read(), isNull);
    },
  );
  test('si control se deniega, logout aún elimina el registro', () async {
    final tab = _Tab();
    await tab.store().write('jwt-A');
    tab.controlBlocked = true;
    await expectLater(
      tab.store().delete(),
      throwsA(isA<SessionStorageUnavailable>()),
    );
    expect(tab.record, isNull);
  });
  test(
    'escritura fallida invalida la cuenta previa incluso tras refresh',
    () async {
      final tab = _Tab();
      await tab.store().write('jwt-A');
      tab.writeBlocked = true;
      await expectLater(
        tab.store().write('jwt-B'),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      tab.writeBlocked = false;
      expect(await tab.store().read(), isNull);
    },
  );
  test(
    'legacy imposible de retirar impide sesión nueva hasta recuperación',
    () async {
      final tab = _Tab()..legacyBlocked = true;
      await expectLater(
        tab.store().read(),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      await expectLater(
        tab.store().write('jwt-A'),
        throwsA(isA<SessionStorageUnavailable>()),
      );
      expect(tab.record, isNull);
      tab.legacyBlocked = false;
      expect(await tab.store().read(), isNull);
      expect(tab.legacy, isNull);
    },
  );
  test('registro corrupto o sin marca activa se descarta', () async {
    final tab = _Tab()..record = 'not-json';
    expect(await tab.store().read(), isNull);
    expect(tab.record, isNull);
  });
}
