import 'dart:typed_data';

import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_filename.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_cv_error_message.dart';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class _FixtureSession extends SessionNotifier {
  @override
  Future<String> build() async => 'session-fixture-t11';
}

void main() {
  test(
    'lee el selector por partes y limita el tamaño antes de abrirlo',
    () async {
      final signature = cvSignatures['png']!;
      final selection = await SelectedCv.readPlatformFile(
        PlatformFile(
          name: 'CV.png',
          size: signature.length,
          readStream: Stream.fromIterable([
            signature.take(4).toList(),
            signature.skip(4).toList(),
          ]),
        ),
      );
      expect(selection.bytes, signature);
      var read = false;
      Stream<List<int>> oversized() async* {
        read = true;
        yield signature;
      }

      await expectLater(
        SelectedCv.readPlatformFile(
          PlatformFile(
            name: 'CV.png',
            size: cvMaxBytes + 1,
            readStream: oversized(),
          ),
        ),
        throwsFormatException,
      );
      expect(read, isFalse);
    },
  );

  PlatformFile fixture(String name, List<int> bytes, {int? size}) =>
      PlatformFile(
        name: name,
        size: size ?? bytes.length,
        bytes: Uint8List.fromList(bytes),
      );

  test('acepta las cinco extensiones con su firma en el selector Flutter', () {
    for (final format in cvSignatures.entries) {
      final input = fixture('CV.${format.key.toUpperCase()}', format.value);
      final selected = SelectedCv.fromPlatformFile(input);
      expect(selected.name, input.name);
      expect(selected.bytes, format.value);
      expect(cvMimeForName(selected.name), isNotNull);
    }
  });

  test(
    'rechaza archivo incompatible, vacío, demasiado grande y lectura incompleta',
    () {
      for (final input in [
        fixture('CV.svg', cvSignatures['pdf']!),
        fixture('CV.png', cvSignatures['pdf']!),
        fixture('CV.docx', []),
        fixture('CV.jpg', cvSignatures['jpg']!, size: cvMaxBytes + 1),
        fixture('CV.pdf', cvSignatures['pdf']!, size: 8),
      ]) {
        expect(() => SelectedCv.fromPlatformFile(input), throwsFormatException);
      }
    },
  );

  test(
    'usa metadatos persistidos, conserva nombre JPEG y muestra error de red',
    () {
      final profile = StudentProfileData.fromJson({
        'cvUrl': '/api/profile/student/cv/download',
        'cvDocument': {
          'originalName': 'CV.jpeg',
          'mimeType': 'image/jpeg',
          'byteSize': 1400,
        },
      });
      expect(profile.hasCv, isTrue);
      expect(profile.cvFilename, 'CV.jpeg');
      expect(profile.cvDocument?.description, 'JPEG · 1.4 kB');
      expect(cvFilenameFromUrl(profile.cvUrl), 'CV adjuntado');
      expect(
        cvDownloadName('attachment; filename="CV.jpeg"', 'image/jpeg'),
        'CV.jpeg',
      );
      expect(
        cvDownloadName('attachment; filename="../archivo.exe"', 'image/jpeg'),
        'curriculum.jpg',
      );
      expect(
        studentCvUploadErrorMessage(
          DioException(requestOptions: RequestOptions()),
        ),
        contains('Revisa tu conexión'),
      );
    },
  );

  test(
    'sube multipart con el MIME de cada archivo y espera confirmación',
    () async {
      final controller = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_FixtureSession.new),
          studentProfileDioProvider.overrideWithValue(dioForUpload()),
        ],
      );
      addTearDown(controller.dispose);
      await controller.read(studentProfileProvider.future);
      final notifier = controller.read(studentProfileProvider.notifier);
      for (final input in cvSignatures.entries) {
        final name = 'Prueba.${input.key}';
        final uploaded = await notifier.uploadCv(
          bytes: Uint8List.fromList(input.value),
          fileName: name,
        );
        expect(uploaded.cvFilename, name);
        expect(uploaded.cvDocument?.mimeType, cvMimeForName(name));
        expect(
          controller.read(studentProfileProvider).requireValue.cvFilename,
          name,
        );
      }
      await expectLater(
        notifier.uploadCv(
          bytes: Uint8List.fromList(cvSignatures['pdf']!),
          fileName: 'Fallo.pdf',
        ),
        throwsA(isA<DioException>()),
      );
      expect(
        controller.read(studentProfileProvider).requireValue.cvFilename,
        'Prueba.png',
      );
    },
  );
}

Dio dioForUpload() => Dio(BaseOptions(baseUrl: 'https://example.invalid/api/'))
  ..interceptors.add(
    InterceptorsWrapper(
      onRequest: (request, next) {
        const profile = {
          'id': 'profile',
          'userId': 'fixture',
          'firstName': 'Estudiante',
        };
        if (request.method == 'GET') {
          next.resolve(
            Response(
              requestOptions: request,
              data: {'success': true, 'data': profile},
            ),
          );
          return;
        }
        expect(request.method, 'POST');
        expect(request.path, 'profile/student/cv');
        expect(request.headers['Authorization'], 'Bearer session-fixture-t11');
        final field = (request.data as FormData).files.single;
        expect(field.key, 'cv');
        final file = field.value;
        final mime = cvMimeForName(file.filename!);
        expect(file.contentType.toString(), mime);
        if (file.filename == 'Fallo.pdf') {
          next.reject(DioException(requestOptions: request));
          return;
        }
        next.resolve(
          Response(
            requestOptions: request,
            data: {
              'success': true,
              'data': {
                ...profile,
                'cvUrl': '/api/profile/student/cv/download',
                'cvDocument': {
                  'originalName': file.filename,
                  'mimeType': mime,
                  'byteSize': file.length,
                },
              },
            },
          ),
        );
      },
    ),
  );
