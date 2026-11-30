# Label reading on test (OCR output from rendered photos)

600 labels. Higher is better, except % error and No output.

| System | Fibre F1 | % error | Exact match | Grade accuracy | No output |
|---|---|---|---|---|---|
| rules | 0.756 | 8.15 pts | 47.5% | 61.3% | 27.7% |
| reader | 0.898 | 3.24 pts | 77.0% | 83.2% | 12.2% |
| reader-norepair | 0.888 | 4.51 pts | 72.7% | 81.5% | 12.2% |

## Exact match by noise

| System | clean | hard | mild |
|---|---|---|---|
| rules | 65.3% (n=150) | 10.7% (n=177) | 61.5% (n=273) |
| reader | 96.7% (n=150) | 27.7% (n=177) | 98.2% (n=273) |
| reader-norepair | 94.7% (n=150) | 22.0% (n=177) | 93.4% (n=273) |

## Exact match by languages

| System | 1 | 2-3 | 4+ |
|---|---|---|---|
| rules | 56.7% (n=180) | 43.3% (n=210) | 43.8% (n=210) |
| reader | 79.4% (n=180) | 75.2% (n=210) | 76.7% (n=210) |
| reader-norepair | 76.1% (n=180) | 71.0% (n=210) | 71.4% (n=210) |

## Exact match by layout

| System | blocks | codes | inline | name_first | slash | stacked |
|---|---|---|---|---|---|---|
| rules | 48.1% (n=106) | 13.6% (n=22) | 40.0% (n=115) | 50.7% (n=73) | 44.6% (n=112) | 57.0% (n=172) |
| reader | 82.1% (n=106) | 86.4% (n=22) | 75.7% (n=115) | 76.7% (n=73) | 66.1% (n=112) | 80.8% (n=172) |
| reader-norepair | 73.6% (n=106) | 81.8% (n=22) | 70.4% (n=115) | 75.3% (n=73) | 63.4% (n=112) | 77.3% (n=172) |

## Exact match by parts

| System | 1 | 2+ |
|---|---|---|
| rules | 48.5% (n=499) | 42.6% (n=101) |
| reader | 78.6% (n=499) | 69.3% (n=101) |
| reader-norepair | 74.3% (n=499) | 64.4% (n=101) |
