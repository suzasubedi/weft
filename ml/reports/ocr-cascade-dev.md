# OCR cascade on dev

Exact match of the classical reader when flagged photos get extra OCR passes with cleaned-up images. Passes = average OCR runs per photo.

| Cascade | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|
| base → flat | 84.7% | 16.7% | 98.0% | 1.23 |
| base → flat → flat_bw | 84.7% | 15.0% | 97.6% | 1.46 |
| base → flat_bw | 83.0% | 17.7% | 97.6% | 1.23 |
| base | 80.0% | 23.0% | 98.7% | 1.00 |

## By photo quality: base → flat

| Photos | n | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|---|
| Clean | 69 | 98.6% (was 100.0%) | 1.4% | 98.5% | 1.03 |
| Mild | 146 | 100.0% (was 100.0%) | 0.7% | 100.0% | 1.01 |
| Hard | 85 | 47.1% (was 29.4%) | 56.5% | 89.2% | 1.76 |
