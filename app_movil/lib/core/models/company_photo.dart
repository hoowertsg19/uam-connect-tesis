import '../utils/network_image_url.dart';

class CompanyPhoto {
  const CompanyPhoto({required this.id, required this.url, this.caption = ''});
  final String id, url, caption;
  factory CompanyPhoto.fromJson(Map<String, dynamic> json) => CompanyPhoto(
    id: json['id'] as String? ?? '',
    url: normalizeNetworkImageUrl(json['url'] as String?),
    caption: json['caption'] as String? ?? '',
  );
}
