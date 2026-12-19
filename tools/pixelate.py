"""Turn CC-licensed idol photos into cute, detailed pixel portraits.

usage: python3 tools/pixelate.py <photos_dir> <out_dir>
Every photo is cropped around the head, boosted a little (colour + contrast),
shrunk with an area filter to a GRID x GRID pixel grid and quantised to a
shared-feel palette. Drop your own photos (paran.jpg, mingoo.jpg ...) into
<photos_dir> and add a CROPS entry to pixelate them too.
"""
import sys, os
from PIL import Image, ImageEnhance, ImageFilter

GRID = 96      # pixels per portrait side
COLORS = 72    # palette size per portrait

# name: (file, centre-x fraction, centre-y fraction, crop size as fraction of image width)
CROPS = {
    "martin":    ("martin_tt.jpg", 0.46, 0.29, 0.93),
    "james":     ("james_tt.jpg",  0.55, 0.21, 0.90),
    "juhoon":    ("juhoon_cw.png", 0.54, 0.26, 1.00),
    "seonghyeon":("seong_cw.png",  0.40, 0.29, 1.00),
    "keonho":    ("keonho_tt.jpg", 0.48, 0.24, 0.92),
    "pond":      ("pond.jpg",      0.51, 0.18, 0.72),
    "phuwin":    ("phuwin.jpg",    0.49, 0.30, 0.82),
    "cake_photo":("cake_photo.jpg", 0.50, 0.50, 1.00),
}

def crop(im, cx, cy, size):
    W, H = im.size
    s = int(size * W)
    s = min(s, W, H)
    x0 = int(min(max(cx * W - s / 2, 0), W - s))
    y0 = int(min(max(cy * H - s / 2, 0), H - s))
    return im.crop((x0, y0, x0 + s, y0 + s))

def main(src, out):
    os.makedirs(out, exist_ok=True)
    for name, (f, cx, cy, sz) in CROPS.items():
        p = os.path.join(src, f)
        if not os.path.exists(p):
            print("skip", name); continue
        im = crop(Image.open(p).convert("RGB"), cx, cy, sz)
        # upscale-friendly pre-process: soften noise, then punch colour for the cute look
        im = im.resize((GRID * 4, GRID * 4), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
        im = ImageEnhance.Color(im).enhance(1.25)
        im = ImageEnhance.Contrast(im).enhance(1.12)
        im = ImageEnhance.Brightness(im).enhance(1.05)
        im = im.resize((GRID, GRID), Image.BOX)
        im = im.quantize(COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
        im.save(os.path.join(out, name + ".png"), optimize=True)
        print("ok", name)
    # contact sheet for eyeballing
    names = [n for n in CROPS if os.path.exists(os.path.join(out, n + ".png"))]
    sheet = Image.new("RGB", (len(names) * GRID * 2, GRID * 2), "white")
    for i, n in enumerate(names):
        sheet.paste(Image.open(os.path.join(out, n + ".png")).resize((GRID * 2, GRID * 2), Image.NEAREST), (i * GRID * 2, 0))
    sheet.save(os.path.join(src, "_sheet.png"))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
