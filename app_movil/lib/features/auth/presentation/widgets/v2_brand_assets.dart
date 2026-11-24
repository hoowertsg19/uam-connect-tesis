import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

/// Activos oficiales de marca UAM Connect reutilizados en Web V2.
///
/// Concentra rutas y políticas de decodificación (`gaplessPlayback` y
/// precarga temprana) para evitar parpadeos al alternar entre vistas
/// compactas y de escritorio.
abstract final class V2BrandAssetPaths {
  static const String secondaryLogo = 'assets/logos/logo_secundario.png';
  static const String businessLogo = 'assets/logos/logo_for_business.png';
  static const String jaguarMark = 'assets/logos/logo.png';
  static const String uamWordmark = 'assets/logos/uamletras.png';

  static const List<String> all = <String>[
    secondaryLogo,
    businessLogo,
    jaguarMark,
    uamWordmark,
  ];
}

/// Precarga en memoria los activos oficiales de marca cuando hay `BuildContext`.
Future<void> precacheV2BrandAssets(BuildContext context) async {
  for (final path in V2BrandAssetPaths.all) {
    try {
      await precacheImage(AssetImage(path), context);
    } catch (error) {
      if (kDebugMode) {
        debugPrint('No se pudo precargar $path: $error');
      }
    }
  }
}

/// Logo horizontal principal UAM Connect con lectura nítida en cabecera y pie.
class V2OfficialLogo extends StatelessWidget {
  const V2OfficialLogo({
    super.key,
    this.width = 112,
    this.height = 56,
    this.fit = BoxFit.cover,
  });

  final double width;
  final double height;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) => Image.asset(
    V2BrandAssetPaths.secondaryLogo,
    width: width,
    height: height,
    fit: fit,
    filterQuality: FilterQuality.medium,
    gaplessPlayback: true,
    excludeFromSemantics: true,
  );
}

/// Logo corporativo "UAM Connect For business" ajustado a su área útil real.
///
/// El archivo fuente es de 500x500 px con margen transparente superior/inferior;
/// compensar ese margen evita que en tarjetas compactas el logotipo se reduzca
/// por debajo de un tamaño legible tras decodificar la imagen.
class V2BusinessLogo extends StatelessWidget {
  const V2BusinessLogo({
    super.key,
    this.width = 220,
    this.height = 100,
    this.compact = false,
  });

  final double width;
  final double height;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    // La marca impresa ocupa ~81% del ancho y ~39% del alto del lienzo cuadrado.
    final canvasSide = (compact ? width / 0.80 : width / 0.82).clamp(
      height,
      width * 1.45,
    );
    return SizedBox(
      width: width,
      height: height,
      child: ClipRect(
        child: OverflowBox(
          maxWidth: canvasSide,
          maxHeight: canvasSide,
          alignment: const Alignment(0, 0.06),
          child: Image.asset(
            V2BrandAssetPaths.businessLogo,
            width: canvasSide,
            height: canvasSide,
            fit: BoxFit.contain,
            filterQuality: FilterQuality.medium,
            gaplessPlayback: true,
            excludeFromSemantics: true,
          ),
        ),
      ),
    );
  }
}

/// Emblema institucional del jaguar UAM Connect.
class V2JaguarMark extends StatelessWidget {
  const V2JaguarMark({super.key, this.size = 112});

  final double size;

  @override
  Widget build(BuildContext context) => Image.asset(
    V2BrandAssetPaths.jaguarMark,
    width: size,
    height: size,
    fit: BoxFit.contain,
    filterQuality: FilterQuality.medium,
    gaplessPlayback: true,
    excludeFromSemantics: true,
  );
}

/// Tipograma oficial "UAM" en color institucional sobre fondo transparente.
class V2UamWordmark extends StatelessWidget {
  const V2UamWordmark({super.key, this.height = 28});

  final double height;

  @override
  Widget build(BuildContext context) => Image.asset(
    V2BrandAssetPaths.uamWordmark,
    height: height,
    fit: BoxFit.contain,
    filterQuality: FilterQuality.medium,
    gaplessPlayback: true,
    excludeFromSemantics: true,
  );
}

/// Precarga una sola vez los logos V2 sin alterar el árbol de foco ni el layout.
class V2BrandPreloader extends StatefulWidget {
  const V2BrandPreloader({super.key, required this.child});

  final Widget child;

  @override
  State<V2BrandPreloader> createState() => _V2BrandPreloaderState();
}

class _V2BrandPreloaderState extends State<V2BrandPreloader> {
  bool _precached = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_precached) return;
    _precached = true;
    precacheV2BrandAssets(context);
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
