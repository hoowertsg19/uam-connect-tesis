import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import '../utils/cv_format.dart';

class SelectedCv {
  const SelectedCv({required this.name, required this.bytes});
  final String name;
  final Uint8List bytes;

  static List<int> _expectedSignature(PlatformFile file) {
    final extension = file.name.contains('.')
        ? file.name.split('.').last.toLowerCase()
        : '';
    final signature = cvSignatures[extension];
    if (signature == null) {
      throw const FormatException('Selecciona PDF, DOCX, JPG, JPEG o PNG.');
    }
    if (file.size <= 0 || file.size > cvMaxBytes) {
      throw const FormatException(
        'El archivo debe tener contenido y no superar 5 MB.',
      );
    }
    return signature;
  }

  static SelectedCv _checkedBytes(
    PlatformFile file,
    Uint8List? bytes,
    List<int> signature,
  ) {
    if (bytes == null || bytes.length != file.size) {
      throw const FormatException('No se pudo leer el archivo seleccionado.');
    }
    if (bytes.length < signature.length ||
        Iterable<int>.generate(
          signature.length,
        ).any((index) => bytes[index] != signature[index])) {
      throw const FormatException(
        'El contenido del archivo no coincide con su formato.',
      );
    }
    return SelectedCv(name: file.name, bytes: bytes);
  }

  factory SelectedCv.fromPlatformFile(PlatformFile file) =>
      _checkedBytes(file, file.bytes, _expectedSignature(file));

  static Future<SelectedCv> readPlatformFile(PlatformFile file) async {
    final signature = _expectedSignature(file);
    final stream = file.readStream;
    if (stream == null) return _checkedBytes(file, file.bytes, signature);
    final builder = BytesBuilder(copy: false);
    await for (final chunk in stream) {
      if (builder.length + chunk.length > file.size) {
        throw const FormatException('No se pudo leer el archivo seleccionado.');
      }
      builder.add(chunk);
    }
    return _checkedBytes(file, builder.takeBytes(), signature);
  }
}

Future<SelectedCv?> pickCv({
  List<String> allowedExtensions = cvExtensions,
}) async {
  final result = await FilePicker.pickFiles(
    type: FileType.custom,
    allowedExtensions: allowedExtensions,
    withData: false,
    withReadStream: true,
  );
  if (result == null) return null;
  final file = result.files.single;
  if (!file.name.contains('.') ||
      !allowedExtensions.contains(file.name.split('.').last.toLowerCase())) {
    throw const FormatException('El formato del archivo no está permitido.');
  }
  return SelectedCv.readPlatformFile(file);
}
