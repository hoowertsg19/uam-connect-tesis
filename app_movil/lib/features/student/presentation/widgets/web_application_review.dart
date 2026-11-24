import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/cv_selection.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';

class ApplicationCvReview {
  const ApplicationCvReview({this.documentId, this.file});

  final String? documentId;
  final SelectedCv? file;
}

class WebApplicationReview extends ConsumerStatefulWidget {
  const WebApplicationReview({
    super.key,
    required this.profileDocumentId,
    required this.jobTitle,
  });

  final String? profileDocumentId;
  final String jobTitle;

  @override
  ConsumerState<WebApplicationReview> createState() =>
      _WebApplicationReviewState();
}

class _WebApplicationReviewState extends ConsumerState<WebApplicationReview> {
  late final String? _owner;
  SelectedCv? _file;
  String? _error;
  bool _picking = false;
  bool _confirmed = false;

  @override
  void initState() {
    super.initState();
    _owner = ref.read(sessionProvider).asData?.value;
  }

  bool get _current =>
      _owner != null &&
      _owner.isNotEmpty &&
      ref.read(sessionProvider).asData?.value == _owner;

  Future<void> _pick() async {
    if (_picking || !_current) return;
    setState(() {
      _picking = true;
      _error = null;
    });
    try {
      final file = await pickCv();
      if (mounted && _current && file != null) setState(() => _file = file);
    } on FormatException catch (error) {
      if (mounted && _current) setState(() => _error = error.message);
    } catch (_) {
      if (mounted && _current) {
        setState(() => _error = 'No se pudo leer el PDF.');
      }
    } finally {
      if (mounted) setState(() => _picking = false);
    }
  }

  void _confirm() {
    if (_confirmed || !_current) return;
    _confirmed = true;
    final file = _file;
    Navigator.pop(
      context,
      ApplicationCvReview(
        documentId: file == null ? widget.profileDocumentId : null,
        file: file,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (_, next) {
      if (next.asData?.value != _owner) {
        setState(() {
          _file = null;
          _error = null;
        });
      }
    });
    final current = _current;
    final hasProfile = widget.profileDocumentId?.isNotEmpty == true;
    return AlertDialog(
      backgroundColor: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: AppAdaptiveTokens.v2Line),
      ),
      titlePadding: const EdgeInsets.fromLTRB(28, 26, 28, 8),
      contentPadding: const EdgeInsets.fromLTRB(28, 4, 28, 20),
      actionsPadding: const EdgeInsets.fromLTRB(28, 0, 28, 24),
      scrollable: true,
      title: Text(
        '¿Enviar tu postulación?',
        style: AppTextStyles.poppins(
          size: 22,
          weight: FontWeight.w600,
          color: AppAdaptiveTokens.v2Ink,
          height: 1.3,
        ),
      ),
      content: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 460),
        child: current
            ? Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${widget.jobTitle} · Revisa el CV asociado antes de confirmar.',
                    style: AppTextStyles.poppins(
                      size: 14,
                      color: AppAdaptiveTokens.v2Muted,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      const Icon(
                        Icons.lock_outline_rounded,
                        size: 16,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'CV privado · Acceso autorizado',
                          style: AppTextStyles.poppins(
                            size: 13.5,
                            weight: FontWeight.w500,
                            color: AppAdaptiveTokens.v2Action,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppAdaptiveTokens.v2Canvas,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: AppAdaptiveTokens.v2Line),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _file?.name ??
                              (hasProfile
                                  ? 'Se usará el CV de tu perfil.'
                                  : 'Adjunta un CV en PDF, DOCX, JPG, JPEG o PNG de hasta 5 MB.'),
                          style: AppTextStyles.poppins(
                            size: 13.5,
                            weight: FontWeight.w500,
                            color: AppAdaptiveTokens.v2Ink,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'La empresa recibirá los datos de tu perfil y el CV que confirmes aquí.',
                          style: AppTextStyles.poppins(
                            size: 12.5,
                            color: AppAdaptiveTokens.v2Muted,
                            height: 1.4,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Wrap(
                          spacing: 10,
                          runSpacing: 8,
                          children: [
                            OutlinedButton.icon(
                              style: v2SecondaryButtonStyle(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 10,
                                ),
                              ),
                              onPressed: _picking ? null : _pick,
                              icon: const Icon(
                                Icons.picture_as_pdf_outlined,
                                size: 17,
                              ),
                              label: Text(
                                _picking
                                    ? 'Leyendo archivo…'
                                    : 'Seleccionar CV',
                              ),
                            ),
                            if (hasProfile && (_file != null || _error != null))
                              TextButton(
                                onPressed: _picking
                                    ? null
                                    : () => setState(() {
                                        _file = null;
                                        _error = null;
                                      }),
                                child: const Text('Usar el CV del perfil'),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        _error!,
                        style: AppTextStyles.poppins(
                          size: 13,
                          color: AppColors.error,
                          weight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                ],
              )
            : Text(
                'La sesión cambió. Vuelve a abrir la oportunidad para continuar.',
                style: AppTextStyles.poppins(
                  size: 14,
                  color: AppAdaptiveTokens.v2Muted,
                ),
              ),
      ),
      actions: [
        Wrap(
          spacing: 12,
          runSpacing: 10,
          alignment: WrapAlignment.end,
          children: [
            OutlinedButton(
              style: v2SecondaryButtonStyle(),
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              style: v2PrimaryButtonStyle(),
              onPressed:
                  current &&
                      !_picking &&
                      _error == null &&
                      (_file != null || hasProfile)
                  ? _confirm
                  : null,
              child: const Text('Confirmar y enviar'),
            ),
          ],
        ),
      ],
    );
  }
}
