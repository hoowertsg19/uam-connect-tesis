import 'dart:convert';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';

void main() {
  test('acepta PDF seleccionado por bytes sin ruta nativa', () {
    final bytes = Uint8List.fromList(ascii.encode('%PDF-1.7\n%%EOF'));
    final selected = SelectedCv.fromPlatformFile(
      PlatformFile(name: 'cv.pdf', size: bytes.length, bytes: bytes),
    );
    expect(selected.name, 'cv.pdf');
    expect(selected.bytes, bytes);
  });
  test('rechaza bytes que no coinciden con el formato PDF declarado', () {
    expect(
      () => SelectedCv.fromPlatformFile(
        PlatformFile(
          name: 'cv.pdf',
          size: 4,
          bytes: Uint8List.fromList([1, 2, 3, 4]),
        ),
      ),
      throwsA(isA<FormatException>()),
    );
  });
  test('rechaza archivos mayores a 5 MB', () {
    expect(
      () => SelectedCv.fromPlatformFile(
        PlatformFile(
          name: 'cv.pdf',
          size: 5 * 1024 * 1024 + 1,
          bytes: Uint8List(1),
        ),
      ),
      throwsA(isA<FormatException>()),
    );
  });
  test('rechaza extensión no PDF y archivo vacío', () {
    expect(
      () => SelectedCv.fromPlatformFile(
        PlatformFile(name: 'cv.txt', size: 1, bytes: Uint8List(1)),
      ),
      throwsA(isA<FormatException>()),
    );
    expect(
      () => SelectedCv.fromPlatformFile(
        PlatformFile(name: 'cv.pdf', size: 0, bytes: Uint8List(0)),
      ),
      throwsA(isA<FormatException>()),
    );
  });
}
