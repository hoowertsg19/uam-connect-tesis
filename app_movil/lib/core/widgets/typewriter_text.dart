import 'dart:async';
import 'package:flutter/material.dart';

class TypewriterText extends StatefulWidget {
  const TypewriterText({
    super.key,
    required this.text,
    required this.style,
    this.textAlign,
    this.charactersPerSecond = 36,
    this.startDelay = 0,
  });

  final String text;
  final TextStyle style;
  final TextAlign? textAlign;
  final int charactersPerSecond;
  final int startDelay;

  @override
  State<TypewriterText> createState() => _TypewriterTextState();
}

class _TypewriterTextState extends State<TypewriterText> {
  Timer? _startTimer;
  Timer? _typingTimer;
  int _visibleCharacters = 0;

  @override
  void initState() {
    super.initState();
    _scheduleTyping();
  }

  @override
  void didUpdateWidget(covariant TypewriterText oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.text != widget.text ||
        oldWidget.charactersPerSecond != widget.charactersPerSecond ||
        oldWidget.startDelay != widget.startDelay) {
      _resetTyping();
    }
  }

  @override
  void dispose() {
    _startTimer?.cancel();
    _typingTimer?.cancel();
    super.dispose();
  }

  void _resetTyping() {
    _startTimer?.cancel();
    _typingTimer?.cancel();
    setState(() {
      _visibleCharacters = 0;
    });
    _scheduleTyping();
  }

  void _scheduleTyping() {
    _startTimer = Timer(
      Duration(milliseconds: widget.startDelay),
      _startTyping,
    );
  }

  void _startTyping() {
    final int totalLength = widget.text.length;
    if (totalLength == 0) {
      return;
    }

    final int safeCharactersPerSecond = widget.charactersPerSecond <= 0
        ? 1
        : widget.charactersPerSecond;
    final Duration stepDuration = Duration(
      milliseconds: (1000 / safeCharactersPerSecond).round(),
    );

    _typingTimer = Timer.periodic(stepDuration, (Timer timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }

      setState(() {
        _visibleCharacters++;
      });

      if (_visibleCharacters >= totalLength) {
        timer.cancel();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final int safeVisibleCharacters = _visibleCharacters
        .clamp(0, widget.text.length)
        .toInt();
    final String visibleText = widget.text.substring(0, safeVisibleCharacters);

    return Text(visibleText, textAlign: widget.textAlign, style: widget.style);
  }
}
