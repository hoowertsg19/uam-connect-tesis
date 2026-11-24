import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image/image.dart' as image;

class CompanyLogoCropDialog extends StatefulWidget {
  const CompanyLogoCropDialog({super.key, required this.source});

  final image.Image source;

  @override
  State<CompanyLogoCropDialog> createState() => _CompanyLogoCropDialogState();
}

class _CompanyLogoCropDialogState extends State<CompanyLogoCropDialog> {
  late final _preview = image.encodeJpg(
    _fitSquare(widget.source, 480),
    quality: 85,
  );
  int _turns = 0;
  int _zoom = 0;
  double _horizontal = .5;
  double _vertical = .5;

  int get _width => _turns.isEven ? widget.source.width : widget.source.height;
  int get _height => _turns.isEven ? widget.source.height : widget.source.width;

  // La misma región entera se usa para dibujar la vista previa y exportar.
  Rect get _crop {
    final side = math.max(
      1,
      (math.min(_width, _height) / (1 + _zoom * .2)).round(),
    );
    return Rect.fromLTWH(
      ((_width - side) * _horizontal).roundToDouble(),
      ((_height - side) * _vertical).roundToDouble(),
      side.toDouble(),
      side.toDouble(),
    );
  }

  static image.Image _fitSquare(image.Image source, int limit) {
    final longest = math.max(source.width, source.height);
    if (longest <= limit) return source;
    return source.width >= source.height
        ? image.copyResize(source, width: limit)
        : image.copyResize(source, height: limit);
  }

  void _rotate(int step) {
    setState(() {
      _turns = (_turns + step) % 4;
      final oldHorizontal = _horizontal;
      _horizontal = step > 0 ? 1 - _vertical : _vertical;
      _vertical = step > 0 ? oldHorizontal : 1 - oldHorizontal;
    });
  }

  void _apply() {
    final crop = _crop;
    final oriented = _turns == 0
        ? widget.source
        : image.copyRotate(widget.source, angle: _turns * 90);
    final cropped = image.copyCrop(
      oriented,
      x: crop.left.toInt(),
      y: crop.top.toInt(),
      width: crop.width.toInt(),
      height: crop.height.toInt(),
    );
    Navigator.pop(
      context,
      image.encodeJpg(_fitSquare(cropped, 1024), quality: 88),
    );
  }

  Widget _previewBox() => Center(
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 230),
      child: AspectRatio(
        aspectRatio: 1,
        child: LayoutBuilder(
          builder: (context, constraints) {
            final crop = _crop;
            final scale = constraints.maxWidth / crop.width;
            return Semantics(
              image: true,
              label: 'Vista previa del recorte cuadrado',
              child: GestureDetector(
                excludeFromSemantics: true,
                onPanUpdate: (details) => setState(() {
                  final horizontalRoom = (_width - crop.width) * scale;
                  final verticalRoom = (_height - crop.height) * scale;
                  if (horizontalRoom > 0) {
                    _horizontal =
                        (_horizontal - details.delta.dx / horizontalRoom).clamp(
                          0.0,
                          1.0,
                        );
                  }
                  if (verticalRoom > 0) {
                    _vertical = (_vertical - details.delta.dy / verticalRoom)
                        .clamp(0.0, 1.0);
                  }
                }),
                child: ClipRect(
                  child: Stack(
                    children: [
                      Positioned(
                        left: -crop.left * scale,
                        top: -crop.top * scale,
                        width: _width * scale,
                        height: _height * scale,
                        child: RotatedBox(
                          quarterTurns: _turns,
                          child: Image.memory(
                            _preview,
                            fit: BoxFit.fill,
                            excludeFromSemantics: true,
                            gaplessPlayback: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    ),
  );

  Widget _adjust({
    required String label,
    required String value,
    required String decrease,
    required String increase,
    required ValueChanged<int> step,
    IconData minusIcon = Icons.remove,
    IconData plusIcon = Icons.add,
  }) => Row(
    children: [
      Expanded(child: Text('$label · $value')),
      IconButton(
        tooltip: decrease,
        onPressed: () => step(-1),
        icon: Icon(minusIcon),
      ),
      IconButton(
        tooltip: increase,
        onPressed: () => step(1),
        icon: Icon(plusIcon),
      ),
    ],
  );

  @override
  Widget build(BuildContext context) => CallbackShortcuts(
    bindings: {
      const SingleActivator(LogicalKeyboardKey.escape): () =>
          Navigator.pop(context),
    },
    child: AlertDialog(
      title: const Text('Ajustar imagen'),
      insetPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      scrollable: true,
      content: SizedBox(
        width: 350,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox.square(
              dimension: (MediaQuery.sizeOf(context).width - 72).clamp(
                1.0,
                230.0,
              ),
              child: _previewBox(),
            ),
            const SizedBox(height: 8),
            _adjust(
              label: 'Zoom',
              value: '${100 + _zoom * 20} %',
              decrease: 'Alejar recorte',
              increase: 'Acercar recorte',
              step: (step) =>
                  setState(() => _zoom = (_zoom + step).clamp(0, 10)),
            ),
            _adjust(
              label: 'Horizontal',
              value: '${(_horizontal * 100).round()} %',
              decrease: 'Mover recorte a la izquierda',
              increase: 'Mover recorte a la derecha',
              step: (step) => setState(
                () => _horizontal = (_horizontal + step * .1).clamp(0.0, 1.0),
              ),
              minusIcon: Icons.chevron_left,
              plusIcon: Icons.chevron_right,
            ),
            _adjust(
              label: 'Vertical',
              value: '${(_vertical * 100).round()} %',
              decrease: 'Mover recorte hacia arriba',
              increase: 'Mover recorte hacia abajo',
              step: (step) => setState(
                () => _vertical = (_vertical + step * .1).clamp(0.0, 1.0),
              ),
              minusIcon: Icons.keyboard_arrow_up,
              plusIcon: Icons.keyboard_arrow_down,
            ),
            _adjust(
              label: 'Giro',
              value: '${_turns * 90}°',
              decrease: 'Girar a la izquierda',
              increase: 'Girar a la derecha',
              step: _rotate,
              minusIcon: Icons.rotate_left,
              plusIcon: Icons.rotate_right,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          autofocus: true,
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancelar'),
        ),
        FilledButton(onPressed: _apply, child: const Text('Aplicar')),
      ],
    ),
  );
}
