# Upper bound: perfect tags (dev)

| Input | Tagger | Exact match |
|---|---|---|
| printed text | trained tagger | 100.0% |
| printed text | perfect tagger | 100.0% |
| OCR text | trained tagger | 78.7% |
| OCR text | perfect tagger | 79.0% |

On OCR text, a perfect tagger barely beats the trained one: the remaining errors happen before tagging, when OCR destroys the text. Improving OCR input is where the headroom is.
