"""Turning care labels into training data for a sub-word transformer, and back. No torch needed.

The classical tagger labels whole tokens ("POLYESTER", "65%"). A transformer splits each token
into sub-word pieces ("▁POL", "YES", "TER"). We keep our own tokeniser as the unit of labelling
and prediction, so both taggers plug into the same assembler and are scored the same way:

- training: each token's BIO tag goes on its first piece; the other pieces are ignored (-100)
- prediction: each token gets the tag predicted for its first piece

Labels can be long (heavily damaged photos produce lots of OCR noise), longer than a model's
512-piece limit, so a label is cut into chunks of whole lines that fit.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Iterable, Sequence

from ..schema import Example
from ..textproc import Token, bio_tags, tokenize

LABELS = ["O", "B-PCT", "I-PCT", "B-FIBRE", "I-FIBRE", "B-PART", "I-PART"]
LABEL_ID = {t: i for i, t in enumerate(LABELS)}
IGNORE = -100


@dataclass
class Chunk:
    """Up to max_len pieces' worth of consecutive tokens from one label."""
    words: list[str]
    tags: list[str] | None  # None at prediction time
    first: int              # index of the first token in the full label


def label_views(ex: Example, text_field: str = "both") -> Iterable[tuple[list[Token], list[str]]]:
    """Tokens and gold BIO tags for the OCR text and/or the printed text of one label."""
    if text_field in ("ocr_text", "both") and ex.ocr_text:
        toks = tokenize(ex.ocr_text)
        if toks:
            yield toks, bio_tags(toks, ex.ocr_spans)
    if text_field in ("clean_text", "both"):
        toks = tokenize(ex.clean_text)
        if toks:
            yield toks, bio_tags(toks, ex.spans)


def chunk_tokens(tokens: Sequence[Token], n_pieces: Callable[[str], int], max_len: int) -> list[tuple[int, int]]:
    """Split a label into [start, end) token ranges that each fit in max_len pieces.

    Chunks end at line breaks where possible, since a label's lines are mostly independent.
    A single line too long to fit is split between tokens. `n_pieces` counts how many
    sub-word pieces the tokenizer makes from one token; 2 places are kept for <s> and </s>.
    """
    budget = max_len - 2
    lines: list[list[int]] = []
    for i, t in enumerate(tokens):
        if not lines or tokens[lines[-1][0]].line != t.line:
            lines.append([])
        lines[-1].append(i)

    out: list[tuple[int, int]] = []
    start, used = None, 0
    for line in lines:
        cost = [max(1, n_pieces(tokens[i].text)) for i in line]
        if start is not None and used + sum(cost) > budget:
            out.append((start, line[0]))
            start, used = None, 0
        for i, c in zip(line, cost):
            if start is not None and used + c > budget:
                out.append((start, i))
                start, used = None, 0
            if start is None:
                start = i
            used += c
    if start is not None:
        out.append((start, len(tokens)))
    return out


def make_chunks(tokens: Sequence[Token], tags: Sequence[str] | None, n_pieces: Callable[[str], int],
                max_len: int) -> list[Chunk]:
    return [
        Chunk([t.text for t in tokens[a:b]], list(tags[a:b]) if tags is not None else None, a)
        for a, b in chunk_tokens(tokens, n_pieces, max_len)
    ]


def align_labels(word_ids: Sequence[int | None], tags: Sequence[str]) -> list[int]:
    """Label ids per piece: the word's tag on its first piece, IGNORE everywhere else."""
    out, prev = [], None
    for w in word_ids:
        out.append(IGNORE if w is None or w == prev else LABEL_ID[tags[w]])
        prev = w
    return out


def first_piece_rows(word_ids: Sequence[int | None], n_words: int) -> list[int]:
    """For each word, the index of its first piece (-1 if the tokenizer dropped it)."""
    rows = [-1] * n_words
    for i, w in enumerate(word_ids):
        if w is not None and rows[w] == -1:
            rows[w] = i
    return rows


def decode(word_ids: Sequence[int | None], probs: Sequence[Sequence[float]], n_words: int
           ) -> tuple[list[str], list[float]]:
    """Each word's tag and probability, read from its first piece. A word with no pieces
    (only possible with unusual characters) is tagged O."""
    tags, confs = [], []
    for row in first_piece_rows(word_ids, n_words):
        if row < 0:
            tags.append("O"); confs.append(1.0)
            continue
        p = probs[row]
        k = max(range(len(p)), key=p.__getitem__)
        tags.append(LABELS[k]); confs.append(float(p[k]))
    return tags, confs


def training_chunks(examples: Iterable[Example], n_pieces: Callable[[str], int], max_len: int,
                    text_field: str = "both") -> list[Chunk]:
    chunks: list[Chunk] = []
    for ex in examples:
        for toks, tags in label_views(ex, text_field):
            chunks.extend(make_chunks(toks, tags, n_pieces, max_len))
    return chunks
