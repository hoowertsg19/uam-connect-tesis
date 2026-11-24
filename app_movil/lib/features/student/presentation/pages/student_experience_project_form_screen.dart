import '../widgets/student_detail_content.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_experience_project_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';

class StudentExperienceProjectFormScreen extends ConsumerStatefulWidget {
  const StudentExperienceProjectFormScreen({super.key, this.initialProject});

  final StudentExperienceProject? initialProject;

  @override
  ConsumerState<StudentExperienceProjectFormScreen> createState() =>
      _StudentExperienceProjectFormScreenState();
}

class _StudentExperienceProjectFormScreenState
    extends ConsumerState<StudentExperienceProjectFormScreen> {
  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _organizationController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();
  final TextEditingController _skillController = TextEditingController();
  final TextEditingController _projectUrlController = TextEditingController();
  final TextEditingController _locationController = TextEditingController();

  String _type = studentExperienceProjectTypeOptions.first.code;
  DateTime? _startDate;
  DateTime? _endDate;
  bool _isCurrent = false;
  bool _isSaving = false;
  bool _isDeleting = false;
  String? _errorText;
  List<String> _skills = <String>[];
  String _modality = '';

  bool get _isEditing => widget.initialProject != null;

  @override
  void initState() {
    super.initState();
    final project = widget.initialProject;
    if (project == null) return;

    _type = isKnownStudentExperienceProjectType(project.type)
        ? project.type
        : studentExperienceProjectTypeOptions.first.code;
    _titleController.text = project.title;
    _organizationController.text = project.organization;
    _descriptionController.text = project.description;
    _projectUrlController.text = project.projectUrl ?? '';
    final parsedLocation = _splitLocationAndModality(project.location);
    _locationController.text = parsedLocation.location;
    _modality = _typeSupportsModality(_type) ? parsedLocation.modality : '';
    _startDate = project.startDate.millisecondsSinceEpoch == 0
        ? null
        : project.startDate;
    _endDate = project.endDate;
    _isCurrent = project.isCurrent;
    _skills = List<String>.from(project.skills);
  }

  @override
  void dispose() {
    _titleController.dispose();
    _organizationController.dispose();
    _descriptionController.dispose();
    _skillController.dispose();
    _projectUrlController.dispose();
    _locationController.dispose();
    super.dispose();
  }

  Future<void> _pickStartDate() async {
    final picked = await _pickDate(initialDate: _startDate);
    if (picked == null) return;
    setState(() {
      _startDate = picked;
      if (_endDate != null && picked.isAfter(_endDate!)) {
        _endDate = null;
      }
    });
  }

  Future<void> _pickEndDate() async {
    final picked = await _pickDate(initialDate: _endDate ?? _startDate);
    if (picked == null) return;
    setState(() => _endDate = picked);
  }

  Future<DateTime?> _pickDate({DateTime? initialDate}) {
    final now = DateTime.now();
    return showDatePicker(
      context: context,
      initialDate: initialDate ?? DateTime(now.year, now.month),
      firstDate: DateTime(1980),
      lastDate: DateTime(now.year + 5, 12, 31),
      helpText: 'Selecciona una fecha',
      cancelText: 'Cancelar',
      confirmText: 'Elegir',
    );
  }

  void _addSkill() {
    final skill = _skillController.text.trim();
    if (skill.isEmpty) return;
    final key = skill.toLowerCase();

    setState(() {
      _errorText = null;
      if (_skills.any((item) => item.toLowerCase() == key)) {
        _skillController.clear();
        return;
      }
      if (_skills.length >= 12) {
        _errorText = 'Máximo 12 habilidades.';
        return;
      }
      if (skill.length > 40) {
        _errorText = 'Cada habilidad debe ser corta.';
        return;
      }
      _skills = <String>[..._skills, skill];
      _skillController.clear();
    });
  }

  void _removeSkill(String skill) {
    setState(() {
      _skills = _skills.where((item) => item != skill).toList();
    });
  }

  String? _validate() {
    final title = _titleController.text.trim();
    final organization = _organizationController.text.trim();
    final description = _descriptionController.text.trim();
    final location = _composedLocation().trim();
    final projectUrl = _projectUrlController.text.trim();

    if (_type.trim().isEmpty) return 'Tipo es obligatorio.';
    if (title.isEmpty) return 'Título es obligatorio.';
    if (organization.isEmpty) return 'Organización es obligatoria.';
    if (_startDate == null) return 'Fecha de inicio es obligatoria.';
    if (description.isEmpty) return 'Descripción es obligatoria.';
    if (title.length > 120) return 'Título no debe superar 120 caracteres.';
    if (organization.length > 120) {
      return 'Organización no debe superar 120 caracteres.';
    }
    if (description.length > 1000) {
      return 'Descripción no debe superar 1000 caracteres.';
    }
    if (location.length > 120) {
      return 'Ubicación no debe superar 120 caracteres.';
    }
    if (projectUrl.length > 500) {
      return 'Link no debe superar 500 caracteres.';
    }
    if (projectUrl.isNotEmpty && !_isValidUrl(projectUrl)) {
      return 'Link inválido.';
    }
    if (_skills.length > 12) return 'Máximo 12 habilidades.';
    if (_skills.any((skill) => skill.length > 40)) {
      return 'Cada habilidad debe ser corta.';
    }
    if (!_isCurrent && _endDate != null && _startDate!.isAfter(_endDate!)) {
      return 'La fecha de inicio no puede ser posterior a la fecha de finalización.';
    }
    return null;
  }

  bool _isValidUrl(String value) {
    final uri = Uri.tryParse(value);
    if (uri == null || uri.host.isEmpty) return false;
    return uri.scheme == 'http' || uri.scheme == 'https';
  }

  Future<void> _save() async {
    if (_isSaving || _isDeleting) return;
    FocusScope.of(context).unfocus();
    final validationError = _validate();
    if (validationError != null) {
      setState(() => _errorText = validationError);
      return;
    }

    setState(() {
      _isSaving = true;
      _errorText = null;
    });

    try {
      final current = ref.read(studentProfileProvider).value;
      final initial = widget.initialProject;
      final input = StudentExperienceProject(
        id: initial?.id ?? '',
        type: _type,
        title: _titleController.text.trim(),
        organization: _organizationController.text.trim(),
        startDate: _startDate!,
        endDate: _isCurrent ? null : _endDate,
        isCurrent: _isCurrent,
        description: _descriptionController.text.trim(),
        skills: _skills,
        projectUrl: _nullableTrim(_projectUrlController.text),
        location: _nullableTrim(_composedLocation()),
        sortOrder:
            initial?.sortOrder ?? current?.experienceProjects.length ?? 0,
        createdAt: initial?.createdAt,
        updatedAt: initial?.updatedAt,
      );

      if (_isEditing) {
        await ref
            .read(studentProfileProvider.notifier)
            .updateExperienceProject(initial!.id, input);
      } else {
        await ref
            .read(studentProfileProvider.notifier)
            .createExperienceProject(input);
      }

      if (!mounted) return;
      _showSnack(
        _isEditing
            ? 'Experiencia o proyecto actualizado.'
            : 'Experiencia o proyecto agregado.',
      );
      _closeForm();
    } catch (error) {
      if (!mounted) return;
      setState(() => _errorText = _cleanError(error));
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _confirmDelete() async {
    if (!_isEditing || _isSaving || _isDeleting) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Eliminar registro'),
        content: const Text(
          'Esta experiencia o proyecto se eliminará de tu perfil. Esta acción no se puede deshacer.',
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
    if (confirmed != true) return;

    setState(() {
      _isDeleting = true;
      _errorText = null;
    });

    try {
      await ref
          .read(studentProfileProvider.notifier)
          .deleteExperienceProject(widget.initialProject!.id);
      if (!mounted) return;
      _showSnack('Experiencia o proyecto eliminado.');
      _closeForm();
    } catch (error) {
      if (!mounted) return;
      setState(() => _errorText = _cleanError(error));
    } finally {
      if (mounted) setState(() => _isDeleting = false);
    }
  }

  String? _nullableTrim(String value) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  String _composedLocation() {
    final location = _locationController.text.trim();
    if (!_typeSupportsModality(_type) || _modality.trim().isEmpty) {
      return location;
    }
    if (location.isEmpty) return _modality.trim();
    return '$location · ${_modality.trim()}';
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

  void _closeForm() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/student-profile-edit');
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = _isEditing
        ? 'Editar experiencia o proyecto'
        : 'Agregar experiencia o proyecto';

    return Scaffold(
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
                      _FormHeader(title: title),
                      SizedBox(height: 20.h),
                      _FormCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            _TypeSelector(
                              selectedType: _type,
                              onSelected: (value) {
                                setState(() {
                                  _type = value;
                                  if (!_typeSupportsModality(value)) {
                                    _modality = '';
                                  }
                                });
                              },
                            ),
                            SizedBox(height: 18.h),
                            _ProjectTextField(
                              controller: _titleController,
                              label: 'Título / Rol / Nombre del proyecto',
                              hintText: 'Ej. Consultoria academica',
                              icon: Icons.badge_outlined,
                              maxLength: 120,
                            ),
                            SizedBox(height: 14.h),
                            _ProjectTextField(
                              controller: _organizationController,
                              label: 'Organización / Institución / Empresa',
                              hintText: 'Ej. Universidad Americana',
                              icon: Icons.apartment_rounded,
                              maxLength: 120,
                            ),
                            SizedBox(height: 14.h),
                            _DatePickers(
                              startDate: _startDate,
                              endDate: _endDate,
                              isCurrent: _isCurrent,
                              onPickStart: _pickStartDate,
                              onPickEnd: _pickEndDate,
                              onCurrentChanged: (value) {
                                setState(() {
                                  _isCurrent = value;
                                  if (value) _endDate = null;
                                });
                              },
                            ),
                            SizedBox(height: 14.h),
                            _ProjectTextField(
                              controller: _descriptionController,
                              label: 'Descripción',
                              hintText:
                                  'Cuenta qué hiciste, qué aprendiste o qué resultado lograste.',
                              icon: Icons.subject_rounded,
                              maxLength: 1000,
                              minLines: 4,
                              maxLines: 7,
                            ),
                            SizedBox(height: 14.h),
                            _SkillsInput(
                              controller: _skillController,
                              skills: _skills,
                              onAdd: _addSkill,
                              onRemove: _removeSkill,
                            ),
                            SizedBox(height: 14.h),
                            _ProjectTextField(
                              controller: _projectUrlController,
                              label: 'Link de evidencia o portafolio',
                              hintText: 'https://...',
                              icon: Icons.link_rounded,
                              maxLength: 500,
                              keyboardType: TextInputType.url,
                            ),
                            SizedBox(height: 14.h),
                            _LocationTypeAheadField(
                              controller: _locationController,
                            ),
                            if (_typeSupportsModality(_type)) ...<Widget>[
                              SizedBox(height: 14.h),
                              _ModalityPicker(
                                selected: _modality,
                                onSelected: (value) {
                                  setState(() {
                                    _modality = _modality == value ? '' : value;
                                  });
                                },
                              ),
                            ],
                            if (_errorText != null) ...<Widget>[
                              SizedBox(height: 16.h),
                              _InlineError(message: _errorText!),
                            ],
                            SizedBox(height: 20.h),
                            _PrimarySaveButton(
                              saving: _isSaving,
                              label: _isEditing ? 'Guardar cambios' : 'Agregar',
                              onPressed: _save,
                            ),
                            if (_isEditing) ...<Widget>[
                              SizedBox(height: 12.h),
                              _DeleteButton(
                                deleting: _isDeleting,
                                onPressed: _confirmDelete,
                              ),
                            ],
                          ],
                        ),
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

class _FormHeader extends StatelessWidget {
  const _FormHeader({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _RoundIconButton(
          tooltip: 'Volver',
          icon: Icons.arrow_back_rounded,
          onTap: () => context.canPop()
              ? context.pop()
              : context.go('/student-profile-edit'),
        ),
        SizedBox(width: 14.w),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(title, style: AppTextStyles.heading1),
              SizedBox(height: 4.h),
              Text(
                'Construye esta sección como un perfil profesional temprano.',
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

class _FormCard extends StatelessWidget {
  const _FormCard({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 18.h),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(28.r),
        border: Border.all(color: AppColors.border),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: child,
    );
  }
}

class _TypeSelector extends StatelessWidget {
  const _TypeSelector({required this.selectedType, required this.onSelected});

  final String selectedType;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _FieldLabel(label: 'Tipo'),
        SizedBox(height: 10.h),
        Wrap(
          spacing: 8.w,
          runSpacing: 8.h,
          children: studentExperienceProjectTypeOptions.map((option) {
            final selected = option.code == selectedType;
            return StudentDetailAction(
              onTap: () => onSelected(option.code),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 10.h),
                decoration: BoxDecoration(
                  color: selected ? AppColors.primary : AppColors.background,
                  borderRadius: BorderRadius.circular(16.r),
                  border: Border.all(
                    color: selected ? AppColors.primary : AppColors.border,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    if (selected) ...<Widget>[
                      Icon(
                        Icons.check_rounded,
                        size: 15.sp,
                        color: Colors.white,
                      ),
                      SizedBox(width: 5.w),
                    ],
                    Text(
                      option.label,
                      style: AppTextStyles.poppins(
                        size: 12.sp,
                        weight: FontWeight.w800,
                        color: selected ? Colors.white : AppColors.primaryDark,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }
}

class _ProjectTextField extends StatelessWidget {
  const _ProjectTextField({
    required this.controller,
    required this.label,
    required this.hintText,
    required this.icon,
    required this.maxLength,
    this.minLines = 1,
    this.maxLines = 1,
    this.keyboardType,
  });

  final TextEditingController controller;
  final String label;
  final String hintText;
  final IconData icon;
  final int maxLength;
  final int minLines;
  final int maxLines;
  final TextInputType? keyboardType;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      minLines: minLines,
      maxLines: maxLines,
      maxLength: maxLength,
      keyboardType: keyboardType,
      style: AppTextStyles.poppins(size: 13.sp),
      decoration: InputDecoration(
        labelText: label,
        hintText: hintText,
        prefixIcon: Icon(icon, size: 19.sp, color: AppColors.primaryDark),
        filled: true,
        fillColor: AppColors.background,
        contentPadding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 13.h),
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
  }
}

class _LocationTypeAheadField extends StatelessWidget {
  const _LocationTypeAheadField({required this.controller});

  final TextEditingController controller;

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
          maxLength: 120,
          style: AppTextStyles.poppins(size: 13.sp),
          decoration: InputDecoration(
            labelText: 'Ubicación',
            hintText: 'Ej. Managua, Nicaragua',
            prefixIcon: Icon(
              Icons.location_on_outlined,
              size: 19.sp,
              color: AppColors.primaryDark,
            ),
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

class _ModalityPicker extends StatelessWidget {
  const _ModalityPicker({required this.selected, required this.onSelected});

  final String selected;
  final ValueChanged<String> onSelected;

  static const List<String> _options = <String>[
    'Presencial',
    'Remoto',
    'Híbrido',
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _FieldLabel(label: 'Modalidad'),
        SizedBox(height: 10.h),
        Wrap(
          spacing: 8.w,
          runSpacing: 8.h,
          children: _options.map((option) {
            final isSelected = selected == option;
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
                    weight: FontWeight.w800,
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

class _DatePickers extends StatelessWidget {
  const _DatePickers({
    required this.startDate,
    required this.endDate,
    required this.isCurrent,
    required this.onPickStart,
    required this.onPickEnd,
    required this.onCurrentChanged,
  });

  final DateTime? startDate;
  final DateTime? endDate;
  final bool isCurrent;
  final VoidCallback onPickStart;
  final VoidCallback onPickEnd;
  final ValueChanged<bool> onCurrentChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _FieldLabel(label: 'Fechas'),
        SizedBox(height: 10.h),
        Row(
          children: <Widget>[
            Expanded(
              child: _DateButton(
                label: 'Inicio',
                value: _formatDate(startDate),
                onTap: onPickStart,
              ),
            ),
            SizedBox(width: 10.w),
            Expanded(
              child: _DateButton(
                label: 'Finalización',
                value: isCurrent ? 'Actualidad' : _formatDate(endDate),
                onTap: isCurrent ? null : onPickEnd,
              ),
            ),
          ],
        ),
        SizedBox(height: 10.h),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          value: isCurrent,
          activeThumbColor: AppColors.primary,
          title: Text(
            'Actualmente participo aquí',
            style: AppTextStyles.poppins(size: 13.sp, weight: FontWeight.w700),
          ),
          onChanged: onCurrentChanged,
        ),
      ],
    );
  }
}

class _DateButton extends StatelessWidget {
  const _DateButton({required this.label, required this.value, this.onTap});

  final String label;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.background,
      borderRadius: BorderRadius.circular(16.r),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16.r),
        child: Container(
          padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16.r),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 10.5.sp,
                  weight: FontWeight.w800,
                  color: AppColors.textSecondary,
                ),
              ),
              SizedBox(height: 5.h),
              Text(
                value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: 12.5.sp,
                  weight: FontWeight.w800,
                  color: onTap == null
                      ? AppColors.textSecondary
                      : AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SkillsInput extends StatelessWidget {
  const _SkillsInput({
    required this.controller,
    required this.skills,
    required this.onAdd,
    required this.onRemove,
  });

  final TextEditingController controller;
  final List<String> skills;
  final VoidCallback onAdd;
  final ValueChanged<String> onRemove;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _FieldLabel(label: 'Competencias, herramientas o aprendizajes'),
        SizedBox(height: 10.h),
        Row(
          children: <Widget>[
            Expanded(
              child: TextField(
                controller: controller,
                maxLength: 40,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => onAdd(),
                decoration: InputDecoration(
                  hintText: 'Ej. Redaccion, investigacion, liderazgo',
                  counterText: '',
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
                ),
              ),
            ),
            SizedBox(width: 10.w),
            IconButton.filled(
              onPressed: onAdd,
              icon: Icon(Icons.add_rounded, size: 20.sp),
              style: IconButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
              ),
            ),
          ],
        ),
        SizedBox(height: 10.h),
        if (skills.isEmpty)
          Text(
            'Puedes agregar hasta 12 elementos relevantes.',
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: AppColors.textSecondary,
            ),
          )
        else
          Wrap(
            spacing: 8.w,
            runSpacing: 8.h,
            children: skills
                .map(
                  (skill) => InputChip(
                    label: Text(skill, overflow: TextOverflow.ellipsis),
                    onDeleted: () => onRemove(skill),
                    deleteIcon: Icon(Icons.close_rounded, size: 16.sp),
                    backgroundColor: AppColors.primarySurface,
                    labelStyle: AppTextStyles.poppins(
                      size: 12.sp,
                      weight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                  ),
                )
                .toList(),
          ),
      ],
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: AppTextStyles.poppins(
        size: 12.sp,
        weight: FontWeight.w800,
        color: AppColors.textSecondary,
      ),
    );
  }
}

class _InlineError extends StatelessWidget {
  const _InlineError({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 11.h),
      decoration: BoxDecoration(
        color: AppColors.error.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(color: AppColors.error.withValues(alpha: 0.22)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            Icons.error_outline_rounded,
            size: 18.sp,
            color: AppColors.error,
          ),
          SizedBox(width: 8.w),
          Expanded(
            child: Text(
              message,
              style: AppTextStyles.poppins(
                size: 12.sp,
                color: AppColors.error,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PrimarySaveButton extends StatelessWidget {
  const _PrimarySaveButton({
    required this.saving,
    required this.label,
    required this.onPressed,
  });

  final bool saving;
  final String label;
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
                label,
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

class _DeleteButton extends StatelessWidget {
  const _DeleteButton({required this.deleting, required this.onPressed});

  final bool deleting;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: TextButton.icon(
        onPressed: deleting ? null : onPressed,
        icon: deleting
            ? SizedBox(
                width: 16.w,
                height: 16.w,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppColors.error,
                ),
              )
            : Icon(Icons.delete_outline_rounded, size: 18.sp),
        label: Text(
          deleting ? 'Eliminando...' : 'Eliminar registro',
          style: AppTextStyles.poppins(size: 13.sp, weight: FontWeight.w800),
        ),
        style: TextButton.styleFrom(foregroundColor: AppColors.error),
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

String _formatDate(DateTime? date) {
  if (date == null) return 'Seleccionar';
  const months = <String>[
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

bool _typeSupportsModality(String type) {
  return switch (type) {
    'INTERNSHIP' || 'PRACTICE' || 'WORK' || 'VOLUNTEERING' || 'OTHER' => true,
    _ => false,
  };
}

({String location, String modality}) _splitLocationAndModality(String? value) {
  final text = value?.trim() ?? '';
  if (text.isEmpty) return (location: '', modality: '');

  const modalities = <String>{'Presencial', 'Remoto', 'Hibrido', 'Híbrido'};
  final parts = text
      .split(RegExp(r'\s+[·•]\s+'))
      .map((part) => part.trim())
      .where((part) => part.isNotEmpty)
      .toList();

  if (parts.length < 2) return (location: text, modality: '');

  final possibleModality = parts.last;
  if (!modalities.contains(possibleModality)) {
    return (location: text, modality: '');
  }

  final normalizedModality = possibleModality == 'Hibrido'
      ? 'Híbrido'
      : possibleModality;
  return (
    location: parts.take(parts.length - 1).join(' · '),
    modality: normalizedModality,
  );
}

String _cleanError(Object error) {
  final message = error.toString().replaceFirst('Exception: ', '').trim();
  return message.isEmpty ? 'No se pudo guardar el registro.' : message;
}
