import 'package:bolsa_trabajo_uam/core/services/profile_photo_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Picker extends ImagePicker {
  int starts = 0;
  int recovers = 0;
  final lost = XFile('synthetic-recovered.jpg');
  final fresh = XFile('synthetic-new.jpg');

  @override
  Future<LostDataResponse> retrieveLostData() async {
    recovers++;
    return LostDataResponse(files: [lost], type: RetrieveType.image);
  }

  @override
  Future<XFile?> pickImage({
    required ImageSource source,
    double? maxWidth,
    double? maxHeight,
    int? imageQuality,
    CameraDevice preferredCameraDevice = CameraDevice.rear,
    bool requestFullMetadata = true,
  }) async {
    starts++;
    expect(maxWidth, 1600);
    expect(maxHeight, 1600);
    expect(requestFullMetadata, false);
    return fresh;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    SharedPreferences.setMockInitialValues({
      'profile_photo.pending_picker.v1':
          '{"owner":"fixture-a","target":"participant"}',
    });
  });
  tearDown(() => debugDefaultTargetPlatformOverride = null);

  for (final accepted in [true, false]) {
    test(
      'sólo entrega la selección recuperada después de la confirmación ($accepted)',
      () async {
        final picker = _Picker();
        final service = ProfilePhotoPicker(picker: picker);
        await Future.wait([
          service.recoverAtStartup(),
          service.recoverAtStartup(),
        ]);
        var confirmations = 0;
        final result = await service.select(
          owner: 'fixture-a',
          target: ProfilePhotoTarget.participant,
          source: ImageSource.gallery,
          confirmRecovered: () async {
            confirmations++;
            return accepted;
          },
        );
        expect(result, accepted ? picker.lost : null);
        expect(picker.recovers, 1);
        expect(picker.starts, 0);
        expect(confirmations, 1);
      },
    );
  }

  test('otra cuenta no recibe la selección interrumpida', () async {
    final picker = _Picker();
    final service = ProfilePhotoPicker(picker: picker);
    expect(
      await service.select(
        owner: 'fixture-b',
        target: ProfilePhotoTarget.participant,
        source: ImageSource.gallery,
        confirmRecovered: () async {
          fail('La foto no pertenece a esta cuenta.');
        },
      ),
      picker.fresh,
    );
    expect(picker.starts, 1);
    expect(
      (await SharedPreferences.getInstance()).getString(
        'profile_photo.pending_picker.v1',
      ),
      isNull,
    );
  });
}
