"""Shared data types and the on-disk example format.

One example is one care label. On disk, a dataset is a JSONL file with one example per line:

{
  "id": "train-000042",
  "split": "train",
  "clean_text": "...",              # the text printed on the label (ground truth)
  "ocr_text": "...",                # what OCR read from the rendered photo (model input)
  "sections": [                     # ground-truth composition
    {"part": "shell", "fibres": [{"id": "polyester", "pct": 100}]},
    {"part": "lining", "fibres": [{"id": "viscose", "pct": 100}]}
  ],
  "spans": [...],                   # entity spans on clean_text
  "ocr_spans": [...],               # the same spans projected onto ocr_text
  "meta": {"langs": ["en", "fr"], "layout": "stacked", "noise": "mild", ...}
}

A span is {"start": int, "end": int, "label": "PCT" | "FIBRE" | "PART", "value": str}.
"""

from __future__ import annotations

import gzip
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Iterable, Iterator

PARTS = ("main", "shell", "lining", "filling", "trim")
ENTITY_LABELS = ("PCT", "FIBRE", "PART")


@dataclass(frozen=True)
class FibreShare:
    id: str
    pct: float


@dataclass
class Section:
    part: str
    fibres: list[FibreShare]

    def to_dict(self) -> dict:
        return {"part": self.part, "fibres": [asdict(f) for f in self.fibres]}

    @staticmethod
    def from_dict(d: dict) -> "Section":
        return Section(d["part"], [FibreShare(f["id"], float(f["pct"])) for f in d["fibres"]])


@dataclass
class Span:
    start: int
    end: int
    label: str
    value: str

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class Example:
    id: str
    split: str
    clean_text: str
    sections: list[Section]
    spans: list[Span]
    ocr_text: str | None = None
    ocr_spans: list[Span] = field(default_factory=list)
    meta: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "split": self.split,
            "clean_text": self.clean_text,
            "ocr_text": self.ocr_text,
            "sections": [s.to_dict() for s in self.sections],
            "spans": [s.to_dict() for s in self.spans],
            "ocr_spans": [s.to_dict() for s in self.ocr_spans],
            "meta": self.meta,
        }

    @staticmethod
    def from_dict(d: dict) -> "Example":
        return Example(
            id=d["id"],
            split=d.get("split", ""),
            clean_text=d.get("clean_text", ""),
            ocr_text=d.get("ocr_text"),
            sections=[Section.from_dict(s) for s in d.get("sections", [])],
            spans=[Span(**s) for s in d.get("spans", [])],
            ocr_spans=[Span(**s) for s in d.get("ocr_spans", [])],
            meta=d.get("meta", {}),
        )


def aggregate(sections: Iterable[Section]) -> dict[str, float]:
    """Flatten a multi-part label into one composition summing to 100.

    Mirrors the website: every part counts by its printed percentages, the same fibre
    in several parts is added up, and the total is scaled to 100.
    """
    totals: dict[str, float] = {}
    for section in sections:
        for f in section.fibres:
            totals[f.id] = totals.get(f.id, 0.0) + f.pct
    grand = sum(totals.values())
    if grand <= 0:
        return {}
    return {fid: round(v / grand * 100, 1) for fid, v in totals.items()}


def write_jsonl(path: Path, rows: Iterable[dict]) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
            n += 1
    return n


def read_jsonl(path: Path) -> Iterator[dict]:
    """Read a .jsonl file, or its compressed .jsonl.gz version if only that exists."""
    path = Path(path)
    if not path.exists() and path.with_name(path.name + ".gz").exists():
        path = path.with_name(path.name + ".gz")
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if line.strip():
                yield json.loads(line)


def load_examples(path: Path) -> list[Example]:
    return [Example.from_dict(d) for d in read_jsonl(path)]
