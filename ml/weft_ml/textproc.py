"""Tokenising label text, projecting entity spans onto OCR output, and BIO tags.

Why projection: we know exactly where each entity is in the *printed* text, but the model
reads *OCR output*, which has typos, merged or split words and lost lines. Aligning the two
strings character by character lets us carry the labels across, so the model learns to find
"C0TTON" or "POLYESTFR" as fibres too.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

from .schema import Span

# A percentage ("60%", "60 %", "97,5%", OCR-damaged "6O%") or a run of non-separator characters.
TOKEN_RE = re.compile(r"\d+(?:[.,]\d+)?\s?%|[^\s/|;:()%·•]+%?|%")


@dataclass(frozen=True)
class Token:
    text: str
    start: int
    end: int
    line: int


def tokenize(text: str) -> list[Token]:
    tokens: list[Token] = []
    line_starts = [0] + [m.end() for m in re.finditer("\n", text)]
    line = 0
    for m in TOKEN_RE.finditer(text):
        start, end = m.start(), m.end()
        # Trim trailing punctuation like "cotton," or "40%." but keep decimals inside numbers.
        while end > start + 1 and text[end - 1] in ".,-–":
            end -= 1
        while line + 1 < len(line_starts) and line_starts[line + 1] <= start:
            line += 1
        tokens.append(Token(text[start:end], start, end, line))
    return tokens


def project_spans(src: str, dst: str, spans: list[Span]) -> list[Span]:
    """Map spans on `src` (printed text) onto `dst` (OCR text) via character alignment.

    Spans whose characters OCR lost entirely are dropped: there is nothing left to tag.
    """
    if not dst:
        return []
    sm = SequenceMatcher(None, src.lower(), dst.lower(), autojunk=False)
    mapping: dict[int, int] = {}
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                mapping[i1 + k] = j1 + k
        elif tag == "replace":
            # Characters replaced one-for-one-ish (OCR typos): map proportionally.
            n_src, n_dst = i2 - i1, j2 - j1
            for k in range(n_src):
                mapping[i1 + k] = j1 + min(n_dst - 1, int(k * n_dst / n_src))
    projected: list[Span] = []
    for span in spans:
        hits = [mapping[i] for i in range(span.start, span.end) if i in mapping and not src[i].isspace()]
        # Require most of the entity to survive, so we don't tag stray characters.
        visible = sum(1 for i in range(span.start, span.end) if not src[i].isspace())
        if not hits or len(hits) < max(1, visible * 0.5):
            continue
        start, end = min(hits), max(hits) + 1
        if "\n" in dst[start:end]:
            continue  # alignment jumped across lines; unreliable
        projected.append(Span(start, end, span.label, span.value))
    return projected


def bio_tags(tokens: list[Token], spans: list[Span]) -> list[str]:
    """BIO tag per token: B-PCT, I-FIBRE, O, ... A token belongs to the span it overlaps most."""
    tags = ["O"] * len(tokens)
    for span in sorted(spans, key=lambda s: s.start):
        first = True
        for i, tok in enumerate(tokens):
            overlap = min(tok.end, span.end) - max(tok.start, span.start)
            if overlap > 0 and overlap >= 0.5 * min(len(tok.text), span.end - span.start):
                tags[i] = ("B-" if first else "I-") + span.label
                first = False
    return tags


def spans_from_tags(tokens: list[Token], tags: list[str]) -> list[tuple[str, int, int]]:
    """Group BIO tags back into (label, first_token, last_token_exclusive)."""
    out: list[tuple[str, int, int]] = []
    i = 0
    while i < len(tokens):
        tag = tags[i]
        if tag == "O":
            i += 1
            continue
        label = tag[2:]
        j = i + 1
        while j < len(tokens) and tags[j] == f"I-{label}" and tokens[j].line == tokens[i].line:
            j += 1
        out.append((label, i, j))
        i = j
    return out
