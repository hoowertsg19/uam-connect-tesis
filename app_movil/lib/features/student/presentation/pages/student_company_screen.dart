import '../widgets/student_detail_content.dart';
import '../widgets/v2_participant_company.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/utils/network_image_url.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../../../core/widgets/company_photo_gallery.dart';
import '../../providers/public_company_provider.dart';
import '../../providers/job_catalog_provider.dart';
import '../../providers/student_saved_jobs_provider.dart';
import '../../providers/student_recommendations_provider.dart';
import '../../data/student_recommendation_model.dart';
import '../widgets/student_opportunity_card.dart';

class StudentCompanyScreen extends ConsumerStatefulWidget {
  const StudentCompanyScreen({
    super.key,
    required this.companyId,
    this.useWebV2,
  });
  final String companyId;
  final bool? useWebV2;
  @override
  ConsumerState<StudentCompanyScreen> createState() =>
      _StudentCompanyScreenState();
}

class _StudentCompanyScreenState extends ConsumerState<StudentCompanyScreen> {
  int _page = 1;
  String _tab = 'offers',
      _search = '',
      _modality = '',
      _type = '',
      _sort = 'recent';
  final _searchController = TextEditingController();
  final _scroll = ScrollController();
  final _offersAnchor = GlobalKey();
  Timer? _debounce;
  bool _opening = false, _changingFollow = false;
  final _saving = <String>{};
  CompanyFollowData? _followOverride;
  String? _session;
  ({String id, int page}) get _baseKey => (id: widget.companyId, page: 1);
  FutureProvider<PublicCompanyData> get _offersProvider =>
      _search.isEmpty && _modality.isEmpty && _type.isEmpty && _sort == 'recent'
      ? publicCompanyProvider((id: widget.companyId, page: _page))
      : publicCompanyOffersProvider((
          id: widget.companyId,
          page: _page,
          search: _search,
          modality: _modality,
          opportunityType: _type,
          sort: _sort,
        ));
  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(StudentCompanyScreen old) {
    super.didUpdateWidget(old);
    if (old.companyId != widget.companyId) {
      _reset();
    }
  }

  void _reset() {
    _debounce?.cancel();
    _page = 1;
    _tab = 'offers';
    _search = '';
    _modality = '';
    _type = '';
    _sort = 'recent';
    _searchController.clear();
    _followOverride = null;
    _saving.clear();
    _opening = false;
    _changingFollow = false;
  }

  bool _current(String? owner, String companyId) =>
      mounted &&
      widget.companyId == companyId &&
      ref.read(sessionProvider).asData?.value == owner;
  Future<void> _refresh() async {
    final companyId = widget.companyId;
    final owner = ref.read(sessionProvider).asData?.value;
    final base = publicCompanyProvider(_baseKey), offers = _offersProvider;
    ref.invalidate(base);
    if (offers != base) ref.invalidate(offers);
    await ref.read(base.future);
    if (offers != base) await ref.read(offers.future);
    if (_current(owner, companyId)) setState(() => _followOverride = null);
  }

  Future<void> _open(String id) async {
    final companyId = widget.companyId;
    if (_opening) return;
    if (widget.useWebV2 ?? kIsWeb) {
      await GoRouter.maybeOf(
        context,
      )?.push('/student-job-detail/${Uri.encodeComponent(id)}');
      return;
    }
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _opening = true);
    try {
      final fresh = await ref.read(jobCatalogProvider.notifier).fetchDetail(id);
      if (!mounted || !_current(owner, companyId)) return;
      if (fresh == null) {
        ref.invalidate(_offersProvider);
        throw StateError('No disponible');
      }
      await context.push(
        '/student-job-detail/${Uri.encodeComponent(id)}',
        extra: fresh,
      );
      if (_current(owner, companyId)) ref.invalidate(_offersProvider);
    } catch (error) {
      if (_current(owner, companyId)) {
        _snack(
          authAwareMessage(
            error,
            fallback:
                'No pudimos abrir esta oferta. Actualiza la empresa y vuelve a intentarlo.',
          ),
        );
      }
    } finally {
      if (_current(owner, companyId)) setState(() => _opening = false);
    }
  }

  void _snack(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  Future<void> _save(StudentRecommendedJob job) async {
    final companyId = widget.companyId;
    if (_saving.contains(job.id)) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _saving.add(job.id));
    try {
      await ref.read(studentSavedJobsProvider.notifier).toggleSaved(job.id);
      if (!_current(owner, companyId)) return;
      ref.invalidate(studentRecommendationsProvider);
      ref.invalidate(_offersProvider);
      await ref.read(_offersProvider.future);
    } catch (error) {
      if (_current(owner, companyId)) {
        _snack(
          authAwareMessage(
            error,
            fallback: 'No pudimos cambiar tus Guardadas. Vuelve a intentarlo.',
          ),
        );
      }
    } finally {
      if (_current(owner, companyId)) setState(() => _saving.remove(job.id));
    }
  }

  Future<void> _follow({bool? following, bool? notificationsEnabled}) async {
    final companyId = widget.companyId;
    if (_changingFollow) return;
    final owner = ref.read(sessionProvider).asData?.value ?? '';
    if (owner.isEmpty) return;
    setState(() => _changingFollow = true);
    try {
      final value = await ref
          .read(publicCompanyRepositoryProvider)
          .setFollow(
            owner,
            companyId,
            following: following,
            notificationsEnabled: notificationsEnabled,
          );
      if (!_current(owner, companyId)) return;
      setState(() => _followOverride = value);
      ref.invalidate(publicCompanyProvider);
      ref.invalidate(publicCompanyOffersProvider);
      try {
        await ref.read(publicCompanyProvider(_baseKey).future);
        if (_current(owner, companyId)) setState(() => _followOverride = null);
      } catch (_) {
        /* Conservar la respuesta confirmada si falla la recarga. */
      }
    } catch (error) {
      if (mounted && isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(owner);
      }
      if (_current(owner, companyId)) {
        _snack(
          authAwareMessage(
            error,
            fallback:
                'No pudimos aplicar el cambio. Conservamos tu selección anterior.',
          ),
        );
      }
    } finally {
      if (_current(owner, companyId)) setState(() => _changingFollow = false);
    }
  }

  Future<void> _bell(CompanyFollowData follow) async {
    if (!follow.following || _changingFollow) return;
    final owner = ref.read(sessionProvider).asData?.value;
    final companyId = widget.companyId;
    final choice = await showModalBottomSheet<bool>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: AppColors.background,
      builder: (ctx) => SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Avisos de esta empresa', style: AppTextStyles.heading2),
              const SizedBox(height: 10),
              const Text(
                'Elige si quieres enterarte cuando publique nuevas ofertas aprobadas.',
              ),
              const SizedBox(height: 20),
              for (final option in const {
                true: 'Todas las ofertas',
                false: 'Sin avisos',
              }.entries)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    child: ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 10,
                      ),
                      leading: Icon(
                        option.key
                            ? Icons.notifications_active_outlined
                            : Icons.notifications_off_outlined,
                        color: AppColors.primary,
                      ),
                      title: Text(option.value, style: AppTextStyles.title),
                      subtitle: Text(
                        option.key
                            ? 'Recibirás avisos en tu buzón de UAM Connect.'
                            : 'Seguirás a la empresa sin recibir avisos de sus ofertas.',
                      ),
                      trailing: follow.notificationsEnabled == option.key
                          ? const Icon(
                              Icons.check_circle_rounded,
                              color: AppColors.primary,
                            )
                          : null,
                      onTap: () => Navigator.pop(ctx, option.key),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
    if (choice != null &&
        mounted &&
        ref.read(sessionProvider).asData?.value == owner &&
        widget.companyId == companyId &&
        choice != follow.notificationsEnabled) {
      await _follow(notificationsEnabled: choice);
    }
  }

  void _rate(CompanyMetrics metrics) => showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      scrollable: true,
      title: const Text('Procesos con selección'),
      content: Text(
        metrics.completed == 0
            ? 'Esta empresa aún no tiene procesos publicados y cerrados para calcular el indicador.'
            : '${metrics.selected} de ${metrics.completed} procesos cerrados o archivados tienen al menos una candidatura seleccionada.\n\nSe cuenta cada vacante una sola vez. La selección dentro de la app no confirma una contratación formal.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('Entendido'),
        ),
      ],
    ),
  );
  Widget _metric(String value, String label, {VoidCallback? onTap}) => Material(
    color: Colors.transparent,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        child: Column(
          children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(value, style: AppTextStyles.heading2),
            ),
            const SizedBox(height: 5),
            Text(
              label,
              textAlign: TextAlign.center,
              style: AppTextStyles.caption,
            ),
            if (onTap != null)
              const Padding(
                padding: EdgeInsets.only(top: 4),
                child: Icon(
                  Icons.info_outline_rounded,
                  size: 14,
                  color: AppColors.primary,
                ),
              ),
          ],
        ),
      ),
    ),
  );
  Widget _identity(PublicCompanyData company) {
    final follow = _followOverride ?? company.subscription;
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 10),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: .85),
        borderRadius: BorderRadius.circular(26),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 34,
                backgroundColor: AppColors.primarySurface,
                foregroundImage: company.logo.isEmpty
                    ? null
                    : NetworkImage(
                        normalizeNetworkImageUrl(company.logo),
                        headers: flutterImageHeaders,
                      ),
                child: const Icon(
                  Icons.business_rounded,
                  size: 30,
                  color: AppColors.primary,
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'CONOCE A',
                      style: AppTextStyles.label.copyWith(
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(company.name, style: AppTextStyles.heading2),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 15),
          Wrap(
            spacing: 14,
            runSpacing: 9,
            children: [
              if (company.sector.isNotEmpty)
                _detail(Icons.category_outlined, company.sector),
              if (company.location.isNotEmpty)
                _detail(Icons.location_on_outlined, company.location),
            ],
          ),
          const SizedBox(height: 22),
          Row(
            children: [
              Expanded(
                child: follow.following
                    ? PopupMenuButton<String>(
                        tooltip: 'Opciones de seguimiento',
                        onSelected: (_) => _follow(following: false),
                        itemBuilder: (_) => [
                          const PopupMenuItem(
                            value: 'unfollow',
                            child: Text('Dejar de seguir'),
                          ),
                        ],
                        enabled: !_changingFollow,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 14,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.primarySurface,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(
                                Icons.check_rounded,
                                color: AppColors.primary,
                                size: 18,
                              ),
                              const SizedBox(width: 7),
                              Flexible(
                                child: Text(
                                  _changingFollow
                                      ? 'Actualizando…'
                                      : 'Siguiendo',
                                  style: AppTextStyles.title.copyWith(
                                    color: AppColors.primary,
                                  ),
                                ),
                              ),
                              const Icon(
                                Icons.expand_more,
                                color: AppColors.primary,
                                size: 18,
                              ),
                            ],
                          ),
                        ),
                      )
                    : FilledButton.icon(
                        onPressed: _changingFollow
                            ? null
                            : () => _follow(following: true),
                        icon: const Icon(Icons.add_rounded),
                        label: Text(
                          _changingFollow ? 'Actualizando…' : 'Seguir',
                        ),
                      ),
              ),
              const SizedBox(width: 10),
              IconButton.filledTonal(
                tooltip: follow.following
                    ? (follow.notificationsEnabled
                          ? 'Avisos de nuevas ofertas activados'
                          : 'Avisos de nuevas ofertas desactivados')
                    : 'Sigue a la empresa para activar avisos',
                onPressed: follow.following && !_changingFollow
                    ? () => _bell(follow)
                    : null,
                icon: Icon(
                  follow.following && follow.notificationsEnabled
                      ? Icons.notifications_active_rounded
                      : Icons.notifications_none_rounded,
                ),
              ),
            ],
          ),
          if (!follow.following)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Sigue a la empresa para enterarte de sus nuevas ofertas.',
                style: AppTextStyles.caption,
              ),
            ),
          const SizedBox(height: 16),
          Divider(color: AppColors.border, height: 1),
          const SizedBox(height: 5),
          LayoutBuilder(
            builder: (context, c) {
              final metrics = [
                _metric(
                  '${follow.followers}',
                  follow.followers == 1 ? 'Seguidor' : 'Seguidores',
                ),
                _metric(
                  '${company.metrics.published}',
                  company.metrics.published == 1 ? 'Publicada' : 'Publicadas',
                ),
                _metric(
                  company.metrics.selectionRate == null
                      ? '—'
                      : '${company.metrics.selectionRate}%',
                  'Procesos con selección',
                  onTap: () => _rate(company.metrics),
                ),
              ];
              return MediaQuery.textScalerOf(context).scale(12) > 20
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: metrics,
                    )
                  : Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final metric in metrics) Expanded(child: metric),
                      ],
                    );
            },
          ),
        ],
      ),
    );
  }

  Widget _detail(IconData icon, String text) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 15, color: AppColors.primary),
      const SizedBox(width: 6),
      Flexible(child: Text(text, style: AppTextStyles.caption)),
    ],
  );
  void _filter({String? modality, String? type, String? sort}) {
    setState(() {
      _modality = modality ?? _modality;
      _type = type ?? _type;
      _sort = sort ?? _sort;
      _page = 1;
    });
  }

  Widget _choice(
    String tooltip,
    String label,
    IconData icon,
    Map<String, String> options,
    ValueChanged<String> onSelect,
  ) => PopupMenuButton<String>(
    tooltip: tooltip,
    onSelected: onSelect,
    itemBuilder: (_) => [
      for (final e in options.entries)
        PopupMenuItem(value: e.key, child: Text(e.value)),
    ],
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: AppColors.primary),
          const SizedBox(width: 6),
          Flexible(child: Text(label, style: AppTextStyles.caption)),
          const SizedBox(width: 5),
          const Icon(Icons.expand_more, size: 15, color: AppColors.primary),
        ],
      ),
    ),
  );
  Widget _offers() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Oportunidades', key: _offersAnchor, style: AppTextStyles.heading2),
      const SizedBox(height: 8),
      const Text('Explora sus ofertas abiertas y encuentra tu próximo paso.'),
      const SizedBox(height: 22),
      TextField(
        controller: _searchController,
        decoration: InputDecoration(
          labelText: 'Buscar en esta empresa',
          hintText: 'Cargo o palabra clave',
          prefixIcon: const Icon(Icons.search_rounded),
          suffixIcon: _searchController.text.isEmpty
              ? null
              : IconButton(
                  tooltip: 'Limpiar búsqueda de la empresa',
                  onPressed: () {
                    _debounce?.cancel();
                    setState(() {
                      _searchController.clear();
                      _search = '';
                      _page = 1;
                    });
                  },
                  icon: const Icon(Icons.close),
                ),
        ),
        onChanged: (text) {
          _debounce?.cancel();
          final owner = ref.read(sessionProvider).asData?.value;
          _debounce = Timer(const Duration(milliseconds: 350), () {
            if (mounted && ref.read(sessionProvider).asData?.value == owner) {
              setState(() {
                _search = text.trim();
                _page = 1;
              });
            }
          });
        },
      ),
      const SizedBox(height: 16),
      Wrap(
        spacing: 9,
        runSpacing: 12,
        children: [
          _choice(
            'Modalidad de la empresa',
            const {
              '': 'Modalidad',
              'REMOTE': 'Remoto',
              'HYBRID': 'Híbrido',
              'ON_SITE': 'Presencial',
            }[_modality]!,
            Icons.laptop_outlined,
            const {
              '': 'Todas las modalidades',
              'REMOTE': 'Remoto',
              'HYBRID': 'Híbrido',
              'ON_SITE': 'Presencial',
            },
            (v) => _filter(modality: v),
          ),
          _choice(
            'Tipo de oferta de la empresa',
            const {
              '': 'Tipo',
              'INTERNSHIP': 'Pasantías',
              'VACANCY': 'Empleos',
            }[_type]!,
            Icons.work_outline_rounded,
            const {
              '': 'Todos los tipos',
              'INTERNSHIP': 'Pasantías',
              'VACANCY': 'Empleos',
            },
            (v) => _filter(type: v),
          ),
          _choice(
            'Ordenar ofertas de la empresa',
            _sort == 'closing' ? 'Próximas a cerrar' : 'Más recientes',
            Icons.swap_vert,
            const {'recent': 'Más recientes', 'closing': 'Próximas a cerrar'},
            (v) => _filter(sort: v),
          ),
        ],
      ),
      const SizedBox(height: 18),
      ref
          .watch(_offersProvider)
          .when(
            loading: () => const ContentSkeleton(
              scrollable: false,
              padding: EdgeInsets.zero,
            ),
            error: (_, _) => Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  const Text(
                    'No pudimos cargar las ofertas con estos filtros.',
                  ),
                  TextButton(
                    onPressed: () => ref.invalidate(_offersProvider),
                    child: const Text('Reintentar ofertas'),
                  ),
                ],
              ),
            ),
            data: (offers) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  spacing: 10,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '${offers.total} ${offers.total == 1 ? 'oferta disponible' : 'ofertas disponibles'}',
                      style: AppTextStyles.title,
                    ),
                    if (_search.isNotEmpty ||
                        _modality.isNotEmpty ||
                        _type.isNotEmpty ||
                        _sort != 'recent')
                      TextButton(
                        onPressed: () {
                          _debounce?.cancel();
                          _searchController.clear();
                          setState(() {
                            _search = '';
                            _modality = '';
                            _type = '';
                            _sort = 'recent';
                            _page = 1;
                          });
                        },
                        child: const Text('Limpiar filtros'),
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                if (offers.jobs.isEmpty)
                  _panel(
                    Column(
                      children: [
                        const Icon(
                          Icons.work_outline_rounded,
                          size: 38,
                          color: AppColors.primary,
                        ),
                        const SizedBox(height: 14),
                        Text(
                          _search.isNotEmpty ||
                                  _modality.isNotEmpty ||
                                  _type.isNotEmpty
                              ? 'No hay ofertas con estos filtros'
                              : 'No hay ofertas abiertas por ahora',
                          style: AppTextStyles.title,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Puedes cambiar la búsqueda o volver más adelante.',
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                  ),
                for (final job in offers.jobs)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: StudentOpportunityCard(
                      key: ValueKey('company-offer-${job.id}'),
                      job: job,
                      showCompanyLogo: false,
                      onPrimaryTap: _opening ? null : () => _open(job.id),
                      onToggleSaved: _saving.contains(job.id)
                          ? null
                          : () => _save(job),
                    ),
                  ),
                if (offers.pages > 1)
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      IconButton(
                        tooltip: 'Ofertas anteriores',
                        onPressed: offers.page > 1
                            ? () => _move(offers.page - 1)
                            : null,
                        icon: const Icon(Icons.chevron_left),
                      ),
                      Flexible(
                        child: Text(
                          'Página ${offers.page} de ${offers.pages}',
                          textAlign: TextAlign.center,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Más ofertas de la empresa',
                        onPressed: offers.page < offers.pages
                            ? () => _move(offers.page + 1)
                            : null,
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ],
                  ),
              ],
            ),
          ),
    ],
  );
  void _move(int page) {
    setState(() => _page = page);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final anchor = _offersAnchor.currentContext;
      if (anchor != null && anchor.mounted) {
        Scrollable.ensureVisible(
          anchor,
          duration: const Duration(milliseconds: 260),
          alignment: .1,
        );
      }
    });
  }

  Widget _panel(Widget child) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .9),
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: AppColors.border),
    ),
    child: child,
  );
  @override
  Widget build(BuildContext context) {
    final token = ref.watch(sessionProvider).asData?.value;
    if (_session != token) {
      _session = token;
      _reset();
    }
    final base = ref.watch(publicCompanyProvider(_baseKey));
    if (widget.useWebV2 ?? kIsWeb) {
      final offersAsync = base.hasValue ? ref.watch(_offersProvider) : null;
      return V2ParticipantCompanyView(
        baseAsync: base,
        offersAsync: offersAsync,
        followOverride: _followOverride,
        tab: _tab,
        changingFollow: _changingFollow,
        opening: _opening,
        savingIds: _saving,
        searchController: _searchController,
        modality: _modality,
        type: _type,
        sort: _sort,
        searchQuery: _search,
        offersAnchor: _offersAnchor,
        onChangeTab: (nextTab) => setState(() => _tab = nextTab),
        onToggleFollow: (followNext) => _follow(following: followNext),
        onTapBell: _bell,
        onExplainSelectionRate: _rate,
        onSearchChanged: (text) {
          _debounce?.cancel();
          final owner = ref.read(sessionProvider).asData?.value;
          _debounce = Timer(const Duration(milliseconds: 350), () {
            if (mounted && ref.read(sessionProvider).asData?.value == owner) {
              setState(() {
                _search = text.trim();
                _page = 1;
              });
            }
          });
        },
        onClearSearch: () {
          _debounce?.cancel();
          setState(() {
            _searchController.clear();
            _search = '';
            _page = 1;
          });
        },
        onFilterChanged: ({modality, type, sort}) =>
            _filter(modality: modality, type: type, sort: sort),
        onClearFilters: () {
          _debounce?.cancel();
          _searchController.clear();
          setState(() {
            _search = '';
            _modality = '';
            _type = '';
            _sort = 'recent';
            _page = 1;
          });
        },
        onOpenJob: _open,
        onToggleSave: _save,
        onChangePage: _move,
        onRetryBase: () => ref.invalidate(publicCompanyProvider(_baseKey)),
        onRetryOffers: () => ref.invalidate(_offersProvider),
        onRefresh: _refresh,
      );
    }
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const FittedBox(
          fit: BoxFit.scaleDown,
          child: Text('La empresa'),
        ),
        leading: BackButton(
          onPressed: () => context.popOrGo('/student-dashboard?tab=vacancies'),
        ),
      ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: base.when(
          loading: () => const ContentSkeleton(layout: SkeletonLayout.profile),
          error: (error, _) => Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.business_outlined,
                    size: 48,
                    color: AppColors.primary,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    error is DioException && error.response?.statusCode == 404
                        ? 'Este perfil ya no está disponible'
                        : 'No pudimos cargar la empresa',
                    style: AppTextStyles.heading2,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () =>
                        ref.invalidate(publicCompanyProvider(_baseKey)),
                    child: const Text('Reintentar'),
                  ),
                ],
              ),
            ),
          ),
          data: (company) {
            final sections = <Widget>[
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final entry in const {
                      'offers': 'Oportunidades',
                      'about': 'Acerca de',
                      'gallery': 'Galería',
                    }.entries)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(entry.value),
                          selected: _tab == entry.key,
                          onSelected: (_) => setState(() => _tab = entry.key),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              if (_tab == 'offers') _offers(),
              if (_tab == 'about')
                _panel(
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Quiénes somos', style: AppTextStyles.heading2),
                      const SizedBox(height: 18),
                      SelectableText(
                        company.description.isEmpty
                            ? 'Esta empresa aún no ha añadido su presentación. Puedes conocerla a través de sus oportunidades publicadas.'
                            : company.description,
                        style: AppTextStyles.body,
                      ),
                    ],
                  ),
                ),
              if (_tab == 'gallery')
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('Galería', style: AppTextStyles.heading2),
                    const SizedBox(height: 10),
                    Text(
                      'Un vistazo a ${company.name}',
                      style: AppTextStyles.body,
                    ),
                    const SizedBox(height: 20),
                    if (company.gallery.isEmpty)
                      _panel(
                        const Column(
                          children: [
                            Icon(
                              Icons.collections_outlined,
                              size: 44,
                              color: AppColors.primary,
                            ),
                            SizedBox(height: 14),
                            Text(
                              'Esta empresa aún no ha compartido fotos.',
                              textAlign: TextAlign.center,
                            ),
                          ],
                        ),
                      )
                    else
                      CompanyPhotoGallery(
                        photos: company.gallery,
                        companyName: company.name,
                      ),
                  ],
                ),
            ];
            return StudentDetailContent(
              child: RefreshIndicator(
                onRefresh: _refresh,
                child: ListView(
                  controller: _scroll,
                  physics: const AlwaysScrollableScrollPhysics(),
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(18, 12, 18, 30),
                  children: [
                    if (kIsWeb)
                      LayoutBuilder(
                        builder: (context, constraints) {
                          if (constraints.maxWidth < 780 ||
                              MediaQuery.textScalerOf(context).scale(16) > 24) {
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                _identity(company),
                                const SizedBox(height: 18),
                                ...sections,
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              SizedBox(width: 320, child: _identity(company)),
                              const SizedBox(width: 24),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: sections,
                                ),
                              ),
                            ],
                          );
                        },
                      )
                    else ...[
                      _identity(company),
                      const SizedBox(height: 18),
                      ...sections,
                    ],
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}
