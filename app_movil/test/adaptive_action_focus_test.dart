import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('foco semántico y Enter activan únicamente el destino enfocado', (
    t,
  ) async {
    final a = FocusNode(), b = FocusNode();
    addTearDown(a.dispose);
    addTearDown(b.dispose);
    final semantics = t.ensureSemantics();
    var first = 0, second = 0;
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Row(
            children: [
              AppActionButton(
                label: 'Cancelar',
                focusNode: a,
                synchronizeFocus: true,
                onPressed: () => first++,
              ),
              AppActionButton(
                label: 'Confirmar',
                focusNode: b,
                synchronizeFocus: true,
                onPressed: () => second++,
              ),
            ],
          ),
        ),
      ),
    );
    final node = t.getSemantics(find.text('Confirmar'));
    node.owner!.performAction(node.id, SemanticsAction.focus);
    await t.pump();
    expect(b.hasPrimaryFocus, isTrue);
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(first, 0);
    expect(second, 1);
    await t.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await t.pump();
    expect(a.hasPrimaryFocus, isTrue);
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pump();
    expect(first, 1);
    expect(second, 1);
    await t.pumpWidget(const SizedBox());
    semantics.dispose();
  });

  testWidgets('acción en carga no expone activación semántica', (t) async {
    final focus = FocusNode();
    addTearDown(focus.dispose);
    final semantics = t.ensureSemantics();
    var calls = 0;
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppActionButton(
            label: 'Descargar',
            focusNode: focus,
            synchronizeFocus: true,
            loading: true,
            onPressed: () => calls++,
          ),
        ),
      ),
    );
    final node = t.getSemantics(find.text('Descargar · en curso'));
    expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isFalse);
    expect(node.getSemanticsData().hasAction(SemanticsAction.focus), isFalse);
    await t.tap(find.text('Descargar · en curso'));
    expect(calls, 0);
    await t.pumpWidget(const SizedBox());
    semantics.dispose();
  });
}
