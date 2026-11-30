# Label reading on test (the printed text (perfect OCR))

600 labels. Higher is better, except % error and No output.

| System | Fibre F1 | % error | Exact match | Grade accuracy | No output |
|---|---|---|---|---|---|
| rules | 0.892 | 6.13 pts | 68.0% | 81.3% | 8.2% |
| reader | 0.998 | 0.11 pts | 99.5% | 99.8% | 0.0% |
| web | 0.998 | 0.12 pts | 99.3% | 99.8% | 0.0% |

## Exact match by noise

| System | clean | hard | mild |
|---|---|---|---|
| rules | 67.3% (n=150) | 67.8% (n=177) | 68.5% (n=273) |
| reader | 98.7% (n=150) | 99.4% (n=177) | 100.0% (n=273) |
| web | 98.0% (n=150) | 99.4% (n=177) | 100.0% (n=273) |

## Exact match by languages

| System | 1 | 2-3 | 4+ |
|---|---|---|---|
| rules | 76.7% (n=180) | 65.7% (n=210) | 62.9% (n=210) |
| reader | 99.4% (n=180) | 100.0% (n=210) | 99.0% (n=210) |
| web | 98.9% (n=180) | 100.0% (n=210) | 99.0% (n=210) |

## Exact match by layout

| System | blocks | codes | inline | name_first | slash | stacked |
|---|---|---|---|---|---|---|
| rules | 74.5% (n=106) | 13.6% (n=22) | 59.1% (n=115) | 63.0% (n=73) | 74.1% (n=112) | 75.0% (n=172) |
| reader | 100.0% (n=106) | 95.5% (n=22) | 100.0% (n=115) | 100.0% (n=73) | 98.2% (n=112) | 100.0% (n=172) |
| web | 100.0% (n=106) | 90.9% (n=22) | 100.0% (n=115) | 100.0% (n=73) | 98.2% (n=112) | 100.0% (n=172) |

## Exact match by parts

| System | 1 | 2+ |
|---|---|---|
| rules | 69.5% (n=499) | 60.4% (n=101) |
| reader | 99.6% (n=499) | 99.0% (n=101) |
| web | 99.4% (n=499) | 99.0% (n=101) |
