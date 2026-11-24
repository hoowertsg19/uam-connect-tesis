import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/api_config.dart';
import '../../../core/providers/session_provider.dart';
import '../../../core/services/auth_error_handler.dart';
import '../data/student_recommendation_model.dart';
import '../../../core/models/company_photo.dart';

class CompanyFollowData {
  const CompanyFollowData({
    required this.following,
    required this.notificationsEnabled,
    required this.followers,
  });
  final bool following, notificationsEnabled;
  final int followers;
  factory CompanyFollowData.fromJson(Map<String, dynamic> json) =>
      CompanyFollowData(
        following: json['following'] == true,
        notificationsEnabled: json['notificationsEnabled'] == true,
        followers: (json['followers'] as num?)?.toInt() ?? 0,
      );
}

class CompanyMetrics {
  CompanyMetrics.fromJson(Map<String, dynamic> json)
    : followers = (json['followers'] as num?)?.toInt() ?? 0,
      published = (json['publishedVacancies'] as num?)?.toInt() ?? 0,
      completed = (json['completedProcesses'] as num?)?.toInt() ?? 0,
      selected = (json['processesWithSelection'] as num?)?.toInt() ?? 0,
      selectionRate = (json['selectionRate'] as num?)?.toInt();
  final int followers, published, completed, selected;
  final int? selectionRate;
}

class PublicCompanyData {
  PublicCompanyData.fromJson(Map<String, dynamic> json) {
    final company = Map<String, dynamic>.from(json['company'] as Map);
    id = company['id'] as String;
    name = company['name'] as String;
    description = company['description'] as String? ?? '';
    sector = company['sector'] as String? ?? '';
    location = company['location'] as String? ?? '';
    logo = company['logoUrl'] as String? ?? '';
    metrics = CompanyMetrics.fromJson(
      Map<String, dynamic>.from(json['metrics'] as Map? ?? {}),
    );
    subscription = CompanyFollowData.fromJson({
      ...Map<String, dynamic>.from(json['subscription'] as Map? ?? {}),
      'followers': metrics.followers,
    });
    gallery = (json['gallery'] as List? ?? [])
        .whereType<Map>()
        .map((p) => CompanyPhoto.fromJson(Map<String, dynamic>.from(p)))
        .toList();
    jobs = (json['jobs'] as List)
        .map(
          (j) => StudentRecommendedJob.fromJson(
            Map<String, dynamic>.from(j as Map),
          ),
        )
        .toList();
    final pagination = json['pagination'] as Map;
    page = (pagination['page'] as num).toInt();
    pages = (pagination['totalPages'] as num).toInt();
    total = (pagination['total'] as num).toInt();
  }
  late final String id, name, description, sector, location, logo;
  late final List<StudentRecommendedJob> jobs;
  late final int page, pages, total;
  late final CompanyMetrics metrics;
  late final CompanyFollowData subscription;
  late final List<CompanyPhoto> gallery;
}

class PublicCompanyRepository {
  final _dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  Future<PublicCompanyData> fetch(String token, String id, int page) async {
    final response = await _dio.get(
      'participants/companies/${Uri.encodeComponent(id)}',
      queryParameters: {'page': page},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return PublicCompanyData.fromJson(
      Map<String, dynamic>.from(response.data['data'] as Map),
    );
  }

  Future<PublicCompanyData> fetchFiltered(
    String token,
    CompanyOffersQuery key,
  ) async {
    final filters = <String, String>{
      if (key.search.isNotEmpty) 'search': key.search,
      if (key.modality.isNotEmpty) 'modality': key.modality,
      if (key.opportunityType.isNotEmpty)
        'opportunityType': key.opportunityType,
      if (key.sort != 'recent') 'sort': key.sort,
    };
    if (filters.isEmpty) return fetch(token, key.id, key.page);
    final response = await _dio.get(
      'participants/companies/${Uri.encodeComponent(key.id)}',
      queryParameters: {...filters, 'page': key.page},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return PublicCompanyData.fromJson(
      Map<String, dynamic>.from(response.data['data'] as Map),
    );
  }

  Future<CompanyFollowData> setFollow(
    String token,
    String id, {
    bool? following,
    bool? notificationsEnabled,
  }) async {
    final response = await _dio.put(
      'participants/companies/${Uri.encodeComponent(id)}/follow',
      data: {
        'following': ?following,
        'notificationsEnabled': ?notificationsEnabled,
      },
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    return CompanyFollowData.fromJson(
      Map<String, dynamic>.from(response.data['data'] as Map),
    );
  }
}

typedef CompanyOffersQuery = ({
  String id,
  int page,
  String search,
  String modality,
  String opportunityType,
  String sort,
});
final publicCompanyOffersProvider = FutureProvider.autoDispose
    .family<PublicCompanyData, CompanyOffersQuery>((ref, key) async {
      final token = await ref.watch(sessionProvider.future);
      if (token.isEmpty) {
        throw StateError('Inicia sesión para consultar ofertas.');
      }
      try {
        return await ref
            .read(publicCompanyRepositoryProvider)
            .fetchFiltered(token, key);
      } catch (error) {
        if (ref.mounted) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    });

final publicCompanyRepositoryProvider = Provider(
  (ref) => PublicCompanyRepository(),
);
final publicCompanyProvider = FutureProvider.autoDispose
    .family<PublicCompanyData, ({String id, int page})>((ref, key) async {
      final token = await ref.watch(sessionProvider.future);
      if (token.isEmpty) {
        throw StateError('Inicia sesión para conocer la empresa.');
      }
      try {
        return await ref
            .read(publicCompanyRepositoryProvider)
            .fetch(token, key.id, key.page);
      } catch (error) {
        if (ref.mounted) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    });
