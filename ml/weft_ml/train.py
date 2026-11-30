"""Train the LabelReader on the synthetic training split and pick settings on the dev split.

    python -m weft_ml.train                 # train with default settings
    python -m weft_ml.train --sweep         # try a few regularisation strengths, keep the best on dev
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from .evaluate import DATA, MODEL, evaluate
from .models.reader import LabelReader
from .schema import load_examples


def train_and_score(train, dev, c_tagger: float, text_field: str) -> tuple[LabelReader, dict]:
    started = time.time()
    reader = LabelReader(c_tagger=c_tagger).fit(train, text_field=text_field)
    preds = {ex.id: reader.read(ex.ocr_text or "").composition for ex in dev}
    result = evaluate(dev, preds, f"reader C={c_tagger}")
    result.overall["train_seconds"] = round(time.time() - started, 1)
    return reader, result.overall


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, default=DATA)
    p.add_argument("--out", type=Path, default=MODEL)
    p.add_argument("--c", type=float, default=4.0, help="tagger regularisation (higher = less regularised)")
    p.add_argument("--sweep", action="store_true")
    p.add_argument("--text", default="both", choices=["ocr_text", "clean_text", "both"],
                   help="train on OCR text, printed text, or both")
    a = p.parse_args()

    train = load_examples(a.data / "train.jsonl")
    dev = load_examples(a.data / "dev.jsonl")
    print(f"train: {len(train)} labels, dev: {len(dev)} labels")

    grid = [0.5, 2.0, 8.0] if a.sweep else [a.c]
    best, best_score, log = None, -1.0, []
    for c in grid:
        reader, scores = train_and_score(train, dev, c, a.text)
        log.append({"c_tagger": c, **scores})
        print(f"C={c}: dev exact match {scores['exact_match']:.3f}, fibre F1 {scores['fibre_f1']:.3f} "
              f"({scores['train_seconds']}s)")
        if scores["exact_match"] > best_score:
            best, best_score = reader, scores["exact_match"]

    best.save(a.out)
    (a.out.parent / "training_log.json").write_text(json.dumps(log, indent=2))
    print(f"saved best model (dev exact match {best_score:.3f}) -> {a.out}")


if __name__ == "__main__":
    main()
