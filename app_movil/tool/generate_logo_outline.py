"""Extrae silueta y manchas reales de logoapp.png.

Autoría: python -m pip install pillow vtracer==0.6.15
         python tool/generate_logo_outline.py
No recolorea ni modifica los recursos PNG de la marca.
"""
import hashlib
from pathlib import Path
import tempfile
import xml.etree.ElementTree as ET
from PIL import Image
import vtracer


def export(mask, output, source, description):
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as temporary:
        mask_path = Path(temporary.name)
    try:
        mask.save(mask_path)
        vtracer.convert_image_to_svg_py(
            str(mask_path), str(output), colormode="binary", mode="spline",
            filter_speckle=4, corner_threshold=60, length_threshold=4,
            max_iterations=10, splice_threshold=45, path_precision=3,
        )
    finally:
        mask_path.unlink(missing_ok=True)
    root = ET.parse(output).getroot()
    root.set("viewBox", f"0 0 {mask.width} {mask.height}")
    namespace = "http://www.w3.org/2000/svg"
    ET.register_namespace("", namespace)
    metadata = ET.Element(f"{{{namespace}}}metadata")
    metadata.text = (f"{description} de logoapp.png, VTracer 0.6.15. "
        "Relleno Flutter: PNG original. SHA256: "
        + hashlib.sha256(source.read_bytes()).hexdigest())
    root.insert(0, metadata)
    ET.ElementTree(root).write(output, encoding="utf-8", xml_declaration=True)
    print(f"Generado: {output}")


def spot_mask(rgb):
    width, height = rgb.size
    left, top, right, bottom = [round(n * width) for n in (.20734, .32695, .43062, .61404)]
    candidates = set()
    for y in range(top + 1, bottom):
        for x in range(left + 1, right):
            red, green, blue = rgb.getpixel((x, y))
            if red < 40 and blue > 0 and green / blue < .84:
                candidates.add(y * width + x)
    retained = bytearray([255]) * (width * height)
    count = 0
    while candidates:
        seed = candidates.pop()
        component, pending = [seed], [seed]
        while pending:
            index = pending.pop()
            for neighbor in (index - 1, index + 1, index - width, index + width):
                if neighbor in candidates:
                    candidates.remove(neighbor)
                    pending.append(neighbor)
                    component.append(neighbor)
        xs = [index % width for index in component]
        ys = [index // width for index in component]
        # Descarta formas cortadas por la región: solo quedan las manchas
        # completas, con sus huecos originales, sin inventar círculos.
        if (len(component) < 80 or min(xs) <= left + 1 or max(xs) >= right - 1
                or min(ys) <= top + 1 or max(ys) >= bottom - 1):
            continue
        for index in component:
            retained[index] = 0
        count += 1
    print(f"Manchas completas: {count}")
    return Image.frombytes("L", (width, height), bytes(retained))


def main():
    app = Path(__file__).resolve().parent.parent
    source = app / "assets/logos/logoapp.png"
    with Image.open(source) as image:
        rgb = image.convert("RGB")
        silhouette = Image.new("L", rgb.size)
        silhouette.putdata([0 if min(pixel) < 235 else 255 for pixel in rgb.getdata()])
        details = spot_mask(rgb)
    export(silhouette, app / "assets/logos/logo_outline.svg", source, "Silueta")
    export(details, app / "assets/logos/logo_details.svg", source, "Detalles interiores")


if __name__ == "__main__":
    main()
