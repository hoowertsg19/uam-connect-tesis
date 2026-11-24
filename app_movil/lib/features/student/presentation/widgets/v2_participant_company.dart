import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/utils/network_image_url.dart';
import 'package:bolsa_trabajo_uam/core/widgets/company_photo_gallery.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/public_company_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Presentación Web V2 de `PAR-06` (`Perfil público de empresa`).
/// Conserva seguimiento, avisos, tasa de selección, búsqueda, filtros y galería reales.
class V2ParticipantCompanyView extends StatelessWidget {
  const V2ParticipantCompanyView({
    super.key,
    required this.baseAsync,
    required this.offersAsync,
    required this.followOverride,
    required this.tab,
    required this.changingFollow,
    required this.opening,
    required this.savingIds,
    required this.searchController,
    required this.modality,
    required this.type,
    required this.sort,
    required this.searchQuery,
    required this.offersAnchor,
    required this.onChangeTab,
    required this.onToggleFollow,
    required this.onTapBell,
    required this.onExplainSelectionRate,
    required this.onSearchChanged,
    required this.onClearSearch,
    required this.onFilterChanged,
    required this.onClearFilters,
    required this.onOpenJob,
    required this.onToggleSave,
    required this.onChangePage,
    required this.onRetryBase,
    required this.onRetryOffers,
    required this.onRefresh,
    this.useShell = true,
  });

  final AsyncValue<PublicCompanyData> baseAsync;
  final AsyncValue<PublicCompanyData>? offersAsync;
  final CompanyFollowData? followOverride;
  final String tab;
  final bool changingFollow;
  final bool opening;
  final Set<String> savingIds;
  final TextEditingController searchController;
  final String modality;
  final String type;
  final String sort;
  final String searchQuery;
  final GlobalKey offersAnchor;
  final ValueChanged<String> onChangeTab;
  final ValueChanged<bool> onToggleFollow;
  final ValueChanged<CompanyFollowData> onTapBell;
  final ValueChanged<CompanyMetrics> onExplainSelectionRate;
  final ValueChanged<String> onSearchChanged;
  final VoidCallback onClearSearch;
  final void Function({String? modality, String? type, String? sort})
  onFilterChanged;
  final VoidCallback onClearFilters;
  final ValueChanged<String> onOpenJob;
  final ValueChanged<StudentRecommendedJob> onToggleSave;
  final ValueChanged<int> onChangePage;
  final VoidCallback onRetryBase;
  final VoidCallback onRetryOffers;
  final Future<void> Function() onRefresh;
  final bool useShell;

  @override
  Widget build(BuildContext context) {
    final compact =
        AppWidth.fromWidth(MediaQuery.sizeOf(context).width) == AppWidth.compact;

    final Widget inner = baseAsync.when(
      loading: () => const Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          V2ParticipantMintBanner(
            eyebrow: 'EXPLORA  /  OPORTUNIDADES',
            title: 'Encuentra oportunidades que conectan contigo.',
          ),
          SizedBox(height: 24),
          ContentSkeleton(layout: SkeletonLayout.detail, scrollable: false),
        ],
      ),
      error: (error, _) {
        final isNotFound =
            error is DioException && error.response?.statusCode == 404;
        return _CompanyErrorState(
          notFound: isNotFound,
          onRetry: isNotFound ? null : onRetryBase,
          onBack: () => context.popOrGo(
            '/student-dashboard?tab=vacancies&view=explore',
          ),
        );
      },
      data: (company) {
        final follow = followOverride ?? company.subscription;
        final textScale = MediaQuery.textScalerOf(context).scale(14);
        final stackTwoCol =
            MediaQuery.sizeOf(context).width < 980 || textScale > 20;

        final infoCard = _CompanyAboutCard(
          company: company,
          follow: follow,
          changingFollow: changingFollow,
          onToggleFollow: onToggleFollow,
          onTapBell: () => onTapBell(follow),
          onExplainSelectionRate: () => onExplainSelectionRate(company.metrics),
        );
        const publicSpaceNoteCard = _CompanyPublicSpaceCard();

        return RefreshIndicator(
          onRefresh: onRefresh,
          color: AppColors.primary,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const V2ParticipantMintBanner(
                eyebrow: 'EXPLORA  /  OPORTUNIDADES',
                title: 'Encuentra oportunidades que conectan contigo.',
              ),
              const SizedBox(height: 24),
              Text(
                'VACANTES / ${company.name.toUpperCase()}',
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Action,
                  letterSpacing: 0.4,
                ),
              ),
              const SizedBox(height: 10),
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  _CompanyLogoTile(logoUrl: company.logo),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          company.name,
                          style: AppTextStyles.poppins(
                            size: compact ? 24 : 32,
                            weight: FontWeight.w600,
                            color: AppAdaptiveTokens.v2Ink,
                            height: 1.25,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _subtitleFor(company),
                          style: AppTextStyles.poppins(
                            size: 14,
                            color: AppAdaptiveTokens.v2Muted,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 22),
              if (stackTwoCol) ...[
                infoCard,
                const SizedBox(height: 16),
                publicSpaceNoteCard,
              ] else
                IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(flex: 2, child: infoCard),
                      const SizedBox(width: 24),
                      const SizedBox(width: 340, child: publicSpaceNoteCard),
                    ],
                  ),
                ),
              const SizedBox(height: 24),
              _CompanyTabs(
                currentTab: tab,
                offersCount: company.total,
                galleryCount: company.gallery.length,
                onChanged: onChangeTab,
              ),
              const SizedBox(height: 18),
              if (tab == 'offers')
                _CompanyOffersSection(
                  offersAsync: offersAsync ?? baseAsync,
                  offersAnchor: offersAnchor,
                  searchController: searchController,
                  searchQuery: searchQuery,
                  modality: modality,
                  type: type,
                  sort: sort,
                  opening: opening,
                  savingIds: savingIds,
                  onSearchChanged: onSearchChanged,
                  onClearSearch: onClearSearch,
                  onFilterChanged: onFilterChanged,
                  onClearFilters: onClearFilters,
                  onOpenJob: onOpenJob,
                  onToggleSave: onToggleSave,
                  onChangePage: onChangePage,
                  onRetryOffers: onRetryOffers,
                )
              else if (tab == 'about')
                _CompanyExtendedInfoCard(company: company)
              else
                _CompanyGalleryPanel(company: company),
              const SizedBox(height: 22),
              Wrap(
                spacing: 12,
                runSpacing: 10,
                children: [
                  FilledButton(
                    style: v2PrimaryButtonStyle(),
                    onPressed: () {
                      onChangeTab('offers');
                      final anchor = offersAnchor.currentContext;
                      if (anchor != null && anchor.mounted) {
                        Scrollable.ensureVisible(
                          anchor,
                          duration: const Duration(milliseconds: 240),
                        );
                      }
                    },
                    child: const Text('Ver oportunidad'),
                  ),
                  OutlinedButton(
                    style: v2SecondaryButtonStyle(),
                    onPressed: () => context.popOrGo(
                      '/student-dashboard?tab=vacancies&view=explore',
                    ),
                    child: const Text('Volver al catálogo'),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );

    if (!useShell) {
      return SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: inner,
      );
    }

    return V2ParticipantRouteFrame(
      selectedSection: 1,
      breadcrumb: 'UAM CONNECT  /  MI ESPACIO  /  VACANTES',
      child: inner,
    );
  }

  static String _subtitleFor(PublicCompanyData company) {
    final parts = <String>[
      if (company.sector.isNotEmpty) company.sector,
      if (company.location.isNotEmpty) company.location,
    ];
    if (parts.isEmpty) return 'Perfil público empresarial';
    return '${parts.join(' · ')} · Perfil público empresarial';
  }
}

class _CompanyLogoTile extends StatelessWidget {
  const _CompanyLogoTile({required this.logoUrl});

  final String logoUrl;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 56,
      height: 56,
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2Tint,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      clipBehavior: Clip.antiAlias,
      child: logoUrl.isNotEmpty
          ? Image.network(
              normalizeNetworkImageUrl(logoUrl),
              headers: flutterImageHeaders,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => const Icon(
                Icons.apartment_rounded,
                color: AppAdaptiveTokens.v2ActionContrast,
                size: 28,
              ),
            )
          : const Icon(
              Icons.apartment_rounded,
              color: AppAdaptiveTokens.v2ActionContrast,
              size: 28,
            ),
    );
  }
}

class _CompanyAboutCard extends StatelessWidget {
  const _CompanyAboutCard({
    required this.company,
    required this.follow,
    required this.changingFollow,
    required this.onToggleFollow,
    required this.onTapBell,
    required this.onExplainSelectionRate,
  });

  final PublicCompanyData company;
  final CompanyFollowData follow;
  final bool changingFollow;
  final ValueChanged<bool> onToggleFollow;
  final VoidCallback onTapBell;
  final VoidCallback onExplainSelectionRate;

  @override
  Widget build(BuildContext context) {
    final compact =
        AppWidth.fromWidth(MediaQuery.sizeOf(context).width) == AppWidth.compact;
    final rateLabel = company.metrics.completed == 0
        ? 'Sin procesos cerrados'
        : '${company.metrics.selectionRate ?? 0}%';

    return Container(
      padding: EdgeInsets.all(compact ? 20 : 28),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            company.sector.isNotEmpty
                ? company.sector
                : 'Organización verificada en UAM Connect',
            style: AppTextStyles.poppins(
              size: compact ? 19 : 22,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            company.description.isNotEmpty
                ? company.description
                : 'Conecta con oportunidades de crecimiento y aprendizaje profesional dentro de nuestra comunidad académica.',
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.55,
            ),
          ),
          if (company.location.isNotEmpty) ...[
            const SizedBox(height: 14),
            Row(
              children: [
                const Icon(
                  Icons.location_on_outlined,
                  size: 17,
                  color: AppAdaptiveTokens.v2Action,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    company.location,
                    style: AppTextStyles.poppins(
                      size: 14,
                      weight: FontWeight.w500,
                      color: AppAdaptiveTokens.v2Ink,
                    ),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 18),
          Wrap(
            spacing: 12,
            runSpacing: 10,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (follow.following)
                OutlinedButton(
                  style: v2SecondaryButtonStyle(),
                  onPressed: changingFollow
                      ? null
                      : () => onToggleFollow(false),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.check_rounded, size: 18),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          changingFollow ? 'Actualizando…' : 'Siguiendo',
                        ),
                      ),
                    ],
                  ),
                )
              else
                FilledButton(
                  style: v2PrimaryButtonStyle(),
                  onPressed: changingFollow ? null : () => onToggleFollow(true),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.add_rounded, size: 18),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          changingFollow ? 'Actualizando…' : 'Seguir empresa',
                        ),
                      ),
                    ],
                  ),
                ),
              OutlinedButton(
                style: v2SecondaryButtonStyle(),
                onPressed: follow.following && !changingFollow
                    ? onTapBell
                    : null,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      follow.following && follow.notificationsEnabled
                          ? Icons.notifications_active_outlined
                          : Icons.notifications_none_outlined,
                      size: 18,
                    ),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        follow.following
                            ? (follow.notificationsEnabled
                                  ? 'Avisos activos'
                                  : 'Sin avisos')
                            : 'Sigue para activar avisos',
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          const Divider(color: AppAdaptiveTokens.v2Line, height: 1),
          const SizedBox(height: 14),
          Wrap(
            spacing: 22,
            runSpacing: 12,
            children: [
              _MetricBadge(
                value: '${follow.followers}',
                label: follow.followers == 1 ? 'Seguidor' : 'Seguidores',
              ),
              _MetricBadge(
                value: '${company.metrics.published}',
                label: company.metrics.published == 1
                    ? 'Oferta publicada'
                    : 'Ofertas publicadas',
              ),
              InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: onExplainSelectionRate,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 4,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Flexible(
                        child: _MetricBadge(
                          value: rateLabel,
                          label: 'Procesos con selección',
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Icon(
                        Icons.info_outline_rounded,
                        size: 16,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _MetricBadge extends StatelessWidget {
  const _MetricBadge({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          value,
          style: AppTextStyles.poppins(
            size: 16,
            weight: FontWeight.w700,
            color: AppAdaptiveTokens.v2Ink,
          ),
        ),
        Text(
          label,
          style: AppTextStyles.poppins(
            size: 12,
            color: AppAdaptiveTokens.v2Muted,
          ),
        ),
      ],
    );
  }
}

class _CompanyPublicSpaceCard extends StatelessWidget {
  const _CompanyPublicSpaceCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2Tint,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Un espacio para conocer la empresa',
            style: AppTextStyles.poppins(
              size: 18,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Los expedientes y CV de participantes no forman parte de este perfil público.',
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.55,
            ),
          ),
        ],
      ),
    );
  }
}

class _CompanyTabs extends StatelessWidget {
  const _CompanyTabs({
    required this.currentTab,
    required this.offersCount,
    required this.galleryCount,
    required this.onChanged,
  });

  final String currentTab;
  final int offersCount;
  final int galleryCount;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final items = [
      ('offers', 'Oportunidades ($offersCount)'),
      ('about', 'Acerca de'),
      ('gallery', galleryCount > 0 ? 'Galería ($galleryCount)' : 'Galería'),
    ];
    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final (key, label) in items)
          ChoiceChip(
            label: Text(label),
            selected: currentTab == key,
            onSelected: (_) => onChanged(key),
            selectedColor: AppAdaptiveTokens.v2Tint,
            backgroundColor: AppColors.surface,
            labelStyle: AppTextStyles.poppins(
              size: 13.5,
              weight: currentTab == key ? FontWeight.w600 : FontWeight.w500,
              color: currentTab == key
                  ? AppAdaptiveTokens.v2ActionContrast
                  : AppAdaptiveTokens.v2Ink,
            ),
            side: BorderSide(
              color: currentTab == key
                  ? AppAdaptiveTokens.v2Brand
                  : AppAdaptiveTokens.v2Line,
            ),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
            ),
          ),
      ],
    );
  }
}

class _CompanyOffersSection extends StatelessWidget {
  const _CompanyOffersSection({
    required this.offersAsync,
    required this.offersAnchor,
    required this.searchController,
    required this.searchQuery,
    required this.modality,
    required this.type,
    required this.sort,
    required this.opening,
    required this.savingIds,
    required this.onSearchChanged,
    required this.onClearSearch,
    required this.onFilterChanged,
    required this.onClearFilters,
    required this.onOpenJob,
    required this.onToggleSave,
    required this.onChangePage,
    required this.onRetryOffers,
  });

  final AsyncValue<PublicCompanyData> offersAsync;
  final GlobalKey offersAnchor;
  final TextEditingController searchController;
  final String searchQuery;
  final String modality;
  final String type;
  final String sort;
  final bool opening;
  final Set<String> savingIds;
  final ValueChanged<String> onSearchChanged;
  final VoidCallback onClearSearch;
  final void Function({String? modality, String? type, String? sort})
  onFilterChanged;
  final VoidCallback onClearFilters;
  final ValueChanged<String> onOpenJob;
  final ValueChanged<StudentRecommendedJob> onToggleSave;
  final ValueChanged<int> onChangePage;
  final VoidCallback onRetryOffers;

  @override
  Widget build(BuildContext context) {
    final hasFilters =
        searchQuery.isNotEmpty ||
        modality.isNotEmpty ||
        type.isNotEmpty ||
        sort != 'recent';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Oportunidades de esta empresa',
          key: offersAnchor,
          style: AppTextStyles.poppins(
            size: 22,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2Ink,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppAdaptiveTokens.v2Line),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: searchController,
                onChanged: onSearchChanged,
                decoration: InputDecoration(
                  labelText: 'Buscar en esta empresa',
                  hintText: 'Cargo o palabra clave',
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: searchController.text.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Limpiar búsqueda de la empresa',
                          onPressed: onClearSearch,
                          icon: const Icon(Icons.close_rounded),
                        ),
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  _CompanyDropdownChoice(
                    tooltip: 'Modalidad de la empresa',
                    label: const {
                      '': 'Modalidad: Todas',
                      'REMOTE': 'Modalidad: Remoto',
                      'HYBRID': 'Modalidad: Híbrido',
                      'ON_SITE': 'Modalidad: Presencial',
                    }[modality]!,
                    options: const {
                      '': 'Todas las modalidades',
                      'REMOTE': 'Remoto',
                      'HYBRID': 'Híbrido',
                      'ON_SITE': 'Presencial',
                    },
                    onSelected: (v) => onFilterChanged(modality: v),
                  ),
                  _CompanyDropdownChoice(
                    tooltip: 'Tipo de oferta de la empresa',
                    label: const {
                      '': 'Tipo: Todos',
                      'INTERNSHIP': 'Tipo: Pasantías',
                      'VACANCY': 'Tipo: Empleos',
                    }[type]!,
                    options: const {
                      '': 'Todos los tipos',
                      'INTERNSHIP': 'Pasantías',
                      'VACANCY': 'Empleos',
                    },
                    onSelected: (v) => onFilterChanged(type: v),
                  ),
                  _CompanyDropdownChoice(
                    tooltip: 'Ordenar ofertas de la empresa',
                    label: sort == 'closing'
                        ? 'Orden: Próximas a cerrar'
                        : 'Orden: Más recientes',
                    options: const {
                      'recent': 'Más recientes',
                      'closing': 'Próximas a cerrar',
                    },
                    onSelected: (v) => onFilterChanged(sort: v),
                  ),
                  if (hasFilters)
                    TextButton(
                      onPressed: onClearFilters,
                      child: const Text('Limpiar filtros'),
                    ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        offersAsync.when(
          loading: () => const ContentSkeleton(
            scrollable: false,
            padding: EdgeInsets.zero,
          ),
          error: (_, _) => Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppAdaptiveTokens.v2Line),
            ),
            child: Column(
              children: [
                Text(
                  'No pudimos cargar las ofertas con estos filtros.',
                  style: AppTextStyles.poppins(
                    size: 14,
                    color: AppAdaptiveTokens.v2Ink,
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  style: v2PrimaryButtonStyle(),
                  onPressed: onRetryOffers,
                  child: const Text('Reintentar ofertas'),
                ),
              ],
            ),
          ),
          data: (offers) {
            if (offers.jobs.isEmpty) {
              return Container(
                padding: const EdgeInsets.all(26),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppAdaptiveTokens.v2Line),
                ),
                child: Column(
                  children: [
                    const Icon(
                      Icons.work_outline_rounded,
                      size: 36,
                      color: AppAdaptiveTokens.v2Action,
                    ),
                    const SizedBox(height: 10),
                    Text(
                      searchQuery.isNotEmpty ||
                              modality.isNotEmpty ||
                              type.isNotEmpty
                          ? 'No hay ofertas con estos filtros'
                          : 'No hay ofertas abiertas por ahora',
                      style: AppTextStyles.poppins(
                        size: 16,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Ink,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Puedes cambiar la búsqueda o volver más adelante.',
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        color: AppAdaptiveTokens.v2Muted,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              );
            }
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '${offers.total} ${offers.total == 1 ? 'oferta disponible' : 'ofertas disponibles'}',
                  style: AppTextStyles.poppins(
                    size: 14,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
                const SizedBox(height: 12),
                for (final job in offers.jobs)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _V2CompanyOfferRow(
                      key: ValueKey('company-offer-${job.id}'),
                      job: job,
                      saving: savingIds.contains(job.id),
                      opening: opening,
                      onOpen: () => onOpenJob(job.id),
                      onToggleSave: () => onToggleSave(job),
                    ),
                  ),
                if (offers.pages > 1) ...[
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      IconButton(
                        tooltip: 'Ofertas anteriores',
                        onPressed: offers.page > 1
                            ? () => onChangePage(offers.page - 1)
                            : null,
                        icon: const Icon(Icons.chevron_left_rounded),
                      ),
                      Text(
                        'Página ${offers.page} de ${offers.pages}',
                        style: AppTextStyles.poppins(
                          size: 13,
                          color: AppAdaptiveTokens.v2Ink,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Más ofertas de la empresa',
                        onPressed: offers.page < offers.pages
                            ? () => onChangePage(offers.page + 1)
                            : null,
                        icon: const Icon(Icons.chevron_right_rounded),
                      ),
                    ],
                  ),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _V2CompanyOfferRow extends StatelessWidget {
  const _V2CompanyOfferRow({
    super.key,
    required this.job,
    required this.saving,
    required this.opening,
    required this.onOpen,
    required this.onToggleSave,
  });

  final StudentRecommendedJob job;
  final bool saving;
  final bool opening;
  final VoidCallback onOpen;
  final VoidCallback onToggleSave;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final stack = constraints.maxWidth < 600;
          final info = Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: AppAdaptiveTokens.v2Tint,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.apartment_rounded,
                  color: AppAdaptiveTokens.v2ActionContrast,
                  size: 24,
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      job.title,
                      style: AppTextStyles.poppins(
                        size: 17,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2Ink,
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${job.companyName}${job.location.isNotEmpty ? ' · ${job.location}' : ''}',
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        color: AppAdaptiveTokens.v2Muted,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${job.modality.isEmpty ? 'Modalidad por confirmar' : job.modality} · ${job.opportunityTypeLabel}',
                      style: AppTextStyles.poppins(
                        size: 12,
                        color: AppAdaptiveTokens.v2Muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          );

          final actions = Column(
            crossAxisAlignment: stack
                ? CrossAxisAlignment.stretch
                : CrossAxisAlignment.end,
            mainAxisSize: MainAxisSize.min,
            children: [
              FilledButton(
                style: v2PrimaryButtonStyle(),
                onPressed: opening ? null : onOpen,
                child: const Text('Ver vacante'),
              ),
              const SizedBox(height: 6),
              TextButton(
                onPressed: saving ? null : onToggleSave,
                child: Text(
                  saving
                      ? 'Actualizando…'
                      : (job.saved ? 'Guardada' : 'Guardar para después'),
                  style: AppTextStyles.poppins(
                    size: 12,
                    weight: FontWeight.w500,
                    color: AppAdaptiveTokens.v2Action,
                  ),
                ),
              ),
            ],
          );

          if (stack) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [info, const SizedBox(height: 14), actions],
            );
          }
          return Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(child: info),
              const SizedBox(width: 20),
              actions,
            ],
          );
        },
      ),
    );
  }
}

class _CompanyDropdownChoice extends StatelessWidget {
  const _CompanyDropdownChoice({
    required this.tooltip,
    required this.label,
    required this.options,
    required this.onSelected,
  });

  final String tooltip;
  final String label;
  final Map<String, String> options;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<String>(
      tooltip: tooltip,
      onSelected: onSelected,
      itemBuilder: (_) => [
        for (final entry in options.entries)
          PopupMenuItem<String>(value: entry.key, child: Text(entry.value)),
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: AppAdaptiveTokens.v2Line),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Flexible(
              child: Text(
                label,
                style: AppTextStyles.poppins(
                  size: 13,
                  color: AppAdaptiveTokens.v2Ink,
                  weight: FontWeight.w500,
                ),
              ),
            ),
            const SizedBox(width: 6),
            const Icon(
              Icons.expand_more_rounded,
              size: 18,
              color: AppAdaptiveTokens.v2Action,
            ),
          ],
        ),
      ),
    );
  }
}

class _CompanyExtendedInfoCard extends StatelessWidget {
  const _CompanyExtendedInfoCard({required this.company});

  final PublicCompanyData company;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Acerca de ${company.name}',
            style: AppTextStyles.poppins(
              size: 18,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            company.description.isNotEmpty
                ? company.description
                : 'Aún no hay una descripción extendida publicada.',
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
              height: 1.55,
            ),
          ),
          const SizedBox(height: 16),
          if (company.sector.isNotEmpty)
            Text(
              'Sector: ${company.sector}',
              style: AppTextStyles.poppins(
                size: 13.5,
                color: AppAdaptiveTokens.v2Ink,
              ),
            ),
          if (company.location.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Ubicación: ${company.location}',
              style: AppTextStyles.poppins(
                size: 13.5,
                color: AppAdaptiveTokens.v2Ink,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _CompanyGalleryPanel extends StatelessWidget {
  const _CompanyGalleryPanel({required this.company});

  final PublicCompanyData company;

  @override
  Widget build(BuildContext context) {
    if (company.gallery.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(26),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppAdaptiveTokens.v2Line),
        ),
        child: Column(
          children: [
            const Icon(
              Icons.photo_library_outlined,
              size: 36,
              color: AppAdaptiveTokens.v2Action,
            ),
            const SizedBox(height: 10),
            Text(
              'Esta empresa aún no ha compartido fotos.',
              style: AppTextStyles.poppins(
                size: 14,
                color: AppAdaptiveTokens.v2Muted,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      );
    }
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: CompanyPhotoGallery(
        photos: company.gallery,
        companyName: company.name,
      ),
    );
  }
}

class _CompanyErrorState extends StatelessWidget {
  const _CompanyErrorState({
    required this.notFound,
    required this.onRetry,
    required this.onBack,
  });

  final bool notFound;
  final VoidCallback? onRetry;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(32),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        children: [
          Icon(
            notFound ? Icons.business_outlined : Icons.wifi_off_rounded,
            size: 42,
            color: AppAdaptiveTokens.v2Action,
          ),
          const SizedBox(height: 14),
          Text(
            notFound
                ? 'Este perfil ya no está disponible'
                : 'No pudimos cargar el perfil de esta empresa.',
            style: AppTextStyles.poppins(
              size: 20,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 10),
          Text(
            notFound
                ? 'La organización pudo haber retirado o actualizado su perfil público.'
                : 'Revisa tu conexión e intenta cargar nuevamente.',
            style: AppTextStyles.poppins(
              size: 14,
              color: AppAdaptiveTokens.v2Muted,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 20),
          Wrap(
            spacing: 12,
            runSpacing: 10,
            alignment: WrapAlignment.center,
            children: [
              if (onRetry != null)
                FilledButton(
                  style: v2PrimaryButtonStyle(),
                  onPressed: onRetry,
                  child: const Text('Reintentar'),
                ),
              OutlinedButton(
                style: v2SecondaryButtonStyle(),
                onPressed: onBack,
                child: const Text('Volver'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
