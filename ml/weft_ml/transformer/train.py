"""Fine-tune a multilingual transformer as the label reader's tagger.

    python -m weft_ml.transformer.train --base xlm-roberta-base

Trains on the same synthetic labels as the classical tagger (OCR text and printed text), and
after each epoch scores the full reader on the dev split. The epoch with the best dev exact
match is kept, so the test split is only touched by evaluate.py afterwards.
"""

from __future__ import annotations

import argparse
import json
import math
import random
import time
from pathlib import Path

import torch
from torch.optim import AdamW
from transformers import get_linear_schedule_with_warmup

from ..evaluate import DATA, evaluate
from ..models.reader import LabelReader
from ..schema import load_examples
from .data import Chunk, IGNORE, align_labels, training_chunks
from .model import BASE_MODEL, ML_DIR, TransformerReader, TransformerTagger


def batches(chunks: list[Chunk], size: int, rng: random.Random) -> list[list[Chunk]]:
    """Shuffled batches of similar-length chunks, so little compute goes on padding."""
    order = sorted(chunks, key=lambda c: (len(c.words), rng.random()))
    out = [order[i:i + size] for i in range(0, len(order), size)]
    rng.shuffle(out)
    return out


def encode_batch(tagger: TransformerTagger, batch: list[Chunk]):
    enc = tagger.encode([c.words for c in batch])
    labels = [align_labels(enc.word_ids(i), c.tags) for i, c in enumerate(batch)]
    enc["labels"] = torch.tensor(labels)
    return enc


def dev_score(tagger: TransformerTagger, base: LabelReader, dev) -> dict:
    tagger.model.eval()
    reader = TransformerReader(tagger, base)
    t0 = time.time()
    preds = {ex.id: reader.read(ex.ocr_text or "").composition for ex in dev}
    res = evaluate(dev, preds, "transformer").overall
    res["seconds_per_label"] = round((time.time() - t0) / len(dev), 4)
    return res


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="xlm-roberta-base", help="any Hugging Face encoder with a fast tokenizer")
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--out", type=Path, default=ML_DIR / "artifacts" / "transformer-tagger")
    ap.add_argument("--epochs", type=int, default=5)
    ap.add_argument("--lr", type=float, default=3e-5)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--max-len", type=int, default=256)
    ap.add_argument("--text", default="both", choices=["ocr_text", "clean_text", "both"])
    ap.add_argument("--limit", type=int, default=0, help="use only this many train/dev labels (smoke test)")
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    rng = random.Random(args.seed)

    train = load_examples(args.data / "train.jsonl")
    dev = load_examples(args.data / "dev.jsonl")
    if args.limit:
        train, dev = train[:args.limit], dev[:max(10, args.limit // 5)]
    base = LabelReader.load(BASE_MODEL)

    tagger = TransformerTagger.new(args.base, max_len=args.max_len)
    chunks = training_chunks(train, tagger.n_pieces, args.max_len, args.text)
    print(f"{len(train)} labels -> {len(chunks)} chunks; device {tagger.device}", flush=True)

    model = tagger.model
    steps_per_epoch = math.ceil(len(chunks) / args.batch)
    total = steps_per_epoch * args.epochs
    no_decay = ("bias", "LayerNorm.weight", "layer_norm.weight")
    params = [
        {"params": [p for n, p in model.named_parameters() if not any(k in n for k in no_decay)], "weight_decay": 0.01},
        {"params": [p for n, p in model.named_parameters() if any(k in n for k in no_decay)], "weight_decay": 0.0},
    ]
    opt = AdamW(params, lr=args.lr)
    sched = get_linear_schedule_with_warmup(opt, int(0.1 * total), total)
    use_amp = tagger.device == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    log, best = [], -1.0
    for epoch in range(1, args.epochs + 1):
        model.train()
        t0, running, seen = time.time(), 0.0, 0
        for step, batch in enumerate(batches(chunks, args.batch, rng), 1):
            enc = {k: v.to(tagger.device) for k, v in encode_batch(tagger, batch).items()}
            with torch.autocast(device_type="cuda", dtype=torch.float16, enabled=use_amp):
                loss = model(**enc).loss
            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt)
            scaler.update()
            sched.step()
            running += loss.item() * len(batch)
            seen += len(batch)
            if step % 50 == 0:
                print(f"  epoch {epoch} step {step}/{steps_per_epoch} loss {running / seen:.4f}", flush=True)

        res = dev_score(tagger, base, dev)
        entry = {"epoch": epoch, "train_loss": round(running / seen, 4), "train_seconds": round(time.time() - t0),
                 **{k: res[k] for k in ("exact_match", "fibre_f1", "pct_mae", "grade_accuracy", "no_output",
                                        "seconds_per_label")}}
        log.append(entry)
        print(json.dumps(entry), flush=True)
        if res["exact_match"] > best:
            best = res["exact_match"]
            tagger.save(args.out, {"base": args.base, "epoch": epoch, "dev": entry, "args": {
                k: (str(v) if isinstance(v, Path) else v) for k, v in vars(args).items()}})
            print(f"  saved (best dev exact match so far: {best:.1%})", flush=True)

    log_path = ML_DIR / "artifacts" / "transformer_training_log.json"
    log_path.write_text(json.dumps({"base": args.base, "epochs": log, "best_dev_exact_match": best}, indent=2))
    print(f"best dev exact match {best:.1%}; model in {args.out}; log in {log_path}")


if __name__ == "__main__":
    main()
