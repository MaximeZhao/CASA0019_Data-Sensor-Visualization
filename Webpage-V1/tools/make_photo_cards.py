"""Turn your own photos of the sensors into printable cards (and AR targets).

Put one photo per sensor in photos/, named by node id:
    photos/node1.jpg, photos/node2.jpg, ... photos/node10.jpg   (.jpg / .jpeg / .png)

Usage:
    python tools/make_photo_cards.py          -> print/node1.jpg ... + print/cards.pdf
    python tools/make_targets.py              -> public/targets/ (same as for the cards)

Each photo is turned upright (phone EXIF), cropped from the middle to 3:4
portrait (the card shape the park model fits), resized to 1200 x 1600 and gets
a small label (node number + name) in the corner. Each photo card REPLACES
that node's pattern card in print/; nodes without a photo keep their pattern
card, so you can add photos one by one. print/cards.pdf always holds all cards.
"""
import glob
import json
import os

from PIL import Image, ImageDraw, ImageFont, ImageOps

W, H = 1200, 1600
SENSORS = {f["properties"]["id"]: f["properties"]
           for f in json.load(open("public/data/sensors.geojson", encoding="utf-8"))["features"]}
HEX = {"node1": "#8b5cf6", "node2": "#14b8a6", "node3": "#f97316", "node4": "#ec4899", "node5": "#22c55e",
       "node6": "#eab308", "node7": "#3b82f6", "node8": "#ef4444", "node9": "#06b6d4", "node10": "#a3e635"}


def font(size):
    for name in ("DejaVuSans-Bold.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def crop_3x4(im):
    """Cut the largest 3:4 portrait rectangle out of the middle of the photo."""
    w, h = im.size
    if w / h > 3 / 4:                 # too wide: cut the sides
        nw = round(h * 3 / 4)
        left = (w - nw) // 2
        return im.crop((left, 0, left + nw, h))
    nh = round(w * 4 / 3)             # too tall: cut top and bottom
    top = (h - nh) // 2
    return im.crop((0, top, w, top + nh))


os.makedirs("print", exist_ok=True)
pages = []
for nid in sorted(SENSORS, key=lambda k: int(k.replace("node", ""))):
    found = [p for ext in ("jpg", "jpeg", "png", "JPG", "JPEG", "PNG") for p in glob.glob(f"photos/{nid}.{ext}")]
    if not found:
        print(f"missing photos/{nid}.jpg - skipped")
        continue
    im = ImageOps.exif_transpose(Image.open(found[0])).convert("RGB")   # upright, like on the phone
    if im.width > im.height:
        print(f"note: {found[0]} is landscape; the sides are cut off (take portrait photos)")
    im = crop_3x4(im).resize((W, H), Image.LANCZOS)

    # label in the bottom-left corner: coloured number + name
    d = ImageDraw.Draw(im)
    p = SENSORS[nid]
    d.rounded_rectangle([30, H - 190, 760, H - 30], radius=28, fill="white", outline="black", width=6)
    d.ellipse([55, H - 170, 175, H - 50], fill=HEX.get(nid, "#888888"), outline="black", width=5)
    d.text((115, H - 110), str(p.get("node_id", "")), font=font(64), fill="black", anchor="mm")
    d.text((200, H - 110), p["name"], font=font(46), fill="black", anchor="lm")
    d.rectangle([0, 0, W - 1, H - 1], outline="black", width=12)

    out = f"print/{nid}.jpg"
    im.save(out, quality=92)
    pages.append(im)
    print("wrote", out)

# one PDF with every card in print/ (photo cards + pattern cards still there)
cards = sorted(glob.glob("print/node*.jpg"), key=lambda p: int(os.path.basename(p)[4:-4]))
if cards:
    ims = [Image.open(p).convert("RGB") for p in cards]
    ims[0].save("print/cards.pdf", save_all=True, append_images=ims[1:], resolution=300)
    print(f"{len(pages)} photo card(s) made; print/cards.pdf has all {len(ims)} cards (about 10 x 13.5 cm each)")