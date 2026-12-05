#!/usr/bin/env python3
"""Generate deterministic procedural "photographs" for the local gallery demo.

Everything is drawn with Pillow primitives — no network, no external assets, no
licensing questions. Each palette maps to a different scene recipe so the seed
catalogue reads like six different photographers rather than six gradients.
"""
from __future__ import annotations

import argparse
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument(
    "--only-missing",
    action="store_true",
    help="skip files that already exist, so this can backfill whatever fetch-seed-photos.py could not download",
)
args = ap.parse_args()

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "seed")
os.makedirs(OUT, exist_ok=True)

W, H = 1200, 1500
SW, SH = 600, 750  # working resolution; upscaled at the end

PALETTES = {
    "dusk": [(8, 10, 26), (26, 32, 74), (58, 44, 96), (120, 74, 118)],
    "forest": [(6, 22, 24), (12, 44, 44), (28, 78, 70), (86, 132, 104)],
    "desert": [(46, 24, 18), (108, 54, 32), (186, 104, 56), (240, 186, 132)],
    "ocean": [(8, 24, 44), (16, 58, 92), (44, 116, 158), (168, 208, 224)],
    "mono": [(14, 14, 16), (46, 46, 50), (104, 104, 110), (196, 196, 200)],
    "neon": [(10, 6, 24), (40, 12, 62), (96, 26, 104), (188, 52, 132)],
}


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def lerp(a, b, t):
    return a + (b - a) * t


def mix(c0, c1, t):
    return tuple(int(round(lerp(c0[k], c1[k], t))) for k in range(3))


def vertical_gradient(size, stops, curve=1.0):
    """Top-to-bottom multi-stop gradient, evaluated on a 1px column then stretched."""
    w, h = size
    col = Image.new("RGB", (1, h))
    px = col.load()
    n = len(stops) - 1
    for y in range(h):
        t = (y / max(1, h - 1)) ** curve
        pos = t * n
        i = min(n - 1, int(pos))
        px[0, y] = mix(stops[i], stops[i + 1], pos - i)
    return col.resize(size, Image.BILINEAR)


def glow(size, center, radius, color, strength=1.0):
    """Additive radial glow."""
    w, h = size
    layer = Image.new("RGB", size, (0, 0, 0))
    mask = Image.new("L", size, 0)
    cx, cy = center
    ImageDraw.Draw(layer).ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=color)
    ImageDraw.Draw(mask).ellipse(
        [cx - radius * 0.35, cy - radius * 0.35, cx + radius * 0.35, cy + radius * 0.35], fill=255
    )
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.45))
    mask = mask.filter(ImageFilter.GaussianBlur(radius * 0.5))
    if strength != 1.0:
        mask = mask.point(lambda v: int(v * strength))
    return layer, mask


def add_glow(img, center, radius, color, strength=1.0):
    layer, mask = glow(img.size, center, radius, color, strength)
    return Image.composite(ImageChops.add(img, layer), img, mask)


def ridge_points(rnd, y_base, amp, w, steps=64, phase=None):
    phase = rnd.uniform(0, math.tau) if phase is None else phase
    freq1 = rnd.uniform(1.1, 2.2)
    freq2 = rnd.uniform(3.0, 6.0)
    pts = []
    for i in range(steps + 1):
        x = w * i / steps
        t = i / steps
        y = y_base + amp * (
            0.62 * math.sin(t * freq1 * math.tau + phase) + 0.38 * math.sin(t * freq2 * math.tau + phase * 1.7)
        )
        pts.append((x, y))
    return pts


def fill_ridge(img, rnd, y_base, amp, color, blur=0.0):
    w, h = img.size
    pts = ridge_points(rnd, y_base, amp, w)
    poly = pts + [(w, h), (0, h)]
    layer = Image.new("RGB", img.size, color)
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).polygon(poly, fill=255)
    if blur:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(layer, img, mask)


def stars(img, rnd, count, max_y):
    w, h = img.size
    layer = Image.new("RGB", img.size, (0, 0, 0))
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(layer)
    m = ImageDraw.Draw(mask)
    for _ in range(count):
        x = rnd.uniform(0, w)
        y = rnd.uniform(0, max_y)
        r = rnd.uniform(0.7, 2.4)
        b = rnd.randint(90, 255)
        tint = rnd.choice([(b, b, b), (b, b, int(b * 0.86)), (int(b * 0.88), int(b * 0.94), b)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=tint)
        m.ellipse([x - r * 1.8, y - r * 1.8, x + r * 1.8, y + r * 1.8], fill=min(255, b))
    layer = layer.filter(ImageFilter.GaussianBlur(0.8))
    mask = mask.filter(ImageFilter.GaussianBlur(1.4))
    return Image.composite(ImageChops.add(img, layer), img, mask)


def grain(img, amount=0.06, seed=0):
    noise = Image.effect_noise(img.size, 22 + seed % 9).convert("RGB")
    return Image.blend(img, noise, amount)


def bloom(img, threshold=168, radius=20, amount=0.32):
    """Lens halation: blur the highlights and add them back."""
    grey = img.convert("L")
    span = 255 - threshold
    mask = grey.point(lambda v: 0 if v < threshold else int((v - threshold) * 255 / span))
    bright = Image.composite(img, Image.new("RGB", img.size, (0, 0, 0)), mask)
    bright = bright.filter(ImageFilter.GaussianBlur(radius))
    return ImageChops.add(img, bright.point(lambda v: int(v * amount)))


def chroma(img, shift=1):
    """Cheap lateral chromatic aberration."""
    r, g, b = img.split()
    return Image.merge("RGB", (ImageChops.offset(r, shift, 0), g, ImageChops.offset(b, -shift, 0)))


def haze(img, y_from, y_to, color, strength=0.3):
    """Atmospheric perspective band."""
    w, h = img.size
    band = Image.new("RGB", img.size, color)
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(mask)
    d.rectangle([0, y_from, w, y_to], fill=int(255 * strength))
    mask = mask.filter(ImageFilter.GaussianBlur(max(8, (y_to - y_from) * 0.5)))
    return Image.composite(band, img, mask)


def vignette(img, strength=0.55):
    w, h = img.size
    small = Image.new("L", (w // 8, h // 8), 0)
    d = ImageDraw.Draw(small)
    d.ellipse([-w // 40, -h // 40, w // 8 + w // 40, h // 8 + h // 40], fill=255)
    small = small.filter(ImageFilter.GaussianBlur(w / 90))
    mask = small.resize(img.size, Image.BILINEAR).point(lambda v: int(255 - (255 - v) * strength))
    dark = Image.new("RGB", img.size, (0, 0, 0))
    return Image.composite(img, dark, mask)


def bokeh(img, rnd, count, colors, max_r=46):
    w, h = img.size
    layer = Image.new("RGB", img.size, (0, 0, 0))
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(layer)
    m = ImageDraw.Draw(mask)
    for _ in range(count):
        x, y = rnd.uniform(0, w), rnd.uniform(0, h)
        r = rnd.uniform(8, max_r)
        col = rnd.choice(colors)
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
        m.ellipse([x - r, y - r, x + r, y + r], fill=rnd.randint(70, 190))
    layer = layer.filter(ImageFilter.GaussianBlur(9))
    mask = mask.filter(ImageFilter.GaussianBlur(11))
    return Image.composite(ImageChops.add(img, layer), img, mask)


# --------------------------------------------------------------------------- #
# scenes
# --------------------------------------------------------------------------- #
def scene_aurora(rnd):
    """Arctic night: stars, aurora ribbons, black mountain ridge."""
    img = vertical_gradient((SW, SH), PALETTES["dusk"], curve=0.85)
    img = stars(img, rnd, rnd.randint(160, 240), SH * 0.72)

    # faint milky-way band
    mw = Image.new("RGB", (SW, SH), (0, 0, 0))
    mwmask = Image.new("L", (SW, SH), 0)
    d = ImageDraw.Draw(mw)
    m = ImageDraw.Draw(mwmask)
    for _ in range(220):
        t = rnd.random()
        x = SW * (0.15 + 0.7 * t) + rnd.gauss(0, 40)
        y = SH * (0.05 + 0.5 * t) + rnd.gauss(0, 30)
        r = rnd.uniform(6, 26)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(58, 56, 92))
        m.ellipse([x - r, y - r, x + r, y + r], fill=rnd.randint(10, 30))
    mw = mw.filter(ImageFilter.GaussianBlur(22))
    mwmask = mwmask.filter(ImageFilter.GaussianBlur(26))
    img = Image.composite(ImageChops.add(img, mw), img, mwmask)

    ribbons = Image.new("RGB", (SW, SH), (0, 0, 0))
    rmask = Image.new("L", (SW, SH), 0)
    d = ImageDraw.Draw(ribbons)
    for band in range(rnd.randint(3, 5)):
        base_y = rnd.uniform(SH * 0.12, SH * 0.5)
        amp = rnd.uniform(28, 70)
        thick = rnd.uniform(22, 54)
        col = rnd.choice([(60, 220, 170), (110, 240, 190), (150, 110, 230), (90, 200, 220)])
        phase = rnd.uniform(0, math.tau)
        pts_top, pts_bot = [], []
        for i in range(49):
            t = i / 48
            x = SW * t
            y = base_y + amp * math.sin(t * 3.1 * math.tau + phase) + amp * 0.4 * math.sin(t * 7 * math.tau)
            pts_top.append((x, y - thick / 2))
            pts_bot.append((x, y + thick / 2))
        d.polygon(pts_top + pts_bot[::-1], fill=col)
    ribbons = ribbons.filter(ImageFilter.GaussianBlur(14))
    # the whole ribbon layer contributes — the previous version composited against
    # an empty mask, so the aurora never made it into the frame
    rmask = Image.new("L", (SW, SH), 255).filter(ImageFilter.GaussianBlur(1))
    img = Image.composite(ImageChops.add(img, ribbons.point(lambda v: int(v * 0.85))), img, rmask)

    img = haze(img, int(SH * 0.55), int(SH * 0.78), (46, 40, 74), 0.35)
    img = fill_ridge(img, rnd, SH * 0.74, 22, (10, 12, 24), blur=1.6)
    img = fill_ridge(img, rnd, SH * 0.84, 30, (5, 6, 14), blur=1.2)

    # moonlit snow on the nearer ridge
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(rnd.randint(60, 120)):
        x = rnd.uniform(0, SW)
        y = rnd.uniform(SH * 0.82, SH * 0.9)
        d.point((x, y), fill=(120, 130, 160, rnd.randint(20, 60)))
    return img


def scene_kelp(rnd):
    """Underwater forest: light shafts, kelp silhouettes, drifting particles."""
    img = vertical_gradient((SW, SH), PALETTES["forest"], curve=1.25)
    img = add_glow(img, (SW * rnd.uniform(0.25, 0.75), -SH * 0.1), SH * 0.55, (150, 220, 190), 0.85)

    shafts = Image.new("RGB", (SW, SH), (0, 0, 0))
    mask = Image.new("L", (SW, SH), 0)
    d = ImageDraw.Draw(shafts)
    m = ImageDraw.Draw(mask)
    for _ in range(rnd.randint(4, 7)):
        x = rnd.uniform(-SW * 0.1, SW)
        wdt = rnd.uniform(30, 90)
        skew = rnd.uniform(60, 180)
        d.polygon([(x, 0), (x + wdt, 0), (x + wdt + skew, SH), (x + skew, SH)], fill=(120, 190, 160))
        m.polygon([(x, 0), (x + wdt, 0), (x + wdt + skew, SH), (x + skew, SH)], fill=rnd.randint(40, 90))
    shafts = shafts.filter(ImageFilter.GaussianBlur(24))
    mask = mask.filter(ImageFilter.GaussianBlur(30))
    img = Image.composite(ImageChops.add(img, shafts), img, mask)

    d = ImageDraw.Draw(img)
    for _ in range(rnd.randint(9, 15)):
        x0 = rnd.uniform(0, SW)
        amp = rnd.uniform(10, 30)
        thick = rnd.randint(3, 9)
        top = rnd.uniform(SH * 0.45, SH * 0.8)
        col = mix((6, 28, 26), (24, 64, 52), rnd.random())
        pts = []
        for i in range(25):
            t = i / 24
            pts.append((x0 + amp * math.sin(t * 2.4 * math.tau + rnd.random()), top + t * (SH - top)))
        d.line(pts, fill=col, width=thick, joint="curve")

    img = fill_ridge(img, rnd, SH * 0.94, 12, (4, 16, 16), blur=3)
    return bokeh(img, rnd, rnd.randint(20, 40), [(180, 230, 210), (120, 190, 170)], max_r=9)


def scene_dune(rnd):
    """Desert: low sun, layered dunes, long shadows."""
    img = vertical_gradient((SW, SH), PALETTES["desert"], curve=0.75)
    sun_y = SH * rnd.uniform(0.34, 0.46)
    img = add_glow(img, (SW * rnd.uniform(0.3, 0.7), sun_y), SH * 0.42, (255, 214, 168), 0.95)
    d = ImageDraw.Draw(img)
    r = rnd.uniform(18, 30)
    d.ellipse([SW * 0.5 - r, sun_y - r, SW * 0.5 + r, sun_y + r], fill=(255, 238, 210))

    layers = [(0.52, (176, 116, 74)), (0.62, (140, 84, 52)), (0.72, (104, 58, 36)), (0.84, (66, 34, 22))]
    for y_base, col in layers:
        img = fill_ridge(img, rnd, SH * y_base, rnd.uniform(16, 34), col, blur=1.6)

    # wind-blown sand streaks on the nearest dune
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(rnd.randint(30, 60)):
        y = rnd.uniform(SH * 0.72, SH)
        x = rnd.uniform(-40, SW)
        ln = rnd.uniform(60, 320)
        d.line([(x, y), (x + ln, y + rnd.uniform(-6, 6))], fill=(255, 226, 190, rnd.randint(10, 26)), width=1)
    return img


def scene_tide(rnd):
    """Coast: horizon, sun path on water, foam lines, wet sand."""
    img = vertical_gradient((SW, SH), PALETTES["ocean"], curve=0.9)
    horizon = SH * rnd.uniform(0.42, 0.52)
    img = add_glow(img, (SW * rnd.uniform(0.35, 0.65), horizon - SH * 0.16), SH * 0.3, (255, 236, 206), 0.8)

    d = ImageDraw.Draw(img)
    d.rectangle([0, horizon, SW, SH], fill=mix((18, 62, 96), (10, 34, 58), 0.4))

    # sun path: broken horizontal highlights narrowing towards the horizon
    for _ in range(rnd.randint(90, 150)):
        t = rnd.random() ** 1.6
        y = horizon + t * (SH - horizon)
        spread = lerp(SW * 0.06, SW * 0.42, t)
        cx = SW * 0.5 + rnd.uniform(-spread, spread) * 0.5
        ln = lerp(6, 46, t) * rnd.uniform(0.4, 1.2)
        alpha = int(lerp(150, 40, t))
        d.line([(cx - ln / 2, y), (cx + ln / 2, y)], fill=(255, 244, 222, alpha), width=max(1, int(lerp(1, 4, t))))

    # wave bands
    for _ in range(rnd.randint(26, 44)):
        t = rnd.random() ** 0.8
        y = horizon + t * (SH - horizon)
        col = mix((24, 78, 112), (150, 196, 214), t * rnd.uniform(0.3, 0.9))
        pts = []
        for i in range(33):
            x = SW * i / 32
            pts.append((x, y + math.sin(i * 0.7 + t * 9) * lerp(1, 7, t)))
        d.line(pts, fill=col, width=max(1, int(lerp(1, 3, t))))

    img = fill_ridge(img, rnd, SH * 0.9, 10, (222, 214, 200), blur=6)
    return img


def scene_ash(rnd):
    """Volcanic: grey sky, cone silhouette, drifting smoke, ash specks."""
    img = vertical_gradient((SW, SH), PALETTES["mono"], curve=0.8)
    img = add_glow(img, (SW * rnd.uniform(0.4, 0.6), SH * 0.3), SH * 0.5, (150, 148, 150), 0.55)

    cone_x = SW * rnd.uniform(0.42, 0.58)
    cone_top = SH * rnd.uniform(0.46, 0.56)
    cone_w = SW * rnd.uniform(0.42, 0.56)
    layer = Image.new("RGB", img.size, (22, 22, 24))
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).polygon(
        [(cone_x - cone_w / 2, SH), (cone_x, cone_top), (cone_x + cone_w / 2, SH)], fill=255
    )
    mask = mask.filter(ImageFilter.GaussianBlur(1.5))
    img = Image.composite(layer, img, mask)

    smoke = Image.new("RGB", img.size, (0, 0, 0))
    smask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(smoke)
    m = ImageDraw.Draw(smask)
    for _ in range(rnd.randint(16, 26)):
        t = rnd.random()
        cx = cone_x + rnd.uniform(-1, 1) * (30 + t * 150)
        cy = cone_top - t * SH * 0.42
        r = rnd.uniform(24, 78) * (0.6 + t)
        g = rnd.randint(96, 168)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(g, g, g + 2))
        m.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rnd.randint(30, 80))
    smoke = smoke.filter(ImageFilter.GaussianBlur(26))
    smask = smask.filter(ImageFilter.GaussianBlur(30))
    img = Image.composite(ImageChops.add(img, smoke), img, smask)

    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(rnd.randint(120, 220)):
        x, y = rnd.uniform(0, SW), rnd.uniform(0, SH)
        d.ellipse([x, y, x + 1.6, y + 1.6], fill=(210, 210, 214, rnd.randint(20, 70)))

    img = fill_ridge(img, rnd, SH * 0.88, 18, (12, 12, 14), blur=2)
    return img


def scene_neon(rnd):
    """Night city: bokeh, building silhouettes, lit windows, wet reflection."""
    img = vertical_gradient((SW, SH), PALETTES["neon"], curve=1.1)
    img = bokeh(img, rnd, rnd.randint(30, 55), [(255, 92, 168), (96, 220, 214), (255, 186, 96), (150, 110, 255)])

    street = SH * rnd.uniform(0.66, 0.74)
    lights = Image.new("RGB", (SW, SH), (0, 0, 0))  # window glow layer
    d = ImageDraw.Draw(img)
    dl = ImageDraw.Draw(lights)

    # three depth bands: far (paler, hazier), mid, near (darkest)
    for depth, (tone, y_shift, h_scale) in enumerate(
        [((38, 28, 58), -0.02, 0.62), ((24, 16, 40), 0.0, 0.85), ((10, 8, 22), 0.02, 1.0)]
    ):
        band_street = street + SH * y_shift
        x = -20
        while x < SW + 20:
            bw = rnd.uniform(46, 118)
            bh = rnd.uniform(SH * 0.12, SH * 0.4) * h_scale
            col = mix(tone, (60, 40, 80), rnd.random() * 0.18)
            d.rectangle([x, band_street - bh, x + bw, band_street], fill=col)
            # windows aligned to a floor grid
            for wy in range(int(band_street - bh + 8), int(band_street - 6), 13):
                for wx in range(int(x + 5), int(x + bw - 6), 11):
                    if rnd.random() < 0.3:
                        wc = rnd.choice([(255, 214, 150), (255, 150, 190), (150, 230, 226)])
                        dl.rectangle([wx, wy, wx + 4, wy + 6], fill=wc)
            x += bw + rnd.uniform(2, 12)
        if depth < 2:
            img = haze(img, int(band_street - SH * 0.3), int(band_street), (52, 30, 66), 0.22)

    lights_blur = lights.filter(ImageFilter.GaussianBlur(7))
    img = ImageChops.add(img, lights_blur.point(lambda v: int(v * 0.55)))
    img = ImageChops.add(img, lights)

    d.rectangle([0, street, SW, SH], fill=(9, 7, 18))

    # wet-street reflection: mirrored, rippled, blurred, faded
    strip = img.crop((0, int(street - SH * 0.24), SW, int(street)))
    strip = strip.transpose(Image.Transpose.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(5))
    strip = strip.resize((SW, int(SH - street)))
    strip = Image.blend(strip, Image.new("RGB", strip.size, (9, 7, 18)), 0.42)

    # ripple: shift each row horizontally by a small sine
    rw, rh = strip.size
    out = Image.new("RGB", strip.size)
    for y in range(rh):
        off = int(math.sin(y * 0.22 + rnd.random()) * (1 + y * 0.03))
        out.paste(strip.crop((0, y, rw, y + 1)), (off, y))
    img.paste(out, (0, int(street)))

    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(rnd.randint(40, 80)):
        y = rnd.uniform(street, SH)
        x0 = rnd.uniform(0, SW)
        ln = rnd.uniform(20, 160)
        d.line([(x0, y), (x0 + ln, y)], fill=(255, 190, 220, rnd.randint(8, 30)), width=1)
    return img


SCENES = {
    "dusk": scene_aurora,
    "forest": scene_kelp,
    "desert": scene_dune,
    "ocean": scene_tide,
    "mono": scene_ash,
    "neon": scene_neon,
}


def make(seed: str, palette: str) -> Image.Image:
    rnd = random.Random(seed)
    img = SCENES[palette](rnd)
    img = img.resize((W, H), Image.LANCZOS)
    img = bloom(img, threshold=172, radius=26, amount=0.3)
    img = chroma(img, 1)
    img = grain(img, 0.06, seed=abs(hash(seed)) % 97)
    img = vignette(img, 0.5)
    return img


PLAN = [
    ("aurora", "dusk", 5),
    ("kelp", "forest", 5),
    ("dune", "desert", 5),
    ("tide", "ocean", 5),
    ("ash", "mono", 5),
    ("signal", "neon", 5),
]

total = 0
for name, palette, count in PLAN:
    for i in range(1, count + 1):
        full = os.path.join(OUT, f"{name}-{i}.jpg")
        if args.only_missing and os.path.exists(full):
            continue
        img = make(f"{name}-{i}", palette)
        img.save(full, "JPEG", quality=84, optimize=True, progressive=True)
        thumb = img.copy()
        thumb.thumbnail((600, 750), Image.LANCZOS)
        thumb.save(os.path.join(OUT, f"{name}-{i}-thumb.jpg"), "JPEG", quality=80, optimize=True)
        kb = os.path.getsize(full) // 1024
        total += kb
        print(f"{name}-{i}.jpg {kb}KB")

print(f"done — {len(PLAN) * 5} images, ~{total // 1024}MB")
