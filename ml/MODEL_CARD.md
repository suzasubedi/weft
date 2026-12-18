# Model card: Weft label reader

## What it does

Reads the OCR text of a clothing care label and returns the fibre composition, per garment part:
`{"shell": {"wool": 70, "polyester": 30}, "lining": {"viscose": 100}}`. The website turns that composition into a sustainability grade.

## Intended use

- Filling in the composition on the Weft website after someone photographs a care label.
- Always shown to the person for checking before scoring. When the reader isn't confident (low tagger probability, a part that doesn't add up to 100%, or a percentage it had to assume), it flags the reading for review instead of guessing silently. Readings it doesn't flag are right 98.9% of the time on the synthetic test set.
- Runs in the browser, on the person's device, from a compressed export (int8 weights, pruned tagger features; 0.4 points lower test exact match than the full model).

Not intended for: compliance checks, legal labelling decisions, or any use where a wrong reading has consequences beyond a mis-estimated grade.

## How it works

| Stage | Method | Trained on |
|---|---|---|
| Tagger | Logistic regression over token features (spelling, shape, character n-grams, neighbours); BIO tags for percentage, fibre and garment part | Synthetic labels: OCR output with labels projected from the printed text |
| Normaliser | Character n-gram TF-IDF + logistic regression, mapping a found name to one of 25 fibre ids or 4 part ids | OCR-damaged names from training data, plus a multilingual dictionary |
| Straightening | Measures the text's tilt (projection profile) and rotates the photo level before OCR when it is 3° or more | Not trained; design chosen on dev |
| OCR cascade | If a reading is flagged, OCR a cleaned-up copy of the photo (median filter, background flattening, contrast stretch) and keep the more confident reading | Not trained; cascade chosen on dev |
| Assembler | Rules plus constraints: pairs percentages with fibres line by line, groups by garment part, then repairs OCR mistakes using translation agreement and the sum-to-100% rule | Not trained |

## Data

Synthetic care labels in ten European languages, rendered as photos with three levels of damage and read with Tesseract. See [reports/datacard.md](reports/datacard.md). The test set uses typefaces that never appear in training.

## Evaluation

See [README.md](README.md#results) and the `reports/` folder. Headline metric: **exact match**, meaning every fibre found and every percentage within one point, on the flattened composition the site scores.

## Limitations and risks

- **Photo angle.** Tilted photos are straightened, but curved or creased labels and steep perspective (one end much closer to the camera) aren't corrected.
- **Synthetic-to-real gap.** All current numbers come from synthetic labels. Real labels have curved text, stitching, glare and backgrounds. Until the real-photo test set is collected, treat the results as an upper bound.
- **Latin scripts only.** Labels in Chinese, Japanese, Arabic, Cyrillic and so on aren't supported.
- **Fixed vocabulary.** Fibres outside the site's 25 (e.g. "alpaca", "Tencel Modal") are mapped to the nearest known fibre or missed.
- **OCR dependence.** If OCR loses a whole line, no reader can recover it. Comparing results on OCR text and on the printed text separates OCR errors from reading errors.

## Versioning

| Version | Change |
|---|---|
| 0.1.0 | First classical model (logistic regression tagger, n-gram normaliser, constraint repair). Test exact match 75.8% |
| 0.2.0 | After dev-set error analysis: OCR-aware digit parsing, total-based inference of missing/inconsistent percentages, OCR-noise augmentation for the normaliser. Test exact match 77.0% |
| 0.3.0 | Shipped in the website: compressed export and a TypeScript port, identical on all 900 dev/test labels. Fixed a part being counted twice (found while porting; test exact match 77.2%). Review flag also fires when 100% was assumed: accuracy on unflagged readings 98.9% |
| 0.3.0 + cascade | No model change. Pipeline: a second, cleaned-up OCR pass when a reading is flagged. Test exact match 76.5% → 83.3% on a fresh OCR run; heavily damaged photos 28.2% → 50.3% |
| 0.3.0 + straightening | No model change. Pipeline: tilted photos are straightened before OCR. On test labels tilted up to ±40°: 24.7% → 72.0%; level labels 83.3% → 82.8% (3 of 600) |
