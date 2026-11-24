import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

/// Crossfade de pestañas visitadas: mantiene formularios, filtros y scroll.
/// En cambios rápidos parte de las opacidades actuales, sin saltar a cero.
class RetainedTabStack extends StatefulWidget {
  const RetainedTabStack({
    super.key,
    required this.index,
    required this.count,
    required this.builder,
  });
  final int index;
  final int count;
  final IndexedWidgetBuilder builder;
  @override
  State<RetainedTabStack> createState() => _RetainedTabStackState();
}

class _RetainedTabStackState extends State<RetainedTabStack>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late List<double> _from;
  final _visited = <int>{};
  bool _reduced = false;
  double _direction = 1;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 340),
      value: 1,
    );
    _from = List.generate(widget.count, (i) => i == widget.index ? 1 : 0);
    _visited.add(widget.index);
  }

  double _weight(int index, int target) {
    final p = Curves.easeInOutCubic.transform(_controller.value);
    return _from[index] * (1 - p) + (index == target ? p : 0);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduced = MediaQuery.disableAnimationsOf(context);
    if (_reduced) _controller.value = 1;
  }

  @override
  void didUpdateWidget(RetainedTabStack oldWidget) {
    super.didUpdateWidget(oldWidget);
    assert(widget.count == oldWidget.count);
    if (oldWidget.index == widget.index) return;
    if (!kIsWeb) FocusManager.instance.primaryFocus?.unfocus();
    _from = List.generate(widget.count, (i) => _weight(i, oldWidget.index));
    _direction = widget.index > oldWidget.index ? 1 : -1;
    _visited.add(widget.index);
    if (_reduced) {
      _controller.value = 1;
    } else {
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ClipRect(
    child: Stack(
      fit: StackFit.expand,
      children: [
        for (var i = 0; i < widget.count; i++)
          if (_visited.contains(i))
            KeyedSubtree(
              key: ValueKey(i),
              child: AnimatedBuilder(
                animation: _controller,
                child: ExcludeFocus(
                  excluding: kIsWeb && i != widget.index,
                  child: HeroMode(
                    enabled: i == widget.index,
                    child: widget.builder(context, i),
                  ),
                ),
                builder: (context, child) {
                  final weight = _weight(i, widget.index).clamp(0.0, 1.0);
                  return Offstage(
                    offstage: weight == 0 && i != widget.index,
                    child: TickerMode(
                      enabled: i == widget.index,
                      child: ExcludeSemantics(
                        excluding: i != widget.index,
                        child: IgnorePointer(
                          ignoring: i != widget.index,
                          child: Opacity(
                            opacity: weight,
                            child: Transform.translate(
                              offset: Offset(
                                _reduced ? 0 : 9 * _direction * (1 - weight),
                                0,
                              ),
                              child: child,
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
      ],
    ),
  );
}
