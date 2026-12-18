"""Photos taken at an angle: how much straightening helps, on level and tilted labels.

Needs the OCR caches that enhance.py writes for both sets:

    python -m weft_ml.rotated_set
    python -m weft_ml.enhance --split dev --data data/synthetic-rotated --variants base,flat,level_base,level_flat
    python -m weft_ml.enhance --split dev --variants base,flat,level_base,level_flat
    python -m weft_ml.tilt_report --split dev      # compare designs (writes reports/tilt-dev.md)
    python -m weft_ml.tilt_report --split test     # measure the chosen one once

The chosen design ("straighten first if tilted") was picked on dev: it reads tilted photos
about as well as running every pass, at a fraction of the OCR passes.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .enhance import MIN_SKEW, choose
from .evaluate import MODEL, REPORTS
from .models.reader import LabelReader
from .schema import aggregate, load_examples

ML_DIR = Path(__file__).resolve().parent.parent
SETS = (("Level photos", ML_DIR / "data" / "synthetic"), ("Tilted photos (±40°)", ML_DIR / "data" / "synthetic-rotated"))

# Each design: given whether the photo measured as tilted, the first pass and the passes to add
# if the first reading is flagged.
DESIGNS = {
    "Before: base → flat": lambda tilted: ("base", ["flat"]),
    "Every pass (straightened ones if tilted)": lambda tilted: ("base", ["flat"] + (["level_base", "level_flat"] if tilted else [])),
    "Straighten first if tilted (chosen)": lambda tilted: ("level_base", ["level_flat"]) if tilted else ("base", ["flat"]),
}
CHOSEN = "Straighten first if tilted (chosen)"


def exact(g: dict, p: dict) -> bool:
    return set(g) == set(p) and all(abs(g[k] - p[k]) <= 1 for k in g)


def run(design, reads: dict, skew: float):
    first, rest = design(abs(skew) >= MIN_SKEW)
    got = [reads[first]]
    if not got[0].needs_review:
        return got[0], 1
    got += [reads[v] for v in rest]
    return got[choose(got)], len(got)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="dev")
    args = ap.parse_args()

    reader = LabelReader.load(MODEL)
    lines = [f"# Tilted photos: {args.split} split", "",
             "Exact match of the classical reader on the same labels, level and rotated by a random angle up to ±40°. "
             "Passes = average OCR runs per photo. A photo counts as tilted when its measured angle is at least "
             f"{MIN_SKEW:g}°.", ""]
    results = {}
    for set_name, data in SETS:
        examples = load_examples(data / f"{args.split}.jsonl")
        cache = json.loads((data / f"ocr-variants-{args.split}.json").read_text())
        reads = {e.id: {v: reader.read(cache[e.id][v]) for v in ("base", "flat", "level_base", "level_flat")}
                 for e in examples}
        tilted_share = sum(abs(cache[e.id]["_skew"]) >= MIN_SKEW for e in examples) / len(examples)
        lines += [f"## {set_name} (n = {len(examples)}; measured as tilted: {tilted_share:.0%})", "",
                  "| Design | Exact match | Flagged | Exact when not flagged | Passes |", "|---|---|---|---|---|"]
        for name, design in DESIGNS.items():
            out = [run(design, reads[e.id], cache[e.id]["_skew"]) for e in examples]
            ok = [exact(aggregate(e.sections), r.composition) for e, (r, _) in zip(examples, out)]
            flagged = [r.needs_review for r, _ in out]
            shown = [o for o, f in zip(ok, flagged) if not f]
            row = {"exact": sum(ok) / len(ok), "flagged": sum(flagged) / len(ok),
                   "unflagged": sum(shown) / max(1, len(shown)), "passes": sum(p for _, p in out) / len(out)}
            results[(set_name, name)] = row
            bold = "**" if name == CHOSEN else ""
            lines.append(f"| {bold}{name}{bold} | {bold}{row['exact']:.1%}{bold} | {row['flagged']:.1%} | "
                         f"{row['unflagged']:.1%} | {row['passes']:.2f} |")
        lines.append("")
    report = "\n".join(lines)
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"tilt-{args.split}.md").write_text(report)
    print(report)


if __name__ == "__main__":
    main()
