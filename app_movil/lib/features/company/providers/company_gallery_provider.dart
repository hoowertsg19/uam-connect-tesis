import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/config/api_config.dart';
import '../../../core/models/company_photo.dart';
import '../../../core/providers/session_provider.dart';
import '../../../core/services/auth_error_handler.dart';

class CompanyGalleryRepository {
  final _dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 40),
    ),
  );
  Future<List<CompanyPhoto>> fetch(String token) async {
    final response = await _dio.get(
      'company/profile/gallery',
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return (response.data['data']['photos'] as List)
        .map((p) => CompanyPhoto.fromJson(Map<String, dynamic>.from(p as Map)))
        .toList();
  }

  Future<CompanyPhoto> upload(String token, XFile file, String caption) async {
    final bytes = await file.readAsBytes();
    if (bytes.length > 2 * 1024 * 1024) {
      throw StateError('Elige una foto de hasta 2 MB.');
    }
    final png =
        bytes.length >= 8 &&
        bytes[0] == 137 &&
        bytes[1] == 80 &&
        bytes[2] == 78 &&
        bytes[3] == 71;
    final jpg =
        bytes.length >= 3 &&
        bytes[0] == 255 &&
        bytes[1] == 216 &&
        bytes[2] == 255;
    if (!png && !jpg) throw StateError('Elige una imagen JPG o PNG.');
    final data = FormData.fromMap({
      'caption': caption,
      'image': MultipartFile.fromBytes(
        bytes,
        filename: png ? 'galeria.png' : 'galeria.jpg',
        contentType: MediaType('image', png ? 'png' : 'jpeg'),
      ),
    });
    final response = await _dio.post(
      'company/profile/gallery',
      data: data,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return CompanyPhoto.fromJson(
      Map<String, dynamic>.from(response.data['data'] as Map),
    );
  }

  Future<void> delete(String token, String id) async {
    await _dio.delete(
      'company/profile/gallery/${Uri.encodeComponent(id)}',
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
  }
}

final companyGalleryRepositoryProvider = Provider(
  (ref) => CompanyGalleryRepository(),
);

class CompanyGalleryNotifier extends AsyncNotifier<List<CompanyPhoto>> {
  bool _owns(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;

  @override
  Future<List<CompanyPhoto>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty || !_owns(token)) {
      throw StateError('Inicia sesión para consultar la galería.');
    }
    try {
      return await ref.read(companyGalleryRepositoryProvider).fetch(token);
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }

  Future<void> upload(XFile file, String caption) async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (token.isEmpty) {
      throw StateError('Inicia sesión para editar la galería.');
    }
    final previous = state.requireValue;
    try {
      final photo = await ref
          .read(companyGalleryRepositoryProvider)
          .upload(token, file, caption);
      if (_owns(token)) {
        state = AsyncData([...previous, photo]);
      }
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }

  Future<void> remove(String id) async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (token.isEmpty) {
      throw StateError('Inicia sesión para editar la galería.');
    }
    final previous = state.requireValue;
    try {
      await ref.read(companyGalleryRepositoryProvider).delete(token, id);
      if (_owns(token)) {
        state = AsyncData(previous.where((p) => p.id != id).toList());
      }
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }
}

final companyGalleryProvider =
    AsyncNotifierProvider<CompanyGalleryNotifier, List<CompanyPhoto>>(
      CompanyGalleryNotifier.new,
    );
