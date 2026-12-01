# OCR cascade on test

Exact match of the classical reader when flagged photos get extra OCR passes with cleaned-up images. Passes = average OCR runs per photo.

| Cascade | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|
| base → flat | 83.3% | 20.0% | 99.0% | 1.27 |
| base | 76.5% | 27.0% | 99.1% | 1.00 |

## By photo quality: base → flat

| Photos | n | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|---|
| Clean | 150 | 95.3% (was 95.3%) | 5.3% | 99.3% | 1.06 |
| Mild | 273 | 98.2% (was 97.4%) | 2.2% | 99.6% | 1.04 |
| Hard | 177 | 50.3% (was 28.2%) | 59.9% | 95.8% | 1.81 |
