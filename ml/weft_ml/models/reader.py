"""LabelReader: OCR text -> structured fibre composition.

Three stages, each testable on its own:

1. Tagger (trained): labels every token as part of a percentage, a fibre name, a garment
   part, or nothing (BIO tags). Logistic regression over hand-built token features.
2. Normaliser (trained): maps each tagged fibre/part string to an id. Character n-gram
   TF-IDF + logistic regression, trained on the OCR-damaged strings it will really see.
3. Assembler (rules + constraints): pairs percentages with fibres line by line, groups them
   into garment parts, then repairs OCR mistakes using two facts about care labels:
   multilingual labels repeat the same numbers (so a misread value is outvoted), and each
   part adds up to 100%.

The tagger is designed to be swapped for a fine-tuned transformer later; stages 2 and 3
stay the same.
"""

from __future__ import annotations

import itertools
import random
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import joblib
from sklearn.feature_extraction import DictVectorizer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

from ..lexicon import FIBRE_CODES, FIBRES, PARTS
from ..schema import Example, FibreShare, Section, aggregate
from ..textproc import Token, bio_tags, spans_from_tags, tokenize
from .features import sentence_features


@dataclass
class Entity:
    label: str  # PCT | FIBRE | PART
    value: str | float  # fibre id, part id, or percentage
    text: str
    line: int
    start: int
    confidence: float


@dataclass
class Reading:
    sections: list[Section]
    composition: dict[str, float]
    confidence: float
    needs_review: bool
    entities: list[Entity] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)


# ---------------------------------------------------------------- percentages

_OCR_DIGITS = str.maketrans({"O": "0", "o": "0", "Q": "0", "D": "0", "I": "1", "l": "1", "|": "1", "i": "1",
                             "S": "5", "B": "8", "T": "7", "Z": "2", "z": "2"})

# Character confusions Tesseract commonly makes, used to augment the normaliser's training data.
_OCR_CONFUSIONS = {
    "e": "ce", "E": "FB", "o": "0ae", "O": "0QD", "l": "1iI", "I": "l1T", "i": "l1", "t": "f", "T": "I7",
    "Y": "V", "y": "v", "c": "e", "C": "G", "n": "m", "m": "n", "a": "o", "s": "5", "S": "5", "u": "v",
    "U": "V", "r": "n", "h": "b", "N": "H", "A": "4", "L": "I",
}


def ocr_noise(text: str, rng: random.Random, rate: float = 0.12) -> str:
    """Corrupt a string the way OCR does: swapped look-alike letters, dropped or merged letters."""
    out = []
    for ch in text:
        r = rng.random()
        if r < rate and ch in _OCR_CONFUSIONS:
            out.append(rng.choice(_OCR_CONFUSIONS[ch]))
        elif r < rate * 1.3 and ch.isalpha():
            continue  # dropped
        else:
            out.append(ch)
    return "".join(out) or text


def parse_pct(text: str) -> float | None:
    """Read a percentage from OCR text like '60%', '97,5 %', '6O%' or '65 95' (where '%' was read as '95')."""
    first = text.strip().split()[0] if text.strip() else ""
    cleaned = first.translate(_OCR_DIGITS).replace(",", ".")
    m = re.match(r"\d{1,3}(?:\.\d+)?", cleaned)
    if not m:
        return None
    value = float(m.group())
    # A '%' misread as a trailing '9' or '6' turns "65%" into "659": drop the extra digit.
    if value > 100 and len(m.group().split(".")[0]) == 3:
        value = float(m.group()[:2])
    return value if 0 < value <= 100 else None


# Tried and dropped (December 2026): ignoring fibre mentions with confidence below 0.5, after a
# real photo showed OCR junk ("iy") paired with "100%". It gained 1.0 point on dev (3 of 300 labels)
# but lost 0.9 on test, so the dev gain was noise. Unsure readings are handled by the review flag.


def repair_bio(tokens: list[Token], tags: list[str]) -> list[str]:
    """Fix invalid BIO sequences: an I- tag with nothing to continue becomes a B- tag."""
    tags = list(tags)
    for i, t in enumerate(tags):
        if t.startswith("I-") and (i == 0 or tags[i - 1][2:] != t[2:] or tokens[i - 1].line != tokens[i].line):
            tags[i] = "B-" + t[2:]
    return tags


# ---------------------------------------------------------------- the model

class LabelReader:
    def __init__(self, c_tagger: float = 4.0, c_norm: float = 20.0, repair: bool = True, augment: int = 4):
        self.c_tagger = c_tagger
        self.augment = augment
        self.c_norm = c_norm
        self.repair = repair
        self.tagger = None
        self.fibre_norm = None
        self.part_norm = None

    # ---- training

    def fit(self, examples: list[Example], text_field: str = "ocr_text") -> "LabelReader":
        X, y = [], []
        fibre_strings, fibre_ids, part_strings, part_ids = [], [], [], []
        for ex in examples:
            for text, spans in self._views(ex, text_field):
                tokens = tokenize(text)
                if not tokens:
                    continue
                X.extend(sentence_features(tokens))
                y.extend(bio_tags(tokens, spans))
                for s in spans:
                    if s.label == "FIBRE":
                        fibre_strings.append(text[s.start:s.end]); fibre_ids.append(s.value)
                    elif s.label == "PART":
                        part_strings.append(text[s.start:s.end]); part_ids.append(s.value)

        # Dictionary forms too, so rare fibres have examples, plus OCR-style corruptions of
        # each form so the normaliser learns that "POLVESIER" is still polyester.
        rng = random.Random(0)
        for fid, by_lang in FIBRES.items():
            for names in by_lang.values():
                for n in names:
                    for form in (n, n.upper(), n.lower()):
                        fibre_strings.append(form); fibre_ids.append(fid)
                        for _ in range(self.augment):
                            fibre_strings.append(ocr_noise(form, rng)); fibre_ids.append(fid)
        for fid, codes in FIBRE_CODES.items():
            for c in codes:
                fibre_strings.append(c); fibre_ids.append(fid)
        for pid, by_lang in PARTS.items():
            for names in by_lang.values():
                for n in names:
                    for form in (n, n.upper()):
                        part_strings.append(form); part_ids.append(pid)

        self.tagger = make_pipeline(
            DictVectorizer(),
            LogisticRegression(C=self.c_tagger, max_iter=400),
        ).fit(X, y)
        self.fibre_norm = make_pipeline(
            TfidfVectorizer(analyzer="char_wb", ngram_range=(1, 4), lowercase=True, sublinear_tf=True),
            LogisticRegression(C=self.c_norm, max_iter=1000),
        ).fit(fibre_strings, fibre_ids)
        self.part_norm = make_pipeline(
            TfidfVectorizer(analyzer="char_wb", ngram_range=(1, 4), lowercase=True, sublinear_tf=True),
            LogisticRegression(C=self.c_norm, max_iter=1000),
        ).fit(part_strings, part_ids)
        return self

    @staticmethod
    def _views(ex: Example, text_field: str):
        if text_field in ("ocr_text", "both") and ex.ocr_text:
            yield ex.ocr_text, ex.ocr_spans
        if text_field in ("clean_text", "both"):
            yield ex.clean_text, ex.spans

    # ---- inference

    def tag(self, text: str) -> tuple[list[Token], list[str], list[float]]:
        tokens = tokenize(text)
        if not tokens:
            return [], [], []
        tags, confs = self.tag_tokens(tokens)
        return tokens, repair_bio(tokens, tags), confs

    def tag_tokens(self, tokens: list[Token]) -> tuple[list[str], list[float]]:
        """A BIO tag and its probability for each token. Other taggers (the transformer) override this."""
        probs = self.tagger.predict_proba(sentence_features(tokens))
        classes = list(self.tagger.classes_)
        tags, confs = [], []
        for row in probs:
            k = int(row.argmax())
            tags.append(classes[k]); confs.append(float(row[k]))
        return tags, confs

    def entities(self, text: str) -> list[Entity]:
        tokens, tags, confs = self.tag(text)
        out: list[Entity] = []
        for label, a, b in spans_from_tags(tokens, tags):
            s, e = tokens[a].start, tokens[b - 1].end
            span_text = text[s:e]
            conf = min(confs[a:b])
            if label == "PCT":
                value = parse_pct(span_text)
                if value is None:
                    continue
            elif label == "FIBRE":
                p = self.fibre_norm.predict_proba([span_text])[0]
                k = int(p.argmax())
                value, conf = str(self.fibre_norm.classes_[k]), conf * float(p[k])
            else:
                p = self.part_norm.predict_proba([span_text])[0]
                k = int(p.argmax())
                value, conf = str(self.part_norm.classes_[k]), conf * float(p[k])
            out.append(Entity(label, value, span_text, tokens[a].line, s, conf))
        return out

    def read(self, text: str) -> Reading:
        ents = self.entities(text)
        sections, notes = assemble(ents, repair=self.repair)
        comp = aggregate(sections)
        fibre_confs = [e.confidence for e in ents if e.label in ("FIBRE", "PCT")]
        confidence = min(fibre_confs) if fibre_confs else 0.0
        sums_ok = all(abs(sum(f.pct for f in s.fibres) - 100) <= 1 for s in sections)
        # "100% implied" is a guess: real labels print 100%, so a missing one usually means OCR lost it.
        guessed = any(n.startswith("no percentage found") for n in notes)
        needs_review = not comp or not sums_ok or confidence < 0.5 or guessed
        return Reading(sections, comp, round(confidence, 3), needs_review, ents, notes)

    # ---- persistence

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(self, path, compress=3)

    @staticmethod
    def load(path: Path) -> "LabelReader":
        return joblib.load(path)


# ---------------------------------------------------------------- assembler

def assemble(entities: list[Entity], repair: bool = True) -> tuple[list[Section], list[str]]:
    """Pair percentages with fibres and group them into garment parts."""
    notes: list[str] = []
    # part -> fibre -> list of observed percentages (one per language that repeats it)
    observed: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    order: list[str] = []
    current = "main"
    pending: float | None = None

    by_line: dict[int, list[Entity]] = defaultdict(list)
    for e in sorted(entities, key=lambda e: e.start):
        by_line[e.line].append(e)

    unpaired: dict[str, list[str]] = defaultdict(list)  # fibres found without a readable percentage

    def add(part: str, fid: str, pct: float) -> None:
        if part not in order:
            order.append(part)
        observed[part][fid].append(pct)

    def lone(part: str, fid: str) -> None:
        if part not in order:
            order.append(part)
        if fid not in unpaired[part]:
            unpaired[part].append(fid)

    for line in sorted(by_line):
        ents = by_line[line]
        parts = [e.value for e in ents if e.label == "PART"]
        if parts:
            current = Counter(parts).most_common(1)[0][0]
        rest = [e for e in ents if e.label != "PART"]
        if not rest:
            continue
        if rest[0].label == "PCT" or (pending is not None and rest[0].label == "FIBRE"):
            pct = pending
            for e in rest:
                if e.label == "PCT":
                    pct = e.value
                elif pct is not None:
                    add(current, e.value, pct)  # translations on one line share the percentage
                else:
                    lone(current, e.value)
            last = rest[-1]
            pending = last.value if last.label == "PCT" and len(rest) == 1 else None
        else:
            fibre = None
            for e in rest:
                if e.label == "FIBRE":
                    if fibre is not None:
                        lone(current, fibre)
                    fibre = e.value
                elif fibre is not None:
                    add(current, fibre, e.value)
                    fibre = None
            if fibre is not None:
                lone(current, fibre)
            pending = None

    # A single fibre with no percentage anywhere ("100% implied").
    if not observed:
        fibres = {e.value for e in entities if e.label == "FIBRE"}
        if len(fibres) == 1:
            notes.append("no percentage found; read as 100%")
            return [Section("main", [FibreShare(fibres.pop(), 100.0)])], notes
        return [], notes

    sections: list[Section] = []
    for part in order:
        votes = observed.get(part, {})
        if repair:
            chosen = _repair(votes, notes, part) if votes else {}
            # A fibre whose percentage OCR lost takes whatever is left of 100%.
            missing = [f for f in unpaired.get(part, []) if f not in chosen]
            left = 100 - sum(chosen.values())
            if len(missing) == 1 and left >= 0.5:
                chosen[missing[0]] = round(left, 1)
                notes.append(f"{part}: {missing[0]} had no readable percentage; inferred {left:g}% from the total")
        else:
            chosen = {fid: pcts[0] for fid, pcts in votes.items()}
        if not chosen:
            continue
        fibres = [FibreShare(fid, pct) for fid, pct in sorted(chosen.items(), key=lambda kv: -kv[1])]
        sections.append(Section(part, fibres))
    return sections, notes


def _repair(votes: dict[str, list[float]], notes: list[str], part: str) -> dict[str, float]:
    """Choose one percentage per fibre: prefer values most languages agree on, and prefer
    combinations that add up to 100. Falls back to the majority vote."""
    candidates = {fid: [v for v, _ in Counter(pcts).most_common(3)] for fid, pcts in votes.items()}
    majority = {fid: c[0] for fid, c in candidates.items()}
    if abs(sum(majority.values()) - 100) <= 0.5 or len(candidates) > 6:
        return majority
    best, best_votes = None, -1
    fids = list(candidates)
    for combo in itertools.product(*(candidates[f] for f in fids)):
        if abs(sum(combo) - 100) <= 0.5:
            support = sum(votes[f].count(v) for f, v in zip(fids, combo))
            if support > best_votes:
                best, best_votes = dict(zip(fids, combo)), support
    if best is not None and best != majority:
        notes.append(f"{part}: adjusted percentages so they add up to 100")
        return best
    # One fibre's readings disagree and the rest agree: infer it from the total.
    if len(candidates) > 1:
        def agreement(f: str) -> float:
            return votes[f].count(majority[f]) / len(votes[f])
        shaky = min(fids, key=agreement)
        others = sum(v for f, v in majority.items() if f != shaky)
        if agreement(shaky) < 1 and all(agreement(f) == 1 for f in fids if f != shaky) and 0 < 100 - others < 100:
            notes.append(f"{part}: {shaky} was read inconsistently; inferred {100 - others:g}% from the total")
            return {**majority, shaky: round(100 - others, 1)}
    # Drop a fibre that only appears once and breaks the sum (often a stray misread token).
    if len(candidates) > 1:
        for fid in sorted(fids, key=lambda f: len(votes[f])):
            rest = {f: v for f, v in majority.items() if f != fid}
            if len(votes[fid]) == 1 and abs(sum(rest.values()) - 100) <= 0.5:
                notes.append(f"{part}: dropped an unsupported reading of {fid}")
                return rest
    return majority
