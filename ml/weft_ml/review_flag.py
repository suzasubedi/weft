"""How well the "check this" flag works: the reader should ask for a check exactly when it's wrong.

The website shows a reading with a "Check this one" warning when the reader isn't sure: no
fibres found, a part not adding up to 100%, low tagger confidence, or a guessed 100%. This
measures that flag as an error detector (selective prediction):

- flagged: share of labels the reader asks the person to check
- accuracy when not flagged: exact match on the labels it presents with confidence
- errors caught: share of wrong readings that were flagged

    python -m weft_ml.review_flag --split test
"""

from __future__ import annotations

import argparse
from pathlib import Path

from .evaluate import DATA, REPORTS
from .export_web import WebReader
from .schema import aggregate, load_examples


def exact(gold: dict[str, float], pred: dict[str, float]) -> bool:
    return set(gold) == set(pred) and all(abs(gold[k] - pred[k]) <= 1 for k in gold)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="test")
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--system", default="web", choices=["web", "reader", "transformer"])
    ap.add_argument("--transformer", type=Path, default=None)
    args = ap.parse_args()

    if args.system == "web":
        reader = WebReader.from_file()
    elif args.system == "reader":
        from .models.reader import LabelReader
        from .evaluate import MODEL

        reader = LabelReader.load(MODEL)
    else:
        from .transformer.model import TransformerReader
        from .evaluate import TRANSFORMER

        reader = TransformerReader.load(args.transformer or TRANSFORMER)
    examples = list(load_examples(args.data / f"{args.split}.jsonl"))
    by_noise: dict[str, list[tuple[bool, bool]]] = {}
    rows = []
    for ex in examples:
        r = reader.read(ex.ocr_text or "")
        row = (exact(aggregate(ex.sections), r.composition), r.needs_review)
        rows.append(row)
        by_noise.setdefault(ex.meta.get("noise", "?"), []).append(row)

    def stats(rs: list[tuple[bool, bool]]) -> tuple[str, ...]:
        shown = [ok for ok, flag in rs if not flag]
        wrong = [flag for ok, flag in rs if not ok]
        return (
            str(len(rs)),
            f"{sum(ok for ok, _ in rs) / len(rs):.1%}",
            f"{sum(flag for _, flag in rs) / len(rs):.1%}",
            f"{sum(shown) / len(shown):.1%}" if shown else "-",
            f"{sum(wrong)}/{len(wrong)}",
        )

    lines = [
        f"# Review flag: {args.split} split ({ {'web': 'browser model', 'reader': 'full classical model', 'transformer': 'transformer tagger'}[args.system] }, OCR input)",
        "",
        "| Labels | n | Exact match | Flagged for checking | Exact match when not flagged | Errors caught |",
        "|---|---|---|---|---|---|",
        "| All | " + " | ".join(stats(rows)) + " |",
    ]
    for noise in ("clean", "mild", "hard"):
        if noise in by_noise:
            lines.append(f"| {noise.capitalize()} photos | " + " | ".join(stats(by_noise[noise])) + " |")
    report = "\n".join(lines) + "\n"
    REPORTS.mkdir(exist_ok=True)
    suffix = "" if args.system == "web" else f"-{args.system}"
    (REPORTS / f"review-flag-{args.split}{suffix}.md").write_text(report)
    print(report)


if __name__ == "__main__":
    main()
