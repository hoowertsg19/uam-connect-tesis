/// lib/features/company/presentation/pages/company_profile_screen.dart
///
/// Pantalla de Perfil para Empresas — UAM Connect
/// Encabezado institucional adaptable con identidad y métricas de la empresa.
/// El formulario conserva sus cambios al actualizar los recuentos.

library;

import 'package:bolsa_trabajo_uam/core/widgets/company_sector_catalog.dart';
import 'package:bolsa_trabajo_uam/core/services/profile_photo_picker.dart';
import 'package:bolsa_trabajo_uam/core/widgets/recovered_profile_photo_dialog.dart';

import '../../../../core/utils/masked_email.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/company_contact_fields.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../widgets/company_workspace_content.dart';
import '../widgets/company_identity_changes.dart';
import '../widgets/company_session_content.dart';
import '../widgets/company_logo_crop_dialog.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../../core/widgets/app_feedback_panel.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:image_cropper/image_cropper.dart';
import 'package:image/image.dart' as image;
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

import 'package:bolsa_trabajo_uam/features/company/providers/company_jobs_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/animated_bottom_nav_bar.dart';

// ── Paleta según Stitch ──────────────────────────────────────────────

// ── Texto Poppins helper ───────────────────────────────────────────────────

// ════════════════════════════════════════════════════════════════════════════
class CompanyProfileScreen extends ConsumerWidget {
  const CompanyProfileScreen({super.key, this.showNavigationBar = true});
  final bool showNavigationBar;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final token = ref.watch(sessionProvider).asData?.value ?? '';
    return _CompanyProfileContent(
      key: ValueKey((sessionAccountIdFromToken(token), token.hashCode)),
      showNavigationBar: showNavigationBar,
    );
  }
}

class _CompanyProfileContent extends ConsumerStatefulWidget {
  const _CompanyProfileContent({super.key, required this.showNavigationBar});
  final bool showNavigationBar;

  @override
  ConsumerState<_CompanyProfileContent> createState() =>
      _CompanyProfileScreenState();
}

class _CompanyProfileScreenState extends ConsumerState<_CompanyProfileContent> {
  final _formKey = GlobalKey<FormState>();
  final _companyNameCtrl = TextEditingController();
  final _sectorCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _recruiterTitleCtrl = TextEditingController();
  final _corporatePhoneCtrl = TextEditingController();
  final _phoneExtensionCtrl = TextEditingController();
  String _recruiterAcademicLevel = '';
  final _descriptionCtrl = TextEditingController();
  final _websiteCtrl = TextEditingController();
  final _nifCtrl = TextEditingController();
  final _contactNameCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _locationTypeAheadCtrl = TextEditingController();
  final _officeAddressCtrl = TextEditingController();
  final _otherSectorCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();

  CompanyProfileData? _snapshot;
  bool _editing = false;
  bool _conflict = false;
  String? _editError;
  String _initialPhoneText = '';
  String _initialDialCode = '';
  bool _isOtherSector = false;

  final List<Map<String, String>> _countryPrefixes = [
    {'code': '+505', 'flag': '🇳🇮', 'name': 'Nicaragua'},
    {'code': '+506', 'flag': '🇨🇷', 'name': 'Costa Rica'},
    {'code': '+504', 'flag': '🇭🇳', 'name': 'Honduras'},
    {'code': '+503', 'flag': '🇸🇻', 'name': 'El Salvador'},
    {'code': '+502', 'flag': '🇬🇹', 'name': 'Guatemala'},
    {'code': '+507', 'flag': '🇵🇦', 'name': 'Panamá'},
    {'code': '+501', 'flag': '🇧🇿', 'name': 'Belice'},
  ];
  String _selectedDialCode = '+505';

  final bool _isUploadingPhoto = false;
  bool _isSaving = false;
  bool get _editable => _editing && !_isSaving && !_conflict;

  final int _navIndex = 4; // 4 = Profile

  @override
  void dispose() {
    _companyNameCtrl.dispose();
    _sectorCtrl.dispose();
    _phoneCtrl.dispose();
    _recruiterTitleCtrl.dispose();
    _corporatePhoneCtrl.dispose();
    _phoneExtensionCtrl.dispose();
    _descriptionCtrl.dispose();
    _websiteCtrl.dispose();
    _nifCtrl.dispose();
    _contactNameCtrl.dispose();
    _locationCtrl.dispose();
    _locationTypeAheadCtrl.dispose();
    _officeAddressCtrl.dispose();
    _otherSectorCtrl.dispose();
    _emailCtrl.dispose();
    super.dispose();
  }

  void _restoreForm(CompanyProfileData data) {
    _snapshot = data;
    _companyNameCtrl.text = data.companyName;
    _nifCtrl.text = data.nif;
    _contactNameCtrl.text = data.contactName;
    _websiteCtrl.text = data.website ?? '';
    _isOtherSector = false;
    _otherSectorCtrl.clear();
    _selectedDialCode = '+505';

    _sectorCtrl.text = data.sector;

    _recruiterAcademicLevel = data.recruiterAcademicLevel ?? '';
    _recruiterTitleCtrl.text = data.recruiterJobTitle ?? '';
    _corporatePhoneCtrl.text = data.corporatePhone ?? '';
    _phoneExtensionCtrl.text = data.phoneExtension ?? '';
    final fullPhone = data.phone;
    if (fullPhone.contains(' ')) {
      final parts = fullPhone.split(' ');
      final code = parts[0];
      if (_countryPrefixes.any((c) => c['code'] == code)) {
        _selectedDialCode = code;
        _phoneCtrl.text = parts.sublist(1).join(' ');
      } else {
        _phoneCtrl.text = fullPhone;
      }
    } else {
      _phoneCtrl.text = fullPhone;
    }

    _initialPhoneText = _phoneCtrl.text;
    _initialDialCode = _selectedDialCode;
    _emailCtrl.text = maskedEmail(data.email);
    _descriptionCtrl.text = data.description ?? '';
    _locationTypeAheadCtrl.text = data.location;
    _locationCtrl.text = data.location;
    _officeAddressCtrl.text = data.officeAddress;
  }

  void _openPhotoEditScreen(CompanyProfileData profile) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            CompanySessionContent(child: _PhotoEditScreen(profile: profile)),
      ),
    );
  }

  Future<void> _saveProfile() async {
    final original = _snapshot;
    final revision = original?.revision;
    if (!_editable || original == null || revision == null) return;
    final owner = ref.read(sessionProvider).asData?.value;
    if (owner == null || owner.isEmpty) return;
    bool current() =>
        mounted && ref.read(sessionProvider).asData?.value == owner;
    FocusScope.of(context).unfocus();

    final changes = <String, Object?>{};
    void add(
      String field,
      String text,
      String? previous, {
      bool nullable = false,
    }) {
      if (text == (previous ?? '')) return;
      final value = text.trim();
      changes[field] = nullable && value.isEmpty ? null : value;
    }

    if (_phoneCtrl.text != _initialPhoneText ||
        _selectedDialCode != _initialDialCode) {
      final number = _phoneCtrl.text.trim();
      final phone = number.isEmpty || number.startsWith('+')
          ? number
          : '$_selectedDialCode $number';
      add('phone', phone, original.phone);
    }
    add(
      'sector',
      _isOtherSector ? _otherSectorCtrl.text : _sectorCtrl.text,
      original.sector,
    );
    add(
      'recruiterAcademicLevel',
      _recruiterAcademicLevel,
      original.recruiterAcademicLevel,
    );
    add(
      'recruiterJobTitle',
      _recruiterTitleCtrl.text,
      original.recruiterJobTitle,
    );
    add('corporatePhone', _corporatePhoneCtrl.text, original.corporatePhone);
    add(
      'phoneExtension',
      _phoneExtensionCtrl.text,
      original.phoneExtension,
      nullable: true,
    );
    add('location', _locationTypeAheadCtrl.text, original.location);
    add('officeAddress', _officeAddressCtrl.text, original.officeAddress);
    add(
      'description',
      _descriptionCtrl.text,
      original.description,
      nullable: true,
    );
    add('website', _websiteCtrl.text, original.website, nullable: true);

    if (changes.containsKey('recruiterJobTitle') &&
        !isRecruiterJobTitle(_recruiterTitleCtrl.text)) {
      _showSnack(
        'Ingresa un cargo del reclutador de 2 a 100 caracteres.',
        isError: true,
      );
      return;
    }
    if ((changes.containsKey('corporatePhone') &&
            !isCompanyContactPhone(_corporatePhoneCtrl.text)) ||
        !isCompanyPhoneExtension(_phoneExtensionCtrl.text) ||
        (_phoneExtensionCtrl.text.trim().isNotEmpty &&
            _corporatePhoneCtrl.text.trim().isEmpty)) {
      setState(
        () => _editError =
            'Ingresa un teléfono corporativo válido y, si corresponde, una extensión de 1 a 10 dígitos.',
      );
      return;
    }
    if (changes.isEmpty) {
      _cancelEdit();
      return;
    }
    setState(() {
      _isSaving = true;
      _editError = null;
    });
    try {
      final updated = await ref
          .read(companyProfileProvider.notifier)
          .updateProfile(revision: revision, changes: changes);
      if (!current()) return;
      setState(() {
        _restoreForm(updated);
        _editing = false;
      });
      _showSnack('Cambios de perfil guardados.', isError: false);
    } on CompanyProfileEditError catch (error) {
      if (current()) {
        setState(() {
          _editError = error.message;
          _conflict = error.conflict;
        });
        _showSnack(error.message);
      }
    } catch (_) {
      if (current()) {
        setState(
          () =>
              _editError = 'No se pudo guardar el perfil. Intenta nuevamente.',
        );
        _showSnack(_editError!);
      }
    } finally {
      if (current()) setState(() => _isSaving = false);
    }
  }

  void _cancelEdit() {
    FocusScope.of(context).unfocus();
    setState(() {
      final current = ref.read(companyProfileProvider).asData?.value;
      if (current != null) _restoreForm(current);
      _editing = false;
      _conflict = false;
      _editError = null;
    });
  }

  Future<void> _reloadConflict() async {
    if (_isSaving) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _isSaving = true);
    try {
      await ref.read(companyProfileProvider.notifier).refresh();
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _cancelEdit();
      }
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        setState(
          () =>
              _editError = 'No se pudo recargar el perfil. Intenta nuevamente.',
        );
      }
    } finally {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        setState(() => _isSaving = false);
      }
    }
  }

  void _onNavTap(int index) {
    if (index == 4) return; // ya estamos en Perfil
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
    }
  }

  void _showSnack(String msg, {bool isError = true}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          msg,
          style: AppTextStyles.poppins(
            size: 13.sp,
            weight: FontWeight.w500,
            color: Colors.white,
          ),
        ),
        backgroundColor: isError ? AppColors.error : AppColors.primary,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10.r),
        ),
        margin: EdgeInsets.symmetric(horizontal: 16.w, vertical: 12.h),
      ),
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(companyProfileProvider);
    final draftCount = ref.watch(draftJobsCountProvider);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: const SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: Brightness.light,
      ),
      child: Scaffold(
        backgroundColor: AppColors.background,
        body: SectionBackdrop(
          figure: SectionFigure.subtle,
          child: profileAsync.when(
            loading: () => const Center(
              child: CircularProgressIndicator(color: AppColors.primary),
            ),
            error: (_, _) => AppFeedbackPanel(
              kind: AppFeedbackKind.error,
              actionLabel: 'Reintentar',
              onAction: () => ref.invalidate(companyProfileProvider),
            ),
            data: (profile) {
              if (!_editing && !identical(_snapshot, profile)) {
                _restoreForm(profile);
              }
              return kIsWeb
                  ? _buildWebProfile(profile)
                  : _buildContent(profile);
            },
          ),
        ),
        bottomNavigationBar: widget.showNavigationBar
            ? AnimatedBottomNavBar(
                currentIndex: _navIndex,
                onTap: _onNavTap,
                badgeCount: draftCount,
              )
            : null,
      ),
    );
  }

  // ── Layout principal ───────────────────────────────────────────────────────
  Widget _buildWebProfile(CompanyProfileData profile) {
    return CompanyWorkspaceContent(
      maxWidth: 880,
      child: ListView(
        padding: const EdgeInsets.symmetric(vertical: 24),
        children: [
          Semantics(
            header: true,
            container: true,
            child: Text('Perfil de empresa', style: AppTextStyles.pageTitle),
          ),
          const SizedBox(height: 16),
          AppSurface(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  profile.companyName,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _openPhotoEditScreen(profile),
                      icon: const Icon(Icons.image_outlined),
                      label: const Text('Editar logo'),
                    ),
                    TextButton.icon(
                      onPressed: () => context.push('/company-settings'),
                      icon: const Icon(Icons.settings_outlined),
                      label: const Text('Configuración de la empresa'),
                    ),
                    TextButton.icon(
                      onPressed: () => ref.invalidate(companyProfileProvider),
                      icon: const Icon(Icons.refresh),
                      label: const Text('Actualizar perfil'),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          _buildProfileMetrics(profile.metrics),
          const SizedBox(height: 24),
          _buildForm(profile),
          const SizedBox(height: 16),
          _buildActionButtons(),
        ],
      ),
    );
  }

  Widget _buildContent(CompanyProfileData profile) {
    return RefreshIndicator(
      onRefresh: () async {
        try {
          await ref.read(companyProfileProvider.notifier).refresh();
        } catch (_) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text(
                  'No pudimos actualizar los datos de tu empresa. Desliza para reintentar.',
                ),
              ),
            );
          }
        }
      },
      child: CustomScrollView(
        physics: const BouncingScrollPhysics(
          parent: AlwaysScrollableScrollPhysics(),
        ),
        slivers: [
          SliverAppBar(
            key: const ValueKey('company-profile-header'),
            expandedHeight: _headerExtent(profile),
            collapsedHeight: kToolbarHeight + 10.h,
            toolbarHeight: kToolbarHeight + 10.h,
            pinned: true,
            stretch: true,
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
            elevation: 0,
            scrolledUnderElevation: 0,
            flexibleSpace: FlexibleSpaceBar(
              stretchModes: const [
                StretchMode.zoomBackground,
                StretchMode.blurBackground,
              ],
              titlePadding: EdgeInsets.only(left: 20.w, bottom: 16.h),
              centerTitle: false,
              title: Builder(
                builder: (context) {
                  final settings = context
                      .dependOnInheritedWidgetOfExactType<
                        FlexibleSpaceBarSettings
                      >()!;
                  final range = settings.maxExtent - settings.minExtent;
                  final percentage = range > 0
                      ? (settings.currentExtent - settings.minExtent) / range
                      : 0.0;
                  return AnimatedOpacity(
                    key: const ValueKey('company-profile-compact-identity'),
                    opacity: percentage < .2 ? 1 : 0,
                    duration: const Duration(milliseconds: 200),
                    child: IgnorePointer(
                      ignoring: percentage >= .2,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Hero(
                            tag: 'company_avatar_mini',
                            child: CircleAvatar(
                              radius: 14.r,
                              backgroundColor: Colors.white.withValues(
                                alpha: .2,
                              ),
                              backgroundImage:
                                  profile.profilePictureUrl?.isNotEmpty == true
                                  ? NetworkImage(profile.profilePictureUrl!)
                                  : null,
                              child:
                                  profile.profilePictureUrl?.isNotEmpty == true
                                  ? null
                                  : Icon(
                                      Icons.business_rounded,
                                      size: 14.sp,
                                      color: Colors.white,
                                    ),
                            ),
                          ),
                          SizedBox(width: 8.w),
                          ConstrainedBox(
                            constraints: BoxConstraints(maxWidth: 180.w),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                profile.companyName,
                                style: AppTextStyles.poppins(
                                  size: 15.sp,
                                  weight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
              background: _buildHeaderBackground(profile),
            ),
            actions: [
              Padding(
                padding: EdgeInsets.only(right: 8.w),
                child: IconButton(
                  tooltip: 'Configuración de la empresa',
                  icon: Icon(Icons.settings_outlined, size: 24.sp),
                  onPressed: () => context.push(
                    '/company-settings',
                    extra: {'companyName': profile.companyName},
                  ),
                ),
              ),
            ],
          ),
          // Los recuentos quedan fuera del área que se contrae al desplazar.
          SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.fromLTRB(20.w, 16.h, 20.w, 0),
              child: _buildProfileMetrics(profile.metrics),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 40.h),
              child: Column(
                children: [
                  _buildForm(
                    profile,
                  ).animate().fadeIn(delay: 100.ms).slideY(begin: 0.1, end: 0),
                  SizedBox(height: 24.h),
                  _buildActionButtons().animate().fadeIn(delay: 200.ms),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  // Conservar 280.h en tamaño normal; crecer sólo si lo exige el texto ampliado.
  double _headerExtent(CompanyProfileData profile) {
    final width = MediaQuery.sizeOf(context).width - 60.w;
    double textHeight(
      String text,
      double size, {
      FontWeight weight = FontWeight.w400,
    }) {
      final painter = TextPainter(
        text: TextSpan(
          text: text,
          style: AppTextStyles.poppins(size: size, weight: weight),
        ),
        textDirection: Directionality.of(context),
        textScaler: MediaQuery.textScalerOf(context),
      )..layout(maxWidth: width);
      final height = painter.height;
      painter.dispose();
      return height;
    }

    final content =
        40.h +
        76.w +
        12.h +
        textHeight(profile.companyName, 22.sp, weight: FontWeight.w700) +
        2.h +
        textHeight(profile.location, 13.sp) +
        8.h +
        textHeight('Ver foto', 11.sp, weight: FontWeight.w600) +
        12.h +
        20.h;
    return content > 280.h ? content : 280.h;
  }

  Widget _buildHeaderBackground(CompanyProfileData profile) {
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [AppColors.primary, Color(0xFF00585E)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Positioned.fill(child: CustomPaint(painter: WavePainter())),
          SafeArea(
            bottom: false,
            child: Padding(
              padding: EdgeInsets.only(left: 30.w, right: 30.w, top: 40.h),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 76.w,
                    height: 76.w,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.5),
                        width: 2,
                      ),
                    ),
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        Hero(
                          tag: 'company_avatar',
                          child: CircleAvatar(
                            radius: 36.w,
                            backgroundColor: AppColors.primary.withValues(
                              alpha: 0.1,
                            ),
                            backgroundImage:
                                (profile.profilePictureUrl != null &&
                                    profile.profilePictureUrl!.isNotEmpty)
                                ? NetworkImage(profile.profilePictureUrl!)
                                : null,
                            child:
                                (profile.profilePictureUrl == null ||
                                    profile.profilePictureUrl!.isEmpty)
                                ? Icon(
                                    Icons.business_rounded,
                                    size: 30.sp,
                                    color: Colors.white,
                                  )
                                : null,
                          ),
                        ),
                        if (_isUploadingPhoto)
                          Container(
                            width: 68.w,
                            height: 68.w,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: Colors.black.withValues(alpha: 0.5),
                            ),
                            child: CircularProgressIndicator(
                              strokeWidth: 2.5.w,
                              color: Colors.white,
                            ),
                          ),
                      ],
                    ),
                  ),
                  SizedBox(height: 12.h),
                  Text(
                    profile.companyName,
                    key: const ValueKey('company-profile-name'),
                    style: AppTextStyles.poppins(
                      size: 22.sp,
                      weight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                  SizedBox(height: 2.h),
                  Text(
                    profile.location,
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      color: Colors.white.withValues(alpha: 0.9),
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Semantics(
                    container: true,
                    button: true,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => _openPhotoEditScreen(profile),
                      child: Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 12.w,
                          vertical: 6.h,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(6.r),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.visibility_outlined,
                              size: 14.sp,
                              color: Colors.white,
                            ),
                            SizedBox(width: 6.w),
                            Text(
                              'Ver foto',
                              style: AppTextStyles.poppins(
                                size: 11.sp,
                                weight: FontWeight.w600,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildProfileMetrics(CompanyProfileMetrics metrics) {
    return Container(
      key: const ValueKey('company-profile-metrics'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white.withValues(alpha: .20)),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final stacked = MediaQuery.textScalerOf(context).scale(12) > 18;
          final entries = [
            (key: 'followers', value: metrics.followers, label: 'Seguidores'),
            (
              key: 'published',
              value: metrics.publishedVacancies,
              label: 'Vacantes publicadas',
            ),
            (
              key: 'active',
              value: metrics.activeVacancies,
              label: 'Vacantes activas',
            ),
          ];
          final items = entries.map((entry) {
            final number = Text(
              '${entry.value}',
              key: ValueKey('company-profile-${entry.key}'),
              style: AppTextStyles.poppins(
                size: 25.sp,
                weight: FontWeight.w700,
                color: Colors.white,
              ),
            );
            final label = Text(
              entry.label,
              textAlign: stacked ? TextAlign.start : TextAlign.center,
              style: AppTextStyles.poppins(
                size: 11.sp,
                weight: FontWeight.w500,
                color: Colors.white,
              ),
            );
            return MergeSemantics(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                child: stacked
                    ? Row(
                        children: [
                          number,
                          const SizedBox(width: 16),
                          Expanded(child: label),
                        ],
                      )
                    : Column(
                        children: [number, const SizedBox(height: 5), label],
                      ),
              ),
            );
          }).toList();
          return stacked
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var i = 0; i < items.length; i++) ...[
                      if (i > 0) const SizedBox(height: 12),
                      items[i],
                    ],
                  ],
                )
              : Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [for (final item in items) Expanded(child: item)],
                );
        },
      ),
    );
  }

  Widget _buildForm(CompanyProfileData profile) {
    final catalog = ref.watch(companySectorsProvider);
    final sectors = companySectorOptions(catalog, current: _sectorCtrl.text);
    return Form(
      key: _formKey,
      autovalidateMode: _editing
          ? AutovalidateMode.onUserInteraction
          : AutovalidateMode.disabled,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // ── Información General ──────────────────────────────
          _buildCardGroup(
            icon: Icons.business,
            title: 'Información General',
            children: [
              _buildField(
                controller: _companyNameCtrl,
                label: 'Razón social',
                hint: '',
                readOnly: true,
              ),
              SizedBox(height: 12.h),
              _buildField(
                controller: _nifCtrl,
                label: 'RUC / NIF',
                hint: '',
                readOnly: true,
              ),
              SizedBox(height: 12.h),
              _buildField(
                controller: _contactNameCtrl,
                label: 'Responsable registrado',
                hint: '',
                readOnly: true,
              ),
              SizedBox(height: 12.h),
              const Text(
                'Los datos de identidad requieren revisión administrativa.',
              ),
              if (!_editing && profile.revision != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton(
                    onPressed: () => setState(() => _editing = true),
                    child: const Text('Editar perfil'),
                  ),
                ),
              SizedBox(height: 16.h),
              Text(
                'Estado de empresa',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              SizedBox(height: 6.h),
              Container(
                width: double.infinity,
                padding: EdgeInsets.symmetric(horizontal: 24.w, vertical: 12.h),
                decoration: BoxDecoration(
                  color: const Color(0xFF6DE8BB),
                  borderRadius: BorderRadius.circular(10.r),
                ),
                child: Text(
                  profile.approvalStatus == 'APPROVED'
                      ? 'Aprobada'
                      : profile.approvalStatus == 'PENDING'
                      ? 'Pendiente'
                      : 'Rechazada',
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w700,
                    color: Colors.black,
                  ),
                ),
              ),
              SizedBox(height: 16.h),
              _buildField(
                controller: _emailCtrl,
                label: 'Correo Electrónico',
                hint: 'cargando...',
                readOnly: true,
              ),
              SizedBox(height: 16.h),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Sector Industrial',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  SizedBox(height: 6.h),
                  DropdownButtonFormField<String>(
                    key: ValueKey((_editing, _snapshot?.revision)),
                    initialValue: _sectorCtrl.text.isEmpty
                        ? null
                        : _sectorCtrl.text,
                    icon: Icon(
                      Icons.keyboard_arrow_down,
                      color: AppColors.textSecondary,
                    ),
                    isExpanded: true,
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      color: AppColors.textPrimary,
                    ),
                    decoration: InputDecoration(
                      hintText: 'Selecciona tu sector',
                      hintStyle: AppTextStyles.poppins(
                        size: 14.sp,
                        color: AppColors.textSecondary,
                      ),
                      filled: true,
                      fillColor: AppColors.surfaceVariant,
                      suffixIcon: Icon(
                        Icons.edit_outlined,
                        color: AppColors.primary,
                        size: 20.sp,
                      ),
                      contentPadding: EdgeInsets.symmetric(
                        horizontal: 16.w,
                        vertical: 14.h,
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10.r),
                        borderSide: BorderSide.none,
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10.r),
                        borderSide: BorderSide.none,
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10.r),
                        borderSide: const BorderSide(
                          color: AppColors.primary,
                          width: 1.5,
                        ),
                      ),
                    ),
                    items: sectors.map((s) {
                      return DropdownMenuItem<String>(value: s, child: Text(s));
                    }).toList(),
                    onChanged: !_editable || !catalog.hasValue
                        ? null
                        : (val) {
                            if (val != null) {
                              setState(() {
                                _sectorCtrl.text = val;
                                _isOtherSector = (val == 'Otros');
                              });
                            }
                          },
                    validator: (v) =>
                        (v == null || v.isEmpty) ? 'Requerido' : null,
                  ),
                  if (_editing)
                    CompanySectorCatalogFeedback(
                      catalog: catalog,
                      onRetry: () => ref.invalidate(companySectorsProvider),
                    ),
                ],
              ),
              if (_isOtherSector) ...[
                SizedBox(height: 16.h),
                _buildField(
                  controller: _otherSectorCtrl,
                  label: 'Especifique su sector',
                  hint: 'Ej: Biotecnología',
                  validator: (v) =>
                      (v == null || v.trim().isEmpty) ? 'Requerido' : null,
                ),
              ],
            ],
          ),
          SizedBox(height: 24.h),

          CompanyIdentityChanges(profile: profile),
          SizedBox(height: 24.h),

          // ── Contacto y Ubicacion ─────────────────────────────
          _buildCardGroup(
            icon: Icons.contact_mail,
            title: 'Información del reclutador',
            children: [
              Text(
                'Teléfono personal del reclutador',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              SizedBox(height: 6.h),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.surfaceVariant,
                  borderRadius: BorderRadius.circular(10.r),
                ),
                child: IntrinsicHeight(
                  child: Row(
                    children: [
                      SizedBox(width: 8.w),
                      DropdownButton<String>(
                        value: _selectedDialCode,
                        icon: Icon(
                          Icons.keyboard_arrow_down,
                          color: AppColors.textPrimary,
                        ),
                        underline: const SizedBox(),
                        items: _countryPrefixes.map((country) {
                          return DropdownMenuItem<String>(
                            value: country['code'],
                            child: Text(
                              '${country['flag']} ${country['code']}',
                              style: AppTextStyles.poppins(
                                size: 14.sp,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          );
                        }).toList(),
                        onChanged: !_editable
                            ? null
                            : (val) {
                                if (val != null) {
                                  setState(() => _selectedDialCode = val);
                                }
                              },
                      ),
                      VerticalDivider(
                        color: AppColors.textSecondary.withValues(alpha: 0.3),
                        thickness: 1,
                        indent: 10.h,
                        endIndent: 10.h,
                      ),
                      Expanded(
                        child: Semantics(
                          label: 'Teléfono personal del reclutador',
                          child: TextFormField(
                            controller: _phoneCtrl,
                            readOnly: !_editable,
                            keyboardType: TextInputType.phone,
                            style: AppTextStyles.poppins(
                              size: 14.sp,
                              color: AppColors.textPrimary,
                            ),
                            validator: (v) => (v == null || v.trim().length < 7)
                                ? 'Número inválido'
                                : null,
                            decoration: InputDecoration(
                              border: InputBorder.none,
                              hintText: '89832211',
                              hintStyle: AppTextStyles.poppins(
                                size: 14.sp,
                                color: AppColors.textSecondary,
                              ),
                              contentPadding: EdgeInsets.symmetric(
                                horizontal: 12.w,
                                vertical: 14.h,
                              ),
                              suffixIcon: Icon(
                                Icons.edit_outlined,
                                color: AppColors.primary,
                                size: 20.sp,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              SizedBox(height: 16.h),
              RecruiterAcademicLevelField(
                value: _recruiterAcademicLevel,
                onChanged: _editable
                    ? (level) => setState(
                        () => _recruiterAcademicLevel =
                            level ?? _recruiterAcademicLevel,
                      )
                    : null,
              ),
              SizedBox(height: 16.h),
              RecruiterJobTitleField(
                controller: _recruiterTitleCtrl,
                readOnly: !_editable,
              ),
            ],
          ),
          SizedBox(height: 24.h),
          _buildCardGroup(
            icon: Icons.business_outlined,
            title: 'Información de la empresa',
            children: [
              CompanyCorporatePhoneFields(
                phone: _corporatePhoneCtrl,
                extension: _phoneExtensionCtrl,
                readOnly: !_editable,
              ),
              SizedBox(height: 16.h),
              _buildLocationField(),
              SizedBox(height: 16.h),
              _buildField(
                controller: _officeAddressCtrl,
                label: 'Direccion especifica de oficinas',
                hint: 'Ej: Km 7 carretera Masaya, Edificio B',
                maxLines: 2,
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'Requerido' : null,
              ),
            ],
          ),
          SizedBox(height: 24.h),

          _buildCardGroup(
            icon: Icons.collections_outlined,
            title: 'Galería de la empresa',
            children: [
              ListTile(
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 8,
                  vertical: 8,
                ),
                leading: const Icon(
                  Icons.add_photo_alternate_outlined,
                  color: AppColors.primary,
                ),
                title: Text('Fotos de tu empresa', style: AppTextStyles.title),
                subtitle: const Text(
                  'Comparte tu equipo, espacios y cultura en el perfil público.',
                ),
                trailing: const Icon(
                  Icons.arrow_forward_rounded,
                  color: AppColors.primary,
                ),
                onTap: () => context.push('/company-gallery'),
              ),
            ],
          ),
          SizedBox(height: 24.h),

          // ── Descripción ───────────────────────────────────────
          _buildCardGroup(
            icon: Icons.description,
            title: 'Descripción corporativa',
            children: [
              _buildField(
                controller: _websiteCtrl,
                label: 'Sitio web (opcional)',
                hint: 'https://www.empresa.com',
                keyboardType: TextInputType.url,
              ),
              SizedBox(height: 16.h),
              _buildField(
                controller: _descriptionCtrl,
                label: 'Acerca de la empresa',
                hint: 'Somos una empresa líder...',
                maxLines: 4,
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCardGroup({
    required IconData icon,
    required String title,
    required List<Widget> children,
  }) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(20.r),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16.r),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: EdgeInsets.all(6.r),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(8.r),
                ),
                child: Icon(icon, size: 16.sp, color: AppColors.primary),
              ),
              SizedBox(width: 8.w),
              Expanded(
                child: Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 16.h),
          ...children.map(
            (child) => Material(color: Colors.transparent, child: child),
          ),
        ],
      ),
    );
  }

  Widget _buildField({
    required TextEditingController controller,
    required String label,
    required String hint,
    String? Function(String?)? validator,
    TextInputType keyboardType = TextInputType.text,
    int maxLines = 1,
    bool readOnly = false,
  }) {
    readOnly = readOnly || !_editable;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: AppTextStyles.poppins(
            size: 13.sp,
            weight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
        SizedBox(height: 6.h),
        TextFormField(
          key: ValueKey(label),
          controller: controller,
          keyboardType: keyboardType,
          maxLines: maxLines,
          validator: validator,
          readOnly: readOnly,
          style: AppTextStyles.poppins(
            size: 14.sp,
            color: readOnly ? AppColors.textSecondary : AppColors.textPrimary,
          ),
          decoration: InputDecoration(
            hintText: hint,
            hintStyle: AppTextStyles.poppins(
              size: 14.sp,
              color: AppColors.textSecondary,
            ),
            filled: true,
            fillColor: readOnly
                ? AppColors.surfaceVariant.withValues(alpha: 0.5)
                : AppColors.surfaceVariant,
            suffixIcon: readOnly
                ? null
                : Icon(
                    Icons.edit_outlined,
                    color: AppColors.primary,
                    size: 20.sp,
                  ),
            contentPadding: EdgeInsets.symmetric(
              horizontal: 16.w,
              vertical: maxLines > 1 ? 16.h : 14.h,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: BorderSide.none,
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: BorderSide.none,
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: const BorderSide(
                color: AppColors.primary,
                width: 1.5,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildLocationField() {
    if (!_editable) {
      return _buildField(
        controller: _locationTypeAheadCtrl,
        label: 'Ubicación (Departamento)',
        hint: '',
        readOnly: true,
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Ubicacion (Departamento)',
          style: AppTextStyles.poppins(
            size: 13.sp,
            weight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
        SizedBox(height: 6.h),
        DepartmentLocationField(
          controller: _locationTypeAheadCtrl,
          builder: (context, controller, focusNode) {
            return TextFormField(
              controller: controller,
              focusNode: focusNode,
              onChanged: (value) => _locationCtrl.text = value,
              validator: (v) =>
                  (v == null || v.trim().isEmpty) ? 'Requerido' : null,
              style: AppTextStyles.poppins(
                size: 14.sp,
                color: AppColors.textPrimary,
              ),
              decoration: InputDecoration(
                hintText: 'Ej: Madrid, España',
                hintStyle: AppTextStyles.poppins(
                  size: 14.sp,
                  color: AppColors.textSecondary,
                ),
                filled: true,
                fillColor: AppColors.surfaceVariant,
                suffixIcon: Icon(
                  Icons.edit_outlined,
                  color: AppColors.primary,
                  size: 20.sp,
                ),
                contentPadding: EdgeInsets.symmetric(
                  horizontal: 16.w,
                  vertical: 14.h,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10.r),
                  borderSide: BorderSide.none,
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10.r),
                  borderSide: BorderSide.none,
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10.r),
                  borderSide: const BorderSide(
                    color: AppColors.primary,
                    width: 1.5,
                  ),
                ),
              ),
            );
          },
          itemBuilder: (context, city) {
            return ListTile(
              dense: true,
              title: Text(city, style: AppTextStyles.poppins(size: 13.sp)),
            );
          },
          onSelected: (city) {
            _locationTypeAheadCtrl.text = city;
            _locationCtrl.text = city;
            FocusScope.of(context).unfocus();
          },
        ),
      ],
    );
  }

  Widget _buildActionButtons() {
    if (!_editing) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_editError case final error?)
          Semantics(liveRegion: true, child: Text(error)),
        if (_conflict)
          OutlinedButton(
            onPressed: _isSaving ? null : _reloadConflict,
            child: const Text('Recargar perfil vigente'),
          ),
        OutlinedButton(
          onPressed: _isSaving ? null : _cancelEdit,
          child: const Text('Cancelar cambios'),
        ),
        SizedBox(
          width: double.infinity,
          height: 50.h,
          child: ElevatedButton(
            onPressed: _editable ? _saveProfile : null,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12.r),
              ),
              elevation: 0,
            ),
            child: _isSaving
                ? SizedBox(
                    width: 20.r,
                    height: 20.r,
                    child: const CircularProgressIndicator(
                      color: Colors.white,
                      strokeWidth: 2,
                    ),
                  )
                : Text(
                    'Guardar Cambios',
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w600,
                      color: Colors.white,
                    ),
                  ),
          ),
        ),
      ],
    );
  }
}

class _PhotoEditScreen extends ConsumerStatefulWidget {
  final CompanyProfileData profile;

  const _PhotoEditScreen({required this.profile});

  @override
  ConsumerState<_PhotoEditScreen> createState() => _PhotoEditScreenState();
}

class _PhotoEditScreenState extends ConsumerState<_PhotoEditScreen> {
  bool _isUploadingPhoto = false;
  final _selectLogoFocus = FocusNode();

  @override
  void dispose() {
    _selectLogoFocus.dispose();
    super.dispose();
  }

  Future<Uint8List?> _cropLogoOnWeb(XFile file, bool Function() current) async {
    final bytes = await file.readAsBytes();
    if (!current()) return null;
    final decoded = image.decodeImage(bytes, frame: 0);
    if (decoded == null) throw const FormatException('Imagen no válida.');
    final oriented = image.bakeOrientation(decoded);
    final source = oriented.hasAlpha
        ? image.compositeImage(
            image.fill(
              image.Image(width: oriented.width, height: oriented.height),
              color: image.ColorRgb8(255, 255, 255),
            ),
            oriented,
          )
        : oriented;
    if (!mounted || !current()) return null;
    return showDialog<Uint8List>(
      context: context,
      requestFocus: true,
      builder: (_) => CompanyLogoCropDialog(source: source),
    );
  }

  Future<Uint8List?> _cropLogoOnDevice(XFile file) async {
    final cropped = await ImageCropper().cropImage(
      sourcePath: file.path,
      aspectRatio: const CropAspectRatio(ratioX: 1, ratioY: 1),
      maxWidth: 1024,
      maxHeight: 1024,
      compressFormat: ImageCompressFormat.jpg,
      uiSettings: [
        AndroidUiSettings(
          toolbarTitle: 'Ajustar Foto',
          toolbarColor: const Color(0xFF148588),
          toolbarWidgetColor: Colors.white,
          initAspectRatio: CropAspectRatioPreset.square,
          lockAspectRatio: true,
          cropStyle: CropStyle.circle,
        ),
        IOSUiSettings(
          title: 'Ajustar Foto',
          cropStyle: CropStyle.circle,
          aspectRatioLockEnabled: true,
        ),
      ],
    );
    return cropped?.readAsBytes();
  }

  void _showSnack(String msg, {bool isError = true}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? Colors.red.shade600 : Colors.green.shade600,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _pickAndUploadPhoto(ImageSource source) async {
    if (_isUploadingPhoto) return;
    final ownerToken = ref.read(sessionProvider).asData?.value ?? '';
    bool current() =>
        mounted &&
        ownerToken.isNotEmpty &&
        ref.read(sessionProvider).asData?.value == ownerToken;
    if (!current()) return;
    setState(() => _isUploadingPhoto = true);
    try {
      final account = sessionAccountIdFromToken(ownerToken);
      if (account == null) return;
      final picked = await ProfilePhotoPicker.instance.select(
        owner: account,
        target: ProfilePhotoTarget.company,
        source: source,
        confirmRecovered: () async =>
            current() && await confirmRecoveredProfilePhoto(context),
      );
      if (picked == null || !current()) return;
      if (await picked.length() > 2 * 1024 * 1024) {
        if (current()) _showSnack('La imagen debe pesar como máximo 2 MiB.');
        return;
      }
      if (!mounted || !current()) return;

      final bytes = kIsWeb
          ? await _cropLogoOnWeb(picked, current)
          : await _cropLogoOnDevice(picked);
      if (bytes == null || !current()) return;
      if (bytes.isEmpty || bytes.length > 2 * 1024 * 1024) {
        _showSnack('La imagen recortada no es válida o supera 2 MiB.');
        return;
      }
      final croppedXFile = XFile.fromData(
        bytes,
        name: 'company-logo.jpg',
        mimeType: 'image/jpeg',
      );

      await ref
          .read(companyProfileProvider.notifier)
          .uploadProfilePicture(croppedXFile);
      if (current()) {
        _showSnack('La empresa ya muestra su nueva imagen.', isError: false);
      }
    } catch (e) {
      if (current()) {
        _showSnack(
          'No se pudo seleccionar, recortar o subir la imagen. Vuelve a intentarlo.',
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isUploadingPhoto = false);
        if (kIsWeb) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (current() &&
                !_isUploadingPhoto &&
                ModalRoute.of(context)?.isCurrent == true) {
              _selectLogoFocus.requestFocus();
            }
          });
        }
      }
    }
  }

  void _showMediaOptions(CompanyProfileData profile) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Wrap(
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Center(
                  child: Container(
                    width: 40,
                    height: 5,
                    decoration: BoxDecoration(
                      color: Colors.grey.shade300,
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
              ),
              ListTile(
                leading: const Icon(Icons.camera_alt_outlined),
                title: const Text('Cámara', style: TextStyle()),
                onTap: () {
                  Navigator.pop(ctx);
                  _pickAndUploadPhoto(ImageSource.camera);
                },
              ),
              ListTile(
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text('Galería', style: TextStyle()),
                onTap: () {
                  Navigator.pop(ctx);
                  _pickAndUploadPhoto(ImageSource.gallery);
                },
              ),
              if (profile.profilePictureUrl != null &&
                  profile.profilePictureUrl!.isNotEmpty)
                ListTile(
                  leading: const Icon(Icons.delete_outline, color: Colors.red),
                  title: const Text(
                    'Eliminar foto',
                    style: TextStyle(color: Colors.red),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    _deletePhoto();
                  },
                ),
              const SizedBox(height: 20),
            ],
          ),
        );
      },
    );
  }

  Future<void> _confirmWebDelete() async {
    final owner = ref.read(sessionProvider).asData?.value;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('¿Eliminar el logo?'),
        actions: [
          TextButton(
            autofocus: true,
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Eliminar'),
          ),
        ],
      ),
    );
    if (confirmed == true &&
        mounted &&
        ref.read(sessionProvider).asData?.value == owner) {
      await _deletePhoto();
    }
  }

  Future<void> _deletePhoto() async {
    if (_isUploadingPhoto) return;
    final owner = ref.read(sessionProvider).asData?.value;
    bool current() =>
        mounted && ref.read(sessionProvider).asData?.value == owner;
    setState(() => _isUploadingPhoto = true);
    try {
      await ref.read(companyProfileProvider.notifier).deleteProfilePicture();
      if (current()) _showSnack('Foto de perfil eliminada.', isError: false);
    } catch (e) {
      if (current()) _showSnack('Error al eliminar foto.');
    } finally {
      if (mounted) setState(() => _isUploadingPhoto = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    // Escuchar el provider para mantener la foto y los detalles reactivos
    final updatedProfileAsync = ref.watch(companyProfileProvider);
    final profile = updatedProfileAsync.value ?? widget.profile;
    if (kIsWeb) {
      final url = profile.profilePictureUrl;
      return Scaffold(
        appBar: AppBar(title: const Text('Logo de la empresa')),
        body: CompanyWorkspaceContent(
          maxWidth: 680,
          child: ListView(
            padding: const EdgeInsets.symmetric(vertical: 24),
            children: [
              AppSurface(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (url != null && url.isNotEmpty)
                      Image.network(
                        url,
                        width: 120,
                        height: 120,
                        fit: BoxFit.cover,
                        semanticLabel: 'Logo de la empresa',
                        errorBuilder: (_, _, _) => const Icon(Icons.business),
                      ),
                    const SizedBox(height: 16),
                    const Text(
                      'Selecciona y recorta una imagen de hasta 2 MiB.',
                    ),
                    const SizedBox(height: 16),
                    Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      children: [
                        AppActionButton(
                          label: 'Seleccionar logo',
                          focusNode: _selectLogoFocus,
                          synchronizeFocus: true,
                          loading: _isUploadingPhoto,
                          onPressed: () =>
                              _pickAndUploadPhoto(ImageSource.gallery),
                        ),
                        if (url != null && url.isNotEmpty)
                          OutlinedButton(
                            onPressed: _isUploadingPhoto
                                ? null
                                : _confirmWebDelete,
                            child: const Text('Eliminar logo'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: Container(
          width: double.infinity,
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF2C5E6A), Color(0xFF148588)],
            ),
          ),
          child: SafeArea(
            child: Stack(
              children: [
                Positioned.fill(child: CustomPaint(painter: WavePainter())),
                Positioned(
                  top: 16,
                  left: 16,
                  child: IconButton(
                    icon: const Icon(
                      Icons.arrow_back,
                      color: Colors.white,
                      size: 28,
                    ),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ),
                Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Center(
                      child: Hero(
                        tag: 'company_avatar',
                        child: Container(
                          width: 180,
                          height: 180,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.3),
                              width: 3,
                            ),
                          ),
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              CircleAvatar(
                                radius: 90,
                                backgroundColor: Colors.white.withValues(
                                  alpha: 0.1,
                                ),
                                backgroundImage:
                                    (profile.profilePictureUrl != null &&
                                        profile.profilePictureUrl!.isNotEmpty)
                                    ? NetworkImage(profile.profilePictureUrl!)
                                    : null,
                                child:
                                    (profile.profilePictureUrl == null ||
                                        profile.profilePictureUrl!.isEmpty)
                                    ? const Icon(
                                        Icons.business_rounded,
                                        size: 60,
                                        color: Colors.white,
                                      )
                                    : null,
                              ),
                              if (_isUploadingPhoto)
                                Container(
                                  width: 180,
                                  height: 180,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: Colors.black.withValues(alpha: 0.5),
                                  ),
                                  child: const CircularProgressIndicator(
                                    strokeWidth: 3,
                                    color: Colors.white,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      profile.companyName,
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      profile.location,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w400,
                        color: Colors.white.withValues(alpha: 0.9),
                      ),
                    ),
                    const SizedBox(height: 40),
                    Semantics(
                      container: true,
                      button: true,
                      child: GestureDetector(
                        onTap: _isUploadingPhoto
                            ? null
                            : () => _showMediaOptions(profile),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 24,
                            vertical: 12,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Text(
                            'Cambiar foto',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w500,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                Positioned(
                  bottom: 30,
                  left: 24,
                  right: 24,
                  child: ElevatedButton(
                    onPressed: () => Navigator.of(context).pop(),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: Colors.black,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: const Text(
                      'GUARDAR',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class WavePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint1 = Paint()
      ..color = Colors.white.withValues(alpha: 0.05)
      ..style = PaintingStyle.fill;

    final path1 = Path();
    path1.moveTo(0, size.height * 0.6);
    path1.quadraticBezierTo(
      size.width * 0.25,
      size.height * 0.75,
      size.width * 0.5,
      size.height * 0.5,
    );
    path1.quadraticBezierTo(
      size.width * 0.75,
      size.height * 0.25,
      size.width,
      size.height * 0.4,
    );
    path1.lineTo(size.width, 0);
    path1.lineTo(0, 0);
    path1.close();
    canvas.drawPath(path1, paint1);

    final paint2 = Paint()
      ..color = Colors.white.withValues(alpha: 0.1)
      ..style = PaintingStyle.fill;

    final path2 = Path();
    path2.moveTo(0, size.height * 0.8);
    path2.quadraticBezierTo(
      size.width * 0.3,
      size.height * 0.95,
      size.width * 0.6,
      size.height * 0.65,
    );
    path2.quadraticBezierTo(
      size.width * 0.8,
      size.height * 0.45,
      size.width,
      size.height * 0.5,
    );
    path2.lineTo(size.width, 0);
    path2.lineTo(0, 0);
    path2.close();
    canvas.drawPath(path2, paint2);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
