# Weft ML: reading care labels

Weft grades clothes on what they're made of. The fastest way to get that information is a photo of the care label, but real labels are hard to read: many languages on one label, faded print, creases, shell and lining sections, and OCR that turns `65%` into `65 95` and `ELASTHANNE` into `Siete`.

This folder turns that into a measured machine-learning problem:

1. **A synthetic data engine** that writes realistic care labels in ten languages, renders them as photos with controlled damage, runs real OCR on them, and projects the ground-truth labels onto the OCR output.
2. **A trained label reader**: token tagger, fibre normaliser, and a constraint-based assembler that fixes OCR mistakes.
3. **An evaluation harness** that scores every approach the same way, including the rule-based reader that ships on the website today.

## Results

Held-out synthetic test set: 600 labels, rendered with **typefaces never seen in training**, read with Tesseract. "Exact match" means every fibre found and every percentage within one point.

| System | Exact match | Fibre F1 | % error | Grade accuracy | No output |
|---|---|---|---|---|---|
| Rule-based reader (what the website ships today) | 47.5% | 0.756 | 8.15 pts | 61.3% | 27.7% |
| Trained reader, without constraint repair | 72.7% | 0.888 | 4.51 pts | 81.5% | 12.2% |
| **Trained reader (v0.2)** | **77.0%** | **0.898** | **3.24 pts** | **83.2%** | 12.2% |

By photo quality (exact match):

| System | Clean (n=150) | Mild damage (n=273) | Heavy damage (n=177) |
|---|---|---|---|
| Rules | 65.3% | 61.5% | 10.7% |
| Trained reader | 96.7% | 98.2% | 27.7% |

With perfect OCR (the printed text), the trained reader scores **99.5%** exact vs 68.0% for the rules, so almost all remaining errors come from OCR losing text on heavily damaged photos: there, OCR keeps only 44% of characters and loses about a third of fibre names and percentages entirely ([data card](reports/datacard.md)). Full breakdowns are in [reports/](reports/).

**What error analysis changed (v0.1 → v0.2).** Looking at dev-set failures showed four fixable patterns: OCR reading `71%` as `TI%`, fibres whose percentage was unreadable (`WOOL %`), one fibre's percentage disagreeing across translations, and OCR typos confusing the normaliser (`POLVESIER` → nylon). Fixes: OCR-aware digit parsing, inferring a missing or inconsistent percentage from the 100% total, and training the normaliser on OCR-style corrupted names. Test exact match went from 75.8% to 77.0%, and percentage error from 3.70 to 3.24 points. Changes were chosen on the dev split only.

**Caveat.** These are synthetic labels. The real-photo test set is the next step and will be the honest number.

## How it works

```
label photo
   │  Tesseract OCR (same preparation as the website)
   ▼
OCR text ──► tagger ──► "65" PCT · "LENZING ECOVERO VISCOSE" FIBRE · "LINING" PART
                │
                ▼
          normaliser ──► fibre / part ids, even for "C0TTON", "Baumwolle", "CO"
                │
                ▼
          assembler ──► pairs %s with fibres, groups by garment part,
                        repairs misreads using translations and the 100% rule
                │
                ▼
   {"shell": {"wool": 70, "polyester": 30}, "lining": {"viscose": 100}}
```

**Why this design.** Each stage can be measured and replaced on its own. The tagger is the part that benefits most from a bigger model, so the next step swaps it for a fine-tuned multilingual transformer while keeping the rest.

**Why synthetic data.** There's no public dataset of care-label photos with their compositions. Generating labels gives unlimited, perfectly labelled examples, and because the text is rendered and then really OCR'd, the model learns from genuine OCR mistakes rather than made-up ones. The test set uses typefaces the model never saw in training, and a real-photo test set (below) checks whether any of this transfers.

**Projecting labels onto OCR output.** The generator knows where every entity is in the printed text. Character-level alignment (`weft_ml/textproc.py`) carries those positions over to the OCR text, so damaged tokens like `POLYESTFR` are still labelled as fibres.

## Quick start

You need Python 3.10+ and Tesseract (`brew install tesseract` on a Mac).

```bash
cd ml
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

make test     # unit tests
make data     # render + OCR the synthetic dataset (10-25 min)
make train    # train, choosing settings on the dev split
make eval     # score every system on the test split
python -m weft_ml.datacard   # dataset statistics -> reports/datacard.md
```

## Test it on real labels

The synthetic test set is an upper bound. The honest test is real photos:

```bash
python -m weft_ml.real_labels init ~/Pictures/care-labels   # OCR every photo, create annotations.csv
# fill in the composition column, e.g. "60 cotton, 40 polyester" or "shell: 100 polyester; lining: 100 viscose"
python -m weft_ml.real_labels build
python -m weft_ml.evaluate --data data/real --split real
```

Tips for photos: fill the frame with the label, keep it flat, avoid glare. Aim for 200+ labels from different brands and countries.

## Project layout

```
ml/
  scripts/export_site_data.ts   website fibre list -> weft_ml/resources/site_data.json
  scripts/rules_baseline.ts     runs the website's own reader for comparison
  weft_ml/
    lexicon.py                  fibre, part and filler vocabulary in 10 languages
    synth/compose.py            realistic garment compositions
    synth/layout.py             label text in 6 layouts, with entity positions
    synth/render.py             label images with clean / mild / hard damage
    ocr.py                      Tesseract with the website's image preparation
    textproc.py                 tokeniser, label projection, BIO tags
    build_dataset.py            the full data pipeline
    models/features.py          token features
    models/reader.py            tagger + normaliser + assembler
    train.py / evaluate.py      training with a dev-set sweep; evaluation and reports
    real_labels.py              your own photos -> a real test set
    datacard.py                 dataset statistics
  reports/                      evaluation results and the data card
  MODEL_CARD.md                 what the model is for and where it falls short
```

## Roadmap

- [x] Synthetic data engine with real OCR
- [x] Evaluation harness, rule-based baseline, classical trained reader
- [ ] Real-photo test set (200+ labels)
- [ ] LLM baseline (prompted extraction) for cost and accuracy comparison
- [ ] Fine-tuned multilingual transformer tagger (Colab notebook)
- [ ] Ship the reader in the website, with "check this" prompts when confidence is low
- [ ] Learn from user corrections (human-in-the-loop)
