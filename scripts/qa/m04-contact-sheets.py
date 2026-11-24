from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

output = Path(__file__).resolve().parents[2] / "output" / "playwright" / "m04"
views = {"role": "AUTH-01", "login": "AUTH-02", "company": "AUTH-03", "dashboard": "PAR-01"}
font = ImageFont.load_default(size=17)
background = "#edf5f6"
headers = ("Figma V2", "Flutter Web", "Next.js")
for screen, code in views.items():
    for width in [320, 390, 768, 1024, 1440]:
        reference_name = f"{screen}-320" if width == 320 else f"{screen}-1024" if width == 1024 and screen == "dashboard" else screen
        is_exact = width in [320, 1440] or (width == 1024 and screen == "dashboard")
        paths = [output / "figma" / f"{reference_name}.png", output / "flutter" / f"{screen}-{width}.png", output / "next" / f"{screen}-{width}.png"]
        source = [Image.open(path).convert("RGB") for path in paths]
        tile_width = min(width, 470)
        tiles = []
        for item in source:
            item.thumbnail((tile_width, 940), Image.Resampling.LANCZOS)
            tiles.append(item)
        canvas = Image.new("RGB", (tile_width * 3 + 48, max(tile.height for tile in tiles) + 88), background)
        draw = ImageDraw.Draw(canvas)
        draw.text((12, 11), f"{code} / {width} px", fill="#142e38", font=font)
        for index, (label, tile) in enumerate(zip(headers, tiles, strict=True)):
            x = 12 + index * (tile_width + 12)
            note = " (referencia 1440)" if index == 0 and not is_exact else ""
            draw.text((x, 45), label + note, fill="#007985", font=font)
            canvas.paste(tile, (x, 71))
        folder = output / "comparativas"
        folder.mkdir(exist_ok=True)
        canvas.save(folder / f"{screen}-{width}.png")
