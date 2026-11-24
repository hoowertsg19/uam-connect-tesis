import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/account_local_store.dart';

void main() {
  test(
    'borrador y preferencia pertenecen sólo a su dueño; legado no se lee',
    () async {
      final values = <String, String>{
        'create_vacancy_draft_snapshot': 'PRIVATE LEGACY',
      };
      AccountLocalStore store(String owner) => AccountLocalStore(
        ownerId: owner,
        isCurrent: () => true,
        read: (k) async => values[k],
        write: (k, v) async {
          values[k] = v;
        },
        remove: (k) async {
          values.remove(k);
        },
      );
      expect(await store('a').read('draft'), isNull);
      await store('a').write('draft', 'CONTACT A');
      await store('a').write('insight', '1');
      expect(await store('a').read('draft'), 'CONTACT A');
      expect(await store('b').read('draft'), isNull);
      expect(await store('b').read('insight'), isNull);
      await store('b').remove('draft');
      expect(await store('a').read('draft'), 'CONTACT A');
    },
  );
  test('respuesta local tardía no revela cuenta anterior', () async {
    var current = true;
    final response = Completer<String?>();
    final store = AccountLocalStore(
      ownerId: 'a',
      isCurrent: () => current,
      read: (_) => response.future,
    );
    final read = store.read('draft');
    current = false;
    response.complete(jsonEncode({'owner': 'a', 'value': 'PRIVATE'}));
    expect(await read, isNull);
    expect(await store.write('draft', 'old'), false);
  });
  test('escritura en vuelo no usa el namespace de otra cuenta', () async {
    var current = true;
    final done = Completer<void>();
    String? key;
    final store = AccountLocalStore(
      ownerId: 'a',
      isCurrent: () => current,
      write: (k, v) {
        key = k;
        return done.future;
      },
    );
    final write = store.write('draft', 'PRIVATE');
    current = false;
    done.complete();
    expect(await write, false);
    expect(key, 'company.local.v2.a.draft');
  });
  test('storage bloqueado no da éxito ni recupera datos', () async {
    final store = AccountLocalStore(
      ownerId: 'a',
      isCurrent: () => true,
      read: (_) async => throw StateError('blocked'),
      write: (_, _) async => throw StateError('blocked'),
      remove: (_) async => throw StateError('blocked'),
    );
    expect(await store.read('draft'), isNull);
    expect(await store.write('draft', 'x'), false);
    await store.remove('draft');
  });
  test('envelope de otro dueño y dueño vacío fallan cerrado', () async {
    final store = AccountLocalStore(
      ownerId: 'a',
      isCurrent: () => true,
      read: (_) async => jsonEncode({'owner': 'b', 'value': 'PRIVATE B'}),
    );
    expect(await store.read('draft'), isNull);
    final empty = AccountLocalStore(
      ownerId: '',
      isCurrent: () => true,
      read: (_) async => throw StateError('no debe leer'),
    );
    expect(await empty.read('draft'), isNull);
    expect(await empty.write('draft', 'x'), false);
  });
}
