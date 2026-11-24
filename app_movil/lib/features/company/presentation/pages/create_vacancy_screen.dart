/// lib/features/company/presentation/pages/create_vacancy_screen.dart
/// Pantalla para publicar una nueva vacante con soporte de IA.
library;

import 'package:bolsa_trabajo_uam/core/widgets/company_sector_catalog.dart';
import '../widgets/company_workspace_content.dart';

import 'dart:async';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:convert';

import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:bolsa_trabajo_uam/features/company/data/create_vacancy_payload.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/create_vacancy_provider.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/layout/native_page_scale.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/account_local_store.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';

class CreateVacancyScreen extends ConsumerStatefulWidget {
  const CreateVacancyScreen({
    super.key,
    this.initialDraft,
    this.startFresh = false,
  });

  final Map<String, dynamic>? initialDraft;
  final bool startFresh;

  @override
  ConsumerState<CreateVacancyScreen> createState() =>
      _CreateVacancyScreenState();
}

class _CreateVacancyScreenState extends ConsumerState<CreateVacancyScreen>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final _titleController = TextEditingController();
  final _locationController = TextEditingController();
  final _scheduleController = TextEditingController();
  final _contactDetailsController = TextEditingController();
  final _benefitsConditionsController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _requirementInputController = TextEditingController();

  int _navIndex = 2;
  int _currentStep = 0;

  String? _selectedSector;
  String _selectedOpportunity = 'VACANCY';
  String _selectedModality = 'ON_SITE';
  String _selectedFaculty = 'Facultad de Ciencias Administrativas y Economicas';

  bool _offersSalary = false;
  DateTime? _applicationDeadline;
  bool _showInsightReminder = true;
  bool _isPreviewExpanded = false;
  bool _showPostEntryBurst = false;
  bool _isSilentDraftSaving = false;
  int _slotsAvailable = 1;
  int _applicationLimit = 25;
  DateTime? _lastDraftSavedAt;
  String? _activeDraftJobId;
  RangeValues _salaryValues = const RangeValues(800, 2200);

  Timer? _autoSaveTimer;
  Timer? _lastSavedTicker;

  final _aiActionPageController = PageController(viewportFraction: 0.92);
  final _requirementsSectionPageController = PageController(
    viewportFraction: 0.94,
  );
  int _currentAiActionPage = 0;
  int _currentRequirementsSectionPage = 0;
  final Set<String> _expandedRequirementSections = <String>{};
  final _saveDraftButtonKey = GlobalKey();
  final _vacanciesNavIconKey = GlobalKey();

  final List<String> _selectedCareers = [];
  final List<String> _keyRequirements = [];

  static const _facultyCareers = <String, List<String>>{
    'Facultad de Ciencias Administrativas y Economicas': [
      'Administracion de Empresas',
      'Contabilidad y Finanzas',
      'Economia Empresarial',
      'Negocios Internacionales',
    ],
    'Facultad de Ingenieria y Arquitectura': [
      'Arquitectura',
      'Ingenieria Civil',
      'Ingenieria Industrial',
      'Ingenieria en Sistemas de Informacion',
    ],
    'Facultad de Marketing, Diseno y Ciencias de la Comunicacion': [
      'Marketing y Publicidad',
      'Diseno y Comunicacion Visual',
      'Comunicacion y Relaciones Publicas',
    ],
    'Facultad de Ciencias Juridicas, Humanidades y Relaciones Internacionales':
        ['Derecho', 'Diplomacia y Relaciones Internacionales'],
    'UAM College': [
      'Global Management',
      'Global Finance',
      'Strategic Marketing',
      'International Development',
    ],
  };

  static const _facultyShortNames = <String, String>{
    'Facultad de Ciencias Administrativas y Economicas': 'Adm y Economicas',
    'Facultad de Ingenieria y Arquitectura': 'Ing y Arquitectura',
    'Facultad de Marketing, Diseno y Ciencias de la Comunicacion':
        'Marketing y Diseno',
    'Facultad de Ciencias Juridicas, Humanidades y Relaciones Internacionales':
        'Juridicas y RRII',
    'UAM College': 'UAM College',
  };

  static const _steps = <String>[
    'Informacion base',
    'Modalidad, ubicacion y salario',
    'Descripcion y requisitos',
  ];
  static const _titleMaxLength = 90;

  static const _insightDismissKey = 'insight';
  static const _draftStorageKey = 'draft';
  late final String _ownerToken;
  late final AccountLocalStore _localUiStorage;
  bool get _ownsPage =>
      mounted &&
      _ownerToken.isNotEmpty &&
      ref.read(sessionProvider).asData?.value == _ownerToken;

  @override
  void initState() {
    super.initState();
    _ownerToken = ref.read(sessionProvider).asData?.value ?? '';
    _localUiStorage = AccountLocalStore(
      ownerId: sessionAccountIdFromToken(_ownerToken) ?? '',
      isCurrent: () => _ownsPage,
    );
    WidgetsBinding.instance.addObserver(this);
    _loadInsightPreference();
    _startAutoSaveLoop();
    _startLastSavedTicker();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _triggerPostEntryAnimation();
      _restoreAndProposeContact();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _autoSaveTimer?.cancel();
    _lastSavedTicker?.cancel();
    _aiActionPageController.dispose();
    _requirementsSectionPageController.dispose();
    _titleController.dispose();
    _locationController.dispose();
    _scheduleController.dispose();
    _contactDetailsController.dispose();
    _benefitsConditionsController.dispose();
    _descriptionController.dispose();
    _requirementInputController.dispose();
    super.dispose();
  }

  String _normalizeOpportunityType(String? raw) {
    final normalized = (raw ?? '').trim().toUpperCase();
    if (normalized == 'INTERNSHIP' ||
        normalized.contains('PASANT') ||
        normalized.contains('PRACTIC')) {
      return 'INTERNSHIP';
    }
    return 'VACANCY';
  }

  Future<void> _loadInsightPreference() async {
    final hiddenValue = await _localUiStorage.read(_insightDismissKey);
    if (!_ownsPage) return;
    setState(() => _showInsightReminder = hiddenValue != '1');
  }

  Future<void> _dismissInsightReminder() async {
    await _localUiStorage.write(_insightDismissKey, '1');
    if (!_ownsPage) return;
    setState(() => _showInsightReminder = false);
  }

  List<String> _toStringList(dynamic value) {
    if (value is List) {
      return value
          .whereType<String>()
          .map((item) => item.trim())
          .where((item) => item.isNotEmpty)
          .toList();
    }
    return const [];
  }

  List<String> _requirementsFromCsv(String? raw) {
    if (raw == null || raw.trim().isEmpty) {
      return const [];
    }

    return raw
        .split(',')
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList();
  }

  double _lerpDouble(double start, double end, double t) {
    return start + ((end - start) * t);
  }

  Offset _quadraticBezier(Offset p0, Offset p1, Offset p2, double t) {
    final oneMinusT = 1 - t;
    return Offset(
      (oneMinusT * oneMinusT * p0.dx) +
          (2 * oneMinusT * t * p1.dx) +
          (t * t * p2.dx),
      (oneMinusT * oneMinusT * p0.dy) +
          (2 * oneMinusT * t * p1.dy) +
          (t * t * p2.dy),
    );
  }

  Map<String, dynamic> _buildDraftSnapshot() {
    final requirementInput = _requirementInputController.text.trim();
    return {
      'jobId': _activeDraftJobId,
      'title': _titleController.text.trim(),
      'location': _locationController.text.trim(),
      'schedule': _scheduleController.text.trim(),
      'contactDetails': _contactDetailsController.text.trim(),
      'benefitsConditions': _benefitsConditionsController.text.trim(),
      'applicationDeadline': _applicationDeadline?.toIso8601String(),
      'description': _descriptionController.text.trim(),
      'requirementInput': requirementInput,
      'currentStep': _currentStep,
      'selectedSector': _selectedSector,
      'selectedOpportunity': _selectedOpportunity,
      'opportunityType': _selectedOpportunity,
      'selectedModality': _selectedModality,
      'selectedFaculty': _selectedFaculty,
      'offersSalary': _offersSalary,
      'slotsAvailable': _slotsAvailable,
      'applicationLimit': _applicationLimit,
      'salaryStart': _salaryValues.start,
      'salaryEnd': _salaryValues.end,
      'selectedCareers': _selectedCareers,
      'keyRequirements': _keyRequirements,
      'savedAt': DateTime.now().toIso8601String(),
    };
  }

  bool _hasDraftContent(Map<String, dynamic> draft) {
    return (draft['title'] as String?)?.trim().isNotEmpty == true ||
        (draft['description'] as String?)?.trim().isNotEmpty == true ||
        (draft['location'] as String?)?.trim().isNotEmpty == true ||
        (draft['schedule'] as String?)?.trim().isNotEmpty == true ||
        (draft['contactDetails'] as String?)?.trim().isNotEmpty == true ||
        (draft['benefitsConditions'] as String?)?.trim().isNotEmpty == true ||
        (draft['selectedOpportunity'] as String?)?.trim().isNotEmpty == true ||
        (draft['opportunityType'] as String?)?.trim().isNotEmpty == true ||
        (draft['selectedSector'] as String?)?.trim().isNotEmpty == true ||
        (draft['sector'] as String?)?.trim().isNotEmpty == true ||
        (draft['requirementInput'] as String?)?.trim().isNotEmpty == true ||
        (draft['requirements'] as String?)?.trim().isNotEmpty == true ||
        _toStringList(draft['selectedCareers']).isNotEmpty ||
        _toStringList(draft['targetCareers']).isNotEmpty ||
        _toStringList(draft['keyRequirements']).isNotEmpty;
  }

  void _applyDraftSnapshot(Map<String, dynamic> draft) {
    final step = (draft['currentStep'] as num?)?.toInt() ?? 0;
    final startRaw =
        (draft['salaryStart'] as num?)?.toDouble() ??
        (draft['salaryMin'] as num?)?.toDouble() ??
        800;
    final endRaw =
        (draft['salaryEnd'] as num?)?.toDouble() ??
        (draft['salaryMax'] as num?)?.toDouble() ??
        2200;
    final start = startRaw.clamp(0, 3000).toDouble();
    final end = endRaw.clamp(0, 3000).toDouble();
    final safeStart = start <= end ? start : end;
    final safeEnd = end >= start ? end : start;

    _activeDraftJobId = (draft['jobId'] as String?)?.trim();
    _titleController.text = (draft['title'] as String?) ?? '';
    _locationController.text = (draft['location'] as String?) ?? '';
    _scheduleController.text = _editableCondition(draft['schedule']);
    _contactDetailsController.text = _editableCondition(
      draft['contactDetails'],
    );
    _benefitsConditionsController.text = _editableCondition(
      draft['benefitsConditions'],
    );
    final deadlineRaw = draft['applicationDeadline'] as String?;
    _applicationDeadline = deadlineRaw != null
        ? DateTime.tryParse(deadlineRaw)
        : null;
    _descriptionController.text = (draft['description'] as String?) ?? '';
    _requirementInputController.text =
        (draft['requirementInput'] as String?) ?? '';

    _currentStep = step.clamp(0, _steps.length - 1);
    final sector =
        (draft['selectedSector'] as String?) ?? (draft['sector'] as String?);
    _selectedSector = sector?.trim().isNotEmpty == true ? sector : null;
    _selectedOpportunity = _normalizeOpportunityType(
      (draft['opportunityType'] as String?) ??
          (draft['selectedOpportunity'] as String?),
    );
    _selectedModality =
        (draft['selectedModality'] as String?) ??
        (draft['modality'] as String?) ??
        'ON_SITE';
    final facultyFromDraft = (draft['selectedFaculty'] as String?)?.trim();
    _selectedFaculty = _facultyCareers.containsKey(facultyFromDraft)
        ? facultyFromDraft!
        : 'Facultad de Ciencias Administrativas y Economicas';
    _offersSalary = (draft['offersSalary'] as bool?) ?? false;
    _slotsAvailable = ((draft['slotsAvailable'] as num?)?.toInt() ?? 1).clamp(
      1,
      100,
    );
    _applicationLimit = ((draft['applicationLimit'] as num?)?.toInt() ?? 25)
        .clamp(_slotsAvailable, 500);
    _salaryValues = RangeValues(safeStart, safeEnd);

    _selectedCareers
      ..clear()
      ..addAll(
        _toStringList(draft['selectedCareers']).isNotEmpty
            ? _toStringList(draft['selectedCareers'])
            : _toStringList(draft['targetCareers']),
      );

    final csvRequirements = _requirementsFromCsv(
      draft['requirements'] as String?,
    );
    final keyRequirements = _toStringList(draft['keyRequirements']);

    _keyRequirements
      ..clear()
      ..addAll(keyRequirements.isNotEmpty ? keyRequirements : csvRequirements);

    final savedAtRaw = draft['savedAt'] as String?;
    _lastDraftSavedAt = savedAtRaw != null
        ? DateTime.tryParse(savedAtRaw)
        : _lastDraftSavedAt;

    _expandedRequirementSections.clear();
    _clampRequirementsSectionPage();
  }

  Future<bool> _persistDraftSnapshot() async {
    final payload = jsonEncode(_buildDraftSnapshot());
    return _localUiStorage.write(_draftStorageKey, payload);
  }

  Future<void> _clearSavedDraftSnapshot() async {
    await _localUiStorage.remove(_draftStorageKey);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      unawaited(_saveDraftSilently(reason: 'lifecycle'));
    }
  }

  void _startAutoSaveLoop() {
    _autoSaveTimer?.cancel();
    _autoSaveTimer = Timer.periodic(const Duration(seconds: 25), (_) {
      unawaited(_saveDraftSilently(reason: 'interval'));
    });
  }

  void _startLastSavedTicker() {
    _lastSavedTicker?.cancel();
    _lastSavedTicker = Timer.periodic(const Duration(minutes: 1), (_) {
      if (!mounted) return;
      if (_lastDraftSavedAt == null) return;
      setState(() {});
    });
  }

  static String _editableCondition(Object? value) {
    final text = value is String ? value.trim() : '';
    return RegExp(
          r'^no (especificad[oa]|definid[oa])$',
          caseSensitive: false,
        ).hasMatch(text)
        ? ''
        : text;
  }

  Future<void> _restoreAndProposeContact() async {
    await _restoreDraftOnStart();
    if (!_ownsPage || _contactDetailsController.text.trim().isNotEmpty) return;
    try {
      final profile = await ref.read(companyProfileProvider.future);
      if (!_ownsPage || _contactDetailsController.text.trim().isNotEmpty) {
        return;
      }
      final email = profile.email.trim();
      if (email.isNotEmpty) {
        setState(() => _contactDetailsController.text = email);
      }
    } catch (_) {
      // La empresa puede escribir el contacto manualmente.
    }
  }

  Future<void> _restoreDraftOnStart() async {
    if (!_ownsPage) return;
    if (widget.startFresh &&
        (widget.initialDraft == null || widget.initialDraft!.isEmpty)) {
      await _clearSavedDraftSnapshot();
      return;
    }

    if (widget.initialDraft != null && widget.initialDraft!.isNotEmpty) {
      setState(() {
        _applyDraftSnapshot(widget.initialDraft!);
      });
      _showSnack('Borrador cargado para continuar.', isError: false);
      return;
    }

    final raw = await _localUiStorage.read(_draftStorageKey);
    if (raw == null || raw.trim().isEmpty || !_ownsPage) {
      return;
    }

    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic> || !_hasDraftContent(decoded)) {
        return;
      }

      final savedJobId = (decoded['jobId'] as String?)?.trim();
      if (savedJobId != null && savedJobId.isNotEmpty) {
        try {
          final jobs = await ref.read(companyJobsProvider.future);
          if (!_ownsPage) return;
          final stillDraft = jobs.any(
            (job) => job.id == savedJobId && job.isDraft,
          );
          if (!stillDraft) {
            await _clearSavedDraftSnapshot();
            return;
          }
        } catch (_) {
          // No mostrar datos privados si no se pudo validar el recurso.
          return;
        }
      }

      if (!_ownsPage) return;
      setState(() {
        _applyDraftSnapshot(decoded);
      });
      _showSnack('Borrador recuperado.', isError: false);
    } catch (_) {
      // Ignore malformed drafts silently.
    }
  }

  Future<bool> _showSaveDraftConfirmation() async {
    final decision = await showDialog<bool>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          title: Text(
            'Guardar como borrador',
            style: AppTextStyles.poppins(size: 18.sp, weight: FontWeight.w700),
          ),
          content: Text(
            'Guardaremos tu progreso para continuar despues. Deseas seguir?',
            style: AppTextStyles.poppins(
              size: 13.sp,
              color: AppColors.textSecondary,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: Text(
                'Cancelar',
                style: AppTextStyles.poppins(size: 13.sp),
              ),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              style: FilledButton.styleFrom(backgroundColor: AppColors.primary),
              child: Text(
                'Guardar',
                style: AppTextStyles.poppins(size: 13.sp, color: Colors.white),
              ),
            ),
          ],
        );
      },
    );

    return decision == true;
  }

  bool get _hasAnyDraftData {
    return _titleController.text.trim().isNotEmpty ||
        _descriptionController.text.trim().isNotEmpty ||
        _locationController.text.trim().isNotEmpty ||
        _scheduleController.text.trim().isNotEmpty ||
        _contactDetailsController.text.trim().isNotEmpty ||
        _benefitsConditionsController.text.trim().isNotEmpty ||
        (_selectedSector ?? '').trim().isNotEmpty ||
        _selectedCareers.isNotEmpty ||
        _keyRequirements.isNotEmpty ||
        _requirementInputController.text.trim().isNotEmpty;
  }

  Map<String, dynamic> _buildDraftPayloadForApi() {
    final draftRequirements = <String>[..._keyRequirements];
    final pendingRequirement = _requirementInputController.text.trim();
    if (pendingRequirement.isNotEmpty &&
        !draftRequirements.contains(pendingRequirement)) {
      draftRequirements.add(pendingRequirement);
    }

    return {
      'title': _titleController.text.trim(),
      'description': _descriptionController.text.trim(),
      'requirements': draftRequirements.join(', '),
      'sector': _selectedSector ?? '',
      'opportunityType': _selectedOpportunity,
      'targetCareers': _selectedCareers,
      'location': _locationController.text.trim().isEmpty
          ? null
          : _locationController.text.trim(),
      'modality': _selectedModality,
      'schedule': _scheduleController.text.trim(),
      'contactDetails': _contactDetailsController.text.trim(),
      'benefitsConditions': _benefitsConditionsController.text.trim(),
      'applicationDeadline': _applicationDeadline?.toIso8601String(),
      'offersSalary': _offersSalary,
      'slotsAvailable': _slotsAvailable,
      'applicationLimit': _applicationLimit,
      'salaryMin': _offersSalary ? _salaryMin : null,
      'salaryMax': _offersSalary ? _salaryMax : null,
      'salaryRange': _offersSalary ? _salaryRangeLabel : null,
    };
  }

  String _lastSavedLabel() {
    if (_lastDraftSavedAt == null) {
      return 'Sin guardar aun';
    }

    final diff = DateTime.now().difference(_lastDraftSavedAt!);
    if (diff.inSeconds < 50) {
      return 'Guardado justo ahora';
    }
    if (diff.inMinutes < 60) {
      return 'Guardado hace ${diff.inMinutes} min';
    }
    return 'Guardado hace ${diff.inHours} h';
  }

  Future<bool> _saveDraftSilently({
    String reason = 'manual',
    bool notifyOnSuccess = false,
    bool showEmptyTitleWarning = false,
  }) async {
    if (!_ownsPage || !_hasAnyDraftData) {
      return false;
    }

    if (_isSilentDraftSaving) {
      return false;
    }

    _isSilentDraftSaving = true;
    var localSaved = false;
    if (mounted) {
      setState(() {});
    }

    try {
      localSaved = await _persistDraftSnapshot();
      if (!_ownsPage) return false;

      final result = await ref
          .read(createVacancyProvider.notifier)
          .saveDraft(
            payload: _buildDraftPayloadForApi(),
            jobId: _activeDraftJobId,
            silent: true,
          );

      if (!_ownsPage) return false;

      setState(() {
        _activeDraftJobId = result.jobId;
        _lastDraftSavedAt = DateTime.now();
      });

      await _persistDraftSnapshot();

      if (notifyOnSuccess) {
        _showSnack(
          'Tu borrador está guardado. Puedes retomarlo desde Vacantes.',
          isError: false,
        );
      }

      if (showEmptyTitleWarning && _titleController.text.trim().isEmpty) {
        _showSnack(
          'Borrador guardado sin titulo. Puedes completarlo despues.',
          isError: false,
        );
      }
      return true;
    } catch (_) {
      if (notifyOnSuccess && _ownsPage) {
        _showSnack(
          localSaved
              ? 'Guardado local completado. Se sincronizara cuando haya conexion.'
              : 'No se pudo guardar el borrador. Conserva esta página y vuelve a intentarlo.',
          isError: !localSaved,
        );
      }
      return false;
    } finally {
      _isSilentDraftSaving = false;
      if (mounted) {
        setState(() {});
      }
      if (reason == 'manual' && _ownsPage) {
        ref.read(companyJobsProvider.notifier).refresh();
      }
    }
  }

  Future<bool> _playDraftFlyToVacanciesAnimation() async {
    final overlayState = Overlay.of(context, rootOverlay: true);
    final sourceContext = _saveDraftButtonKey.currentContext;
    final targetContext = _vacanciesNavIconKey.currentContext;

    if (sourceContext == null || targetContext == null) {
      return false;
    }

    final sourceBox = sourceContext.findRenderObject();
    final targetBox = targetContext.findRenderObject();
    final overlayBox = overlayState.context.findRenderObject();

    if (sourceBox is! RenderBox ||
        targetBox is! RenderBox ||
        overlayBox is! RenderBox) {
      return false;
    }

    final start = sourceBox.localToGlobal(
      sourceBox.size.center(Offset.zero),
      ancestor: overlayBox,
    );
    final end = targetBox.localToGlobal(
      targetBox.size.center(Offset.zero),
      ancestor: overlayBox,
    );

    final controlPoint = Offset(
      (start.dx + end.dx) / 2,
      ((start.dy + end.dy) / 2) - 140,
    );

    final controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    final animation = CurvedAnimation(
      parent: controller,
      curve: Curves.easeInOutCubic,
    );

    late OverlayEntry overlayEntry;
    overlayEntry = OverlayEntry(
      builder: (overlayContext) {
        final t = animation.value;
        final position = _quadraticBezier(start, controlPoint, end, t);
        final draftScale = _lerpDouble(1, 0.42, t);
        final draftRotation = _lerpDouble(0, -0.42, t);
        final draftOpacity = t <= 0.93 ? 1.0 : ((1 - t) / 0.07).clamp(0.0, 1.0);
        final pulseOpacity = ((t - 0.78) / 0.22).clamp(0.0, 1.0) * (1 - t);
        final pulseScale = _lerpDouble(
          0.45,
          1.8,
          ((t - 0.7) / 0.3).clamp(0.0, 1.0),
        );

        return Stack(
          children: [
            Positioned(
              left: end.dx - 24,
              top: end.dy - 24,
              child: IgnorePointer(
                child: Transform.scale(
                  scale: pulseScale,
                  child: Opacity(
                    opacity: pulseOpacity,
                    child: Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.primary.withValues(alpha: 0.22),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              left: position.dx - 58,
              top: position.dy - 20,
              child: IgnorePointer(
                child: Opacity(
                  opacity: draftOpacity,
                  child: Transform.rotate(
                    angle: draftRotation,
                    child: Transform.scale(
                      scale: draftScale,
                      child: Container(
                        width: 116,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFFE6F4F6),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: AppColors.primary.withValues(alpha: 0.4),
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.12),
                              blurRadius: 12,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Icon(
                              Icons.description_rounded,
                              size: 15,
                              color: AppColors.primary,
                            ),
                            const SizedBox(width: 6),
                            Text(
                              'Borrador',
                              style: AppTextStyles.poppins(
                                size: 12,
                                weight: FontWeight.w700,
                                color: AppColors.primary,
                                height: 1,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );

    overlayState.insert(overlayEntry);

    try {
      await controller.forward();
    } finally {
      overlayEntry.remove();
      controller.dispose();
    }

    return true;
  }

  Future<void> _onSaveDraftPressed() async {
    if (!mounted) return;

    FocusScope.of(context).unfocus();
    final shouldSave = await _showSaveDraftConfirmation();
    if (!shouldSave || !mounted) {
      return;
    }

    if (!_hasAnyDraftData) {
      _showSnack(
        'No hay cambios para guardar todavia. Completa al menos un campo.',
      );
      return;
    }

    final saved = await _saveDraftSilently(
      reason: 'manual',
      notifyOnSuccess: false,
      showEmptyTitleWarning: true,
    );
    if (!mounted || !_ownsPage) return;
    if (!saved) {
      _showSnack(
        'No se pudo confirmar el guardado. Conserva esta página y vuelve a intentarlo.',
      );
      return;
    }

    final animationPlayed = await _playDraftFlyToVacanciesAnimation();
    if (!mounted || !_ownsPage) return;

    _showSnack(
      animationPlayed
          ? 'Borrador guardado. Puedes continuarlo despues.'
          : 'Borrador guardado. Tu dispositivo puede omitir la animacion visual.',
      isError: false,
    );
    context.go('/company-dashboard');
  }

  void _showSnack(String message, {bool isError = true}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? Colors.red.shade600 : Colors.green.shade700,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _onNavTap(int index) {
    if (index == _navIndex) {
      if (index == 2) {
        _triggerPostEntryAnimation();
      }
      return;
    }

    setState(() => _navIndex = index);

    if (index != 2) {
      unawaited(_saveDraftSilently(reason: 'navigation'));
    }

    if (index == 0) {
      context.go('/company-dashboard');
      return;
    }
    if (index == 1) {
      context.go('/company-vacancies');
      return;
    }
    if (index == 2) {
      context.go('/create-vacancy', extra: {'startFresh': true});
      return;
    }
    if (index == 3) {
      context.go('/company-notifications');
      return;
    }
    if (index == 4) {
      context.go('/company-profile');
    }
  }

  void _triggerPostEntryAnimation() {
    if (!mounted) return;

    setState(() => _showPostEntryBurst = true);

    Future<void>.delayed(const Duration(milliseconds: 860), () {
      if (!mounted) return;
      setState(() => _showPostEntryBurst = false);
    });
  }

  BoxDecoration _stepCardDecoration() {
    return BoxDecoration(
      gradient: const LinearGradient(
        colors: [Color(0xFFFFFFFF), Color(0xFFF7FBFD)],
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
      ),
      borderRadius: BorderRadius.circular(18.r),
      border: Border.all(color: AppColors.textDisabled.withValues(alpha: 0.3)),
      boxShadow: [
        BoxShadow(
          color: Colors.black.withValues(alpha: 0.045),
          blurRadius: 18,
          offset: const Offset(0, 8),
        ),
      ],
    );
  }

  void _toggleCareer(String career, bool isSelected) {
    setState(() {
      if (isSelected) {
        if (!_selectedCareers.contains(career)) {
          _selectedCareers.add(career);
        }
      } else {
        _selectedCareers.remove(career);
      }
    });
  }

  void _addRequirement() {
    final value = _requirementInputController.text.trim();
    if (value.isEmpty) return;
    if (!_keyRequirements.contains(value)) {
      setState(() {
        _keyRequirements.add(value);
        _expandedRequirementSections.clear();
        _clampRequirementsSectionPage();
      });
    }
    _requirementInputController.clear();
  }

  String _buildRequirementsAsText() {
    final normalized = _keyRequirements
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList();
    return normalized.join(', ');
  }

  List<String> get _visibleFacultyCareers {
    return _facultyCareers[_selectedFaculty] ?? const [];
  }

  void _applySuggestedTags(List<String> suggestedTags) {
    final normalizedTags = suggestedTags
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList();

    if (normalizedTags.isEmpty) {
      return;
    }

    setState(() {
      final merged = <String>{..._keyRequirements};
      for (final tag in normalizedTags) {
        merged.add(tag);
      }
      _keyRequirements
        ..clear()
        ..addAll(merged);
      _expandedRequirementSections.clear();
      _clampRequirementsSectionPage();
    });

    _requirementInputController.clear();
  }

  String _normalizeText(String value) {
    return value
        .toLowerCase()
        .replaceAll('á', 'a')
        .replaceAll('é', 'e')
        .replaceAll('í', 'i')
        .replaceAll('ó', 'o')
        .replaceAll('ú', 'u');
  }

  bool _containsAnyKeyword(String source, List<String> keywords) {
    for (final keyword in keywords) {
      if (source.contains(keyword)) {
        return true;
      }
    }
    return false;
  }

  String _resolveRequirementSection(String requirement) {
    final normalized = _normalizeText(requirement);

    const experienceKeywords = <String>[
      'experiencia',
      'ano',
      'anos',
      'year',
      'junior',
      'senior',
      'lider',
      'liderando',
      'pasantia',
      'practica',
    ];

    const stackKeywords = <String>[
      'flutter',
      'dart',
      'riverpod',
      'react',
      'react.js',
      'api',
      'rest',
      'git',
      'go router',
      'gorouter',
      'dio',
      'sql',
      'node',
      'javascript',
      'typescript',
      'java',
      'docker',
      'firebase',
      'aws',
      'azure',
      'apache',
    ];

    const softSkillsKeywords = <String>[
      'comunicacion',
      'trabajo en equipo',
      'proactividad',
      'adaptabilidad',
      'aprendizaje',
      'liderazgo',
      'resolucion',
      'organizacion',
      'creatividad',
      'colaboracion',
      'responsabilidad',
      'autonomia',
      'pensamiento critico',
    ];

    const languageAndOtherKeywords = <String>[
      'ingles',
      'english',
      'b1',
      'b2',
      'c1',
      'c2',
      'disponibilidad',
      'inmediata',
      'remoto',
      'hibrido',
      'presencial',
      'horario',
      'viajar',
    ];

    if (_containsAnyKeyword(normalized, experienceKeywords)) {
      return 'Experiencia';
    }
    if (_containsAnyKeyword(normalized, stackKeywords)) {
      return 'Stack tecnico';
    }
    if (_containsAnyKeyword(normalized, softSkillsKeywords)) {
      return 'Habilidades blandas';
    }
    if (_containsAnyKeyword(normalized, languageAndOtherKeywords)) {
      return 'Idioma u otros';
    }

    return 'Stack tecnico';
  }

  Map<String, List<String>> get _groupedRequirements {
    const sectionOrder = <String>[
      'Experiencia',
      'Stack tecnico',
      'Habilidades blandas',
      'Idioma u otros',
    ];

    final grouped = <String, List<String>>{
      for (final section in sectionOrder) section: <String>[],
    };

    for (final requirement in _keyRequirements) {
      final section = _resolveRequirementSection(requirement);
      grouped[section]!.add(requirement);
    }

    grouped.removeWhere((_, items) => items.isEmpty);
    return grouped;
  }

  static const _collapsedRequirementsLimit = 3;

  void _clampRequirementsSectionPage() {
    final sectionsCount = _groupedRequirements.length;

    if (sectionsCount == 0) {
      _currentRequirementsSectionPage = 0;
      return;
    }

    final maxIndex = sectionsCount - 1;
    if (_currentRequirementsSectionPage > maxIndex) {
      _currentRequirementsSectionPage = maxIndex;
      if (_requirementsSectionPageController.hasClients) {
        _requirementsSectionPageController.jumpToPage(maxIndex);
      }
    }
  }

  List<String> _visibleRequirementsForSection(
    String section,
    List<String> requirements,
  ) {
    final isExpanded = _expandedRequirementSections.contains(section);
    if (isExpanded || requirements.length <= _collapsedRequirementsLimit) {
      return requirements;
    }

    return requirements.take(_collapsedRequirementsLimit).toList();
  }

  int _hiddenRequirementsForSection(String section, List<String> requirements) {
    if (_expandedRequirementSections.contains(section)) {
      return 0;
    }

    final hidden = requirements.length - _collapsedRequirementsLimit;
    return hidden > 0 ? hidden : 0;
  }

  void _toggleRequirementSectionExpansion(String section) {
    setState(() {
      if (_expandedRequirementSections.contains(section)) {
        _expandedRequirementSections.remove(section);
      } else {
        _expandedRequirementSections.add(section);
      }
    });
  }

  int get _salaryMin => (_salaryValues.start / 100).round() * 100;
  int get _salaryMax => (_salaryValues.end / 100).round() * 100;

  String get _salaryRangeLabel => 'USD $_salaryMin - $_salaryMax';

  bool _validateCurrentStep() {
    if (_currentStep == 0) {
      if (_titleController.text.trim().isEmpty) {
        _showSnack('Escribe el titulo de la vacante.');
        return false;
      }
      if (_selectedSector == null || _selectedSector!.trim().isEmpty) {
        _showSnack('Selecciona un sector.');
        return false;
      }
      if (_selectedCareers.isEmpty) {
        _showSnack('Selecciona al menos una carrera objetivo.');
        return false;
      }
      return true;
    }

    if (_currentStep == 1) {
      if (_selectedModality != 'REMOTE' &&
          _locationController.text.trim().isEmpty) {
        _showSnack(
          'Escribe o selecciona la ubicacion de la vacante (obligatoria en modalidad presencial o hibrida).',
        );
        return false;
      }

      if (_editableCondition(_scheduleController.text).isEmpty) {
        _showSnack('Describe el horario y dedicacion estimada.');
        return false;
      }

      if (_editableCondition(_benefitsConditionsController.text).isEmpty) {
        _showSnack('Describe los beneficios, estipendio o condiciones.');
        return false;
      }

      if (_editableCondition(_contactDetailsController.text).isEmpty) {
        _showSnack('Indica los datos de contacto para dudas o seguimiento.');
        return false;
      }

      if (_offersSalary && _salaryMin > _salaryMax) {
        _showSnack('El rango salarial no es valido.');
        return false;
      }

      if (_applicationLimit < _slotsAvailable) {
        _showSnack('El limite de postulaciones debe cubrir todos los cupos.');
        return false;
      }

      return true;
    }

    if (_currentStep == 2) {
      if (_descriptionController.text.trim().length < 20) {
        _showSnack(
          'Escribe una descripcion mas detallada (minimo 20 caracteres).',
        );
        return false;
      }

      _addRequirement();
      if (_buildRequirementsAsText().isEmpty) {
        _showSnack('Agrega al menos un requisito clave.');
        return false;
      }

      return true;
    }

    return true;
  }

  void _onContinueStep() {
    if (!_validateCurrentStep()) {
      return;
    }

    if (_currentStep < _steps.length - 1) {
      setState(() => _currentStep += 1);
    }
  }

  void _onBackStep() {
    if (_currentStep > 0) {
      setState(() => _currentStep -= 1);
    }
  }

  Future<void> _onEnhanceDescriptionPressed() async {
    try {
      final enhancement = await ref
          .read(createVacancyProvider.notifier)
          .enhanceDescription(_descriptionController.text);

      if (!mounted) return;
      setState(() {
        _descriptionController.text = enhancement.enhancedDescription;
      });
      _applySuggestedTags(enhancement.suggestedTags);
    } catch (_) {
      // Error handled by provider listener.
    }
  }

  Future<void> _onExtractRequirementsPressed() async {
    try {
      final suggestedTags = await ref
          .read(createVacancyProvider.notifier)
          .extractRequirementsFromDescription(_descriptionController.text);

      if (!mounted) return;
      _applySuggestedTags(suggestedTags);
    } catch (_) {
      // Error handled by provider listener.
    }
  }

  Future<void> _onFormatDescriptionPressed() async {
    try {
      final formattedDescription = await ref
          .read(createVacancyProvider.notifier)
          .formatDescriptionPresentation(_descriptionController.text);

      if (!mounted) return;
      setState(() {
        _descriptionController.text = formattedDescription;
        _isPreviewExpanded = true;
      });
    } catch (_) {
      // Error handled by provider listener.
    }
  }

  Future<void> _onReviewQualityPressed() async {
    FocusScope.of(context).unfocus();
    _addRequirement();

    try {
      final review = await ref
          .read(createVacancyProvider.notifier)
          .reviewVacancyQuality(_buildDraftPayloadForApi());

      if (!mounted) return;
      await _showQualityReviewSheet(review);
    } catch (_) {
      // Error handled by provider listener.
    }
  }

  Future<void> _showQualityReviewSheet(
    VacancyQualityReviewResult review,
  ) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) {
        return Container(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.of(sheetContext).size.height * 0.82,
          ),
          padding: EdgeInsets.fromLTRB(
            20.w,
            14.h,
            20.w,
            MediaQuery.of(sheetContext).padding.bottom + 20.h,
          ),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24.r)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40.w,
                  height: 4.h,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(2.r),
                  ),
                ),
              ),
              SizedBox(height: 16.h),
              Row(
                children: [
                  Container(
                    padding: EdgeInsets.all(8.r),
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                    child: Icon(
                      Icons.fact_check_rounded,
                      color: AppColors.primary,
                      size: 20.sp,
                    ),
                  ),
                  SizedBox(width: 10.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Revision de Calidad del Anuncio',
                          style: AppTextStyles.poppins(
                            size: 15.sp,
                            weight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        Text(
                          'Deteccion de contradicciones y omisiones (RN-15)',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 9.w,
                      vertical: 4.h,
                    ),
                    decoration: BoxDecoration(
                      color: review.hasIssues
                          ? AppColors.warningSoft
                          : AppColors.successSoft,
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                    child: Text(
                      review.hasIssues ? 'Con observaciones' : 'Completo',
                      style: AppTextStyles.poppins(
                        size: 10.5.sp,
                        weight: FontWeight.w700,
                        color: review.hasIssues
                            ? AppColors.warning
                            : AppColors.success,
                      ),
                    ),
                  ),
                ],
              ),
              SizedBox(height: 14.h),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (review.summary.isNotEmpty) ...[
                        Container(
                          width: double.infinity,
                          padding: EdgeInsets.all(12.r),
                          decoration: BoxDecoration(
                            color: AppColors.background,
                            borderRadius: BorderRadius.circular(12.r),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Text(
                            review.summary,
                            style: AppTextStyles.poppins(
                              size: 12.sp,
                              color: AppColors.textPrimary,
                              height: 1.45,
                            ),
                          ),
                        ),
                        SizedBox(height: 14.h),
                      ],
                      if (review.contradictions.isNotEmpty ||
                          review.findings.isNotEmpty) ...[
                        Text(
                          'CONTRADICCIONES Y HALLAZGOS DETECTADOS',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            weight: FontWeight.w700,
                            color: AppColors.error,
                          ),
                        ),
                        SizedBox(height: 8.h),
                        ...review.findings.map(
                          (item) => Container(
                            width: double.infinity,
                            margin: EdgeInsets.only(bottom: 8.h),
                            padding: EdgeInsets.all(12.r),
                            decoration: BoxDecoration(
                              color: AppColors.error.withValues(alpha: 0.08),
                              borderRadius: BorderRadius.circular(12.r),
                              border: Border.all(
                                color: AppColors.error.withValues(alpha: 0.25),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (item.field.isNotEmpty)
                                  Text(
                                    item.field,
                                    style: AppTextStyles.poppins(
                                      size: 11.sp,
                                      weight: FontWeight.w700,
                                      color: AppColors.error,
                                    ),
                                  ),
                                Text(
                                  item.message,
                                  style: AppTextStyles.poppins(
                                    size: 12.sp,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        ...review.contradictions.map(
                          (contradiction) => Container(
                            width: double.infinity,
                            margin: EdgeInsets.only(bottom: 8.h),
                            padding: EdgeInsets.all(12.r),
                            decoration: BoxDecoration(
                              color: AppColors.error.withValues(alpha: 0.08),
                              borderRadius: BorderRadius.circular(12.r),
                              border: Border.all(
                                color: AppColors.error.withValues(alpha: 0.25),
                              ),
                            ),
                            child: Text(
                              contradiction,
                              style: AppTextStyles.poppins(
                                size: 12.sp,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ),
                        SizedBox(height: 10.h),
                      ],
                      if (review.missingFields.isNotEmpty) ...[
                        Text(
                          'CAMPOS O DATOS FALTANTES',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            weight: FontWeight.w700,
                            color: AppColors.warning,
                          ),
                        ),
                        SizedBox(height: 8.h),
                        ...review.missingFields.map(
                          (field) => Padding(
                            padding: EdgeInsets.only(bottom: 6.h),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  Icons.warning_amber_rounded,
                                  size: 15.sp,
                                  color: AppColors.warning,
                                ),
                                SizedBox(width: 8.w),
                                Expanded(
                                  child: Text(
                                    field,
                                    style: AppTextStyles.poppins(
                                      size: 12.sp,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        SizedBox(height: 10.h),
                      ],
                      if (review.observations.isNotEmpty) ...[
                        Text(
                          'OBSERVACIONES Y RECOMENDACIONES',
                          style: AppTextStyles.poppins(
                            size: 11.sp,
                            weight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                        SizedBox(height: 8.h),
                        ...review.observations.map(
                          (obs) => Padding(
                            padding: EdgeInsets.only(bottom: 6.h),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  Icons.check_circle_outline_rounded,
                                  size: 15.sp,
                                  color: AppColors.primary,
                                ),
                                SizedBox(width: 8.w),
                                Expanded(
                                  child: Text(
                                    obs,
                                    style: AppTextStyles.poppins(
                                      size: 12.sp,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        SizedBox(height: 10.h),
                      ],
                      if (review.disclaimer.isNotEmpty)
                        Container(
                          width: double.infinity,
                          padding: EdgeInsets.all(10.r),
                          decoration: BoxDecoration(
                            color: AppColors.primarySurface.withValues(
                              alpha: 0.6,
                            ),
                            borderRadius: BorderRadius.circular(10.r),
                          ),
                          child: Text(
                            review.disclaimer,
                            style: AppTextStyles.poppins(
                              size: 10.5.sp,
                              color: AppColors.textSecondary,
                              height: 1.35,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              SizedBox(height: 12.h),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => Navigator.of(sheetContext).pop(),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    padding: EdgeInsets.symmetric(vertical: 12.h),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                  ),
                  child: Text(
                    'Entendido',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _onPreviewVacancyPressed() async {
    FocusScope.of(context).unfocus();

    // La edición recuperada puede abrir en el último paso con datos legacy.
    // Validar todo antes de construir un payload con campos no nulos.
    for (var step = 0; step < _steps.length; step++) {
      _currentStep = step;
      if (!_validateCurrentStep()) {
        setState(() {});
        return;
      }
    }
    setState(() {});

    final payload = CreateVacancyPayload(
      title: _titleController.text.trim(),
      description: _descriptionController.text.trim(),
      requirements: _buildRequirementsAsText(),
      opportunityType: _selectedOpportunity.trim(),
      targetCareers: _selectedCareers,
      sector: _selectedSector!.trim(),
      location: _locationController.text.trim(),
      modality: _selectedModality,
      schedule: _scheduleController.text.trim(),
      contactDetails: _contactDetailsController.text.trim(),
      benefitsConditions: _benefitsConditionsController.text.trim(),
      applicationDeadline: _applicationDeadline?.toIso8601String(),
      offersSalary: _offersSalary,
      salaryMin: _offersSalary ? _salaryMin : null,
      salaryMax: _offersSalary ? _salaryMax : null,
      salaryRange: _offersSalary ? _salaryRangeLabel : null,
      slotsAvailable: _slotsAvailable,
      applicationLimit: _applicationLimit,
    );

    // Save current draft state before leaving
    final saved = await _saveDraftSilently(
      reason: 'preview',
      notifyOnSuccess: false,
    );
    if (!mounted || !_ownsPage) return;
    if (kIsWeb) {
      final id = _activeDraftJobId;
      if (!saved || id == null || id.isEmpty) {
        _showSnack(
          'No se pudo sincronizar la vista previa. Espera y vuelve a intentarlo.',
        );
        return;
      }
      // Cambiar de ruta antes de invalidar: el recurso padre reconstruye el editor.
      context.push('/company-vacancies/$id/preview');
      ref.invalidate(companyJobsProvider);
      return;
    }
    context.push(
      '/company-vacancy-preview',
      extra: {'payload': payload.toJson(), 'jobId': _activeDraftJobId},
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(createVacancyProvider);
    final draftCount = ref.watch(draftJobsCountProvider);
    final profileAsync = ref.watch(companyProfileProvider);

    ref.listen<CreateVacancyState>(createVacancyProvider, (previous, next) {
      if (next.errorMessage != null &&
          next.errorMessage != previous?.errorMessage) {
        _showSnack(next.errorMessage!);
      }
      if (next.successMessage != null &&
          next.successMessage != previous?.successMessage) {
        _showSnack(next.successMessage!, isError: false);
      }
    });

    return NativePageScale(
      builder: (context, child) {
        return Scaffold(
          backgroundColor: AppColors.background,
          appBar: AppBar(
            automaticallyImplyLeading: false,
            backgroundColor: AppColors.background,
            elevation: 0,
            scrolledUnderElevation: 0,
            titleSpacing: 16.w,
            title: Row(
              children: [
                GestureDetector(
                  onTap: () => context.go('/company-profile'),
                  child: CircleAvatar(
                    radius: 17.r,
                    backgroundColor: AppColors.primary.withValues(alpha: 0.1),
                    backgroundImage:
                        (profileAsync.value?.profilePictureUrl != null &&
                            profileAsync.value!.profilePictureUrl!.isNotEmpty)
                        ? NetworkImage(profileAsync.value!.profilePictureUrl!)
                        : null,
                    child:
                        (profileAsync.value?.profilePictureUrl == null ||
                            profileAsync.value!.profilePictureUrl!.isEmpty)
                        ? Icon(
                            Icons.business_rounded,
                            color: AppColors.primary,
                            size: 20.sp,
                          )
                        : null,
                  ),
                ),
                SizedBox(width: 8.w),
                Text(
                  'UAM Connect',
                  style: AppTextStyles.poppins(
                    size: 16.sp,
                    weight: FontWeight.w600,
                    color: AppColors.primary,
                  ),
                ),
              ],
            ),
          ),
          bottomNavigationBar: AnimatedBottomNavBar(
            currentIndex: _navIndex,
            onTap: _onNavTap,
            badgeCount: draftCount,
            vacanciesIconKey: _vacanciesNavIconKey,
          ),
          body: CompanyWorkspaceContent(
            maxWidth: 1200,
            summary: Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Resumen de la vacante', style: AppTextStyles.title),
                    const SizedBox(height: 16),
                    Text('Paso ${_currentStep + 1} de ${_steps.length}'),
                    const SizedBox(height: 12),
                    ValueListenableBuilder(
                      valueListenable: _titleController,
                      builder: (context, value, _) => Text(
                        value.text.trim().isEmpty
                            ? 'Título pendiente'
                            : value.text,
                        style: AppTextStyles.body,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      state.isSavingDraft
                          ? 'Guardando borrador...'
                          : 'Revisa los datos antes de enviarlos a moderación.',
                    ),
                  ],
                ),
              ),
            ),
            child: Stack(
              children: [
                if (_showPostEntryBurst)
                  Positioned.fill(
                    child: IgnorePointer(
                      child: TweenAnimationBuilder<double>(
                        tween: Tween<double>(begin: 0, end: 1),
                        duration: const Duration(milliseconds: 820),
                        curve: Curves.easeOutExpo,
                        builder: (context, value, child) {
                          final opacity = (1 - value).clamp(0.0, 1.0) * 0.38;
                          return Transform.scale(
                            scale: 0.65 + (value * 1.9),
                            child: Opacity(opacity: opacity, child: child),
                          );
                        },
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: RadialGradient(
                              center: const Alignment(0, 1.04),
                              radius: 0.85,
                              colors: [
                                AppColors.primary.withValues(alpha: 0.9),
                                AppColors.primary.withValues(alpha: 0.5),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(16.w, 10.h, 16.w, 28.h),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                              'Publicar Nueva Vacante',
                              style: AppTextStyles.poppins(
                                size: 34.sp,
                                weight: FontWeight.w700,
                              ),
                            )
                            .animate()
                            .moveY(
                              begin: 32,
                              end: 0,
                              duration: 520.ms,
                              curve: Curves.easeOutCubic,
                            )
                            .scale(
                              begin: const Offset(0.96, 0.96),
                              end: const Offset(1, 1),
                              duration: 520.ms,
                              curve: Curves.easeOutBack,
                            ),
                        SizedBox(height: 6.h),
                        Text(
                          'Completa el formulario por pasos para mantener claridad.',
                          style: AppTextStyles.poppins(
                            size: 15.sp,
                            color: AppColors.textSecondary,
                          ),
                        ).animate().moveY(
                          begin: 18,
                          end: 0,
                          delay: 80.ms,
                          duration: 420.ms,
                          curve: Curves.easeOutCubic,
                        ),
                        SizedBox(height: 16.h),

                        _buildStepProgress().animate().moveY(
                          begin: 14,
                          end: 0,
                          delay: 120.ms,
                          duration: 380.ms,
                          curve: Curves.easeOutCubic,
                        ),
                        SizedBox(height: 8.h),
                        Container(
                          width: double.infinity,
                          padding: EdgeInsets.symmetric(
                            horizontal: 12.w,
                            vertical: 8.h,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(10.r),
                            border: Border.all(
                              color: AppColors.textDisabled.withValues(
                                alpha: 0.3,
                              ),
                            ),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                _isSilentDraftSaving
                                    ? Icons.sync_rounded
                                    : Icons.check_circle_outline_rounded,
                                size: 15.sp,
                                color: _isSilentDraftSaving
                                    ? AppColors.primary
                                    : AppColors.textSecondary,
                              ),
                              SizedBox(width: 6.w),
                              Expanded(
                                child: Text(
                                  _isSilentDraftSaving
                                      ? 'Guardando borrador...'
                                      : 'Ultimo guardado: ${_lastSavedLabel()}',
                                  style: AppTextStyles.poppins(
                                    size: 11.sp,
                                    weight: FontWeight.w600,
                                    color: AppColors.textSecondary,
                                    height: 1.15,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        SizedBox(height: 14.h),

                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 520),
                          switchInCurve: Curves.easeOutCubic,
                          switchOutCurve: Curves.easeInCubic,
                          transitionBuilder: (child, animation) {
                            final slide = Tween<Offset>(
                              begin: const Offset(0.08, 0),
                              end: Offset.zero,
                            ).animate(animation);
                            final scale = Tween<double>(
                              begin: 0.98,
                              end: 1,
                            ).animate(animation);

                            return SlideTransition(
                              position: slide,
                              child: ScaleTransition(
                                scale: scale,
                                child: child,
                              ),
                            );
                          },
                          child: KeyedSubtree(
                            key: ValueKey('step-body-$_currentStep'),
                            child: _buildStepBody(state),
                          ),
                        ),

                        SizedBox(height: 16.h),
                        _buildStepActions(state),
                      ],
                    ),
                  ),
                ),
                if (_currentStep == 2 && _showInsightReminder)
                  Positioned(
                    left: 14.w,
                    right: 14.w,
                    bottom: 12.h,
                    child: _buildJaguarInsightCard().animate().moveY(
                      begin: 20,
                      end: 0,
                      delay: 120.ms,
                      duration: 320.ms,
                      curve: Curves.easeOutCubic,
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildStepProgress() {
    return Container(
      padding: EdgeInsets.all(14.r),
      decoration: _stepCardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Paso ${_currentStep + 1} de ${_steps.length}',
            style: AppTextStyles.poppins(
              size: 13.sp,
              weight: FontWeight.w700,
              color: AppColors.primary,
            ),
          ),
          SizedBox(height: 6.h),
          Text(
            _steps[_currentStep],
            style: AppTextStyles.poppins(size: 14.sp, weight: FontWeight.w600),
          ),
          SizedBox(height: 10.h),
          ClipRRect(
            borderRadius: BorderRadius.circular(999.r),
            child: LinearProgressIndicator(
              minHeight: 8.h,
              value: (_currentStep + 1) / _steps.length,
              backgroundColor: const Color(0xFFDCE5EA),
              valueColor: const AlwaysStoppedAnimation<Color>(
                AppColors.primary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStepBody(CreateVacancyState state) {
    if (_currentStep == 0) {
      return _buildStepOneInfo();
    }
    if (_currentStep == 1) {
      return _buildStepTwoModalityAndSalary();
    }
    return _buildStepThreeDescription(state);
  }

  Widget _buildStepOneInfo() {
    final sectorCatalog = ref.watch(companySectorsProvider);
    return Container(
      key: const ValueKey('step-1'),
      padding: EdgeInsets.all(14.r),
      decoration: _stepCardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _label('TITULO DE LA VACANTE'),
          SizedBox(height: 8.h),
          TextFormField(
            controller: _titleController,
            maxLength: _titleMaxLength,
            decoration: _inputDecoration('Ej. Especialista en Arquitectura'),
          ),
          SizedBox(height: 14.h),

          _label('TIPO DE OPORTUNIDAD'),
          SizedBox(height: 8.h),
          Row(
            children: [
              Expanded(
                child: ChoiceChip(
                  label: SizedBox(
                    width: double.infinity,
                    child: Text(
                      'Vacante laboral',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.poppins(
                        size: 12.sp,
                        weight: FontWeight.w700,
                        color: _selectedOpportunity == 'VACANCY'
                            ? AppColors.primary
                            : AppColors.textPrimary,
                      ),
                    ),
                  ),
                  selected: _selectedOpportunity == 'VACANCY',
                  showCheckmark: false,
                  selectedColor: const Color(0xFFBEE8EE),
                  backgroundColor: Colors.white,
                  side: BorderSide(
                    color: _selectedOpportunity == 'VACANCY'
                        ? AppColors.primary
                        : AppColors.textDisabled.withValues(alpha: 0.3),
                  ),
                  onSelected: (_) {
                    setState(() => _selectedOpportunity = 'VACANCY');
                  },
                ),
              ),
              SizedBox(width: 8.w),
              Expanded(
                child: ChoiceChip(
                  label: SizedBox(
                    width: double.infinity,
                    child: Text(
                      'Pasantia',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.poppins(
                        size: 12.sp,
                        weight: FontWeight.w700,
                        color: _selectedOpportunity == 'INTERNSHIP'
                            ? AppColors.primary
                            : AppColors.textPrimary,
                      ),
                    ),
                  ),
                  selected: _selectedOpportunity == 'INTERNSHIP',
                  showCheckmark: false,
                  selectedColor: const Color(0xFFBEE8EE),
                  backgroundColor: Colors.white,
                  side: BorderSide(
                    color: _selectedOpportunity == 'INTERNSHIP'
                        ? AppColors.primary
                        : AppColors.textDisabled.withValues(alpha: 0.3),
                  ),
                  onSelected: (_) {
                    setState(() => _selectedOpportunity = 'INTERNSHIP');
                  },
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),

          _label('SECTOR'),
          SizedBox(height: 8.h),
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: _selectedSector,
            decoration: _inputDecoration('Selecciona un sector'),
            items:
                companySectorOptions(
                      sectorCatalog,
                      current: _selectedSector,
                      includeVacancy: true,
                    )
                    .map(
                      (sector) => DropdownMenuItem<String>(
                        value: sector,
                        child: Text(
                          sector,
                          style: AppTextStyles.poppins(size: 14.sp),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
            onChanged: sectorCatalog.hasValue
                ? (value) => setState(() => _selectedSector = value)
                : null,
          ),
          CompanySectorCatalogFeedback(
            catalog: sectorCatalog,
            onRetry: () => ref.invalidate(companySectorsProvider),
          ),
          SizedBox(height: 14.h),

          _label('CARRERAS OBJETIVO'),
          SizedBox(height: 8.h),
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(10.r),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12.r),
              border: Border.all(
                color: AppColors.textDisabled.withValues(alpha: 0.3),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.account_balance_rounded,
                      size: 15.sp,
                      color: AppColors.primary,
                    ),
                    SizedBox(width: 6.w),
                    Text(
                      'FACULTADES',
                      style: AppTextStyles.poppins(
                        size: 11.sp,
                        weight: FontWeight.w700,
                        color: AppColors.primary,
                        height: 1,
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 8.h),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: _facultyCareers.keys.map((faculty) {
                      final selected = _selectedFaculty == faculty;
                      return Padding(
                        padding: EdgeInsets.only(right: 8.w),
                        child: ChoiceChip(
                          label: Text(
                            _facultyShortNames[faculty] ?? faculty,
                            style: AppTextStyles.poppins(
                              size: 11.sp,
                              weight: FontWeight.w600,
                              color: selected
                                  ? AppColors.primary
                                  : AppColors.textPrimary,
                            ),
                          ),
                          selected: selected,
                          showCheckmark: false,
                          selectedColor: const Color(0xFFBEE8EE),
                          backgroundColor: Colors.white,
                          side: BorderSide(
                            color: selected
                                ? AppColors.primary
                                : AppColors.textDisabled.withValues(alpha: 0.3),
                          ),
                          onSelected: (_) {
                            setState(() => _selectedFaculty = faculty);
                          },
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ),
          ),
          SizedBox(height: 10.h),
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(10.r),
            decoration: BoxDecoration(
              color: const Color(0xFFF7FAFC),
              borderRadius: BorderRadius.circular(12.r),
              border: Border.all(
                color: AppColors.textDisabled.withValues(alpha: 0.3),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.school_rounded,
                      size: 15.sp,
                      color: AppColors.textPrimary,
                    ),
                    SizedBox(width: 6.w),
                    Expanded(
                      child: Text(
                        'CARRERAS DE LA FACULTAD',
                        style: AppTextStyles.poppins(
                          size: 11.sp,
                          weight: FontWeight.w700,
                          color: AppColors.textPrimary,
                          height: 1,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 8.w,
                        vertical: 4.h,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(999.r),
                      ),
                      child: Text(
                        '${_visibleFacultyCareers.length} carreras',
                        style: AppTextStyles.poppins(
                          size: 10.sp,
                          weight: FontWeight.w600,
                          color: AppColors.primary,
                          height: 1,
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 8.h),
                Divider(
                  color: AppColors.textDisabled.withValues(alpha: 0.3),
                  height: 1,
                ),
                SizedBox(height: 10.h),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 280),
                  transitionBuilder: (child, animation) {
                    final slide = Tween<Offset>(
                      begin: const Offset(0, 0.08),
                      end: Offset.zero,
                    ).animate(animation);

                    return FadeTransition(
                      opacity: animation,
                      child: SlideTransition(position: slide, child: child),
                    );
                  },
                  child: Wrap(
                    key: ValueKey(_selectedFaculty),
                    spacing: 8.w,
                    runSpacing: 8.h,
                    children: _visibleFacultyCareers
                        .map(
                          (career) => FilterChip(
                            selected: _selectedCareers.contains(career),
                            onSelected: (selected) =>
                                _toggleCareer(career, selected),
                            selectedColor: const Color(0xFFBEE8EE),
                            backgroundColor: Colors.white,
                            label: Text(
                              career,
                              style: AppTextStyles.poppins(size: 12.sp),
                            ),
                            showCheckmark: false,
                            side: BorderSide(
                              color: _selectedCareers.contains(career)
                                  ? Colors.transparent
                                  : AppColors.textDisabled.withValues(
                                      alpha: 0.3,
                                    ),
                            ),
                          ),
                        )
                        .toList(),
                  ),
                ),
              ],
            ),
          ),

          if (_selectedCareers.isNotEmpty) ...[
            SizedBox(height: 10.h),
            Divider(
              color: AppColors.textDisabled.withValues(alpha: 0.3),
              height: 1,
            ),
            SizedBox(height: 10.h),
            Text(
              'CARRERAS SELECCIONADAS',
              style: AppTextStyles.poppins(
                size: 11.sp,
                weight: FontWeight.w700,
                color: AppColors.primary,
              ),
            ),
            SizedBox(height: 8.h),
            Wrap(
              spacing: 8.w,
              runSpacing: 8.h,
              children: _selectedCareers
                  .map(
                    (career) => Chip(
                      label: Text(
                        career,
                        style: AppTextStyles.poppins(size: 12.sp),
                      ),
                      backgroundColor: const Color(0xFFE6F3F7),
                      deleteIcon: Icon(Icons.close, size: 16.sp),
                      onDeleted: () =>
                          setState(() => _selectedCareers.remove(career)),
                    ),
                  )
                  .toList(),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildStepTwoModalityAndSalary() {
    final isRemote = _selectedModality == 'REMOTE';
    return Container(
      key: const ValueKey('step-2'),
      padding: EdgeInsets.all(14.r),
      decoration: _stepCardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _label(isRemote ? 'UBICACION (OPCIONAL EN REMOTO)' : 'UBICACION'),
          SizedBox(height: 8.h),
          DepartmentLocationField(
            controller: _locationController,
            builder: (context, controller, focusNode) {
              return TextFormField(
                controller: controller,
                focusNode: focusNode,
                decoration: _inputDecoration(
                  isRemote
                      ? 'Ej. Remoto (Opcional indicar sede)'
                      : 'Ej. Managua, Nicaragua',
                  prefixIcon: Icon(
                    Icons.location_on_outlined,
                    color: AppColors.textSecondary,
                    size: 18.sp,
                  ),
                ),
              );
            },
            itemBuilder: (context, suggestion) {
              return ListTile(
                dense: true,
                leading: Icon(
                  Icons.location_on,
                  color: AppColors.primary,
                  size: 16.sp,
                ),
                title: Text(
                  suggestion,
                  style: AppTextStyles.poppins(size: 12.sp),
                ),
              );
            },
            onSelected: (suggestion) {
              _locationController.text = suggestion;
              FocusScope.of(context).unfocus();
            },
            hideOnEmpty: true,
          ),
          SizedBox(height: 14.h),

          _label('MODALIDAD DEL PUESTO'),
          SizedBox(height: 8.h),
          Row(
            children: [
              Expanded(
                child: _buildModalityToggle(
                  value: 'ON_SITE',
                  label: 'Presencial',
                  icon: Icons.apartment_rounded,
                  expanded: true,
                ),
              ),
              SizedBox(width: 8.w),
              Expanded(
                child: _buildModalityToggle(
                  value: 'HYBRID',
                  label: 'Hibrido',
                  icon: Icons.sync_alt_rounded,
                  expanded: true,
                ),
              ),
              SizedBox(width: 8.w),
              Expanded(
                child: _buildModalityToggle(
                  value: 'REMOTE',
                  label: 'Remoto',
                  icon: Icons.wifi_tethering_rounded,
                  expanded: true,
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),

          _label('HORARIO Y DEDICACION ESTIMADA'),
          SizedBox(height: 8.h),
          TextFormField(
            controller: _scheduleController,
            decoration: _inputDecoration(
              'Ej. Lunes a viernes, 8:00 a.m. - 5:00 p.m. (40 h/sem)',
              prefixIcon: Icon(
                Icons.schedule_rounded,
                color: AppColors.textSecondary,
                size: 18.sp,
              ),
            ),
          ),
          SizedBox(height: 14.h),

          _label('BENEFICIOS, ESTIPENDIO Y CONDICIONES'),
          SizedBox(height: 8.h),
          TextFormField(
            controller: _benefitsConditionsController,
            minLines: 2,
            maxLines: 4,
            decoration: _inputDecoration(
              'Ej. Estipendio mensual, transporte, certificacion, seguro...',
            ),
          ),
          SizedBox(height: 14.h),

          _label('DATOS DE CONTACTO'),
          SizedBox(height: 8.h),
          TextFormField(
            controller: _contactDetailsController,
            decoration: _inputDecoration(
              'Ej. talento@empresa.com / +505 8888-8888 (RRHH)',
              prefixIcon: Icon(
                Icons.contact_mail_outlined,
                color: AppColors.textSecondary,
                size: 18.sp,
              ),
            ),
          ),
          SizedBox(height: 14.h),

          _label('FECHA LIMITE DE POSTULACION (OPCIONAL)'),
          SizedBox(height: 8.h),
          InkWell(
            borderRadius: BorderRadius.circular(12.r),
            onTap: () async {
              final now = DateTime.now();
              final picked = await showDatePicker(
                context: context,
                initialDate:
                    _applicationDeadline ?? now.add(const Duration(days: 14)),
                firstDate: now,
                lastDate: now.add(const Duration(days: 365)),
              );
              if (picked != null && mounted) {
                setState(() => _applicationDeadline = picked);
              }
            },
            child: Container(
              padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12.r),
                border: Border.all(
                  color: AppColors.textDisabled.withValues(alpha: 0.35),
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.event_available_rounded,
                    color: AppColors.primary,
                    size: 18.sp,
                  ),
                  SizedBox(width: 10.w),
                  Expanded(
                    child: Text(
                      _applicationDeadline == null
                          ? 'Sin fecha limite definida (Toca para elegir)'
                          : '${_applicationDeadline!.day.toString().padLeft(2, '0')}/${_applicationDeadline!.month.toString().padLeft(2, '0')}/${_applicationDeadline!.year}',
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        color: _applicationDeadline == null
                            ? AppColors.textSecondary
                            : AppColors.textPrimary,
                      ),
                    ),
                  ),
                  if (_applicationDeadline != null)
                    IconButton(
                      onPressed: () =>
                          setState(() => _applicationDeadline = null),
                      icon: Icon(
                        Icons.clear_rounded,
                        size: 18.sp,
                        color: AppColors.textSecondary,
                      ),
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(),
                    ),
                ],
              ),
            ),
          ),
          SizedBox(height: 14.h),

          _buildCapacityPlanner(),
          SizedBox(height: 14.h),

          Container(
            padding: EdgeInsets.all(12.r),
            decoration: BoxDecoration(
              color: const Color(0xFFEAF3F5),
              borderRadius: BorderRadius.circular(12.r),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Ofrece salario',
                            style: AppTextStyles.poppins(
                              size: 15.sp,
                              weight: FontWeight.w600,
                            ),
                          ),
                          SizedBox(height: 4.h),
                          Text(
                            'Activa esta opcion si la vacante incluye pago.',
                            style: AppTextStyles.poppins(
                              size: 12.sp,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Switch.adaptive(
                      value: _offersSalary,
                      activeThumbColor: AppColors.primary,
                      activeTrackColor: AppColors.primary.withValues(
                        alpha: 0.35,
                      ),
                      onChanged: (value) {
                        setState(() => _offersSalary = value);
                      },
                    ),
                  ],
                ),
                if (_offersSalary) ...[
                  SizedBox(height: 8.h),
                  Container(
                    width: double.infinity,
                    padding: EdgeInsets.symmetric(
                      horizontal: 10.w,
                      vertical: 8.h,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10.r),
                    ),
                    child: Text(
                      'Rango salarial (USD): $_salaryRangeLabel',
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        weight: FontWeight.w600,
                      ),
                    ),
                  ),
                  SizedBox(height: 8.h),
                  RangeSlider(
                    values: _salaryValues,
                    min: 0,
                    max: 3000,
                    divisions: 30,
                    labels: RangeLabels('USD $_salaryMin', 'USD $_salaryMax'),
                    activeColor: AppColors.primary,
                    inactiveColor: const Color(0xFFC9D7DF),
                    onChanged: (values) {
                      setState(() {
                        _salaryValues = RangeValues(
                          (values.start / 100).round() * 100,
                          (values.end / 100).round() * 100,
                        );
                      });
                    },
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCapacityPlanner() {
    return Container(
      padding: EdgeInsets.all(13.r),
      decoration: BoxDecoration(
        color: const Color(0xFFF7FBFC),
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(color: AppColors.primary.withValues(alpha: 0.14)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34.w,
                height: 34.w,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Icon(
                  Icons.groups_2_rounded,
                  color: AppColors.primary,
                  size: 18.sp,
                ),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Capacidad de revision',
                      style: AppTextStyles.poppins(
                        size: 14.sp,
                        weight: FontWeight.w700,
                      ),
                    ),
                    SizedBox(height: 2.h),
                    Text(
                      'Define cuantos pasantes necesitas y cuanto volumen quieres revisar.',
                      style: AppTextStyles.poppins(
                        size: 11.sp,
                        color: AppColors.textSecondary,
                        height: 1.3,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          SizedBox(height: 12.h),
          Row(
            children: [
              Expanded(
                child: _CapacityStepper(
                  label: 'Cupos',
                  value: _slotsAvailable,
                  helper: 'Aceptados max.',
                  color: AppColors.primary,
                  onMinus: _slotsAvailable <= 1
                      ? null
                      : () {
                          setState(() {
                            _slotsAvailable -= 1;
                            if (_applicationLimit < _slotsAvailable) {
                              _applicationLimit = _slotsAvailable;
                            }
                          });
                        },
                  onPlus: _slotsAvailable >= 100
                      ? null
                      : () {
                          setState(() {
                            _slotsAvailable += 1;
                            if (_applicationLimit < _slotsAvailable) {
                              _applicationLimit = _slotsAvailable;
                            }
                          });
                        },
                ),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: _CapacityStepper(
                  label: 'Postulaciones',
                  value: _applicationLimit,
                  helper: 'Limite de bandeja',
                  color: AppColors.warning,
                  onMinus: _applicationLimit <= _slotsAvailable
                      ? null
                      : () => setState(() => _applicationLimit -= 1),
                  onPlus: _applicationLimit >= 500
                      ? null
                      : () => setState(() => _applicationLimit += 1),
                ),
              ),
            ],
          ),
          SizedBox(height: 10.h),
          Container(
            width: double.infinity,
            padding: EdgeInsets.symmetric(horizontal: 11.w, vertical: 9.h),
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.07),
              borderRadius: BorderRadius.circular(12.r),
            ),
            child: Text(
              'La vacante se cerrara al aceptar $_slotsAvailable candidato${_slotsAvailable == 1 ? '' : 's'} y pausara nuevas postulaciones al llegar a $_applicationLimit.',
              style: AppTextStyles.poppins(
                size: 11.sp,
                color: AppColors.primaryDark,
                height: 1.35,
                weight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStepThreeDescription(CreateVacancyState state) {
    final isAiBusy =
        state.isEnhancing ||
        state.isFormattingDescription ||
        state.isExtractingRequirements ||
        state.isReviewingQuality ||
        state.isSubmitting;

    return Container(
      key: const ValueKey('step-3'),
      padding: EdgeInsets.all(14.r),
      decoration: _stepCardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _label('DESCRIPCION DEL PUESTO'),
          SizedBox(height: 8.h),
          TextFormField(
            controller: _descriptionController,
            minLines: 6,
            maxLines: 8,
            decoration: _inputDecoration(
              'Describe responsabilidades, impacto y habilidades esperadas...',
            ),
            onChanged: (value) {
              setState(() {
                if (value.trim().isEmpty) {
                  _isPreviewExpanded = false;
                }
              });
            },
          ),
          SizedBox(height: 10.h),

          SizedBox(
            height: 60.h,
            child: PageView(
              controller: _aiActionPageController,
              padEnds: false,
              physics: const BouncingScrollPhysics(),
              onPageChanged: (index) {
                setState(() => _currentAiActionPage = index);
              },
              children: [
                Padding(
                  padding: EdgeInsets.only(right: 8.w),
                  child: _buildAiActionButton(
                    label: state.isEnhancing
                        ? 'Mejorando descripcion...'
                        : 'Mejorar descripcion con IA',
                    icon: Icons.auto_awesome_rounded,
                    isLoading: state.isEnhancing,
                    isDisabled: isAiBusy,
                    onTap: _onEnhanceDescriptionPressed,
                  ),
                ),
                Padding(
                  padding: EdgeInsets.only(right: 8.w),
                  child: _buildAiActionButton(
                    label: state.isFormattingDescription
                        ? 'Mejorando formato...'
                        : 'Mejorar esteticamente',
                    icon: Icons.format_shapes_rounded,
                    isLoading: state.isFormattingDescription,
                    isDisabled: isAiBusy,
                    onTap: _onFormatDescriptionPressed,
                  ),
                ),
              ],
            ),
          ),
          SizedBox(height: 6.h),
          Row(
            children: [
              ...List.generate(2, (index) {
                final isActive = _currentAiActionPage == index;
                return AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  margin: EdgeInsets.only(right: 6.w),
                  width: isActive ? 14.w : 6.w,
                  height: 6.h,
                  decoration: BoxDecoration(
                    color: isActive
                        ? AppColors.primary.withValues(alpha: 0.95)
                        : AppColors.primary.withValues(alpha: 0.24),
                    borderRadius: BorderRadius.circular(999.r),
                  ),
                );
              }),
              SizedBox(width: 4.w),
              Expanded(
                child: Text(
                  'Desliza para cambiar de opcion IA.',
                  style: AppTextStyles.poppins(
                    size: 11.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ),
            ],
          ),

          if (_descriptionController.text.trim().isNotEmpty) ...[
            SizedBox(height: 12.h),
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(10.r),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(10.r),
                border: Border.all(
                  color: AppColors.textDisabled.withValues(alpha: 0.3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  InkWell(
                    onTap: () {
                      setState(() {
                        _isPreviewExpanded = !_isPreviewExpanded;
                      });
                    },
                    borderRadius: BorderRadius.circular(8.r),
                    child: Padding(
                      padding: EdgeInsets.symmetric(vertical: 2.h),
                      child: Row(
                        children: [
                          Icon(
                            Icons.visibility_rounded,
                            size: 14.sp,
                            color: AppColors.primary,
                          ),
                          SizedBox(width: 6.w),
                          Expanded(
                            child: Text(
                              'VISTA PREVIA DEL FORMATO',
                              style: AppTextStyles.poppins(
                                size: 11.sp,
                                weight: FontWeight.w700,
                                color: AppColors.primary,
                              ),
                            ),
                          ),
                          Icon(
                            _isPreviewExpanded
                                ? Icons.keyboard_arrow_up_rounded
                                : Icons.keyboard_arrow_down_rounded,
                            size: 18.sp,
                            color: AppColors.primary,
                          ),
                        ],
                      ),
                    ),
                  ),
                  AnimatedCrossFade(
                    duration: const Duration(milliseconds: 220),
                    crossFadeState: _isPreviewExpanded
                        ? CrossFadeState.showSecond
                        : CrossFadeState.showFirst,
                    firstChild: const SizedBox.shrink(),
                    secondChild: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(height: 8.h),
                        MarkdownBody(
                          data: _descriptionController.text,
                          styleSheet:
                              MarkdownStyleSheet.fromTheme(
                                Theme.of(context),
                              ).copyWith(
                                p: AppTextStyles.poppins(
                                  size: 12.sp,
                                  color: AppColors.textPrimary,
                                ),
                                strong: AppTextStyles.poppins(
                                  size: 12.sp,
                                  weight: FontWeight.w700,
                                ),
                                listBullet: AppTextStyles.poppins(
                                  size: 12.sp,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],

          SizedBox(height: 16.h),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _label('REQUISITOS CLAVE'),
              if (_keyRequirements.isNotEmpty)
                IconButton(
                  onPressed: () {
                    setState(() {
                      _keyRequirements.clear();
                      _expandedRequirementSections.clear();
                      _clampRequirementsSectionPage();
                    });
                  },
                  icon: Icon(
                    Icons.delete_outline_rounded,
                    color: Colors.red.shade400,
                    size: 20.sp,
                  ),
                  tooltip: 'Borrar todos los requisitos',
                  padding: EdgeInsets.zero,
                  visualDensity: VisualDensity.compact,
                ),
            ],
          ),
          SizedBox(height: 8.h),
          OutlinedButton.icon(
            onPressed: isAiBusy ? null : _onExtractRequirementsPressed,
            style: OutlinedButton.styleFrom(
              side: BorderSide(
                color: AppColors.primary.withValues(alpha: 0.35),
              ),
              foregroundColor: AppColors.primary,
              padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 10.h),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10.r),
              ),
            ),
            icon: state.isExtractingRequirements
                ? SizedBox(
                    width: 14.w,
                    height: 14.w,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.primary,
                    ),
                  )
                : Icon(Icons.auto_fix_high_rounded, size: 16.sp),
            label: Text(
              state.isExtractingRequirements
                  ? 'Analizando descripcion...'
                  : 'Extraer requisitos con IA (sin cambiar descripcion)',
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w600,
              ),
            ),
          ),
          SizedBox(height: 8.h),
          Row(
            children: [
              Expanded(
                child: TextFormField(
                  controller: _requirementInputController,
                  decoration: _inputDecoration(
                    'Ej. 3 anos de experiencia en Flutter',
                  ),
                  onFieldSubmitted: (_) => _addRequirement(),
                ),
              ),
              SizedBox(width: 8.w),
              SizedBox(
                width: 38.w,
                height: 38.w,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: AppColors.primary.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                  child: IconButton(
                    onPressed: _addRequirement,
                    icon: Icon(
                      Icons.add_rounded,
                      color: AppColors.primary,
                      size: 18.sp,
                    ),
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          if (_keyRequirements.isNotEmpty)
            Builder(
              builder: (context) {
                final groupedEntries = _groupedRequirements.entries.toList();
                if (groupedEntries.isEmpty) {
                  return const SizedBox.shrink();
                }

                final activePage = _currentRequirementsSectionPage.clamp(
                  0,
                  groupedEntries.length - 1,
                );

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      height: 206.h,
                      child: PageView.builder(
                        controller: _requirementsSectionPageController,
                        itemCount: groupedEntries.length,
                        padEnds: false,
                        physics: const BouncingScrollPhysics(),
                        onPageChanged: (index) {
                          setState(
                            () => _currentRequirementsSectionPage = index,
                          );
                        },
                        itemBuilder: (context, index) {
                          final section = groupedEntries[index].key;
                          final requirements = groupedEntries[index].value;

                          return Padding(
                            padding: EdgeInsets.only(right: 8.w),
                            child: _buildRequirementSectionCard(
                              section: section,
                              requirements: requirements,
                            ),
                          );
                        },
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Row(
                      children: [
                        ...List.generate(groupedEntries.length, (index) {
                          final isActive = activePage == index;
                          return AnimatedContainer(
                            duration: const Duration(milliseconds: 180),
                            margin: EdgeInsets.only(right: 6.w),
                            width: isActive ? 14.w : 6.w,
                            height: 6.h,
                            decoration: BoxDecoration(
                              color: isActive
                                  ? AppColors.primary.withValues(alpha: 0.95)
                                  : AppColors.primary.withValues(alpha: 0.24),
                              borderRadius: BorderRadius.circular(999.r),
                            ),
                          );
                        }),
                        SizedBox(width: 4.w),
                        Expanded(
                          child: Text(
                            'Desliza entre secciones para ver mas requisitos.',
                            style: AppTextStyles.poppins(
                              size: 11.sp,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                );
              },
            ),
          SizedBox(height: 16.h),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: isAiBusy ? null : _onReviewQualityPressed,
              style: OutlinedButton.styleFrom(
                side: BorderSide(
                  color: AppColors.primary.withValues(alpha: 0.45),
                ),
                backgroundColor: AppColors.primarySurface.withValues(
                  alpha: 0.6,
                ),
                foregroundColor: AppColors.primary,
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 11.h),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12.r),
                ),
              ),
              icon: state.isReviewingQuality
                  ? SizedBox(
                      width: 15.w,
                      height: 15.w,
                      child: const CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppColors.primary,
                      ),
                    )
                  : Icon(Icons.fact_check_rounded, size: 17.sp),
              label: Text(
                state.isReviewingQuality
                    ? 'Revisando calidad del anuncio...'
                    : 'Revisar calidad del anuncio (IA)',
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAiActionButton({
    required String label,
    required IconData icon,
    required bool isLoading,
    required bool isDisabled,
    required VoidCallback onTap,
  }) {
    return Opacity(
      opacity: isDisabled ? 0.65 : 1,
      child: InkWell(
        onTap: isDisabled ? null : onTap,
        borderRadius: BorderRadius.circular(12.r),
        child: Container(
          padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 12.h),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12.r),
            gradient: LinearGradient(
              colors: [AppColors.primary, const Color(0xFF6366F1)],
            ),
            border: Border.all(color: AppColors.primary.withValues(alpha: 0.4)),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF9A6B2C).withValues(alpha: 0.14),
                blurRadius: 12,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (isLoading)
                SizedBox(
                  width: 16.w,
                  height: 16.w,
                  child: const CircularProgressIndicator(
                    strokeWidth: 2,
                    color: Colors.black87,
                  ),
                )
              else
                Icon(icon, color: Colors.black87, size: 18.sp),
              SizedBox(width: 8.w),
              Expanded(
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.fade,
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w700,
                    color: Colors.black87,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRequirementSectionCard({
    required String section,
    required List<String> requirements,
  }) {
    final visibleRequirements = _visibleRequirementsForSection(
      section,
      requirements,
    );
    final hiddenCount = _hiddenRequirementsForSection(section, requirements);
    final isExpanded = _expandedRequirementSections.contains(section);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(12.w, 10.h, 12.w, 10.h),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12.r),
        border: Border.all(
          color: AppColors.textDisabled.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                section,
                style: AppTextStyles.poppins(
                  size: 12.sp,
                  weight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
              SizedBox(width: 8.w),
              Container(
                padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999.r),
                ),
                child: Text(
                  '${requirements.length}',
                  style: AppTextStyles.poppins(
                    size: 10.sp,
                    weight: FontWeight.w700,
                    color: AppColors.primary,
                    height: 1,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Expanded(
            child: SingleChildScrollView(
              child: Wrap(
                spacing: 8.w,
                runSpacing: 8.h,
                children: visibleRequirements
                    .map(
                      (requirement) => InputChip(
                        label: Text(
                          requirement,
                          style: AppTextStyles.poppins(size: 12.sp),
                        ),
                        backgroundColor: const Color(0xFFD4EDF1),
                        deleteIcon: Icon(Icons.close, size: 16.sp),
                        deleteButtonTooltipMessage: 'Eliminar',
                        onDeleted: () => setState(() {
                          _keyRequirements.remove(requirement);

                          final remainingInSection =
                              _groupedRequirements[section]?.length ?? 0;
                          if (remainingInSection <=
                              _collapsedRequirementsLimit) {
                            _expandedRequirementSections.remove(section);
                          }

                          _clampRequirementsSectionPage();
                        }),
                      ),
                    )
                    .toList(),
              ),
            ),
          ),
          if (hiddenCount > 0 ||
              (isExpanded && requirements.length > _collapsedRequirementsLimit))
            Padding(
              padding: EdgeInsets.only(top: 8.h),
              child: Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: () => _toggleRequirementSectionExpansion(section),
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.symmetric(
                      horizontal: 10.w,
                      vertical: 8.h,
                    ),
                    backgroundColor: AppColors.primary.withValues(alpha: 0.08),
                    foregroundColor: AppColors.primary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999.r),
                    ),
                  ),
                  icon: Icon(
                    isExpanded
                        ? Icons.expand_less_rounded
                        : Icons.expand_more_rounded,
                    size: 16.sp,
                  ),
                  label: Text(
                    isExpanded ? 'Mostrar menos' : '+ $hiddenCount mas',
                    style: AppTextStyles.poppins(
                      size: 12.sp,
                      weight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildStepActions(CreateVacancyState state) {
    final isLast = _currentStep == _steps.length - 1;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        OutlinedButton.icon(
          key: _saveDraftButtonKey,
          onPressed: (state.isSubmitting || state.isSavingDraft)
              ? null
              : _onSaveDraftPressed,
          style: OutlinedButton.styleFrom(
            side: BorderSide(color: AppColors.primary.withValues(alpha: 0.6)),
            foregroundColor: AppColors.primary,
            padding: EdgeInsets.symmetric(vertical: 11.h),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12.r),
            ),
          ),
          icon: state.isSavingDraft
              ? SizedBox(
                  width: 16.w,
                  height: 16.w,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: AppColors.primary,
                  ),
                )
              : Icon(Icons.save_as_rounded, size: 17.sp),
          label: Text(
            'Guardar como borrador',
            style: AppTextStyles.poppins(size: 13.sp, weight: FontWeight.w700),
          ),
        ),
        SizedBox(height: 10.h),
        Row(
          children: [
            if (_currentStep > 0)
              Expanded(
                child: OutlinedButton(
                  onPressed: state.isSubmitting ? null : _onBackStep,
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: AppColors.primary),
                    padding: EdgeInsets.symmetric(vertical: 14.h),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                  ),
                  child: Text(
                    'Atras',
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w600,
                      color: AppColors.primary,
                    ),
                  ),
                ),
              ),
            if (_currentStep > 0) SizedBox(width: 10.w),
            Expanded(
              child: FilledButton(
                onPressed: state.isSubmitting
                    ? null
                    : (isLast ? _onPreviewVacancyPressed : _onContinueStep),
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  disabledBackgroundColor: AppColors.primary.withValues(
                    alpha: 0.55,
                  ),
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12.r),
                  ),
                ),
                child: state.isSubmitting
                    ? SizedBox(
                        width: 18.w,
                        height: 18.w,
                        child: const CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (isLast)
                            Padding(
                              padding: EdgeInsets.only(right: 6.w),
                              child: Icon(
                                Icons.visibility_rounded,
                                size: 16.sp,
                                color: Colors.white,
                              ),
                            ),
                          Text(
                            isLast ? 'Vista Previa' : 'Siguiente',
                            style: AppTextStyles.poppins(
                              size: 15.sp,
                              weight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildModalityToggle({
    required String value,
    required String label,
    required IconData icon,
    bool expanded = false,
  }) {
    final selected = _selectedModality == value;

    return InkWell(
      onTap: () {
        setState(() => _selectedModality = value);
      },
      borderRadius: BorderRadius.circular(12.r),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        width: expanded ? double.infinity : null,
        padding: EdgeInsets.symmetric(
          horizontal: expanded ? 8.w : 12.w,
          vertical: 10.h,
        ),
        decoration: BoxDecoration(
          color: selected
              ? AppColors.primary.withValues(alpha: 0.14)
              : Colors.white,
          borderRadius: BorderRadius.circular(12.r),
          border: Border.all(
            color: selected
                ? AppColors.primary
                : AppColors.textDisabled.withValues(alpha: 0.3),
            width: selected ? 1.4 : 1,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 16.sp,
              color: selected ? AppColors.primary : AppColors.textSecondary,
            ),
            SizedBox(width: 6.w),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: expanded ? 12.sp : 13.sp,
                  weight: FontWeight.w600,
                  color: selected ? AppColors.primary : AppColors.textPrimary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildJaguarInsightCard() {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(12.w, 10.h, 8.w, 10.h),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12.r),
        gradient: const LinearGradient(
          colors: [Color(0xFFF4D8B2), Color(0xFFEFC28F)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.12),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.lightbulb_rounded,
            color: const Color(0xFF5A431A),
            size: 18.sp,
          ),
          SizedBox(width: 8.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Jaguar Insight',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w700,
                  ),
                ),
                SizedBox(height: 2.h),
                Text(
                  'Las vacantes con requisitos concretos suelen atraer mejores perfiles.',
                  style: AppTextStyles.poppins(
                    size: 11.sp,
                    color: const Color(0xFF4B3B2B),
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          IconButton(
            onPressed: _dismissInsightReminder,
            tooltip: 'Cerrar',
            visualDensity: VisualDensity.compact,
            icon: Icon(
              Icons.close_rounded,
              size: 18.sp,
              color: const Color(0xFF5A431A),
            ),
          ),
        ],
      ),
    );
  }

  Widget _label(String text) {
    return Text(
      text,
      style: AppTextStyles.poppins(
        size: 11.sp,
        weight: FontWeight.w600,
        color: AppColors.textPrimary,
      ),
    );
  }

  InputDecoration _inputDecoration(String hint, {Widget? prefixIcon}) {
    return InputDecoration(
      hintText: hint,
      hintStyle: AppTextStyles.poppins(
        size: 14.sp,
        color: AppColors.textSecondary,
      ),
      prefixIcon: prefixIcon,
      filled: true,
      fillColor: Colors.white,
      contentPadding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10.r),
        borderSide: BorderSide(
          color: AppColors.textDisabled.withValues(alpha: 0.3),
        ),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10.r),
        borderSide: BorderSide(
          color: AppColors.textDisabled.withValues(alpha: 0.3),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10.r),
        borderSide: const BorderSide(color: AppColors.primary, width: 1.2),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10.r),
        borderSide: const BorderSide(color: Colors.redAccent),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10.r),
        borderSide: const BorderSide(color: Colors.redAccent, width: 1.2),
      ),
    );
  }
}

class _CapacityStepper extends StatelessWidget {
  const _CapacityStepper({
    required this.label,
    required this.value,
    required this.helper,
    required this.color,
    required this.onMinus,
    required this.onPlus,
  });

  final String label;
  final int value;
  final String helper;
  final Color color;
  final VoidCallback? onMinus;
  final VoidCallback? onPlus;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(10.r),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14.r),
        border: Border.all(color: color.withValues(alpha: 0.18)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: AppTextStyles.poppins(
              size: 10.5.sp,
              weight: FontWeight.w800,
              color: color,
            ),
          ),
          SizedBox(height: 6.h),
          Row(
            children: [
              _CapacityButton(icon: Icons.remove_rounded, onTap: onMinus),
              Expanded(
                child: Text(
                  '$value',
                  textAlign: TextAlign.center,
                  style: AppTextStyles.poppins(
                    size: 22.sp,
                    weight: FontWeight.w800,
                    color: AppColors.textPrimary,
                    height: 1,
                  ),
                ),
              ),
              _CapacityButton(icon: Icons.add_rounded, onTap: onPlus),
            ],
          ),
          SizedBox(height: 5.h),
          Text(
            helper,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.poppins(
              size: 9.5.sp,
              weight: FontWeight.w600,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _CapacityButton extends StatelessWidget {
  const _CapacityButton({required this.icon, required this.onTap});

  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 28.w,
        height: 28.w,
        decoration: BoxDecoration(
          color: enabled ? AppColors.primarySurface : AppColors.background,
          borderRadius: BorderRadius.circular(10.r),
        ),
        child: Icon(
          icon,
          size: 16.sp,
          color: enabled ? AppColors.primary : AppColors.textDisabled,
        ),
      ),
    );
  }
}
