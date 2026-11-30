"""Build the synthetic care-label dataset.

For every example: sample a composition -> write label text -> render a photo -> OCR it
-> project the entity labels onto the OCR text. Splits:

- train / dev: training fonts
- test:        held-out fonts the model never saw, to measure generalisation

Every example is seeded from (seed, split, index), so the same command always produces
the same dataset.

    python -m weft_ml.build_dataset --train 2000 --dev 300 --test 600 --workers 4
"""

from __future__ import annotations

import argparse
import random
import time
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from .ocr import ocr_image, tesseract_available
from .schema import Example, write_jsonl
from .synth.compose import sample_composition
from .synth.layout import render_text
from .synth.render import NOISE_LEVELS, fonts, render_label
from .textproc import project_spans

DATA = Path(__file__).resolve().parent.parent / "data"
NOISE_WEIGHTS = (25, 45, 30)  # clean, mild, hard


def make_example(args: tuple[int, str, int, Path, bool]) -> dict:
    seed, split, index, image_dir, save_image = args
    rng = random.Random(zlib.crc32(f"{seed}:{split}:{index}".encode()))
    category, sections = sample_composition(rng)
    text, spans, meta = render_text(sections, rng)

    noise = rng.choices(NOISE_LEVELS, weights=NOISE_WEIGHTS)[0]
    font_split = "heldout" if split == "test" else "train"
    font_path = rng.choice(fonts(font_split))
    img, render_meta = render_label(text, rng, font_path, noise)

    ex_id = f"{split}-{index:06d}"
    if save_image:
        image_dir.mkdir(parents=True, exist_ok=True)
        img.save(image_dir / f"{ex_id}.jpg", quality=88)

    ocr_text = ocr_image(img)
    ex = Example(
        id=ex_id,
        split=split,
        clean_text=text,
        ocr_text=ocr_text,
        sections=sections,
        spans=spans,
        ocr_spans=project_spans(text, ocr_text, spans),
        meta={**meta, **render_meta, "category": category, "noise": noise, "font_split": font_split,
              "source": "synthetic", "image": f"images/{split}/{ex_id}.jpg" if save_image else None},
    )
    return ex.to_dict()


def build_split(split: str, n: int, seed: int, out: Path, workers: int, save_images: bool) -> None:
    started = time.time()
    jobs = [(seed, split, i, out / "images" / split, save_images) for i in range(n)]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        rows = list(pool.map(make_example, jobs, chunksize=8))
    write_jsonl(out / f"{split}.jsonl", rows)
    print(f"{split}: {n} labels in {time.time() - started:.0f}s -> {out / f'{split}.jsonl'}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--train", type=int, default=2000)
    p.add_argument("--dev", type=int, default=300)
    p.add_argument("--test", type=int, default=600)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--out", type=Path, default=DATA / "synthetic")
    p.add_argument("--no-images", action="store_true", help="don't keep the rendered images (saves disk)")
    a = p.parse_args()
    if not tesseract_available():
        raise SystemExit("Tesseract isn't installed. On a Mac: brew install tesseract")
    for split, n in (("train", a.train), ("dev", a.dev), ("test", a.test)):
        if n:
            build_split(split, n, a.seed, a.out, a.workers, not a.no_images)


if __name__ == "__main__":
    main()
