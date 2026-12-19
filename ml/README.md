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
| Trained reader, without constraint repair | 72.8% | 0.888 | 4.48 pts | 81.7% | 12.2% |
| **Trained reader (v0.3)** | **77.2%** | **0.898** | **3.21 pts** | **83.3%** | 12.2% |
| Trained reader, compressed for the browser | 76.8% | 0.893 | 3.13 pts | 83.2% | 12.2% |
| **Trained reader + OCR cascade** | **83.3%** | – | – | – | – |

By photo quality (exact match):

| System | Clean (n=150) | Mild damage (n=273) | Heavy damage (n=177) |
|---|---|---|---|
| Rules | 65.3% | 61.5% | 10.7% |
| Trained reader | 96.7% | 98.2% | 28.2% |
| Compressed, in the browser | 96.0% | 97.8% | 28.2% |
| Trained reader + OCR cascade | 95.3% | 98.2% | **50.3%** |

The cascade rows come from `weft_ml.enhance`, which re-runs OCR itself. Its single-pass baseline is 76.5%, so the cascade adds **6.8 points**. Details are in [reports/ocr-cascade-test.md](reports/ocr-cascade-test.md).

With perfect OCR (the printed text), the trained reader scores **99.5%** exact vs 68.0% for the rules, so almost all remaining errors come from OCR losing text on heavily damaged photos: there, OCR keeps only 44% of characters and loses about a third of fibre names and percentages entirely ([data card](reports/datacard.md)). Full breakdowns are in [reports/](reports/).

**What error analysis changed (v0.1 → v0.2).** Looking at dev-set failures showed four fixable patterns: OCR reading `71%` as `TI%`, fibres whose percentage was unreadable (`WOOL %`), one fibre's percentage disagreeing across translations, and OCR typos confusing the normaliser (`POLVESIER` → nylon). Fixes: OCR-aware digit parsing, inferring a missing or inconsistent percentage from the 100% total, and training the normaliser on OCR-style corrupted names. Test exact match went from 75.8% to 77.0%, and percentage error from 3.70 to 3.24 points. Changes were chosen on the dev split only.

**Knowing when it's wrong.** The reader flags a reading for checking when it found nothing, a part doesn't add up to 100%, the tagger is unsure (confidence below 0.5), or it had to assume 100% because no percentage was readable. On the test set it flags 27% of labels, and the readings it doesn't flag are right **98.9%** of the time. It catches 134 of its 139 mistakes. On clean and mildly damaged photos it flags only 3–6%. The last rule was added after dev-set analysis showed that "assume 100%" was the main source of confident mistakes ([reports/review-flag-test.md](reports/review-flag-test.md)).

**Where the remaining errors are: an upper bound.** Before fine-tuning a transformer tagger, I measured how much any tagger could gain. The test gives the reader *perfect* tags. On OCR text it gets 79.0% of dev labels right, and the trained tagger gets 78.7%, so a perfect tagger would add only 0.3 points ([reports/oracle-dev.md](reports/oracle-dev.md)). The errors happen before tagging, when OCR destroys the text. So the next step was better OCR input, not a bigger model. The transformer code is ready in `weft_ml/transformer/`, tested without a GPU, for when real photos change the picture.

**Better OCR input: a cascade.** Heavily damaged photos are faded, grainy and unevenly shaded. The cascade runs OCR on the photo prepared as before. If the reader flags the result, it also runs OCR on a cleaned-up copy (3×3 median filter for the grain, background shading divided out, contrast stretched) and keeps the reading the reader is more confident about. I compared cascades of up to five passes (enlarging, black-and-white thresholding) on dev, and the two-pass one did as well as any of them. On test it takes heavily damaged photos from **28.2% to 50.3%** at 1.27 OCR passes per photo on average. Clean and mild photos rarely need a second pass, and readings it doesn't flag stay 99.0% correct ([dev](reports/ocr-cascade-dev.md), [test](reports/ocr-cascade-test.md)).

**Photos taken at an angle: straightening.** The first real photo tried on the website was of a label still sewn into jeans, photographed at about 45°. Tesseract only reads level lines, so the OCR came back as gibberish. The synthetic photos had all been level, so the evaluation had never seen this. To measure it, `weft_ml/rotated_set.py` makes tilted copies of the dev and test labels, rotated by a random angle up to ±40°. On those, the reader dropped to **25%** exact match.

The fix measures the tilt before any OCR, using a projection profile: it finds the rotation at which the darkest pixels line up into the sharpest rows. If the photo is tilted by 3° or more, it is straightened first. That takes about 50 ms in the browser. I compared three designs on dev ([reports/tilt-dev.md](reports/tilt-dev.md)). On test ([reports/tilt-test.md](reports/tilt-test.md)):

| Test labels | Before | Straighten first if tilted | OCR passes per photo |
|---|---|---|---|
| Tilted ±40° (n = 600) | 24.7% | **72.0%** | 1.36 |
| Level (n = 600) | 83.3% | 82.8% | 1.26 |

On level photos the change is 3 labels out of 600. Readings it doesn't flag stay 98.8% correct on tilted photos. The real photo that started this now reads "100% cotton" with 99% confidence.

**Tried and dropped.** The same real photo also produced a junk OCR fragment ("iy") that the tagger called a fibre. Ignoring fibre mentions below 0.5 confidence gained 1.0 point on dev, but that was only 3 labels, and it lost 0.9 points on test. I removed it rather than retune it on the test set. Unsure readings are now offered on the website ("best guess: … use it anyway") instead of being filled in.

**Dark labels and diagonal labels.** Two more real photos (H&M, white text on a black label) failed: the tilted one read as junk, the level one only partly. Two causes. The tilt estimate lines up the darkest pixels, which on a black label are the fabric, not the text; and on a long, narrow label near 45°, the stitched edges run at right angles to the text and score just as well. Inverting the photo (`light_text` detects white-on-dark) and trying the perpendicular angle (`perpendicular`) read the tilted one exactly: 60% cotton, 40% polyester. These run only as fallbacks, while the reading is still flagged, so readings that are already confident can't get worse.

**Tried and dropped.** Always reading dark labels inverted as well, and keeping the more confident reading: on the synthetic dark labels it was −3.8 points on dev (26 labels) and ±0 on test (65), for a second OCR pass on every dark photo. Clean synthetic white-on-black text already reads well; the failure is specific to real dark fabric, so it stays a fallback.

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

## In the browser

The website runs the trained reader on the person's device, after OCR. Nothing is uploaded.

- **Export** (`weft_ml/export_web.py`): logistic-regression weights stored as 8-bit integers, and tagger features whose largest weight is below 0.1 dropped (82,948 → 20,766). Settings were chosen on the dev split, where accuracy didn't change. The model is 1 MB of JSON, about 300 KB compressed, and costs 0.4 points of test exact match.
- **TypeScript port** (`src/ml/`): tokeniser, features, tagger, normalisers and assembler, written to behave exactly like the Python, down to Unicode case rules and Python's rounding. A plain-Python reference (`WebReader`) runs the exported file the same way, and `make web` checks that the TypeScript gives **identical output on all 900 dev and test labels**. A 150-label sample runs in the website's test suite on every push. Reading takes about 1 ms per label.
- **Bug found by porting.** Writing the assembler a second time exposed a case where a garment part was listed twice, double-counting it. Fixing it in both versions raised test exact match from 77.0% to 77.2%.
- **OCR cascade** (`src/lib/enhance.ts`, `src/lib/ocr.ts`): the same clean-up, written to give pixel-identical output to the Python. That is tested on a real label crop in CI and was checked on full photos. It takes 60–200 ms; the second OCR pass costs a few seconds and only runs when the first reading is flagged. The readout says when it read a photo twice and which version it kept.
- **In the interface**: the text the model saw, with every percentage, fibre and part it tagged highlighted; a confidence bar; plain-English notes for each repair ("couldn't read the percentage for elastane, so it took the 1% left over"); and a "check this one" warning when the review flag is set. If the model finds nothing, the old rule-based reader fills in and says so.

## Quick start

You need Python 3.10+ and Tesseract (`brew install tesseract` on a Mac).

```bash
cd ml
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

make test     # unit tests
make data     # render + OCR the synthetic dataset (10-25 min)
make train    # train, choosing settings on the dev split
make web      # export for the website + check the TypeScript port matches
make cascade  # OCR cascade: compare on dev, measure on test
python -m weft_ml.oracle --split dev   # upper bound with perfect tags
python -m weft_ml.rotated_set          # tilted copies of dev/test; then enhance.py with
                                       #   --data data/synthetic-rotated --variants base,flat,level_base,level_flat
python -m weft_ml.tilt_report --split dev   # straightening designs, level vs tilted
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
  scripts/web_parity.ts         TypeScript port vs Python on every dev/test label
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
    export_web.py               compressed export for the browser + plain-Python reference
    review_flag.py              how well "check this" catches mistakes
    enhance.py                  image clean-up and the OCR cascade
    oracle.py                   upper bound: the reader with perfect tags
    rotated_set.py              tilted copies of the labels
    tilt_report.py              straightening tilted photos: designs compared
    transformer/                fine-tuned transformer tagger (optional, needs torch)
    real_labels.py              your own photos -> a real test set
    datacard.py                 dataset statistics
  reports/                      evaluation results and the data card
  MODEL_CARD.md                 what the model is for and where it falls short
```

## Roadmap

- [x] Synthetic data engine with real OCR
- [x] Evaluation harness, rule-based baseline, classical trained reader
- [x] Ship the reader in the website, with "check this" prompts when confidence is low
- [x] Upper-bound analysis; OCR cascade with image clean-up (+6.8 points; damaged photos 28% → 50%)
- [x] Straightening tilted photos, found through the first real photo (tilted labels 25% → 72%)
- [ ] Real-photo test set (200+ labels)
- [ ] LLM baseline (prompted extraction) for cost and accuracy comparison
- [ ] Fine-tuned multilingual transformer tagger: code ready (`weft_ml/transformer/`); worth training once real photos show tagging errors
- [ ] Learn from user corrections (human-in-the-loop)
