import 'package:bolsa_trabajo_uam/core/services/profile_photo_picker.dart';
import 'package:bolsa_trabajo_uam/core/widgets/recovered_profile_photo_dialog.dart';
import '../../../../core/providers/session_provider.dart';
import '../../utils/student_cv_error_message.dart';
import '../widgets/student_detail_content.dart';
import '../widgets/skill_selector.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:bolsa_trabajo_uam/features/student/utils/student_preference_options.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_opener.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/utils/major_display.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_profile_photo.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';

class StudentEditProfileScreen extends ConsumerStatefulWidget {
  const StudentEditProfileScreen({super.key});

  @override
  ConsumerState<StudentEditProfileScreen> createState() =>
      _StudentEditProfileScreenState();
}

class _StudentEditProfileScreenState
    extends ConsumerState<StudentEditProfileScreen> {
  static const List<String> _availabilityOptions = studentAvailabilityOptions;

  final TextEditingController _cityController = TextEditingController();

  List<StudentLanguageSelection> _selectedLanguages =
      <StudentLanguageSelection>[];
  List<String> _skills = <String>[];
  String _availability = '';
  bool _hasSeededFields = false;
  bool _isSaving = false;
  bool _isUploadingPhoto = false;
  bool _isUploadingCv = false;

  @override
  void dispose() {
    _cityController.dispose();
    super.dispose();
  }

  void _seedFields(StudentProfileData profile) {
    if (_hasSeededFields) return;
    _cityController.text = profile.preferredCity ?? '';
    _availability = profile.availability ?? '';
    _selectedLanguages = List<StudentLanguageSelection>.from(profile.languages);
    _skills = List<String>.from(profile.skills);
    _hasSeededFields = true;
  }

  bool _isLanguageSelected(String code) {
    return _selectedLanguages.any((item) => item.language == code);
  }

  void _addLanguage(StudentLanguageOption option) {
    if (_isLanguageSelected(option.code)) return;

    setState(() {
      _selectedLanguages = <StudentLanguageSelection>[
        ..._selectedLanguages,
        StudentLanguageSelection(
          language: option.code,
          label: option.label,
          level: defaultStudentLanguageLevel,
          levelLabel: studentLanguageLevelLabel(defaultStudentLanguageLevel),
        ),
      ];
    });
  }

  void _removeLanguage(String code) {
    setState(() {
      _selectedLanguages = _selectedLanguages
          .where((item) => item.language != code)
          .toList();
    });
  }

  void _changeLanguageLevel(String languageCode, String levelCode) {
    setState(() {
      _selectedLanguages = _selectedLanguages.map((item) {
        if (item.language != languageCode) return item;
        return item.copyWith(
          level: levelCode,
          levelLabel: studentLanguageLevelLabel(levelCode),
        );
      }).toList();
    });
  }

  String? get _owner => ref.read(sessionProvider).asData?.value;
  bool _sameOwner(String? owner) => mounted && owner != null && owner == _owner;

  Future<void> _pickPhoto() async {
    if (_isUploadingPhoto) return;
    final owner = _owner;
    setState(() => _isUploadingPhoto = true);
    try {
      final account = owner == null ? null : sessionAccountIdFromToken(owner);
      if (account == null) return;
      final image = await ProfilePhotoPicker.instance.select(
        owner: account,
        target: ProfilePhotoTarget.participant,
        source: ImageSource.gallery,
        confirmRecovered: () async =>
            _sameOwner(owner) && await confirmRecoveredProfilePhoto(context),
      );
      if (image == null || !_sameOwner(owner)) return;
      await ref
          .read(studentProfileProvider.notifier)
          .uploadProfilePicture(image);
      if (!_sameOwner(owner)) return;
      _showSnack('Tu nueva foto ya aparece en el perfil.');
    } on FormatException catch (error) {
      if (_sameOwner(owner)) _showSnack(error.message);
    } catch (_) {
      if (!_sameOwner(owner)) return;
      _showSnack('No se pudo actualizar tu foto.');
    } finally {
      if (mounted) setState(() => _isUploadingPhoto = false);
    }
  }

  Future<void> _pickCv() async {
    if (_isUploadingCv) return;
    final owner = _owner;
    setState(() => _isUploadingCv = true);
    try {
      final file = await pickCv();
      if (file == null || !_sameOwner(owner)) return;
      await ref
          .read(studentProfileProvider.notifier)
          .uploadCv(bytes: file.bytes, fileName: file.name);
      if (!_sameOwner(owner)) return;
      _showSnack('Este CV se usará en tus próximas postulaciones.');
    } catch (error) {
      if (!_sameOwner(owner)) return;
      _showSnack(studentCvUploadErrorMessage(error));
    } finally {
      if (mounted) setState(() => _isUploadingCv = false);
    }
  }

  Future<void> _deleteCv() async {
    if (_isUploadingCv) return;
    final owner = _owner;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Eliminar CV'),
        content: const Text(
          'Tu CV se quitará del perfil y dejará de contar para completar tu perfil.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Eliminar'),
          ),
        ],
      ),
    );
    if (confirmed != true || !_sameOwner(owner)) return;

    setState(() => _isUploadingCv = true);
    try {
      await ref.read(studentProfileProvider.notifier).deleteCv();
      if (!_sameOwner(owner)) return;
      _showSnack(
        'Quitaste el CV del perfil. Tus postulaciones conservan el documento enviado.',
      );
    } catch (_) {
      if (!_sameOwner(owner)) return;
      _showSnack('No se pudo eliminar tu CV.');
    } finally {
      if (mounted) setState(() => _isUploadingCv = false);
    }
  }

  Future<void> _saveProfile() async {
    if (_isSaving) return;
    final owner = _owner;
    FocusScope.of(context).unfocus();
    setState(() => _isSaving = true);

    try {
      await ref
          .read(studentProfileProvider.notifier)
          .updateProfile(
            preferredCity: _cityController.text.trim(),
            availability: _availability,
            languages: _selectedLanguages,
            skills: _skills,
          );
      if (!_sameOwner(owner)) return;
      _showSnack('Tu perfil ya muestra los cambios.');
    } catch (_) {
      if (!_sameOwner(owner)) return;
      _showSnack('No se pudo guardar tu perfil.');
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  void _showSnack(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        behavior: SnackBarBehavior.floating,
        margin: EdgeInsets.fromLTRB(16.w, 0, 16.w, 16.h),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(studentProfileProvider);
    final profile = profileAsync.value;
    if (profile != null) _seedFields(profile);

    return Scaffold(
      backgroundColor: AppColors.background,
      body: StudentDetailContent(
        maxWidth: 800,
        child: SafeArea(
          child: profile == null && profileAsync.isLoading
              ? const ContentSkeleton(layout: SkeletonLayout.form)
              : profile == null
              ? _EditProfileStateMessage(
                  loading: profileAsync.isLoading,
                  title: profileAsync.hasError
                      ? 'No pudimos cargar tu perfil'
                      : 'Cargando perfil',
                  message: profileAsync.hasError
                      ? _cleanError(profileAsync.error!)
                      : 'Estamos preparando tus datos para editarlos.',
                  onRetry: profileAsync.hasError
                      ? () =>
                            ref.read(studentProfileProvider.notifier).refresh()
                      : null,
                )
              : CustomScrollView(
                  physics: const BouncingScrollPhysics(),
                  slivers: <Widget>[
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 34.h),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            _EditHeader(
                              onBack: () => context.popOrGo(
                                '/student-dashboard?tab=profile',
                              ),
                            ),
                            SizedBox(height: 22.h),
                            _PhotoSection(
                              profile: profile,
                              uploading: _isUploadingPhoto,
                              onChangePhoto: _pickPhoto,
                            ),
                            SizedBox(height: 18.h),
                            _EditSectionCard(
                              title: 'Datos profesionales',
                              icon: Icons.tune_rounded,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  _LabeledTextField(
                                    label: 'Departamento preferido',
                                    controller: _cityController,
                                    hintText: 'Ej. Managua',
                                    icon: Icons.location_on_outlined,
                                  ),
                                  SizedBox(height: 16.h),
                                  _AvailabilityPicker(
                                    selected: _availability,
                                    options: _availabilityOptions,
                                    onSelected: (value) {
                                      setState(() => _availability = value);
                                    },
                                  ),
                                ],
                              ),
                            ),
                            SizedBox(height: 18.h),
                            _EditSectionCard(
                              title: 'Idiomas',
                              icon: Icons.translate_rounded,
                              child: _LanguageEditor(
                                selectedLanguages: _selectedLanguages,
                                isSelected: _isLanguageSelected,
                                onAdd: _addLanguage,
                                onRemove: _removeLanguage,
                                onLevelChanged: _changeLanguageLevel,
                              ),
                            ),
                            SizedBox(height: 18.h),
                            _EditSectionCard(
                              title: 'Habilidades',
                              icon: Icons.auto_awesome_rounded,
                              child: SkillSelector(
                                skills: _skills,
                                enabled: !_isSaving,
                                onChanged: (skills) =>
                                    setState(() => _skills = skills),
                              ),
                            ),
                            SizedBox(height: 18.h),
                            _CvSection(
                              profile: profile,
                              uploading: _isUploadingCv,
                              onPickCv: _pickCv,
                              onDeleteCv: _deleteCv,
                            ),
                            SizedBox(height: 18.h),
                            _EditSectionCard(
                              title: 'Experiencia y proyectos académicos',
                              icon: Icons.work_history_rounded,
                              child: _ExperienceProjectsManager(
                                profile: profile,
                                onAdd: () => context.push(
                                  kIsWeb
                                      ? '/student-profile-experience-projects/new'
                                      : '/student-profile-experience-projects/edit',
                                ),
                                onEdit: (project) => context.push(
                                  kIsWeb
                                      ? '/student-profile-experience-projects/${project.id}/edit'
                                      : '/student-profile-experience-projects/edit',
                                  extra: kIsWeb ? null : project,
                                ),
                              ),
                            ),
                            SizedBox(height: 22.h),
                            _SaveButton(
                              saving: _isSaving,
                              onPressed: _saveProfile,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _EditHeader extends StatelessWidget {
  const _EditHeader({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        _RoundIconButton(
          tooltip: 'Volver',
          icon: Icons.arrow_back_rounded,
          onTap: onBack,
        ),
        SizedBox(width: 14.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text('Editar Perfil', style: AppTextStyles.heading1),
              SizedBox(height: 4.h),
              Text(
                'Actualiza la informacion que ven las empresas.',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.body.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PhotoSection extends StatelessWidget {
  const _PhotoSection({
    required this.profile,
    required this.uploading,
    required this.onChangePhoto,
  });

  final StudentProfileData profile;
  final bool uploading;
  final VoidCallback onChangePhoto;

  @override
  Widget build(BuildContext context) {
    final String name = _fullName(profile);
    final String major = profile.major.trim().isEmpty
        ? 'Carrera por confirmar'
        : compactMajorName(profile.major);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 18.h),
      decoration: BoxDecoration(
        gradient: AppDecorations.primaryGradient,
        borderRadius: BorderRadius.circular(28.r),
        boxShadow: AppDecorations.glowShadow,
      ),
      child: Row(
        children: <Widget>[
          Stack(
            alignment: Alignment.center,
            children: <Widget>[
              StudentProfilePhoto(
                radius: 34.r,
                backgroundColor: Colors.white.withValues(alpha: 0.18),
                foregroundColor: Colors.white,
                imageUrl: profile.profilePictureUrl,
                initials: _initials(profile),
              ),
              if (uploading)
                Container(
                  width: 68.r,
                  height: 68.r,
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.42),
                    shape: BoxShape.circle,
                  ),
                  child: Padding(
                    padding: EdgeInsets.all(20.r),
                    child: const CircularProgressIndicator(
                      strokeWidth: 2.4,
                      color: Colors.white,
                    ),
                  ),
                ),
            ],
          ),
          SizedBox(width: 14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 17.sp,
                    weight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  major,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    color: Colors.white.withValues(alpha: 0.84),
                  ),
                ),
                SizedBox(height: 10.h),
                Align(
                  alignment: Alignment.centerLeft,
                  child: _GhostButton(
                    label: uploading ? 'Subiendo...' : 'Cambiar foto',
                    icon: Icons.photo_camera_rounded,
                    onTap: uploading ? null : onChangePhoto,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EditSectionCard extends StatelessWidget {
  const _EditSectionCard({
    required this.title,
    required this.icon,
    required this.child,
  });

  final String title;
  final IconData icon;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 18.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(26.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 34.w,
                height: 34.w,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Icon(icon, color: AppColors.primaryDark, size: 18.sp),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 17.sp,
                    weight: FontWeight.w800,
                    color: AppColors.textPrimary,
                    height: 1.12,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 16.h),
          child,
        ],
      ),
    );
  }
}

class _LabeledTextField extends StatelessWidget {
  const _LabeledTextField({
    required this.label,
    required this.controller,
    required this.hintText,
    required this.icon,
  });

  final String label;
  final TextEditingController controller;
  final String hintText;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return DepartmentLocationField(
      controller: controller,
      itemBuilder: (context, city) => ListTile(
        dense: true,
        leading: Icon(
          Icons.location_on_outlined,
          color: AppColors.primary,
          size: 18.sp,
        ),
        title: Text(city, style: AppTextStyles.poppins(size: 13.sp)),
      ),
      onSelected: (city) {
        controller.text = city;
        FocusScope.of(context).unfocus();
      },
      builder: (context, fieldController, focusNode) {
        return TextField(
          controller: fieldController,
          focusNode: focusNode,
          style: AppTextStyles.poppins(size: 13.sp),
          decoration: InputDecoration(
            labelText: label,
            hintText: hintText,
            prefixIcon: Icon(icon, size: 19.sp, color: AppColors.primaryDark),
            filled: true,
            fillColor: AppColors.background,
            contentPadding: EdgeInsets.symmetric(
              horizontal: 14.w,
              vertical: 13.h,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16.r),
              borderSide: BorderSide(color: AppColors.border),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16.r),
              borderSide: BorderSide(color: AppColors.border),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16.r),
              borderSide: BorderSide(color: AppColors.primary),
            ),
          ),
        );
      },
    );
  }
}

class _AvailabilityPicker extends StatelessWidget {
  const _AvailabilityPicker({
    required this.selected,
    required this.options,
    required this.onSelected,
  });

  final String selected;
  final List<String> options;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          'Disponibilidad',
          style: AppTextStyles.poppins(
            size: 12.sp,
            weight: FontWeight.w800,
            color: AppColors.textSecondary,
          ),
        ),
        SizedBox(height: 10.h),
        Wrap(
          spacing: 8.w,
          runSpacing: 8.h,
          children: options.map((option) {
            final bool isSelected = option == selected;
            return StudentDetailAction(
              onTap: () => onSelected(option),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 9.h),
                decoration: BoxDecoration(
                  color: isSelected
                      ? AppColors.primary
                      : AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(999.r),
                  border: Border.all(
                    color: isSelected
                        ? AppColors.primary
                        : AppColors.primaryLight,
                  ),
                ),
                child: Text(
                  option,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    weight: FontWeight.w700,
                    color: isSelected ? Colors.white : AppColors.primaryDark,
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }
}

class _LanguageEditor extends StatelessWidget {
  const _LanguageEditor({
    required this.selectedLanguages,
    required this.isSelected,
    required this.onAdd,
    required this.onRemove,
    required this.onLevelChanged,
  });

  final List<StudentLanguageSelection> selectedLanguages;
  final bool Function(String code) isSelected;
  final ValueChanged<StudentLanguageOption> onAdd;
  final ValueChanged<String> onRemove;
  final void Function(String languageCode, String levelCode) onLevelChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          'Agrega los idiomas que dominas y el nivel de cada uno.',
          style: AppTextStyles.poppins(
            size: 12.sp,
            color: AppColors.textSecondary,
            height: 1.35,
          ),
        ),
        SizedBox(height: 14.h),
        Wrap(
          spacing: 8.w,
          runSpacing: 8.h,
          children: studentLanguageOptions.map((option) {
            final bool selected = isSelected(option.code);
            return _OptionChip(
              label: option.label,
              selected: selected,
              onTap: selected ? null : () => onAdd(option),
            );
          }).toList(),
        ),
        if (selectedLanguages.isNotEmpty) ...<Widget>[
          SizedBox(height: 14.h),
          Column(
            children: selectedLanguages
                .map(
                  (language) => Padding(
                    padding: EdgeInsets.only(bottom: 10.h),
                    child: _SelectedLanguageCard(
                      language: language,
                      onRemove: () => onRemove(language.language),
                      onLevelChanged: (levelCode) =>
                          onLevelChanged(language.language, levelCode),
                    ),
                  ),
                )
                .toList(),
          ),
        ],
      ],
    );
  }
}

class _SelectedLanguageCard extends StatelessWidget {
  const _SelectedLanguageCard({
    required this.language,
    required this.onRemove,
    required this.onLevelChanged,
  });

  final StudentLanguageSelection language;
  final VoidCallback onRemove;
  final ValueChanged<String> onLevelChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(18.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 34.w,
                height: 34.w,
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                child: Icon(
                  Icons.translate_rounded,
                  color: AppColors.primaryDark,
                  size: 18.sp,
                ),
              ),
              SizedBox(width: 10.w),
              Expanded(
                child: Text(
                  language.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 14.sp,
                    weight: FontWeight.w800,
                  ),
                ),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: 'Quitar idioma',
                onPressed: onRemove,
                icon: Icon(
                  Icons.close_rounded,
                  size: 18.sp,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
          SizedBox(height: 10.h),
          DropdownButtonFormField<String>(
            initialValue: language.level,
            isExpanded: true,
            decoration: InputDecoration(
              labelText: 'Nivel',
              labelStyle: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.textSecondary,
              ),
              filled: true,
              fillColor: AppColors.surface,
              contentPadding: EdgeInsets.symmetric(
                horizontal: 12.w,
                vertical: 10.h,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14.r),
                borderSide: BorderSide(color: AppColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14.r),
                borderSide: BorderSide(color: AppColors.border),
              ),
            ),
            items: studentLanguageLevelOptions
                .map(
                  (option) => DropdownMenuItem<String>(
                    value: option.code,
                    child: Text(
                      option.label,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.poppins(size: 13.sp),
                    ),
                  ),
                )
                .toList(),
            onChanged: (value) {
              if (value != null) onLevelChanged(value);
            },
          ),
        ],
      ),
    );
  }
}

class _CvSection extends StatelessWidget {
  const _CvSection({
    required this.profile,
    required this.uploading,
    required this.onPickCv,
    required this.onDeleteCv,
  });

  final StudentProfileData profile;
  final bool uploading;
  final VoidCallback onPickCv;
  final VoidCallback onDeleteCv;

  @override
  Widget build(BuildContext context) {
    final bool hasCv = profile.hasCv;

    return _EditSectionCard(
      title: 'Mi CV',
      icon: Icons.description_rounded,
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(20.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Wrap(
          spacing: 8,
          runSpacing: 10,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: <Widget>[
            Container(
              width: 42.w,
              height: 42.w,
              decoration: BoxDecoration(
                color: hasCv
                    ? AppColors.primarySurface
                    : AppColors.surfaceVariant,
                borderRadius: BorderRadius.circular(14.r),
              ),
              child: uploading
                  ? Padding(
                      padding: EdgeInsets.all(11.w),
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppColors.primary,
                      ),
                    )
                  : Icon(
                      hasCv
                          ? Icons.description_outlined
                          : Icons.upload_file_rounded,
                      color: hasCv
                          ? AppColors.primaryDark
                          : AppColors.textSecondary,
                      size: 21.sp,
                    ),
            ),
            SizedBox(width: 12.w),
            SizedBox(
              width: double.infinity,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    hasCv ? profile.cvFilename : 'CV pendiente',
                    softWrap: true,
                    style: AppTextStyles.poppins(
                      size: 14.sp,
                      weight: FontWeight.w800,
                    ),
                  ),
                  SizedBox(height: 3.h),
                  Text(
                    hasCv
                        ? profile.cvDocument?.description ??
                              'Puedes reemplazarlo cuando tengas una versión nueva.'
                        : 'Formatos PDF, DOCX, JPG, JPEG y PNG. Máximo 5 MB.',
                    softWrap: true,
                    style: AppTextStyles.poppins(
                      size: 11.sp,
                      color: AppColors.textSecondary,
                      height: 1.25,
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(width: 8.w),
            if (hasCv) ...<Widget>[
              TextButton(
                onPressed: uploading
                    ? null
                    : () async {
                        final result = await openCvUrl(
                          profile.cvUrl,
                          filename: profile.cvFilename,
                          downloadUrl:
                              '${ApiConfig.baseUrl}profile/student/cv/download',
                        );
                        if (context.mounted &&
                            !result.opened &&
                            result.message != null) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(result.message!),
                              behavior: SnackBarBehavior.floating,
                            ),
                          );
                        }
                      },
                child: const Text('Ver'),
              ),
              SizedBox(width: 2.w),
            ],
            TextButton(
              onPressed: uploading ? null : onPickCv,
              child: Text(hasCv ? 'Reemplazar' : 'Subir'),
            ),
            if (hasCv) ...<Widget>[
              SizedBox(width: 2.w),
              IconButton(
                tooltip: 'Eliminar CV',
                visualDensity: VisualDensity.compact,
                onPressed: uploading ? null : onDeleteCv,
                icon: Icon(
                  Icons.delete_outline_rounded,
                  color: AppColors.error,
                  size: 19.sp,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ExperienceProjectsManager extends StatelessWidget {
  const _ExperienceProjectsManager({
    required this.profile,
    required this.onAdd,
    required this.onEdit,
  });

  final StudentProfileData profile;
  final VoidCallback onAdd;
  final ValueChanged<StudentExperienceProject> onEdit;

  @override
  Widget build(BuildContext context) {
    final List<StudentExperienceProject> projects =
        sortStudentExperienceProjects(profile.experienceProjects);
    final String legacyExperience = profile.experience?.trim() ?? '';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          'Organiza tus prácticas, proyectos, voluntariados e investigaciones como registros separados.',
          style: AppTextStyles.poppins(
            size: 12.sp,
            color: AppColors.textSecondary,
            height: 1.35,
          ),
        ),
        SizedBox(height: 14.h),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 220),
          child: projects.isEmpty
              ? _ExperienceProjectsEmptyState(
                  legacyExperience: legacyExperience,
                  key: ValueKey<String>(
                    legacyExperience.isEmpty ? 'empty' : 'legacy',
                  ),
                )
              : Column(
                  key: const ValueKey<String>('structured-projects'),
                  children: projects.indexed
                      .map(
                        (entry) => Padding(
                          padding: EdgeInsets.only(
                            bottom: entry.$1 == projects.length - 1 ? 0 : 10.h,
                          ),
                          child: _EditableExperienceProjectCard(
                            project: entry.$2,
                            index: entry.$1,
                            onTap: () => onEdit(entry.$2),
                          ),
                        ),
                      )
                      .toList(),
                ),
        ),
        SizedBox(height: 14.h),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: onAdd,
            icon: Icon(Icons.add_rounded, size: 18.sp),
            label: Text(
              'Agregar experiencia o proyecto',
              style: AppTextStyles.poppins(
                size: 13.sp,
                weight: FontWeight.w800,
              ),
            ),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.primaryDark,
              side: BorderSide(color: AppColors.primaryLight),
              padding: EdgeInsets.symmetric(vertical: 13.h, horizontal: 14.w),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16.r),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _ExperienceProjectsEmptyState extends StatelessWidget {
  const _ExperienceProjectsEmptyState({
    super.key,
    required this.legacyExperience,
  });

  final String legacyExperience;

  @override
  Widget build(BuildContext context) {
    if (legacyExperience.isNotEmpty) {
      return Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(20.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 38.w,
              height: 38.w,
              decoration: BoxDecoration(
                color: AppColors.primarySurface,
                borderRadius: BorderRadius.circular(14.r),
              ),
              child: Icon(
                Icons.notes_rounded,
                color: AppColors.primaryDark,
                size: 19.sp,
              ),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'Información anterior',
                    style: AppTextStyles.poppins(
                      size: 13.sp,
                      weight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  SizedBox(height: 6.h),
                  Text(
                    legacyExperience,
                    maxLines: 4,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 12.sp,
                      color: AppColors.textSecondary,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 16.h),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: <Widget>[
          Container(
            width: 38.w,
            height: 38.w,
            decoration: BoxDecoration(
              color: AppColors.surfaceVariant,
              borderRadius: BorderRadius.circular(14.r),
            ),
            child: Icon(
              Icons.work_history_rounded,
              color: AppColors.textSecondary,
              size: 19.sp,
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Text(
              'Aún no has agregado experiencias o proyectos académicos.',
              style: AppTextStyles.poppins(
                size: 12.5.sp,
                color: AppColors.textSecondary,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EditableExperienceProjectCard extends StatelessWidget {
  const _EditableExperienceProjectCard({
    required this.project,
    required this.index,
    required this.onTap,
  });

  final StudentExperienceProject project;
  final int index;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final String title = project.title.trim().isEmpty
        ? 'Proyecto sin título'
        : project.title.trim();
    final String organization = project.organization.trim().isEmpty
        ? 'Organización por confirmar'
        : project.organization.trim();

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: 210 + (index * 45).clamp(0, 180)),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, (1 - value) * 10.h),
            child: child,
          ),
        );
      },
      child: Material(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(20.r),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(20.r),
          child: Container(
            width: double.infinity,
            padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20.r),
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Container(
                  width: 40.w,
                  height: 40.w,
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(14.r),
                  ),
                  child: Icon(
                    _iconForProjectType(project.type),
                    color: AppColors.primaryDark,
                    size: 20.sp,
                  ),
                ),
                SizedBox(width: 12.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        title,
                        style: AppTextStyles.poppins(
                          size: 14.sp,
                          weight: FontWeight.w800,
                          color: AppColors.textPrimary,
                          height: 1.16,
                        ),
                      ),
                      SizedBox(height: 4.h),
                      Text(
                        organization,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.poppins(
                          size: 12.sp,
                          weight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      Wrap(
                        spacing: 7.w,
                        runSpacing: 6.h,
                        children: <Widget>[
                          _SmallMetaPill(
                            label: studentExperienceProjectTypeLabel(
                              project.type,
                            ),
                          ),
                          _SmallMetaPill(label: _formatProjectPeriod(project)),
                          if (project.isCurrent)
                            const _SmallMetaPill(label: 'Actual'),
                        ],
                      ),
                    ],
                  ),
                ),
                SizedBox(width: 8.w),
                Icon(
                  Icons.edit_rounded,
                  size: 18.sp,
                  color: AppColors.textSecondary,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SmallMetaPill extends StatelessWidget {
  const _SmallMetaPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: 150.w),
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 5.h),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(999.r),
          border: Border.all(color: AppColors.border),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppTextStyles.poppins(
            size: 10.5.sp,
            weight: FontWeight.w700,
            color: AppColors.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _OptionChip extends StatelessWidget {
  const _OptionChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return StudentDetailAction(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 9.h),
        decoration: BoxDecoration(
          color: selected ? AppColors.primary : AppColors.primarySurface,
          borderRadius: BorderRadius.circular(999.r),
          border: Border.all(
            color: selected ? AppColors.primary : AppColors.primaryLight,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (selected) ...<Widget>[
              Icon(Icons.check_rounded, size: 14.sp, color: Colors.white),
              SizedBox(width: 5.w),
            ],
            Text(
              label,
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w700,
                color: selected ? Colors.white : AppColors.primaryDark,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GhostButton extends StatelessWidget {
  const _GhostButton({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return StudentDetailAction(
      onTap: onTap,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 7.h),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: onTap == null ? 0.12 : 0.20),
          borderRadius: BorderRadius.circular(999.r),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Icon(icon, size: 15.sp, color: Colors.white),
            SizedBox(width: 6.w),
            Flexible(
              child: Text(
                label,
                style: AppTextStyles.poppins(
                  size: 11.sp,
                  weight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RoundIconButton extends StatelessWidget {
  const _RoundIconButton({
    required this.tooltip,
    required this.icon,
    required this.onTap,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(999.r),
          child: Container(
            width: 42.w,
            height: 42.w,
            decoration: BoxDecoration(
              color: AppColors.surface,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.border),
            ),
            child: Icon(icon, size: 20.sp),
          ),
        ),
      ),
    );
  }
}

class _SaveButton extends StatelessWidget {
  const _SaveButton({required this.saving, required this.onPressed});

  final bool saving;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: ElevatedButton(
        onPressed: saving ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          disabledBackgroundColor: AppColors.buttonGrey,
          elevation: 0,
          padding: EdgeInsets.symmetric(vertical: 15.h),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18.r),
          ),
        ),
        child: saving
            ? SizedBox(
                width: 20.w,
                height: 20.w,
                child: const CircularProgressIndicator(
                  color: Colors.white,
                  strokeWidth: 2,
                ),
              )
            : Text(
                'Guardar cambios',
                style: AppTextStyles.poppins(
                  size: 15.sp,
                  weight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
      ),
    );
  }
}

IconData _iconForProjectType(String type) {
  return switch (type) {
    'ACADEMIC_PROJECT' => Icons.school_rounded,
    'INTERNSHIP' => Icons.business_center_rounded,
    'VOLUNTEERING' => Icons.volunteer_activism_rounded,
    'PRACTICE' => Icons.handyman_rounded,
    'RESEARCH' => Icons.biotech_rounded,
    'WORK' => Icons.work_rounded,
    _ => Icons.auto_awesome_rounded,
  };
}

String _formatProjectPeriod(StudentExperienceProject project) {
  final String start = _formatProjectMonth(project.startDate);
  final String end = project.isCurrent
      ? 'Actualidad'
      : _formatOptionalProjectMonth(project.endDate);

  if (end.isEmpty) return start;
  return '$start - $end';
}

String _formatOptionalProjectMonth(DateTime? date) {
  if (date == null) return '';
  return _formatProjectMonth(date);
}

String _formatProjectMonth(DateTime date) {
  if (date.millisecondsSinceEpoch == 0) return 'Fecha por confirmar';
  const List<String> months = <String>[
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return '${months[date.month - 1]} ${date.year}';
}

class _EditProfileStateMessage extends StatelessWidget {
  const _EditProfileStateMessage({
    required this.loading,
    required this.title,
    required this.message,
    this.onRetry,
  });

  final bool loading;
  final String title;
  final String message;
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 34.h),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          _EditHeader(
            onBack: () => context.popOrGo('/student-dashboard?tab=profile'),
          ),
          Expanded(
            child: Center(
              child: Container(
                width: double.infinity,
                padding: EdgeInsets.symmetric(horizontal: 22.w, vertical: 24.h),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(26.r),
                  border: Border.all(color: AppColors.border),
                  boxShadow: AppDecorations.cardShadow,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Container(
                      width: 50.w,
                      height: 50.w,
                      decoration: BoxDecoration(
                        color: AppColors.primarySurface,
                        borderRadius: BorderRadius.circular(16.r),
                      ),
                      child: loading
                          ? Padding(
                              padding: EdgeInsets.all(13.w),
                              child: CircularProgressIndicator(
                                strokeWidth: 2.4,
                                color: AppColors.primary,
                              ),
                            )
                          : Icon(
                              Icons.wifi_off_rounded,
                              color: AppColors.primaryDark,
                              size: 24.sp,
                            ),
                    ),
                    SizedBox(height: 16.h),
                    Text(
                      title,
                      style: AppTextStyles.poppins(
                        size: 18.sp,
                        weight: FontWeight.w800,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      message,
                      style: AppTextStyles.poppins(
                        size: 13.sp,
                        color: AppColors.textSecondary,
                        height: 1.45,
                      ),
                    ),
                    if (onRetry != null) ...<Widget>[
                      SizedBox(height: 16.h),
                      TextButton.icon(
                        onPressed: onRetry,
                        icon: Icon(Icons.refresh_rounded, size: 18.sp),
                        label: Text(
                          'Reintentar',
                          style: AppTextStyles.poppins(
                            size: 13.sp,
                            weight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

String _fullName(StudentProfileData profile) {
  final String name = '${profile.firstName} ${profile.lastName}'.trim();
  return name.isEmpty ? 'Estudiante UAM' : name;
}

String _initials(StudentProfileData profile) {
  final String firstName = profile.firstName.trim();
  final String lastName = profile.lastName.trim();
  final String first = firstName.isNotEmpty ? firstName[0] : 'U';
  final String second = lastName.isNotEmpty ? lastName[0] : '';
  return '$first$second'.toUpperCase();
}

String _cleanError(Object error) {
  final message = error.toString().replaceFirst('Exception: ', '').trim();
  return message.isEmpty ? 'No se pudo cargar tu perfil.' : message;
}
