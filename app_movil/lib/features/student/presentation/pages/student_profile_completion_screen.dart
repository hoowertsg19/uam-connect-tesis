import 'package:bolsa_trabajo_uam/core/services/profile_photo_picker.dart';
import 'package:bolsa_trabajo_uam/core/widgets/recovered_profile_photo_dialog.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/services/cv_selection.dart';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_language_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_profile_photo.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_profile_completion.dart';

class StudentProfileCompletionScreen extends ConsumerStatefulWidget {
  const StudentProfileCompletionScreen({super.key});

  @override
  ConsumerState<StudentProfileCompletionScreen> createState() =>
      _StudentProfileCompletionScreenState();
}

class _StudentProfileCompletionScreenState
    extends ConsumerState<StudentProfileCompletionScreen> {
  static const List<String> _availabilityOptions = <String>[
    'Inmediata',
    'En 2 semanas',
    'En 1 mes',
    'Flexible',
  ];

  final TextEditingController _cityController = TextEditingController();
  List<StudentLanguageSelection> _selectedLanguages =
      <StudentLanguageSelection>[];
  String _availability = '';
  bool _isSaving = false;
  bool _hasSeededFields = false;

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

  Future<void> _pickPhoto() async {
    if (_isSaving) return;
    final token = ref.read(sessionProvider).asData?.value;
    final account = token == null ? null : sessionAccountIdFromToken(token);
    if (account == null) return;
    bool current() =>
        mounted && ref.read(sessionProvider).asData?.value == token;
    setState(() => _isSaving = true);
    try {
      final picked = await ProfilePhotoPicker.instance.select(
        owner: account,
        target: ProfilePhotoTarget.participant,
        source: ImageSource.gallery,
        confirmRecovered: () async =>
            current() && await confirmRecoveredProfilePhoto(context),
      );
      if (picked == null || !current()) return;
      await ref
          .read(studentProfileProvider.notifier)
          .uploadProfilePicture(picked);
      if (mounted && current()) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Tu nueva foto ya aparece en el perfil.'),
          ),
        );
      }
    } catch (error) {
      if (mounted && current()) {
        final message = error is FormatException
            ? error.message
            : 'No se pudo actualizar tu foto.';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(message)));
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _pickCv() async {
    final token = ref.read(sessionProvider).asData?.value;
    if (token == null || token.isEmpty || _isSaving) return;
    bool current() =>
        mounted && ref.read(sessionProvider).asData?.value == token;
    SelectedCv? file;
    try {
      file = await pickCv();
    } catch (error) {
      if (mounted && current()) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              error is FormatException
                  ? error.message
                  : 'No se pudo seleccionar el CV.',
            ),
          ),
        );
      }
      return;
    }
    final selected = file;
    if (selected == null || !current()) return;
    await _runProfileAction(
      () => ref
          .read(studentProfileProvider.notifier)
          .uploadCv(bytes: selected.bytes, fileName: selected.name),
      successMessage: 'Este CV se usará en tus próximas postulaciones.',
    );
  }

  Future<void> _savePreferences() async {
    final StudentProfileData? profile = ref.read(studentProfileProvider).value;
    final missingReasons = missingInitialProfileInputReasons(
      hasPhoto: profile?.hasPhoto == true,
      preferredCity: _cityController.text,
      availability: _availability,
      languages: _selectedLanguages,
    );
    if (missingReasons.isNotEmpty) {
      _showMissingInitialProfileReasons(missingReasons);
      return;
    }

    await _runProfileAction(
      () => ref
          .read(studentProfileProvider.notifier)
          .updateProfile(
            preferredCity: _cityController.text.trim(),
            availability: _availability,
            languages: _selectedLanguages,
          ),
      successMessage: 'Perfil inicial listo.',
      onSuccess: _goToDashboardAfterInitialSave,
    );
  }

  void _showMissingInitialProfileReasons(List<String> reasons) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Antes de continuar: ${reasons.join(', ')}.'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _goToDashboardAfterInitialSave() {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Perfil inicial listo.')));
    context.go('/student-dashboard');
  }

  Future<void> _runProfileAction(
    Future<void> Function() action, {
    required String successMessage,
    VoidCallback? onSuccess,
  }) async {
    if (_isSaving) return;
    setState(() => _isSaving = true);
    try {
      await action();
      if (!mounted) return;
      if (onSuccess != null) {
        onSuccess();
      } else {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(successMessage)));
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No se pudo actualizar tu perfil.')),
      );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(studentProfileProvider);
    final profile = profileAsync.value;
    if (profile != null) _seedFields(profile);

    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: AppColors.background,
        body: StudentDetailContent(
          maxWidth: 800,
          child: SafeArea(
            child: CustomScrollView(
              physics: const BouncingScrollPhysics(),
              slivers: <Widget>[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 34.h),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          'Completa tu perfil',
                          style: AppTextStyles.poppins(
                            size: 30.sp,
                            weight: FontWeight.w800,
                            height: 1.06,
                          ),
                        ),
                        SizedBox(height: 8.h),
                        Text(
                          'Haz que postular sea mas rapido y que tus matches tengan mejor contexto.',
                          style: AppTextStyles.body.copyWith(
                            color: AppColors.textSecondary,
                          ),
                        ),
                        SizedBox(height: 22.h),
                        if (profileAsync.isLoading && profile == null)
                          const ContentSkeleton(
                            layout: SkeletonLayout.form,
                            scrollable: false,
                            padding: EdgeInsets.zero,
                          )
                        else ...<Widget>[
                          _ProfileHero(profile: profile),
                          SizedBox(height: 18.h),
                          _ActionCard(
                            icon: Icons.photo_camera_rounded,
                            title: profile?.hasPhoto == true
                                ? 'Foto lista'
                                : 'Agregar foto',
                            subtitle:
                                'Una imagen clara ayuda a completar tu identidad profesional.',
                            actionLabel: profile?.hasPhoto == true
                                ? 'Cambiar'
                                : 'Subir',
                            onTap: _pickPhoto,
                          ),
                          SizedBox(height: 12.h),
                          _ActionCard(
                            icon: Icons.description_rounded,
                            title: profile?.hasCv == true
                                ? 'CV cargado'
                                : 'Subir CV',
                            subtitle:
                                'PDF, DOCX, JPG, JPEG o PNG de hasta 5 MB.',
                            actionLabel: profile?.hasCv == true
                                ? 'Reemplazar'
                                : 'Subir CV',
                            onTap: _pickCv,
                          ),
                          SizedBox(height: 18.h),
                          _FieldCard(
                            title: 'Idiomas',
                            child: _LanguageSection(
                              selectedLanguages: _selectedLanguages,
                              isSelected: _isLanguageSelected,
                              onAdd: _addLanguage,
                              onRemove: _removeLanguage,
                              onLevelChanged: _changeLanguageLevel,
                            ),
                          ),
                          SizedBox(height: 18.h),
                          _FieldCard(
                            title: 'Preferencias rapidas',
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                DepartmentLocationField(
                                  controller: _cityController,
                                  itemBuilder: (context, city) => ListTile(
                                    dense: true,
                                    title: Text(
                                      city,
                                      style: AppTextStyles.poppins(size: 13.sp),
                                    ),
                                  ),
                                  onSelected: (city) {
                                    _cityController.text = city;
                                    FocusScope.of(context).unfocus();
                                  },
                                  builder: (context, controller, focusNode) {
                                    return TextField(
                                      controller: controller,
                                      focusNode: focusNode,
                                      decoration: InputDecoration(
                                        hintText:
                                            'Departamento preferido, ej. Managua',
                                        hintStyle: AppTextStyles.poppins(
                                          size: 13.sp,
                                          color: AppColors.textSecondary,
                                        ),
                                        filled: true,
                                        fillColor: AppColors.background,
                                        border: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            16.r,
                                          ),
                                          borderSide: BorderSide(
                                            color: AppColors.border,
                                          ),
                                        ),
                                        enabledBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            16.r,
                                          ),
                                          borderSide: BorderSide(
                                            color: AppColors.border,
                                          ),
                                        ),
                                      ),
                                    );
                                  },
                                ),
                                SizedBox(height: 14.h),
                                Wrap(
                                  spacing: 8.w,
                                  runSpacing: 8.h,
                                  children: _availabilityOptions.map((option) {
                                    final bool selected =
                                        option == _availability;
                                    return GestureDetector(
                                      onTap: () => setState(
                                        () => _availability = option,
                                      ),
                                      child: Container(
                                        padding: EdgeInsets.symmetric(
                                          horizontal: 12.w,
                                          vertical: 9.h,
                                        ),
                                        decoration: BoxDecoration(
                                          color: selected
                                              ? AppColors.primary
                                              : AppColors.primarySurface,
                                          borderRadius: BorderRadius.circular(
                                            999.r,
                                          ),
                                        ),
                                        child: Text(
                                          option,
                                          style: AppTextStyles.poppins(
                                            size: 12.sp,
                                            weight: FontWeight.w700,
                                            color: selected
                                                ? Colors.white
                                                : AppColors.primaryDark,
                                          ),
                                        ),
                                      ),
                                    );
                                  }).toList(),
                                ),
                              ],
                            ),
                          ),
                          SizedBox(height: 18.h),
                          SizedBox(
                            width: double.infinity,
                            height: 54.h,
                            child: ElevatedButton(
                              onPressed: _isSaving ? null : _savePreferences,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: Colors.white,
                                disabledBackgroundColor: AppColors.buttonGrey,
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(18.r),
                                ),
                              ),
                              child: _isSaving
                                  ? SizedBox(
                                      width: 20.w,
                                      height: 20.w,
                                      child: const CircularProgressIndicator(
                                        color: Colors.white,
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : Text(
                                      'Guardar perfil',
                                      style: AppTextStyles.poppins(
                                        size: 15.sp,
                                        weight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                    ),
                            ),
                          ),
                        ],
                      ],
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

class _ProfileHero extends StatelessWidget {
  const _ProfileHero({required this.profile});

  final StudentProfileData? profile;

  @override
  Widget build(BuildContext context) {
    final String initials = _initials(profile);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        gradient: AppDecorations.primaryGradient,
        borderRadius: BorderRadius.circular(28.r),
        boxShadow: AppDecorations.glowShadow,
      ),
      child: Row(
        children: <Widget>[
          StudentProfilePhoto(
            radius: 30.r,
            backgroundColor: Colors.white.withValues(alpha: 0.18),
            foregroundColor: Colors.white,
            imageUrl: profile?.profilePictureUrl,
            initials: initials,
          ),
          SizedBox(width: 14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  '${profile?.firstName ?? 'Perfil'} ${profile?.lastName ?? 'UAM'}'
                      .trim(),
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
                  profile?.major ?? 'Perfil academico',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    color: Colors.white.withValues(alpha: 0.82),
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

String _initials(StudentProfileData? profile) {
  final String firstName = profile?.firstName.trim() ?? '';
  final String lastName = profile?.lastName.trim() ?? '';
  final String first = firstName.isNotEmpty ? firstName[0] : 'U';
  final String second = lastName.isNotEmpty ? lastName[0] : '';
  return '$first$second'.toUpperCase();
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: <Widget>[
          Container(
            width: 44.w,
            height: 44.w,
            decoration: BoxDecoration(
              color: AppColors.primarySurface,
              borderRadius: BorderRadius.circular(14.r),
            ),
            child: Icon(icon, color: AppColors.primaryDark, size: 22.sp),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 15.sp,
                    weight: FontWeight.w800,
                  ),
                ),
                SizedBox(height: 3.h),
                Text(
                  subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 11.5.sp,
                    color: AppColors.textSecondary,
                    height: 1.25,
                  ),
                ),
              ],
            ),
          ),
          TextButton(onPressed: onTap, child: Text(actionLabel)),
        ],
      ),
    );
  }
}

class _LanguageSection extends StatelessWidget {
  const _LanguageSection({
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
          'Selecciona los idiomas que hablas y tu nivel.',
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
            return _LanguageChip(
              option: option,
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

class _LanguageChip extends StatelessWidget {
  const _LanguageChip({
    required this.option,
    required this.selected,
    required this.onTap,
  });

  final StudentLanguageOption option;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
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
              option.label,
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

class _FieldCard extends StatelessWidget {
  const _FieldCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22.r),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            title,
            style: AppTextStyles.poppins(size: 16.sp, weight: FontWeight.w800),
          ),
          SizedBox(height: 14.h),
          child,
        ],
      ),
    );
  }
}
