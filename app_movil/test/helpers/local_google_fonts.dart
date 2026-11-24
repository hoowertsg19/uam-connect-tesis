import 'dart:convert';
import 'dart:io';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
// Hook de pruebas: fuente local del SDK, sin descargar tipografías.
// ignore: implementation_imports
import 'package:google_fonts/src/google_fonts_base.dart' as fonts;

class _FontManifest implements AssetManifest {
  @override
  List<String> listAssets() => [
    for (final style in [
      'Thin',
      'ExtraLight',
      'Light',
      'Regular',
      'Medium',
      'SemiBold',
      'Bold',
      'ExtraBold',
      'Black',
    ])
      'test/Poppins-$style.ttf',
  ];
  @override
  List<AssetMetadata>? getAssetVariants(String key) => null;
}

void useLocalGoogleFonts({bool bundledPoppins = false}) {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    fonts.assetManifest = _FontManifest();
    var directory = File(Platform.resolvedExecutable).parent;
    File? font;
    while (directory.parent.path != directory.path) {
      final candidate = File(
        '${directory.path}/bin/cache/artifacts/material_fonts/roboto-regular.ttf',
      );
      if (candidate.existsSync()) {
        font = candidate;
        break;
      }
      directory = directory.parent;
    }
    final fontData = font!.readAsBytesSync();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMessageHandler('flutter/assets', (message) async {
          final key = utf8.decode(
            message!.buffer.asUint8List(
              message.offsetInBytes,
              message.lengthInBytes,
            ),
          );
          if (key.startsWith('test/Poppins-')) {
            if (bundledPoppins) {
              final local = File('assets/fonts/${key.split('/').last}');
              if (local.existsSync()) {
                return ByteData.sublistView(local.readAsBytesSync());
              }
            }
            return ByteData.sublistView(fontData);
          }
          final file = File('build/unit_test_assets/$key');
          return file.existsSync()
              ? ByteData.sublistView(file.readAsBytesSync())
              : null;
        });
  });
  tearDownAll(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMessageHandler('flutter/assets', null);
    fonts.assetManifest = null;
  });
}
