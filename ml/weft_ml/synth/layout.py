"""Turn a composition into care-label text, recording where every entity is.

Real labels vary a lot. This module covers the common layouts:

- stacked:    each fibre repeated in every language on its own line ("60% COTTON" / "60% COTON")
- blocks:     the whole composition per language, one block after another
- slash:      translations on one line ("60% COTTON / COTON / ALGODÓN")
- inline:     one line per language ("60% cotton, 40% polyester")
- name_first: "Cotton 60%  Polyester 40%"
- codes:      European fibre codes ("60% CO 40% PES")

plus multi-part labels (shell / lining / filling / trim) and filler lines (country of
origin, care instructions, RN numbers, sizes) that a reader must learn to ignore.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field

from ..lexicon import CARE, COUNTRIES, EXTRA_LINES, FIBRE_CODES, FIBRES, LANGS, MADE_IN, PARTS, SIZES
from ..schema import Section, Span

LAYOUTS = ("stacked", "blocks", "slash", "inline", "name_first", "codes")
LAYOUT_WEIGHTS = (5, 3, 3, 3, 2, 1)


@dataclass
class _Builder:
    text: str = ""
    spans: list[Span] = field(default_factory=list)

    def add(self, s: str, label: str | None = None, value: str | None = None) -> None:
        if label:
            self.spans.append(Span(len(self.text), len(self.text) + len(s), label, value or s))
        self.text += s

    def newline(self) -> None:
        self.text += "\n"


@dataclass
class _Style:
    langs: list[str]
    case: str  # "upper" | "title" | "lower"
    pct_space: bool
    decimal_comma: bool
    rng: random.Random

    def word(self, s: str) -> str:
        if self.case == "upper":
            return s.upper()
        if self.case == "title":
            return " ".join(w[:1].upper() + w[1:] for w in s.split(" "))
        return s.lower()

    def pct(self, value: float) -> str:
        num = f"{value:g}"
        if self.decimal_comma:
            num = num.replace(".", ",")
        return num + (" %" if self.pct_space else "%")

    def fibre(self, fid: str, lang: str) -> str:
        names = FIBRES[fid].get(lang) or FIBRES[fid]["en"]
        name = names[0] if self.rng.random() < 0.8 else self.rng.choice(names)
        return self.word(name)

    def part(self, part: str, lang: str) -> str:
        names = PARTS[part].get(lang) or PARTS[part]["en"]
        return self.word(self.rng.choice(names))


def _pct_value(v: float) -> str:
    return f"{v:g}"


def _choose_langs(rng: random.Random) -> list[str]:
    k = rng.choices([1, 2, 3, 4, 6, 8], weights=[4, 3, 3, 2, 2, 1])[0]
    others = [l for l in LANGS if l != "en"]
    rng.shuffle(others)
    if rng.random() < 0.85:
        return ["en"] + others[: k - 1]
    return others[:k]


def _write_entry(b: _Builder, st: _Style, pct: float, fid: str, lang: str, name_first: bool) -> None:
    if name_first:
        b.add(st.fibre(fid, lang), "FIBRE", fid)
        b.add(" ")
        b.add(st.pct(pct), "PCT", _pct_value(pct))
    else:
        b.add(st.pct(pct), "PCT", _pct_value(pct))
        b.add(" ")
        b.add(st.fibre(fid, lang), "FIBRE", fid)


def _write_fibres(b: _Builder, st: _Style, section: Section, layout: str) -> None:
    fibres = section.fibres
    if layout == "stacked":
        for f in fibres:
            for lang in st.langs:
                _write_entry(b, st, f.pct, f.id, lang, name_first=False)
                b.newline()
    elif layout == "blocks":
        for i, lang in enumerate(st.langs):
            if i:
                b.newline()
            for f in fibres:
                _write_entry(b, st, f.pct, f.id, lang, name_first=False)
                b.newline()
    elif layout == "slash":
        for f in fibres:
            b.add(st.pct(f.pct), "PCT", _pct_value(f.pct))
            b.add(" ")
            for j, lang in enumerate(st.langs):
                if j:
                    b.add(st.rng.choice([" / ", "/", " - ", " | "]))
                b.add(st.fibre(f.id, lang), "FIBRE", f.id)
            b.newline()
    elif layout in ("inline", "name_first"):
        sep = st.rng.choice([", ", " ", "  ", " - "]) if layout == "inline" else st.rng.choice(["  ", " ", ", "])
        for lang in st.langs:
            for j, f in enumerate(fibres):
                if j:
                    b.add(sep)
                _write_entry(b, st, f.pct, f.id, lang, name_first=layout == "name_first")
            b.newline()
    elif layout == "codes":
        for j, f in enumerate(fibres):
            if j:
                b.add(" ")
            b.add(st.pct(f.pct), "PCT", _pct_value(f.pct))
            b.add(" ")
            b.add(st.rng.choice(FIBRE_CODES[f.id]), "FIBRE", f.id)
        b.newline()


def _write_part_header(b: _Builder, st: _Style, part: str) -> None:
    langs = st.langs if st.rng.random() < 0.6 else st.langs[:1]
    for j, lang in enumerate(langs):
        if j:
            b.add(st.rng.choice([" / ", "/", " - "]))
        b.add(st.part(part, lang), "PART", part)
    b.add(st.rng.choice([":", ":", "", " :"]))
    b.newline()


def _filler(rng: random.Random, st: _Style) -> tuple[list[str], list[str]]:
    top: list[str] = []
    bottom: list[str] = []
    fields = {
        "rn": rng.randint(10000, 160000), "ca": rng.randint(10000, 99999),
        "style": f"{rng.randint(1000, 9999)}/{rng.randint(100, 999)}", "lot": rng.randint(100, 9999),
        "size": rng.choice(SIZES),
    }
    if rng.random() < 0.7:
        country = rng.choice(COUNTRIES)
        langs = st.langs if rng.random() < 0.4 else st.langs[:1]
        made = [MADE_IN[l].format(c=country) for l in langs]
        (top if rng.random() < 0.5 else bottom).append(" / ".join(made) if rng.random() < 0.5 else made[0])
    for _ in range(rng.choice([0, 0, 1, 2])):
        top.append(rng.choice(EXTRA_LINES).format(**fields))
    for _ in range(rng.choice([0, 1, 2, 3])):
        lang = rng.choice(st.langs)
        bottom.append(rng.choice(CARE.get(lang) or CARE["en"]))
    return [st.word(t) for t in top], [st.word(t) for t in bottom]


def render_text(sections: list[Section], rng: random.Random) -> tuple[str, list[Span], dict]:
    """Return (label text, entity spans, layout metadata)."""
    langs = _choose_langs(rng)
    has_code_names = all(f.id in FIBRE_CODES for s in sections for f in s.fibres)
    layouts = [l for l in LAYOUTS if l != "codes" or has_code_names]
    weights = [w for l, w in zip(LAYOUTS, LAYOUT_WEIGHTS) if l != "codes" or has_code_names]
    layout = rng.choices(layouts, weights=weights)[0]
    if layout == "codes":
        langs = langs[:1]

    st = _Style(
        langs=langs,
        case=rng.choices(["upper", "title", "lower"], weights=[6, 3, 2])[0],
        pct_space=rng.random() < 0.25,
        decimal_comma=rng.random() < 0.5 and any(l != "en" for l in langs),
        rng=rng,
    )
    top, bottom = _filler(rng, st)

    b = _Builder()
    for line in top:
        b.add(line)
        b.newline()
    multi = len(sections) > 1 or sections[0].part != "main"
    for section in sections:
        if multi and section.part != "main":  # the main body has no printed heading
            if layout in ("inline", "codes") and len(st.langs) == 1 and rng.random() < 0.5:
                # "Shell: 100% polyester" on one line
                b.add(st.part(section.part, st.langs[0]), "PART", section.part)
                b.add(": ")
                _write_fibres(b, st, section, layout)
                continue
            _write_part_header(b, st, section.part)
        _write_fibres(b, st, section, layout)
    for line in bottom:
        b.add(line)
        b.newline()

    meta = {
        "langs": langs,
        "n_langs": len(langs),
        "layout": layout,
        "case": st.case,
        "n_sections": len(sections),
        "has_codes": layout == "codes",
    }
    return b.text.rstrip("\n"), b.spans, meta
