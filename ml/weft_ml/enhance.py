"""Image clean-up for hard-to-read label photos, and a cascade that only uses it when needed.

Faded, grainy, unevenly lit photos defeat OCR: on heavily damaged synthetic labels Tesseract
keeps only 44% of the characters. Rather than one fixed preparation, the cascade tries a few:

1. OCR the photo prepared as the website always has (greyscale + contrast stretch).
2. If the reader is happy with the result (not flagged for review), stop. Most photos stop here.
3. Otherwise OCR a few cleaned-up versions too, read each, and keep the reading the reader is
   most confident about (unflagged readings first).

Every operation is written as plain array arithmetic so the website (src/lib/enhance.ts) can do
exactly the same thing with canvas pixels.

    python -m weft_ml.enhance --split dev --variants base,flat,flat_bw   # compare cascades
    python -m weft_ml.enhance --split test --variants base,flat --order base,flat   # measure once

Chosen on dev: base -> flat. Adding flat_bw or the enlarged variants gained nothing on dev
(see reports/ocr-cascade-dev.md), and every extra pass costs seconds in the browser.
"""

from __future__ import annotations

from pathlib import Path as _Path

import numpy as np
from PIL import Image

ML_DIR_ = _Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------- pixel operations


def grey(img: Image.Image) -> np.ndarray:
    """ITU-R 601 luma, rounded, like the website's canvas code. float64, 0-255."""
    a = np.asarray(img.convert("RGB")).astype(np.float64)
    return np.round(0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2])


def downscale(g: np.ndarray, max_side: int = 1800) -> np.ndarray:
    """Shrink so the longest side is at most max_side, averaging blocks of pixels."""
    h, w = g.shape
    f = int(np.ceil(max(h, w) / max_side))
    if f <= 1:
        return g
    h2, w2 = h // f, w // f
    return g[:h2 * f, :w2 * f].reshape(h2, f, w2, f).mean(axis=(1, 3))


def median3(g: np.ndarray) -> np.ndarray:
    """3x3 median filter (edges repeated): removes grain while keeping letter edges sharp."""
    p = np.pad(g, 1, mode="edge")
    h, w = g.shape
    stack = np.stack([p[y:y + h, x:x + w] for y in range(3) for x in range(3)])
    return np.sort(stack, axis=0)[4]


def box_blur(g: np.ndarray, r: int) -> np.ndarray:
    """Mean over a (2r+1) x (2r+1) box, edges repeated. Done separably with running sums."""
    def along(a: np.ndarray, axis: int) -> np.ndarray:
        a = np.moveaxis(a, axis, 0)
        p = np.concatenate([np.repeat(a[:1], r, 0), a, np.repeat(a[-1:], r, 0)], 0)
        c = np.concatenate([np.zeros((1,) + a.shape[1:]), np.cumsum(p, 0)], 0)
        out = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
        return np.moveaxis(out, 0, axis)
    return along(along(g, 0), 1)


def background(g: np.ndarray, r: int) -> np.ndarray:
    """Smooth estimate of the fabric's brightness: three box blurs approximate a Gaussian."""
    for _ in range(3):
        g = box_blur(g, r)
    return g


def flatten(g: np.ndarray, r: int) -> np.ndarray:
    """Divide out uneven lighting and shading so the fabric becomes a flat light grey."""
    return np.clip(g / np.maximum(background(g, r), 1.0) * 200.0, 0, 255)


def stretch(g: np.ndarray, cutoff: float = 0.01) -> np.ndarray:
    """Contrast stretch that ignores the darkest and lightest 1% of pixels (specks, glare)."""
    v = np.floor(g).astype(np.int64).ravel()
    hist = np.bincount(v, minlength=256)
    cut = cutoff * v.size
    cum = np.cumsum(hist)
    lo = int(np.argmax(cum > cut))
    hi = int(255 - np.argmax(np.cumsum(hist[::-1]) > cut))
    if hi <= lo:
        return g
    return np.clip((g - lo) * (255.0 / (hi - lo)), 0, 255)


def otsu(g: np.ndarray) -> np.ndarray:
    """Black and white, at the threshold that best separates ink from fabric (Otsu's method)."""
    v = np.floor(g).astype(np.int64).ravel()
    p = np.bincount(v, minlength=256) / v.size
    w = np.cumsum(p)
    mu = np.cumsum(p * np.arange(256))
    between = (mu[-1] * w - mu) ** 2 / np.maximum(w * (1 - w), 1e-12)
    t = int(np.argmax(between))
    return np.where(np.floor(g) > t, 255.0, 0.0)


def upscale(g: np.ndarray, target: int) -> np.ndarray:
    """Enlarge small photos (bilinear) so letters are tall enough for OCR; at most 3x."""
    h, w = g.shape
    s = min(3.0, target / max(h, w))
    if s <= 1:
        return g
    h2, w2 = round(h * s), round(w * s)
    ys = (np.arange(h2) + 0.5) / s - 0.5
    xs = (np.arange(w2) + 0.5) / s - 0.5
    y0 = np.clip(np.floor(ys).astype(int), 0, h - 1); y1 = np.clip(y0 + 1, 0, h - 1)
    x0 = np.clip(np.floor(xs).astype(int), 0, w - 1); x1 = np.clip(x0 + 1, 0, w - 1)
    fy = np.clip(ys - y0, 0, 1)[:, None]; fx = np.clip(xs - x0, 0, 1)[None, :]
    top = g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx
    bot = g[y1][:, x0] * (1 - fx) + g[y1][:, x1] * fx
    return top * (1 - fy) + bot * fy


def base(g: np.ndarray) -> np.ndarray:
    """What the website always did: min-max contrast stretch."""
    lo, hi = g.min(), g.max()
    return (g - lo) / max(1.0, hi - lo) * 255


def percentile(g: np.ndarray, q: float) -> float:
    """numpy's default (linear) percentile, written out so the website can match it."""
    v = np.sort(g.ravel())
    pos = (v.size - 1) * q / 100
    lo = int(np.floor(pos))
    hi = min(lo + 1, v.size - 1)
    return float(v[lo] + (v[hi] - v[lo]) * (pos - lo))


def estimate_skew(g: np.ndarray, max_angle: int = 60) -> float:
    """Angle (degrees) of the text lines: the rotation at which the darkest pixels line up
    into the sharpest rows (projection profile). 0 for a level photo."""
    small = downscale(g, 400)
    f = stretch(flatten(median3(small), 8))
    t = percentile(f, 12)
    ys, xs = np.nonzero(f < t)
    if xs.size < 50:
        return 0.0
    xs = xs - xs.mean()
    ys = ys - ys.mean()
    best_a, best_s = 0, -1.0
    for a in range(-max_angle, max_angle + 1):
        r = np.deg2rad(a)
        proj = xs * np.sin(r) + ys * np.cos(r)
        lo = proj.min()
        bins = int(np.floor(proj.max() - lo)) + 1
        idx = np.minimum(bins - 1, np.floor(proj - lo).astype(int))
        s = float((np.bincount(idx, minlength=bins).astype(float) ** 2).sum())
        if s > best_s:
            best_a, best_s = a, s
    return float(best_a)


def rotate(g: np.ndarray, angle: float) -> np.ndarray:
    """Rotate so lines at `angle` (as estimate_skew reports them) become level. Bilinear,
    canvas grows to fit, new corners filled with the photo's light background."""
    if angle == 0:
        return g
    r = np.deg2rad(angle)
    c, s = np.cos(r), np.sin(r)
    h, w = g.shape
    w2 = int(np.ceil(abs(w * c) + abs(h * s)))
    h2 = int(np.ceil(abs(w * s) + abs(h * c)))
    fill = percentile(g, 90)
    yy, xx = np.mgrid[0:h2, 0:w2].astype(np.float64)
    xo = xx - (w2 - 1) / 2
    yo = yy - (h2 - 1) / 2
    sx = xo * c + yo * s + (w - 1) / 2
    sy = -xo * s + yo * c + (h - 1) / 2
    x0 = np.floor(sx).astype(int); y0 = np.floor(sy).astype(int)
    fx = sx - x0; fy = sy - y0
    padded = np.pad(g, 1, mode="constant", constant_values=fill)
    def at(yi, xi):
        ok = (xi >= -1) & (xi <= w) & (yi >= -1) & (yi <= h)
        return np.where(ok, padded[np.clip(yi + 1, 0, h + 1), np.clip(xi + 1, 0, w + 1)], fill)
    top = at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx
    bot = at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx
    return top * (1 - fy) + bot * fy


def light_text(g: np.ndarray) -> float:
    """How much more the strong detail is light-on-dark than dark-on-light. Above LIGHT_TEXT
    the label is printed in white on a dark fabric (common on black garments)."""
    small = median3(downscale(g, 400))
    res = small - background(small, 8)
    t = percentile(np.abs(res), 95)
    return float((res > t).sum()) / max(1.0, float((res < -t).sum()))


LIGHT_TEXT = 1.0


def perpendicular(skew: float) -> float:
    """The other candidate angle: a long, narrow label's stitched edges run at right angles
    to its text, and near 45° the two look equally strong to estimate_skew."""
    return skew - 90 if skew > 0 else skew + 90


# ---------------------------------------------------------------- variants

def variant(name: str, img: Image.Image) -> Image.Image:
    g = downscale(grey(img))
    if name.startswith("level_"):
        # Straightened first (see estimate_skew), then prepared as the named variant.
        g = rotate(g, estimate_skew(g))
        name = name[len("level_"):]
    if name == "base":
        out = base(g)
    elif name == "flat":
        out = stretch(flatten(median3(g), 15))
    elif name == "flat_bw":
        out = otsu(stretch(flatten(box_blur(g, 1), 15)))
    elif name == "up_flat":
        out = stretch(flatten(median3(upscale(g, 1400)), 25))
    elif name == "up_flat_bw":
        out = otsu(stretch(flatten(box_blur(upscale(g, 1400), 1), 25)))
    else:
        raise KeyError(name)
    return Image.fromarray(np.clip(np.floor(out), 0, 255).astype(np.uint8))


VARIANTS = ("base", "flat", "flat_bw", "up_flat", "up_flat_bw")
CASCADE = ("base", "flat")


# ---------------------------------------------------------------- cascade

def choose(readings: list) -> int:
    """Index of the reading to keep: unflagged before flagged, then the most confident."""
    return max(range(len(readings)), key=lambda i: (not readings[i].needs_review, readings[i].confidence))


MIN_SKEW = 3.0  # degrees: below this a photo counts as level and the level_ passes are skipped


def cascade(readings_by_variant: dict[str, object], order: tuple[str, ...], skew: float = 0.0
            ) -> tuple[object, int]:
    """Simulate the cascade on precomputed readings. The first pass always runs; if its reading
    isn't flagged, stop. Otherwise run the rest (straightened passes only when the photo is
    tilted by at least MIN_SKEW) and keep the best reading. Returns it and the OCR passes used."""
    first = readings_by_variant[order[0]]
    if not first.needs_review:
        return first, 1
    run = [v for v in order if not (v.startswith("level_") and abs(skew) < MIN_SKEW)]
    rs = [readings_by_variant[v] for v in run]
    return rs[choose(rs)], len(run)


# ---------------------------------------------------------------- experiment

def _ocr_job(args):
    from .ocr import tesseract_stdout

    path, names = args
    with Image.open(path) as img:
        img = img.convert("RGB")
        out = {n: tesseract_stdout(variant(n, img)) for n in names if n != "_skew"}
        if "_skew" in names:
            out["_skew"] = estimate_skew(downscale(grey(img)))
        return out


def ocr_variants(examples, data_dir, names, cache_path, workers: int = 2) -> dict[str, dict[str, str]]:
    """OCR text of every label under every variant, cached as JSON (OCR is the slow part)."""
    import json
    from concurrent.futures import ProcessPoolExecutor

    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    todo = [e for e in examples if any(n not in cache.get(e.id, {}) for n in names)]
    if todo:
        jobs = [(data_dir / e.meta["image"], [n for n in names if n not in cache.get(e.id, {})]) for e in todo]
        with ProcessPoolExecutor(workers) as pool:
            for i, (e, out) in enumerate(zip(todo, pool.map(_ocr_job, jobs, chunksize=4)), 1):
                cache.setdefault(e.id, {}).update(out)
                if i % 50 == 0:
                    print(f"  OCR {i}/{len(todo)}", flush=True)
        cache_path.write_text(json.dumps(cache))
    return cache


def main() -> None:
    import argparse
    import itertools
    from pathlib import Path

    from .evaluate import DATA, MODEL, REPORTS
    from .models.reader import LabelReader
    from .schema import aggregate, load_examples

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="dev")
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--variants", default=",".join(VARIANTS))
    ap.add_argument("--order", default=None, help="cascade to report (default: search on this split)")
    ap.add_argument("--workers", type=int, default=2)
    args = ap.parse_args()

    names = args.variants.split(",")
    examples = load_examples(args.data / f"{args.split}.jsonl")
    texts = ocr_variants(examples, args.data, names + ["_skew"], args.data / f"ocr-variants-{args.split}.json", args.workers)
    reader = LabelReader.load(MODEL)
    gold = {e.id: aggregate(e.sections) for e in examples}
    noise = {e.id: e.meta.get("noise", "?") for e in examples}
    reads = {e.id: {n: reader.read(texts[e.id][n]) for n in names} for e in examples}

    def exact(g, p):
        return set(g) == set(p) and all(abs(g[k] - p[k]) <= 1 for k in g)

    def score(order):
        rows = []
        for e in examples:
            r, passes = cascade(reads[e.id], order, texts[e.id]["_skew"])
            rows.append((noise[e.id], exact(gold[e.id], r.composition), r.needs_review, passes))
        return rows

    def summary(rows, subset=None):
        rs = [r for r in rows if subset is None or r[0] == subset]
        n = len(rs)
        shown = [ok for _, ok, flag, _ in rs if not flag]
        return {"n": n, "exact": sum(ok for _, ok, _, _ in rs) / n, "flagged": sum(f for _, _, f, _ in rs) / n,
                "unflagged_exact": (sum(shown) / len(shown)) if shown else float("nan"),
                "passes": sum(p for *_, p in rs) / n}

    if args.order:
        candidates = [tuple(args.order.split(",")), ("base",)]
    else:
        # Every cascade that starts with the website's usual preparation, up to 4 passes.
        others = [n for n in names if n != "base"]
        candidates = [("base",)] + [("base",) + c for k in range(1, min(4, len(others)) + 1)
                                    for c in itertools.combinations(others, k)]
    results = [(order, score(order)) for order in candidates]
    if not args.order:
        results.sort(key=lambda x: (-summary(x[1])["exact"], summary(x[1])["passes"]))

    def fmt(s):
        return (f"{s['exact']:.1%} | {s['flagged']:.1%} | {s['unflagged_exact']:.1%} | {s['passes']:.2f}")

    lines = [f"# OCR cascade on {args.split}", "",
             "Exact match of the classical reader when flagged photos get extra OCR passes with cleaned-up images. "
             "Passes = average OCR runs per photo.", "",
             "| Cascade | Exact match | Flagged | Exact when not flagged | Passes |", "|---|---|---|---|---|"]
    for order, rows in results[:12]:
        lines.append(f"| {' → '.join(order)} | {fmt(summary(rows))} |")
    best_order, best_rows = results[0]
    lines += ["", f"## By photo quality: {' → '.join(best_order)}", "",
              "| Photos | n | Exact match | Flagged | Exact when not flagged | Passes |", "|---|---|---|---|---|---|"]
    base_rows = score(("base",))
    for q in ("clean", "mild", "hard"):
        s, b = summary(best_rows, q), summary(base_rows, q)
        lines.append(f"| {q.capitalize()} | {s['n']} | {s['exact']:.1%} (was {b['exact']:.1%}) | {s['flagged']:.1%} "
                     f"| {s['unflagged_exact']:.1%} | {s['passes']:.2f} |")
    report = "\n".join(lines) + "\n"
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"ocr-cascade-{args.split}.md").write_text(report)
    print(report)


if __name__ == "__main__":
    main()


def parity_fixture(path, image_path) -> None:
    """Expected outputs of each step on a small crop of a damaged label, for src/lib/enhance.test.ts."""
    import json

    with Image.open(image_path) as img:
        crop = img.convert("RGB").crop((60, 40, 60 + 48, 40 + 36))
    rgb = np.asarray(crop).astype(int)
    g = grey(crop)
    big = np.kron(g, np.ones((3, 3)))  # 144 x 108, downscaled by 2 with max_side 80
    out = {
        "width": g.shape[1], "height": g.shape[0],
        "rgb": rgb.ravel().tolist(),
        "grey": g.ravel().astype(int).tolist(),
        "median3": median3(g).ravel().astype(int).tolist(),
        "boxBlur2": np.round(box_blur(g, 2), 6).ravel().tolist(),
        "flatten15": np.round(flatten(g, 15), 6).ravel().tolist(),
        "stretch": np.floor(stretch(g)).ravel().astype(int).tolist(),
        "base": np.floor(base(g)).ravel().astype(int).tolist(),
        "flat": np.asarray(variant("flat", crop)).ravel().astype(int).tolist(),
        "downscale": {"width": big.shape[1], "height": big.shape[0], "maxSide": 80,
                      "outWidth": downscale(big, 80).shape[1],
                      "out": np.round(downscale(big, 80), 6).ravel().tolist()},
    }
    # A tilted label, shrunk so the fixture stays small: skew estimate and rotation.
    tilted = ML_DIR_ / "data" / "synthetic-rotated" / "images" / "test" / "test-000001.jpg"
    if tilted.exists():
        with Image.open(tilted) as t_img:
            t_img = t_img.convert("RGB")
            t_img.thumbnail((110, 110))
            tg = grey(t_img)
        skew = estimate_skew(tg)
        out["lightText"] = light_text(tg)
        out["lightTextInverted"] = light_text(255 - tg)
        out["tilted"] = {"width": tg.shape[1], "height": tg.shape[0], "grey": tg.ravel().astype(int).tolist(),
                         "skew": skew, "p90": percentile(tg, 90),
                         "rotated": np.round(rotate(tg, skew), 3).ravel().tolist(),
                         "rotatedWidth": rotate(tg, skew).shape[1]}
    Path_ = __import__("pathlib").Path
    Path_(path).parent.mkdir(parents=True, exist_ok=True)
    Path_(path).write_text(json.dumps(out))
