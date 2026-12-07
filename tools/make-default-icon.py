#!/usr/bin/env python3
"""Generate the default launcher icons (legacy + adaptive layers) into android/res/mipmap-*."""
import os
from PIL import Image, ImageDraw

BG = (255, 140, 26)
FG = (255, 255, 255)
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

def glyph(size, scale):
    """White 'A' with a flag-shaped crossbar, drawn inside a size x size transparent canvas."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = size * scale
    ox = (size - s) / 2
    oy = (size - s) / 2
    P = lambda x, y: (ox + x * s, oy + y * s)
    d.polygon([P(.50, .08), P(.66, .08), P(.94, .92), P(.76, .92)], fill=FG)
    d.polygon([P(.50, .08), P(.34, .08), P(.06, .92), P(.24, .92)], fill=FG)
    d.polygon([P(.28, .62), P(.72, .62), P(.77, .76), P(.23, .76)], fill=FG)
    return im

for name, mult in DENS.items():
    out = f"android/res/mipmap-{name}"
    os.makedirs(out, exist_ok=True)
    leg = int(48 * mult)
    ad = int(108 * mult)
    # legacy: rounded square
    im = Image.new("RGBA", (leg, leg), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle([0, 0, leg - 1, leg - 1], radius=leg * 0.22, fill=BG + (255,))
    im.alpha_composite(glyph(leg, 0.58))
    im.save(f"{out}/ic_launcher.png")
    # adaptive layers (foreground content within the 66% safe zone)
    Image.new("RGBA", (ad, ad), BG + (255,)).save(f"{out}/ic_launcher_background.png")
    glyph(ad, 0.5).save(f"{out}/ic_launcher_foreground.png")
print("ok")
