"""Tilted copies of the synthetic labels, to test how the reader copes with photos taken at an angle.

Real photos are rarely level (a care label is usually photographed still sewn into the garment),
but the synthetic set was. Each label image is rotated by a random angle (uniform, ±40 degrees,
seeded per label) with the corners filled by the label's own background.

    python -m weft_ml.rotated_set            # writes data/synthetic-rotated/{dev,test}.jsonl + images
"""

from __future__ import annotations

import json
import random
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

ML_DIR = Path(__file__).resolve().parent.parent
SRC = ML_DIR / "data" / "synthetic"
OUT = ML_DIR / "data" / "synthetic-rotated"
MAX_ANGLE = 40


def main() -> None:
    for split in ("dev", "test"):
        (OUT / "images" / split).mkdir(parents=True, exist_ok=True)
        rows = []
        for line in (SRC / f"{split}.jsonl").read_text().splitlines():
            d = json.loads(line)
            rng = random.Random(zlib.crc32(f"rotate:{d['id']}".encode()))
            angle = rng.uniform(-MAX_ANGLE, MAX_ANGLE)
            with Image.open(SRC / d["meta"]["image"]) as img:
                img = img.convert("RGB")
                bg = tuple(int(v) for v in np.median(np.asarray(img).reshape(-1, 3), axis=0))
                rot = img.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=bg)
            rel = f"images/{split}/{d['id']}.jpg"
            rot.save(OUT / rel, quality=90)
            d["meta"] = {**d["meta"], "image": rel, "rotation": round(angle, 2)}
            d["ocr_text"] = None  # OCR'd fresh by enhance.py
            rows.append(json.dumps(d, ensure_ascii=False))
        (OUT / f"{split}.jsonl").write_text("\n".join(rows) + "\n")
        print(split, len(rows))


if __name__ == "__main__":
    main()
