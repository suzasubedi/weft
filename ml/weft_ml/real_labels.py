"""Turn your own care-label photos into a real test set.

Step 1: OCR a folder of photos and create a spreadsheet to fill in:

    python -m weft_ml.real_labels init ~/Pictures/care-labels

  This writes data/real/annotations.csv with one row per photo. Fill in the
  `composition` column with what the label really says, for example:

    60 cotton, 40 polyester
    shell: 100 polyester; lining: 100 viscose
    98 organic cotton, 2 elastane

  Use fibre names from `python -m weft_ml.real_labels fibres`. Leave a row's
  composition empty to skip that photo.

Step 2: build the test set and evaluate on it:

    python -m weft_ml.real_labels build
    python -m weft_ml.evaluate --data data/real --split real
"""

from __future__ import annotations

import argparse
import csv
import re
from pathlib import Path

from .lexicon import FIBRES
from .ocr import ocr_file
from .schema import Example, FibreShare, PARTS, Section, write_jsonl
from .sitedata import materials

REAL = Path(__file__).resolve().parent.parent / "data" / "real"
PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".heic", ".webp"}
PART_WORDS = {"shell": "shell", "outer": "shell", "main": "main", "body": "main", "lining": "lining",
              "filling": "filling", "padding": "filling", "trim": "trim", "rib": "trim"}


def _fibre_names() -> dict[str, str]:
    names = {}
    for fid, m in materials().items():
        names[fid] = fid
        names[fid.replace("-", " ")] = fid
        names[m["name"].lower()] = fid
        for a in m["aliases"]:
            names[a.lower()] = fid
    for fid, by_lang in FIBRES.items():
        for n in by_lang.get("en", []):
            names[n.lower()] = fid
    return names


def parse_composition(text: str) -> list[Section]:
    """Parse '60 cotton, 40 polyester' or 'shell: 100 polyester; lining: 100 viscose'."""
    names = _fibre_names()
    sections = []
    for chunk in filter(None, (c.strip() for c in text.split(";"))):
        part = "main"
        if ":" in chunk:
            head, chunk = chunk.split(":", 1)
            part = PART_WORDS.get(head.strip().lower())
            if part not in PARTS:
                raise ValueError(f"Unknown part '{head.strip()}'. Use one of: {', '.join(sorted(PART_WORDS))}")
        fibres = []
        for item in filter(None, (i.strip() for i in chunk.split(","))):
            m = re.fullmatch(r"(\d+(?:[.,]\d+)?)\s*%?\s+(.+)", item)
            if not m:
                raise ValueError(f"Couldn't read '{item}'. Write it like '60 cotton'.")
            name = m.group(2).strip().lower()
            if name not in names:
                raise ValueError(f"Unknown fibre '{m.group(2)}'. Run 'python -m weft_ml.real_labels fibres' for the list.")
            fibres.append(FibreShare(names[name], float(m.group(1).replace(",", "."))))
        sections.append(Section(part, fibres))
    return sections


def cmd_init(photos: Path, out: Path) -> None:
    files = sorted(p for p in photos.iterdir() if p.suffix.lower() in PHOTO_TYPES)
    if not files:
        raise SystemExit(f"No photos found in {photos}")
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, path in enumerate(files, 1):
        print(f"[{i}/{len(files)}] {path.name}")
        rows.append({"id": f"real-{i:04d}", "image": str(path), "ocr_text": ocr_file(path), "composition": "",
                     "notes": ""})
    with (out / "annotations.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {out / 'annotations.csv'}. Fill in the composition column, then run: python -m weft_ml.real_labels build")


def cmd_build(out: Path) -> None:
    examples, errors = [], []
    with (out / "annotations.csv").open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            if not row["composition"].strip():
                continue
            try:
                sections = parse_composition(row["composition"])
            except ValueError as e:
                errors.append(f"{row['id']}: {e}")
                continue
            examples.append(Example(
                id=row["id"], split="real", clean_text="", sections=sections, spans=[],
                ocr_text=row["ocr_text"],
                meta={"source": "real", "image": row["image"], "noise": "real", "layout": "real",
                      "n_langs": 1, "n_sections": len(sections)},
            ).to_dict())
    for e in errors:
        print("Skipped", e)
    n = write_jsonl(out / "real.jsonl", examples)
    print(f"Wrote {n} labelled photos to {out / 'real.jsonl'}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("init", help="OCR a folder of photos and create annotations.csv")
    i.add_argument("photos", type=Path)
    sub.add_parser("build", help="turn the filled-in annotations.csv into real.jsonl")
    sub.add_parser("fibres", help="list the fibre names you can use")
    p.add_argument("--out", type=Path, default=REAL)
    a = p.parse_args()
    if a.cmd == "init":
        cmd_init(a.photos.expanduser(), a.out)
    elif a.cmd == "build":
        cmd_build(a.out)
    else:
        for fid, m in materials().items():
            print(f"{fid:20s} {m['name']}")


if __name__ == "__main__":
    main()
