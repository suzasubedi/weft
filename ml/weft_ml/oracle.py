"""Upper bound for any tagger: the reader with perfect tags.

Gives the reader the gold BIO tags (projected onto the OCR text) and scores it. Whatever it
still gets wrong is lost before tagging (OCR destroyed the text) or after it (normaliser,
assembler), so no tagger, however large, can fix it. This is why the next step after v0.3
was better OCR input rather than a transformer tagger.

    python -m weft_ml.oracle --split dev
"""

from __future__ import annotations

import argparse
from pathlib import Path

from .evaluate import DATA, MODEL, REPORTS, evaluate
from .models.reader import LabelReader
from .schema import load_examples
from .textproc import bio_tags, tokenize


class PerfectTagger(LabelReader):
    def __init__(self, base: LabelReader, gold: dict[str, list[str]]):
        super().__init__(repair=base.repair)
        self.fibre_norm, self.part_norm, self.gold = base.fibre_norm, base.part_norm, gold

    def tag_tokens(self, tokens):
        tags = self.gold[" ".join(t.text for t in tokens)]
        return tags, [1.0] * len(tags)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="dev")
    ap.add_argument("--data", type=Path, default=DATA)
    args = ap.parse_args()

    examples = load_examples(args.data / f"{args.split}.jsonl")
    base = LabelReader.load(MODEL)
    rows = []
    for field, spans in (("clean_text", "spans"), ("ocr_text", "ocr_spans")):
        gold = {}
        for ex in examples:
            toks = tokenize(getattr(ex, field) or "")
            gold[" ".join(t.text for t in toks)] = bio_tags(toks, getattr(ex, spans))
        perfect = PerfectTagger(base, gold)
        texts = {ex.id: getattr(ex, field) or "" for ex in examples}
        for name, reader in (("trained tagger", base), ("perfect tagger", perfect)):
            res = evaluate(examples, {k: reader.read(v).composition for k, v in texts.items()}, name)
            rows.append((field, name, res.overall["exact_match"]))
    lines = [f"# Upper bound: perfect tags ({args.split})", "",
             "| Input | Tagger | Exact match |", "|---|---|---|"]
    for field, name, em in rows:
        lines.append(f"| {'printed text' if field == 'clean_text' else 'OCR text'} | {name} | {em:.1%} |")
    lines += ["", "On OCR text, a perfect tagger barely beats the trained one: the remaining errors happen "
              "before tagging, when OCR destroys the text. Improving OCR input is where the headroom is."]
    report = "\n".join(lines) + "\n"
    (REPORTS / f"oracle-{args.split}.md").write_text(report)
    print(report)


if __name__ == "__main__":
    main()
