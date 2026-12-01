"""A fine-tuned transformer as the label reader's tagger. Needs torch and transformers.

    reader = TransformerReader.load("artifacts/transformer-tagger")
    reader.read(ocr_text).composition

Only the tagger changes. The fibre/part normalisers and the constraint-based assembler are
the same as the classical reader's, so any difference in results comes from the tagger.
"""

from __future__ import annotations

import json
from pathlib import Path

import torch
from transformers import AutoModelForTokenClassification, AutoTokenizer

from ..models.reader import LabelReader
from ..textproc import Token
from .data import LABEL_ID, LABELS, decode, make_chunks

ML_DIR = Path(__file__).resolve().parents[2]
BASE_MODEL = ML_DIR / "artifacts" / "label_reader.joblib"


def pick_device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


class TransformerTagger:
    def __init__(self, path_or_name: str | Path, max_len: int = 256, device: str | None = None,
                 batch_size: int = 32):
        self.tokenizer = AutoTokenizer.from_pretrained(str(path_or_name))
        if not self.tokenizer.is_fast:
            raise ValueError("needs a fast tokenizer (word_ids() is used to map pieces to words)")
        self.model = AutoModelForTokenClassification.from_pretrained(str(path_or_name))
        self.device = device or pick_device()
        self.model.to(self.device).eval()
        self.max_len = max_len
        self.batch_size = batch_size
        self._piece_cache: dict[str, int] = {}

    @staticmethod
    def new(base: str, max_len: int = 256, device: str | None = None) -> "TransformerTagger":
        """A pretrained model (e.g. "xlm-roberta-base") with a fresh 7-tag classification head."""
        tagger = TransformerTagger.__new__(TransformerTagger)
        tagger.tokenizer = AutoTokenizer.from_pretrained(base)
        tagger.model = AutoModelForTokenClassification.from_pretrained(
            base, num_labels=len(LABELS), id2label=dict(enumerate(LABELS)), label2id=LABEL_ID)
        tagger.device = device or pick_device()
        tagger.model.to(tagger.device)
        tagger.max_len, tagger.batch_size, tagger._piece_cache = max_len, 32, {}
        return tagger

    def n_pieces(self, word: str) -> int:
        n = self._piece_cache.get(word)
        if n is None:
            n = len(self.tokenizer(word, add_special_tokens=False)["input_ids"])
            self._piece_cache[word] = n
        return n

    def encode(self, batch_words: list[list[str]]):
        return self.tokenizer(batch_words, is_split_into_words=True, truncation=True,
                              max_length=self.max_len, padding=True, return_tensors="pt")

    @torch.no_grad()
    def tag_tokens(self, tokens: list[Token]) -> tuple[list[str], list[float]]:
        chunks = make_chunks(tokens, None, self.n_pieces, self.max_len)
        tags: list[str] = []
        confs: list[float] = []
        for b in range(0, len(chunks), self.batch_size):
            batch = chunks[b:b + self.batch_size]
            enc = self.encode([c.words for c in batch])
            logits = self.model(**{k: v.to(self.device) for k, v in enc.items()}).logits
            probs = torch.softmax(logits.float(), dim=-1).cpu().tolist()
            for i, c in enumerate(batch):
                t, p = decode(enc.word_ids(i), probs[i], len(c.words))
                tags.extend(t); confs.extend(p)
        return tags, confs

    def save(self, path: Path, info: dict | None = None) -> None:
        path.mkdir(parents=True, exist_ok=True)
        self.model.save_pretrained(path)
        self.tokenizer.save_pretrained(path)
        (path / "weft.json").write_text(json.dumps({"max_len": self.max_len, **(info or {})}, indent=2))


class TransformerReader(LabelReader):
    """The label reader with the transformer as its tagger."""

    def __init__(self, tagger: TransformerTagger, base: LabelReader):
        super().__init__(repair=base.repair)
        self.transformer = tagger
        self.fibre_norm, self.part_norm = base.fibre_norm, base.part_norm

    def tag_tokens(self, tokens: list[Token]) -> tuple[list[str], list[float]]:
        return self.transformer.tag_tokens(tokens)

    @staticmethod
    def load(path: str | Path, base_model: Path = BASE_MODEL, device: str | None = None) -> "TransformerReader":
        path = Path(path)
        info = json.loads((path / "weft.json").read_text()) if (path / "weft.json").exists() else {}
        tagger = TransformerTagger(path, max_len=info.get("max_len", 256), device=device)
        return TransformerReader(tagger, LabelReader.load(base_model))
