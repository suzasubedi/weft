"""Export the trained LabelReader as a small JSON file the website can run in the browser.

Compression, chosen on the dev split (see reports/web-export.md):
- Tagger: drop features whose largest weight across all tags is below 0.1. That removes about
  three quarters of them with no change in dev accuracy.
- Weights stored as 8-bit integers with one scale per matrix (int8 quantisation).
- The normalisers keep their whole n-gram vocabulary: TF-IDF normalises over every known
  n-gram, so dropping n-grams would change the numbers even where their weights are small.

`WebReader` runs inference from the exported file in plain Python, in exactly the order the
TypeScript port in the website does. It is the reference the TypeScript is tested against,
and it is what `evaluate --systems web` scores.

    python -m weft_ml.export_web                     # writes ../public/models/label-reader.json
    python -m weft_ml.evaluate --systems reader,web  # check the export lost nothing
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import re
from pathlib import Path

import numpy as np

from . import __version__
from .models.reader import LabelReader

ML_DIR = Path(__file__).resolve().parent.parent
MODEL = ML_DIR / "artifacts" / "label_reader.joblib"
OUT = ML_DIR.parent / "public" / "models" / "label-reader.json"

TAGGER_PRUNE = 0.1


def _quantise(w: np.ndarray) -> tuple[str, float]:
    """Row-major int8 weights (one row per feature, one column per class) and their scale."""
    scale = float(np.abs(w).max()) / 127
    q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)
    return base64.b64encode(q.tobytes()).decode("ascii"), scale


def export(reader: LabelReader, prune: float = TAGGER_PRUNE) -> dict:
    dv, lr = reader.tagger.steps[0][1], reader.tagger.steps[1][1]
    coef = lr.coef_  # (classes, features)
    keep = np.flatnonzero(np.abs(coef).max(axis=0) >= prune)
    names = dv.get_feature_names_out()
    weights, scale = _quantise(coef[:, keep].T)
    out = {
        "format": "weft-label-reader",
        "version": __version__,
        "tagger": {
            "classes": [str(c) for c in lr.classes_],
            "features": [str(names[k]) for k in keep],
            "weights": weights,
            "scale": scale,
            "intercept": [float(x) for x in lr.intercept_],
        },
        "repair": reader.repair,
    }
    for key, pipe in (("fibres", reader.fibre_norm), ("parts", reader.part_norm)):
        tv, clf = pipe.steps[0][1], pipe.steps[1][1]
        assert tv.analyzer == "char_wb" and tv.lowercase and tv.sublinear_tf and tv.norm == "l2"
        vocab = sorted(tv.vocabulary_.items(), key=lambda kv: kv[1])
        w, s = _quantise(clf.coef_.T)
        out[key] = {
            "classes": [str(c) for c in clf.classes_],
            "ngrams": [g for g, _ in vocab],
            "ngramRange": list(tv.ngram_range),
            "idf": [round(float(x), 6) for x in tv.idf_],
            "weights": w,
            "scale": s,
            "intercept": [float(x) for x in clf.intercept_],
        }
    return out


# ---------------------------------------------------------------- reference inference

def _softmax(z: list[float]) -> list[float]:
    m = max(z)
    e = [math.exp(v - m) for v in z]
    t = sum(e)
    return [v / t for v in e]


class _Linear:
    def __init__(self, block: dict, n_rows: int):
        self.classes = block["classes"]
        k = len(self.classes)
        q = np.frombuffer(base64.b64decode(block["weights"]), dtype=np.int8).reshape(n_rows, k)
        self.rows = [[int(v) * block["scale"] for v in row] for row in q.tolist()]
        self.intercept = block["intercept"]

    def proba(self, active: list[tuple[int, float]]) -> list[float]:
        z = list(self.intercept)
        for row, value in active:
            w = self.rows[row]
            for c in range(len(z)):
                z[c] += w[c] * value
        return _softmax(z)


class _CharNgramNormaliser:
    """TF-IDF over character n-grams inside word boundaries (scikit-learn's 'char_wb'),
    sublinear tf, L2 norm, then a multinomial logistic regression."""

    _ws = re.compile(r"\s\s+")

    def __init__(self, block: dict):
        self.index = {g: i for i, g in enumerate(block["ngrams"])}
        self.idf = block["idf"]
        self.lo, self.hi = block["ngramRange"]
        self.linear = _Linear(block, len(block["ngrams"]))
        self.classes_ = np.array(self.linear.classes)

    def ngrams(self, text: str) -> list[str]:
        text = self._ws.sub(" ", text.lower())
        out = []
        for w in text.split():
            w = " " + w + " "
            for n in range(self.lo, self.hi + 1):
                off = 0
                out.append(w[off:off + n])
                while off + n < len(w):
                    off += 1
                    out.append(w[off:off + n])
                if off == 0:
                    break
        return out

    def predict_proba(self, texts: list[str]) -> np.ndarray:
        rows = []
        for text in texts:
            counts: dict[int, int] = {}
            for g in self.ngrams(text):
                i = self.index.get(g)
                if i is not None:
                    counts[i] = counts.get(i, 0) + 1
            vec = [(i, (1 + math.log(c)) * self.idf[i]) for i, c in counts.items()]
            norm = math.sqrt(sum(v * v for _, v in vec))
            active = [(i, v / norm) for i, v in vec] if norm > 0 else []
            rows.append(self.linear.proba(active))
        return np.array(rows)


class _Tagger:
    def __init__(self, block: dict):
        self.index = {f: i for i, f in enumerate(block["features"])}
        self.linear = _Linear(block, len(block["features"]))
        self.classes_ = np.array(self.linear.classes)

    def predict_proba(self, feats: list[dict[str, float]]) -> np.ndarray:
        rows = []
        for f in feats:
            active = [(self.index[k], v) for k, v in f.items() if v != 0 and k in self.index]
            rows.append(self.linear.proba(active))
        return np.array(rows)


class WebReader(LabelReader):
    """The exported model, run the way the website runs it."""

    def __init__(self, model: dict):
        super().__init__(repair=model.get("repair", True))
        self.tagger = _Tagger(model["tagger"])
        self.fibre_norm = _CharNgramNormaliser(model["fibres"])
        self.part_norm = _CharNgramNormaliser(model["parts"])

    @staticmethod
    def from_file(path: Path = OUT) -> "WebReader":
        return WebReader(json.loads(Path(path).read_text()))


def parity_cases(reader: "WebReader", texts: list[tuple[str, str]]) -> list[dict]:
    """Expected outputs for the TypeScript parity test."""
    out = []
    for id_, text in texts:
        r = reader.read(text)
        out.append({
            "id": id_,
            "text": text,
            "sections": [s.to_dict() for s in r.sections],
            "composition": r.composition,
            "confidence": r.confidence,
            "needsReview": r.needs_review,
            "entities": [[e.label, e.value, e.line, round(e.confidence, 9)] for e in r.entities],
            "notes": r.notes,
        })
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", type=Path, default=MODEL)
    ap.add_argument("--out", type=Path, default=OUT)
    ap.add_argument("--prune", type=float, default=TAGGER_PRUNE)
    ap.add_argument("--parity", type=Path, default=None,
                    help="also write expected outputs on dev/test OCR texts to this JSON file")
    ap.add_argument("--parity-n", type=int, default=0, help="limit the parity cases (0 = all dev + test)")
    args = ap.parse_args()
    reader = LabelReader.load(args.model)
    data = export(reader, args.prune)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, separators=(",", ":")))
    n_full = reader.tagger.steps[1][1].coef_.shape[1]
    print(f"wrote {args.out} ({args.out.stat().st_size / 1024:.0f} KB); "
          f"tagger features {len(data['tagger']['features'])} of {n_full}")
    if args.parity:
        from .schema import load_examples

        data_dir = ML_DIR / "data" / "synthetic"
        texts = [(e.id, e.ocr_text or "") for split in ("dev", "test")
                 for e in load_examples(data_dir / f"{split}.jsonl")]
        if args.parity_n:
            texts = texts[::max(1, len(texts) // args.parity_n)][:args.parity_n]
        cases = parity_cases(WebReader(data), texts)
        args.parity.parent.mkdir(parents=True, exist_ok=True)
        args.parity.write_text(json.dumps(cases, ensure_ascii=False))
        print(f"wrote {len(cases)} parity cases to {args.parity}")


if __name__ == "__main__":
    main()
