"""The transformer plumbing, tested without torch: a fake sub-word tokenizer and a fake model
that predicts the gold tags check chunking, label alignment, decoding and the reader hookup."""

import math
from pathlib import Path

import pytest

from weft_ml.models.reader import LabelReader
from weft_ml.schema import aggregate, load_examples
from weft_ml.textproc import tokenize
from weft_ml.transformer.data import (
    IGNORE, LABEL_ID, LABELS, align_labels, chunk_tokens, decode, label_views, make_chunks, training_chunks,
)

ML = Path(__file__).resolve().parent.parent
SAMPLES = ML / "data" / "samples"


def pieces(word: str) -> int:
    """Fake tokenizer: one piece per three characters."""
    return max(1, math.ceil(len(word) / 3))


def word_ids(words: list[str]) -> list[int | None]:
    """What a fast tokenizer's word_ids() returns: <s>, each word's pieces, </s>."""
    return [None] + [i for i, w in enumerate(words) for _ in range(pieces(w))] + [None]


def oracle_probs(ids: list[int | None], tags: list[str]) -> list[list[float]]:
    """A 'model' that puts the gold tag on first pieces and nonsense everywhere else."""
    rows, prev = [], None
    for w in ids:
        row = [0.0] * len(LABELS)
        row[LABEL_ID[tags[w]] if w is not None and w != prev else LABEL_ID["I-PART"]] = 1.0
        rows.append(row)
        prev = w
    return rows


@pytest.fixture(scope="module")
def examples():
    return load_examples(SAMPLES / "test-sample.jsonl")


@pytest.mark.parametrize("max_len", [8, 16, 64, 512])
def test_chunks_cover_every_token_once_and_fit(examples, max_len):
    for ex in examples:
        for toks, _ in label_views(ex):
            ranges = chunk_tokens(toks, pieces, max_len)
            assert [i for a, b in ranges for i in range(a, b)] == list(range(len(toks)))
            for a, b in ranges:
                cost = sum(pieces(t.text) for t in toks[a:b])
                assert cost <= max_len - 2 or b - a == 1


def test_chunks_break_at_lines_when_they_can():
    toks = tokenize("100% COTTON\n100% COTON\n100% BAUMWOLLE")
    ranges = chunk_tokens(toks, pieces, max_len=2 + 6)  # each line costs 2 + 2/3 pieces
    assert all(toks[a].line != toks[a - 1].line for a, _ in ranges if a > 0)


def test_align_labels_marks_only_first_pieces():
    words, tags = ["65%", "POLYESTER", "LINING"], ["B-PCT", "B-FIBRE", "B-PART"]
    ids = word_ids(words)  # [None, 0, 1, 1, 1, 2, 2, None]
    assert align_labels(ids, tags) == [IGNORE, LABEL_ID["B-PCT"], LABEL_ID["B-FIBRE"], IGNORE, IGNORE,
                                       LABEL_ID["B-PART"], IGNORE, IGNORE]


def test_decode_reads_first_pieces(examples):
    for ex in examples:
        for toks, tags in label_views(ex):
            for c in make_chunks(toks, tags, pieces, 32):
                ids = word_ids(c.words)
                got, confs = decode(ids, oracle_probs(ids, c.tags), len(c.words))
                assert got == c.tags and all(p == 1.0 for p in confs)


def test_training_chunks_keep_every_tag(examples):
    chunks = training_chunks(examples, pieces, 64)
    n_tokens = sum(len(t) for ex in examples for t, _ in label_views(ex))
    assert sum(len(c.words) for c in chunks) == n_tokens
    assert {t for c in chunks for t in c.tags} <= set(LABELS)


class OracleReader(LabelReader):
    """The reader with a perfect 'transformer': gold tags, passed through chunking and decoding."""

    def __init__(self, base: LabelReader, gold: dict[str, list[str]]):
        super().__init__(repair=base.repair)
        self.fibre_norm, self.part_norm, self.gold = base.fibre_norm, base.part_norm, gold

    def tag_tokens(self, tokens):
        tags = self.gold[" ".join(t.text for t in tokens)]
        out_tags, out_confs = [], []
        for c in make_chunks(tokens, tags, pieces, 16):
            ids = word_ids(c.words)
            t, p = decode(ids, oracle_probs(ids, c.tags), len(c.words))
            out_tags += t; out_confs += p
        return out_tags, out_confs


def test_a_perfect_tagger_reads_printed_labels_correctly(examples):
    base = LabelReader.load(ML / "artifacts" / "label_reader.joblib")
    gold = {}
    for ex in examples:
        toks, tags = next(v for v in label_views(ex, "clean_text"))
        gold[" ".join(t.text for t in toks)] = tags
    reader = OracleReader(base, gold)
    for ex in examples:
        want = aggregate(ex.sections)
        got = reader.read(ex.clean_text).composition
        assert set(got) == set(want) and all(abs(got[k] - want[k]) <= 1 for k in want), ex.id
