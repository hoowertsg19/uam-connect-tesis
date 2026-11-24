import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

class StudentAccountSecurityScreen extends ConsumerStatefulWidget {
  const StudentAccountSecurityScreen({super.key});
  @override
  ConsumerState<StudentAccountSecurityScreen> createState() =>
      _StudentAccountSecurityScreenState();
}

class _StudentAccountSecurityScreenState
    extends ConsumerState<StudentAccountSecurityScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  bool _hideCurrent = true, _hideNew = true, _hideConfirm = true;

  @override
  void dispose() {
    _current.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    try {
      await ref
          .read(companySecurityServiceProvider)
          .updatePassword(
            currentPassword: _current.text,
            newPassword: _password.text,
          );
      if (mounted) {
        context.go('/login');
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Tu nueva contraseña está lista. Inicia sesión para continuar.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
          .clamp(84.0, 164.0),
      flexibleSpace: SectionBackdrop(
        figure: SectionFigure.settings,
        child: const SizedBox.expand(),
      ),
      title: Text('Contraseña', softWrap: true, style: AppTextStyles.pageTitle),
      leading: BackButton(
        onPressed: () => context.popOrGo('/student-settings'),
      ),
    ),
    body: StudentDetailContent(
      maxWidth: 720,
      child: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: SafeArea(
          child: Form(
            key: _form,
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: AppColors.primarySurface,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.lock_person_outlined,
                        color: AppColors.primary,
                        size: 30,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Un acceso sólo para ti',
                        style: AppTextStyles.heading2,
                      ),
                      const SizedBox(height: 7),
                      const Text(
                        'Elige una contraseña distinta a la que usas en otros servicios. Al cambiarla volverás a iniciar sesión.',
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                TextFormField(
                  key: const ValueKey('current-password'),
                  controller: _current,
                  obscureText: _hideCurrent,
                  autofillHints: const [AutofillHints.password],
                  decoration: InputDecoration(
                    labelText: 'Contraseña actual',
                    suffixIcon: IconButton(
                      tooltip: _hideCurrent
                          ? 'Mostrar contraseña'
                          : 'Ocultar contraseña',
                      onPressed: () =>
                          setState(() => _hideCurrent = !_hideCurrent),
                      icon: Icon(
                        _hideCurrent
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                    ),
                  ),
                  validator: (value) => value == null || value.isEmpty
                      ? 'Ingresa tu contraseña actual.'
                      : null,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  key: const ValueKey('new-password'),
                  controller: _password,
                  obscureText: _hideNew,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: InputDecoration(
                    labelText: 'Nueva contraseña',
                    suffixIcon: IconButton(
                      tooltip: _hideNew
                          ? 'Mostrar contraseña'
                          : 'Ocultar contraseña',
                      onPressed: () => setState(() => _hideNew = !_hideNew),
                      icon: Icon(
                        _hideNew
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                    ),
                    helperText:
                        '8 a 128 caracteres, mayúscula, número y símbolo.',
                  ),
                  validator: (value) =>
                      value == null ||
                          !RegExp(
                            r'^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$',
                          ).hasMatch(value)
                      ? 'La contraseña no cumple los requisitos.'
                      : null,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  key: const ValueKey('confirm-password'),
                  controller: _confirm,
                  obscureText: _hideConfirm,
                  decoration: InputDecoration(
                    labelText: 'Confirmar contraseña',
                    suffixIcon: IconButton(
                      tooltip: _hideConfirm
                          ? 'Mostrar contraseña'
                          : 'Ocultar contraseña',
                      onPressed: () =>
                          setState(() => _hideConfirm = !_hideConfirm),
                      icon: Icon(
                        _hideConfirm
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                    ),
                  ),
                  validator: (value) => value != _password.text
                      ? 'Las contraseñas no coinciden.'
                      : null,
                ),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: Text(
                    _busy ? 'Actualizando...' : 'Actualizar contraseña',
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Después de actualizarla, inicia sesión nuevamente.',
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
