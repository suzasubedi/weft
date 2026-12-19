# Weft

Built by **Suja Subedi** · [LinkedIn](https://www.linkedin.com/in/suza-subedi/) · [GitHub](https://github.com/suzasubedi)

Paste a product link, take a photo of the care label, or type what it says (`60% cotton, 40% polyester`). Weft gives the item an A–E sustainability grade, shows what's driving it, and suggests specific lower-impact products to buy instead.

**Live demo:** [weft-five.vercel.app](https://weft-five.vercel.app). Try **Snap the label → Shell and lining** to see the trained label reader at work.

![Screenshot of Weft](docs/screenshot.png)

## Why I built it

Clothing labels tell you exactly what a garment is made of, but almost nobody knows what "class E cotton" or "a polyester–cotton blend" means for the planet. Brand ratings exist, but they're about the company, not the jacket in your hand. Weft combines both: the fibres you can see on the label, and how openly the brand reports on its supply chain.

## Machine learning: reading care labels

Care labels are hard to read from a photo: many languages on one label, faded print, shell and lining sections, and OCR that turns `65%` into `65 95`. The [`ml/`](ml/) folder builds a trained label reader for this, with a synthetic data engine (labels rendered as photos in 10 languages, then really OCR'd) and an evaluation harness.

**The model runs on the website.** "Snap the label" reads the photo with OCR, then the trained reader runs in the browser: a compressed 300 KB model, ported to TypeScript and tested to give identical answers to the Python version on all 900 dev and test labels. It shows what it tagged, explains any repairs it made, and asks for a check when it isn't sure. A tilted photo is straightened before reading, and when the first reading is flagged, it runs OCR again on a cleaned-up copy and keeps whichever reading it trusts more.

| On 600 held-out labels, in typefaces never seen in training | Exact match |
|---|---|
| Rule-based reader (the website before) | 47.5% |
| **Trained reader** | **77.2%** (97–98% on clean or mildly damaged photos) |
| Trained reader, compressed for the browser | 76.8% |
| ...on the labels it doesn't flag for checking | **98.9%** (flags 134 of its 139 mistakes) |
| **+ OCR cascade** (cleaned-up second pass when a reading is flagged) | **83.3%** (heavily damaged photos 28% → 50%) |
| **+ straightening** tilted photos (labels rotated up to ±40°) | **72.0%**, up from 24.7% |

An upper-bound test showed that even a perfect tagger would barely help (79.0% vs 78.7% on dev): the errors come from OCR. That's why the cascade improves the OCR input rather than using a bigger model. These results are on synthetic data; a real-photo test set is next. Details, method and limitations: [ml/README.md](ml/README.md) and [ml/MODEL_CARD.md](ml/MODEL_CARD.md).

## Data analysis: does Zara's eco label mean better materials?

[`analysis/zara-eco-claims/`](analysis/zara-eco-claims/) is a study of 276 real Zara items (public dataset, November 2020), of which 239 list their fibres and are graded (86 Join Life, 153 regular), comparing pieces sold under Zara's "Join Life" eco label with the rest. It is written in SQL (SQLite) and Python. Every item is graded with Weft's own scoring, and the results appear on the site as an interactive section ("Join Life, Investigated").

- **The care label shows no difference.** As the label reads, eco and regular items score the same: 25.7 vs 25.1 (difference +0.5, 95% CI −2.6 to +3.9). The label records organic cotton as plain "cotton".
- **The advantage is all in the claim.** With each eco claim applied, eco items score **+26.5 points** higher (95% CI +22.3 to +30.6).
- **Many still grade low.** 48% of eco items still grade D or E, and many claims cover only part of the garment.
- **No green premium.** Eco items cost **27% less** than regular items in the same category (log-price regression with category fixed effects).

Method, decisions (such as how "at least 50% organic cotton" is applied) and limitations are in the [full write-up](analysis/zara-eco-claims/README.md).

## Design

Weft is styled like a fashion magazine issue: a full-width Bodoni masthead, a tilted cover that stars whatever piece is being checked (its product photo when there's a link, otherwise a flat-lay illustration), a scrolling ticker of fibre scores, and editorial sections: The Fitting Room, The Lookbook, The Fibre Edit and Who's Telling? Black and white with one saffron accent, in light and dark mode.

When there's no product photo, the app draws one: the garment's silhouette (tee, jeans, coat, dress…) cut from a woven pattern that matches its main fibre (twill for denim, plain weave for linen, knit for wool, satin sheen for synthetics), on a colour-block backdrop.

The name lives in `src/site.ts` (and the `<title>` in `index.html`), so renaming the site is a two-line change. The masthead is sized for a short name; for a longer one, lower the `font-size` clamp on `.masthead` and `.footer-mark` in `src/styles.css`.

## Features

- **Read a care-label photo.** OCR runs in the browser with Tesseract.js, so the photo never leaves the device. A tested extractor picks the composition out of messy, multilingual label text (keeping only lines with a percentage and a known fibre, dropping translations and fixing common OCR slips like `1OO%`), then shows it for the user to check.
- **Read a product link.** A small serverless function fetches the shop's page and pulls out the product name, brand, photo and composition from schema.org data, visible text or embedded page data, in that order. It's hardened against SSRF (see below).
- **"Grade it in Weft" bookmark for big stores.** Zara, H&M and Reserved block servers from reading their pages, but not the shopper's own browser. The bookmark runs on the product page you have open, takes the product's own composition fields (not the "you may also like" pieces), name, photo and structured data, and opens Weft with them in the address's #hash, which never leaves the browser. On a phone, a screenshot of the composition goes through the photo reader instead.
- **Labels in other languages.** Finnish, Swedish, German, Polish, Spanish and French fibre and part names ("94% polyesteri", "Vuori: 100% viskoosi", "Bio-Baumwolle") are translated before matching, and lines repeating the same composition in other languages are kept once.
- **Lower-impact picks.** Real products from brands rated Good or Great, matched by garment type and scored with the same engine, shown only when they beat your item.
- **Label parser** that reads the formats real labels use: percent-first or name-first, decimal commas, trade names (Tencel, Econyl, Lycra), multi-part labels (`Shell: … Lining: …`) and bare fibre names. Unknown fibres are left out and flagged rather than guessed.
- **Transparent scoring** with every number in two plain data files, so anyone can audit or change the method.
- **Energy-label style grade** with a per-fibre breakdown, the fibre dragging the score down most, and a suggested swap.
- **Brand comparison** of 11 major brands by supply-chain transparency, with sources linked on every row.
- Responsive, keyboard accessible, light and dark mode. No backend and no tracking.

## How the score works

```
fibre score = Σ (fibre impact × weighted share) − blend penalty
total       = fibre score + brand nudge
brand nudge = 0.3 × (brand transparency − average brand's), capped at ±7   (0 if no brand)
```

Parts of a garment are weighted: the main fabric fully, a filling half, a lining a quarter, trims a tenth. The brand is a capped nudge because the transparency index measures disclosure, not practice: big brands publish a lot, so Zara outranks Patagonia on it.

| Part | Source | Notes |
| --- | --- | --- |
| Fibre impact (0–100) | [MADE-BY Environmental Benchmark for Fibres](https://goodonyou.eco/made-by-environmental-benchmark-for-fibres) classes A–E | Fibres outside the benchmark (elastane, silk, cashmere, PU) are marked as estimates. Recycled synthetics are Class A but placed below recycled natural fibres because they still shed microplastics. |
| Blend penalty (−5) | Design choice | Applied when synthetic and non-synthetic fibres are each ≥ 5%, since blends are very hard to recycle. |
| Brand transparency (0–100) | [Fashion Transparency Index 2023](https://www.fashionrevolution.org/fashion-transparency-index/), Fashion Revolution | Points out of 250, converted to a percentage. The 2023 edition is the latest full one; 2024–25 were climate-only specials. |
| Good On You rating | [Good On You directory](https://directory.goodonyou.eco/) | Shown for context and linked, **not** used in the score, because ratings change and the data is theirs. |

Grades: A ≥ 80, B ≥ 65, C ≥ 50, D ≥ 35, E < 35.

### Lower-impact picks

The Lookbook and swaps come from `public/catalog.json`, built by `npm run catalog` from the public product feeds of brands rated Good or Great by Good On You (about 690 products, each with its shop photo). Pieces without a photo show a drawing of the right garment type, never another product's photo.

Ranking: same garment type, cut for the same person (or unisex), grade C or better and a higher fibre score, then TF-IDF similarity of style words (name, product type, tags, style words from the description, and the link's words, with Finnish, Swedish and German compounds split: "paljettiminimekko" is a sequin mini dress) so a broderie blouse gets broderie blouses. Up to six picks, at most two per brand, colourways of one piece counted once. When a shop's page can't be read, the link alone still finds swaps, from grade B or better. `src/data/alternatives.ts` adds 21 hand-picked products from brands without a product feed (Armedangels, Patagonia, Pure Waste, Nudie Jeans), each composition copied from the product's own page. Products sell out, so rebuild the catalogue every few months.

### Product links and security

Fetching any URL a user types is a classic server-side request forgery risk. `server/readProduct.ts`:

- allows only `http`/`https` on default ports, with no credentials in the URL;
- resolves the hostname and refuses private, loopback, link-local, carrier-NAT and cloud-metadata addresses;
- follows at most 4 redirects, re-checking each hop;
- stops after 8 seconds or 3 MB and only accepts HTML;
- sends an honest user agent and reads one page per request.

Known gap: the DNS check and the request resolve separately, so DNS rebinding isn't fully closed. Many big stores block automated requests; when that happens the app says so and asks the user to paste the composition.

**Limitations.** Transparency measures disclosure, not good practice, which is why it can only nudge a grade. The score can't see durability, dyes, finishing, transport or conditions at a specific factory. It's a quick comparison tool, not a verdict.

## Tech

React 19 + TypeScript, built with Vite, tested with Vitest, OCR with Tesseract.js (lazy-loaded so it adds nothing to the first page load), one Vercel Function for product links. Parsing, scoring, extraction, image clean-up, the recommender and the URL safety checks are plain functions separate from the UI, covered by about 150 unit tests, plus 79 Python tests for the ML pipeline.

```
api/product.ts      Vercel Function: GET /api/product?url=…
server/             readProduct.ts (safe fetching) + tests
scripts/            build-catalog.ts (npm run catalog: the swap catalogue)
ml/                 Python: synthetic data engine, training, evaluation reports
analysis/           the Zara eco-label study (SQL + Python)
src/
  data/             materials.ts, brands.ts, alternatives.ts, photos.ts
  lib/              parseComposition, score, whyGrade, extractComposition, productPage, recommend,
                    catalog, enhance, ocr (+ tests)
  ml/               the label reader, ported to TypeScript
  components/       Nav, Hero, Ticker, LabelInput, ProductLinkReader, PhotoReader, ResultPanel, Alternatives,
                    Lookbook, FibreEdit, BrandIndex, Methodology, ProductImage, Garment, Swatch, RotatingBadge
  site.ts           the site's name and issue line
```

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
npm run dev      # start at http://localhost:5173 (product links work here too)
npm test         # run the unit tests
npm run build    # production build in dist/
```

## Deploy

**Vercel:** on [vercel.com](https://vercel.com) choose *Add New → Project*, import this GitHub repo and click *Deploy*. Vercel detects Vite automatically and also runs the product-link function in `api/`. Every push to `main` redeploys.

**Checks:** `.github/workflows/ci.yml` runs the website tests and build, plus the Python ML tests, on every push and pull request.

## Updating the data

- To add a brand, add an entry to `src/data/brands.ts` with its FTI points and a source link.
- To add or rescore a fibre, edit `src/data/materials.ts`. Aliases are matched as whole words, longest first, so `organic cotton` wins over `cotton`.
- Run `npm test` after changing either file.

## Next steps

1. **Validate on real photos.** Every accuracy number above is on synthetic labels. Next is a test set of 50+ real care-label photos (different garments, lighting, angles, dark labels), labelled by hand, to report how the reader really performs and where it fails.
2. **Benchmark against an LLM.** Run the same real and synthetic test sets through a vision-language model (photo in, composition out) and compare exact match, cost per label and speed with the 300 KB in-browser reader, to show where a small trained model is enough and where a large one is worth it.
3. **Measure the swap recommender.** Coverage and precision@3 on real fast-fashion product names, plus more brands in the catalogue.
4. **Extend the eco-label analysis** to more fast-fashion brands.

Smaller website improvements: pin the checked IP address when fetching product pages (closing the DNS rebinding gap), and add rate limiting to the product-link function.

## Credits and licence

Code: MIT. Fashion Transparency Index data © Fashion Revolution, used under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), which means this project must stay non-commercial. Per-brand scores were read from the [Business & Human Rights Resource Centre](https://www.business-humanrights.org/) company pages. Good On You ratings belong to Good On You and are linked, not redistributed.
