import 'package:flutter/material.dart';

Future<bool> confirmRecoveredProfilePhoto(BuildContext context) async {
  if (!context.mounted) return false;
  return await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Selección recuperada'),
          content: const Text(
            'Android interrumpió el selector. ¿Quieres continuar con la foto que habías elegido?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Descartar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Continuar'),
            ),
          ],
        ),
      ) ??
      false;
}
