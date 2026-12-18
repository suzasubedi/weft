# Tilted photos: test split

Exact match of the classical reader on the same labels, level and rotated by a random angle up to ±40°. Passes = average OCR runs per photo. A photo counts as tilted when its measured angle is at least 3°.

## Level photos (n = 600; measured as tilted: 27%)

| Design | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|
| Before: base → flat | 83.3% | 20.0% | 99.0% | 1.27 |
| Every pass (straightened ones if tilted) | 85.0% | 17.0% | 98.8% | 1.59 |
| **Straighten first if tilted (chosen)** | **82.8%** | 19.5% | 98.6% | 1.26 |

## Tilted photos (±40°) (n = 600; measured as tilted: 94%)

| Design | Exact match | Flagged | Exact when not flagged | Passes |
|---|---|---|---|---|
| Before: base → flat | 24.7% | 79.3% | 91.9% | 1.83 |
| Every pass (straightened ones if tilted) | 72.5% | 28.8% | 97.4% | 3.47 |
| **Straighten first if tilted (chosen)** | **72.0%** | 30.2% | 98.8% | 1.36 |
