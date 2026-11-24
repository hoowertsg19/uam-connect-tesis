import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/api_config.dart';
import '../../../core/providers/session_provider.dart';
import '../../../core/services/auth_error_handler.dart';

class CompanyInsightsRepository {
  final _dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  Future<Map<String, dynamic>> request(
    String token,
    String endpoint, {
    Map<String, bool>? body,
  }) async {
    final options = Options(headers: {'Authorization': 'Bearer $token'});
    final response = body == null
        ? await _dio.get('company/$endpoint', options: options)
        : await _dio.patch('company/$endpoint', data: body, options: options);
    if (response.data['success'] != true || response.data['data'] is! Map) {
      throw Exception('Respuesta incompleta del servidor.');
    }
    return Map<String, dynamic>.from(response.data['data'] as Map);
  }

  Future<Uint8List> exportExcel(String token) async {
    final response = await _dio.get<List<int>>(
      'company/reports/export',
      options: Options(
        responseType: ResponseType.bytes,
        headers: {'Authorization': 'Bearer $token'},
      ),
    );
    return Uint8List.fromList(response.data!);
  }
}

final companyInsightsRepositoryProvider = Provider(
  (ref) => CompanyInsightsRepository(),
);

class CompanyNotificationPreferences extends AsyncNotifier<Map<String, bool>> {
  bool _owns(String token) =>
      ref.mounted && ref.read(sessionProvider).asData?.value == token;

  @override
  Future<Map<String, bool>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty || !_owns(token)) throw StateError('La sesión cambió.');
    try {
      final data = await ref
          .read(companyInsightsRepositoryProvider)
          .request(token, 'notification-preferences');
      return Map<String, bool>.from(data);
    } catch (error) {
      if (_owns(token)) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }

  Future<void> saveSelection(String key, bool value) async {
    final previous = state.requireValue;
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (token.isEmpty) {
      throw StateError('Inicia sesión para guardar preferencias.');
    }
    state = AsyncData({...previous, key: value});
    try {
      final data = await ref
          .read(companyInsightsRepositoryProvider)
          .request(token, 'notification-preferences', body: {key: value});
      if (_owns(token)) {
        state = AsyncData(Map<String, bool>.from(data));
      }
    } catch (e) {
      if (_owns(token)) {
        state = AsyncData(previous);
        await logoutOnUnauthorized(ref, e);
      }
      rethrow;
    }
  }
}

final companyNotificationPreferencesProvider =
    AsyncNotifierProvider<CompanyNotificationPreferences, Map<String, bool>>(
      CompanyNotificationPreferences.new,
    );
final companyReportsProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, int>(
      (ref, page) async {
        final token = await ref.watch(sessionProvider.future);
        try {
          return await ref
              .read(companyInsightsRepositoryProvider)
              .request(token, 'reports?page=$page');
        } catch (e) {
          if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
            await logoutOnUnauthorized(ref, e);
          }
          rethrow;
        }
      },
      retry: (count, error) =>
          kIsWeb ? null : ProviderContainer.defaultRetry(count, error),
    );
