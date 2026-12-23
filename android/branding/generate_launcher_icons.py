"""Generate WALLORA Android launcher icons from the exact supplied logo.

The source image is only scaled and placed; it is never redrawn.
Run from the repo root:  python3 android/branding/generate_launcher_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SRC = Image.open(ROOT / "branding" / "wallora-logo-source.jpeg").convert("RGB")
RES = ROOT / "app" / "src" / "main" / "res"
BG = (14, 14, 14)  # matches the logo's flat border colour (#0E0E0E)
# Logo artwork bbox in the 512px source is x101-410, y140-371; the farthest
# corner is ~193px from centre. Adaptive safe zone is a 66dp circle in 108dp.
CONTENT_RADIUS_PX = 193.5
SAFE_RADIUS_DP = 33 * 0.97
IMG_DP = 512 * SAFE_RADIUS_DP / CONTENT_RADIUS_PX  # source image size inside 108dp canvas

DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for d, s in DENS.items():
    out = RES / f"mipmap-{d}"
    out.mkdir(parents=True, exist_ok=True)
    # Adaptive foreground: 108dp canvas, exact logo scaled to fit the safe zone.
    size = round(108 * s)
    inner = round(IMG_DP * s)
    fg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fg.paste(SRC.resize((inner, inner), Image.LANCZOS).convert("RGBA"), ((size - inner) // 2, (size - inner) // 2))
    fg.save(out / "ic_launcher_foreground.png", optimize=True)
    # Legacy icons: 48dp, full logo image.
    ls = round(48 * s)
    sq = SRC.resize((ls, ls), Image.LANCZOS)
    sq.save(out / "ic_launcher.png", optimize=True)
    big = sq.convert("RGBA")
    m = Image.new("L", (ls * 4, ls * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, ls * 4 - 1, ls * 4 - 1), fill=255)
    big.putalpha(m.resize((ls, ls), Image.LANCZOS))
    big.save(out / "ic_launcher_round.png", optimize=True)
print("IMG_DP", IMG_DP)
