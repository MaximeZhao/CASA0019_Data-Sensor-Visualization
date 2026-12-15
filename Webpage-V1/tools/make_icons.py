"""Make the logo for the top bar and the app icons from your logo image.

Usage:
    python tools/make_icons.py raw/logo.png

Writes:
    public/img/logo.png            the logo, empty edges cut off (top bar)
    public/img/icon/icon-192.png   app icon (home screen, browser tab)
    public/img/icon/icon-512.png   app icon (install screen, splash)

The logo should have a transparent background (PNG). If it has a white
background, the white is made transparent first.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

src = sys.argv[1]
os.makedirs("public/img/icon", exist_ok=True)

logo = Image.open(src).convert("RGBA")
a = np.asarray(logo).copy()
if a[..., 3].min() == 255:                       # no transparency: treat near-white as background
    white = a[..., :3].min(axis=2) > 235
    a[white, 3] = 0
    logo = Image.fromarray(a, "RGBA")
logo = logo.crop(logo.getbbox())                 # cut off the empty edges
logo.thumbnail((900, 900))
logo.save("public/img/logo.png", optimize=True)
print("wrote public/img/logo.png", logo.size)

# App icon: the logo on the night-sky colours of the site, with a thin white
# outline around it so the black lines of the logo show on the dark background
TOP, BOTTOM = np.array([46, 30, 98]), np.array([12, 10, 26])
for size in (192, 512):
    t = np.linspace(0, 1, size)[:, None, None]
    bg = (TOP * (1 - t) + BOTTOM * t).astype(np.uint8).repeat(size, axis=1)
    icon = Image.fromarray(np.dstack([bg, np.full((size, size), 255, np.uint8)]), "RGBA")

    lg = logo.copy()
    lg.thumbnail((int(size * 0.84), int(size * 0.84)))
    pos = ((size - lg.width) // 2, (size - lg.height) // 2)
    halo = Image.new("L", icon.size, 0)
    halo.paste(lg.split()[3].point(lambda v: 255 if v > 40 else 0), pos)
    halo = halo.filter(ImageFilter.MaxFilter(max(3, int(size * 0.025)) | 1))
    icon.paste(Image.new("RGBA", icon.size, (255, 255, 255, 255)), (0, 0), halo)
    icon.alpha_composite(lg, pos)
    out = f"public/img/icon/icon-{size}.png"
    icon.convert("RGB").save(out)
    print("wrote", out)