"""Render label text as a photo-like image, with controllable damage.

Noise levels:
- clean: flat print on fabric, straight on
- mild:  slight tilt, softness, sensor noise, some fading, JPEG compression
- hard:  strong tilt and perspective, blur, heavy fading, creases, uneven light, low resolution

Fonts come from resources/fonts: `train` fonts for training data and `heldout` fonts that
only appear in the test set, so the test measures generalisation to unseen typefaces.
"""

from __future__ import annotations

import io
import random
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

FONT_DIR = Path(__file__).resolve().parent.parent / "resources" / "fonts"
NOISE_LEVELS = ("clean", "mild", "hard")

SCHEMES = [  # (weight, background, ink)
    (5, (250, 250, 247), (25, 25, 25)),
    (3, (243, 236, 222), (45, 40, 35)),
    (2, (226, 228, 232), (55, 55, 60)),
    (1, (22, 22, 24), (235, 235, 230)),
]


def fonts(split: str) -> list[Path]:
    """Font files for 'train' or 'heldout'."""
    found = sorted((FONT_DIR / split).glob("*.ttf"))
    if not found:
        raise FileNotFoundError(f"No fonts in {FONT_DIR / split}")
    return found


@lru_cache(maxsize=64)
def _font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def _weave(img: Image.Image, rng: random.Random, strength: float) -> Image.Image:
    """Faint woven-fabric texture."""
    arr = np.asarray(img).astype(np.float32)
    h, w = arr.shape[:2]
    period = rng.choice([2, 3, 4])
    rows = (np.arange(h) % period == 0).astype(np.float32)[:, None]
    cols = (np.arange(w) % period == 0).astype(np.float32)[None, :]
    pattern = (rows * 0.6 + cols * 0.4) * strength
    arr -= pattern[..., None] if arr.ndim == 3 else pattern
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def _noise(img: Image.Image, rng: random.Random, sigma: float) -> Image.Image:
    arr = np.asarray(img).astype(np.float32)
    gen = np.random.default_rng(rng.randint(0, 2**31))
    arr += gen.normal(0, sigma, arr.shape)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def _creases(img: Image.Image, rng: random.Random, n: int) -> Image.Image:
    overlay = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(overlay)
    w, h = img.size
    for _ in range(n):
        if rng.random() < 0.6:
            y = rng.randint(0, h)
            d.line([(0, y + rng.randint(-15, 15)), (w, y + rng.randint(-15, 15))], fill=rng.randint(60, 140), width=rng.randint(2, 6))
        else:
            x = rng.randint(0, w)
            d.line([(x + rng.randint(-15, 15), 0), (x + rng.randint(-15, 15), h)], fill=rng.randint(60, 140), width=rng.randint(2, 6))
    overlay = overlay.filter(ImageFilter.GaussianBlur(2))
    shade = Image.new("RGB", img.size, (90, 90, 90))
    return Image.composite(shade, img, overlay.point(lambda v: int(v * 0.6)))


def _lighting(img: Image.Image, rng: random.Random) -> Image.Image:
    w, h = img.size
    arr = np.asarray(img).astype(np.float32)
    gx = np.linspace(rng.uniform(0.55, 1.0), rng.uniform(0.85, 1.1), w)[None, :]
    gy = np.linspace(rng.uniform(0.75, 1.05), rng.uniform(0.6, 1.0), h)[:, None]
    arr *= (gx * gy)[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def _perspective(img: Image.Image, rng: random.Random, bg: tuple[int, int, int], amount: float) -> Image.Image:
    w, h = img.size
    dx, dy = w * amount, h * amount
    quad = [
        rng.uniform(0, dx), rng.uniform(0, dy),
        rng.uniform(0, dx), h - rng.uniform(0, dy),
        w - rng.uniform(0, dx), h - rng.uniform(0, dy),
        w - rng.uniform(0, dx), rng.uniform(0, dy),
    ]
    return img.transform((w, h), Image.Transform.QUAD, quad, Image.Resampling.BICUBIC, fillcolor=bg)


def _jpeg(img: Image.Image, quality: int) -> Image.Image:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def render_label(text: str, rng: random.Random, font_path: Path, noise: str) -> tuple[Image.Image, dict]:
    weights = [w for w, _, _ in SCHEMES]
    _, bg, ink = rng.choices(SCHEMES, weights=weights)[0]
    size = rng.randint(18, 32)
    font = _font(str(font_path), size)
    spacing = int(size * rng.uniform(0.25, 0.6))
    align = "center" if rng.random() < 0.8 else "left"

    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    x0, y0, x1, y1 = probe.multiline_textbbox((0, 0), text, font=font, spacing=spacing, align=align)
    mx, my = rng.randint(30, 70), rng.randint(30, 60)
    width, height = int(x1 - x0 + 2 * mx), int(y1 - y0 + 2 * my)

    img = Image.new("RGB", (width, height), bg)
    draw = ImageDraw.Draw(img)
    draw.multiline_text((mx - x0, my - y0), text, font=font, fill=ink, spacing=spacing, align=align)

    # Woven-label edge folds
    if rng.random() < 0.3:
        shade = tuple(max(0, c - 25) for c in bg)
        draw.rectangle([0, 0, width, rng.randint(6, 14)], fill=shade)
        draw.rectangle([0, height - rng.randint(6, 14), width, height], fill=shade)

    img = _weave(img, rng, strength=rng.uniform(2, 6))

    if noise == "mild":
        img = img.rotate(rng.uniform(-3, 3), resample=Image.Resampling.BICUBIC, expand=True, fillcolor=bg)
        img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.3, 0.8)))
        img = ImageEnhance.Contrast(img).enhance(rng.uniform(0.7, 0.95))
        img = _noise(img, rng, rng.uniform(3, 8))
        img = _jpeg(img, rng.randint(55, 85))
    elif noise == "hard":
        img = _perspective(img, rng, bg, amount=rng.uniform(0.03, 0.08))
        img = img.rotate(rng.uniform(-8, 8), resample=Image.Resampling.BICUBIC, expand=True, fillcolor=bg)
        if rng.random() < 0.6:
            img = _creases(img, rng, rng.randint(1, 3))
        img = _lighting(img, rng)
        img = ImageEnhance.Contrast(img).enhance(rng.uniform(0.4, 0.7))
        img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.8, 1.5)))
        scale = rng.uniform(0.45, 0.7)
        small = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.Resampling.BILINEAR)
        img = small.resize(img.size, Image.Resampling.BILINEAR)
        img = _noise(img, rng, rng.uniform(8, 16))
        img = _jpeg(img, rng.randint(30, 55))

    meta = {"font": font_path.stem, "font_size": size, "scheme": [list(bg), list(ink)], "align": align}
    return img, meta
