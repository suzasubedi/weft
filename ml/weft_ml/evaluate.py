"""Evaluate label readers on the same test set, with the same metrics.

Metrics (computed on the flattened composition the website actually scores):
- fibre precision / recall / F1: did it find the right fibres?
- % error (MAE): for fibres it got right, how far off are the percentages, in points?
- exact match: every fibre right and every percentage within 1 point
- grade accuracy: does the A-E fibre grade come out the same as the truth?
- no output: how often it returned nothing at all

Systems:
- rules:  the reader that ships on the website today (run through Node with tsx)
- reader: the trained LabelReader in this package
- reader-norepair: the trained reader without the constraint-based repair step (ablation)
- web: the compressed export the website runs in the browser (weft_ml/export_web.py)
- transformer: the reader with a fine-tuned transformer tagger (weft_ml/transformer, needs torch)

    python -m weft_ml.evaluate --split test --systems rules,reader,reader-norepair
    python -m weft_ml.evaluate --split test --input clean_text   # upper bound: perfect OCR
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from .schema import Example, aggregate, load_examples
from .sitedata import grade

ML_DIR = Path(__file__).resolve().parent.parent
REPO = ML_DIR.parent
DATA = ML_DIR / "data" / "synthetic"
MODEL = ML_DIR / "artifacts" / "label_reader.joblib"
REPORTS = ML_DIR / "reports"


# ---------------------------------------------------------------- systems

def run_rules(texts: dict[str, str]) -> dict[str, dict[str, float]]:
    """Run the website's own TypeScript reader on every text."""
    tsx = ["tsx"] if shutil.which("tsx") else ["npx", "--yes", "tsx"]
    payload = "".join(json.dumps({"id": k, "text": v}) + "\n" for k, v in texts.items())
    proc = subprocess.run(
        tsx + [str(ML_DIR / "scripts" / "rules_baseline.ts")],
        input=payload, capture_output=True, text=True, cwd=REPO, timeout=600,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"rules baseline failed: {proc.stderr[:500]}")
    out = {}
    for line in proc.stdout.splitlines():
        row = json.loads(line)
        comp: dict[str, float] = {}
        for f in row["fibres"]:
            comp[f["id"]] = comp.get(f["id"], 0) + f["pct"]
        out[row["id"]] = comp
    return out


def run_reader(texts: dict[str, str], repair: bool = True, model_path: Path = MODEL) -> dict[str, dict[str, float]]:
    from .models.reader import LabelReader

    reader = LabelReader.load(model_path)
    reader.repair = repair
    return {k: reader.read(v).composition for k, v in texts.items()}


def run_web(texts: dict[str, str]) -> dict[str, dict[str, float]]:
    """The compressed model the website ships (public/models/label-reader.json), run by the
    plain-Python reference that the TypeScript port is tested against."""
    from .export_web import WebReader

    reader = WebReader.from_file()
    return {k: reader.read(v).composition for k, v in texts.items()}


TRANSFORMER = ML_DIR / "artifacts" / "transformer-tagger"


def run_transformer(texts: dict[str, str], path: Path = TRANSFORMER) -> dict[str, dict[str, float]]:
    """The reader with the fine-tuned transformer as its tagger (needs torch; see weft_ml/transformer)."""
    from .transformer.model import TransformerReader

    reader = TransformerReader.load(path)
    return {k: reader.read(v).composition for k, v in texts.items()}


SYSTEMS = {
    "rules": lambda texts, model: run_rules(texts),
    "reader": lambda texts, model: run_reader(texts, True, model),
    "reader-norepair": lambda texts, model: run_reader(texts, False, model),
    "web": lambda texts, model: run_web(texts),
    "transformer": lambda texts, model: run_transformer(texts, TRANSFORMER),
}


# ---------------------------------------------------------------- metrics

@dataclass
class Tally:
    n: int = 0
    tp: int = 0
    fp: int = 0
    fn: int = 0
    abs_err: float = 0.0
    matched: int = 0
    exact: int = 0
    grade_ok: int = 0
    empty: int = 0

    def add(self, gold: dict[str, float], pred: dict[str, float]) -> None:
        pred = {f: v for f, v in pred.items() if v > 0}  # a fibre at 0% isn't a reading
        self.n += 1
        g, p = set(gold), set(pred)
        self.tp += len(g & p)
        self.fp += len(p - g)
        self.fn += len(g - p)
        for f in g & p:
            self.abs_err += abs(gold[f] - pred[f])
            self.matched += 1
        if g == p and all(abs(gold[f] - pred[f]) <= 1 for f in g):
            self.exact += 1
        if pred and grade(pred) == grade(gold):
            self.grade_ok += 1
        if not pred:
            self.empty += 1

    def summary(self) -> dict[str, float]:
        prec = self.tp / (self.tp + self.fp) if self.tp + self.fp else 0.0
        rec = self.tp / (self.tp + self.fn) if self.tp + self.fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        return {
            "n": self.n,
            "fibre_precision": round(prec, 3),
            "fibre_recall": round(rec, 3),
            "fibre_f1": round(f1, 3),
            "pct_mae": round(self.abs_err / self.matched, 2) if self.matched else None,
            "exact_match": round(self.exact / self.n, 3) if self.n else 0.0,
            "grade_accuracy": round(self.grade_ok / self.n, 3) if self.n else 0.0,
            "no_output": round(self.empty / self.n, 3) if self.n else 0.0,
        }


def _buckets(ex: Example) -> dict[str, str]:
    m = ex.meta
    n_langs = m.get("n_langs", 1)
    return {
        "noise": m.get("noise", "real"),
        "layout": m.get("layout", "real"),
        "languages": "1" if n_langs == 1 else "2-3" if n_langs <= 3 else "4+",
        "parts": "1" if m.get("n_sections", 1) == 1 else "2+",
    }


@dataclass
class Result:
    system: str
    overall: dict
    by: dict[str, dict[str, dict]] = field(default_factory=dict)


def evaluate(examples: list[Example], preds: dict[str, dict[str, float]], system: str) -> Result:
    overall = Tally()
    by: dict[str, dict[str, Tally]] = defaultdict(lambda: defaultdict(Tally))
    for ex in examples:
        gold = aggregate(ex.sections)
        pred = preds.get(ex.id, {})
        overall.add(gold, pred)
        for key, bucket in _buckets(ex).items():
            by[key][bucket].add(gold, pred)
    return Result(system, overall.summary(), {k: {b: t.summary() for b, t in sorted(v.items())} for k, v in by.items()})


# ---------------------------------------------------------------- report

COLUMNS = [("fibre_f1", "Fibre F1"), ("pct_mae", "% error"), ("exact_match", "Exact match"),
           ("grade_accuracy", "Grade accuracy"), ("no_output", "No output")]


def _fmt(key: str, v) -> str:
    if v is None:
        return "–"
    if key == "pct_mae":
        return f"{v:.2f} pts"
    if key == "fibre_f1":
        return f"{v:.3f}"
    return f"{v * 100:.1f}%"


def markdown(results: list[Result], title: str, n: int) -> str:
    lines = [f"# {title}", "", f"{n} labels. Higher is better, except % error and No output.", ""]
    lines.append("| System | " + " | ".join(c for _, c in COLUMNS) + " |")
    lines.append("|---|" + "---|" * len(COLUMNS))
    for r in results:
        lines.append(f"| {r.system} | " + " | ".join(_fmt(k, r.overall[k]) for k, _ in COLUMNS) + " |")
    for key in ("noise", "languages", "layout", "parts"):
        buckets = sorted({b for r in results for b in r.by.get(key, {})})
        if not buckets:
            continue
        lines += ["", f"## Exact match by {key}", "", "| System | " + " | ".join(buckets) + " |",
                  "|---|" + "---|" * len(buckets)]
        for r in results:
            cells = []
            for b in buckets:
                s = r.by.get(key, {}).get(b)
                cells.append(f"{s['exact_match'] * 100:.1f}% (n={s['n']})" if s else "–")
            lines.append(f"| {r.system} | " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--split", default="test")
    p.add_argument("--data", type=Path, default=DATA, help="folder with <split>.jsonl")
    p.add_argument("--systems", default="rules,reader,reader-norepair")
    p.add_argument("--input", default="ocr_text", choices=["ocr_text", "clean_text"])
    p.add_argument("--model", type=Path, default=MODEL)
    p.add_argument("--name", default=None, help="report file name (default: <split>-<input>)")
    p.add_argument("--transformer", type=Path, default=None, help="fine-tuned tagger folder (default artifacts/transformer-tagger)")
    a = p.parse_args()
    if a.transformer:
        SYSTEMS["transformer"] = lambda texts, model: run_transformer(texts, a.transformer)

    examples = load_examples(a.data / f"{a.split}.jsonl")
    texts = {ex.id: (getattr(ex, a.input) or "") for ex in examples}
    results = []
    for system in a.systems.split(","):
        preds = SYSTEMS[system](texts, a.model)
        results.append(evaluate(examples, preds, system))

    name = a.name or f"{a.split}-{a.input.replace('_text', '')}"
    REPORTS.mkdir(parents=True, exist_ok=True)
    input_desc = "OCR output from rendered photos" if a.input == "ocr_text" else "the printed text (perfect OCR)"
    md = markdown(results, f"Label reading on {a.split} ({input_desc})", len(examples))
    (REPORTS / f"{name}.md").write_text(md, encoding="utf-8")
    (REPORTS / f"{name}.json").write_text(json.dumps([r.__dict__ for r in results], indent=2), encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
