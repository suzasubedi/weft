# Does Zara's eco label mean better materials?

An analysis of 276 Zara items, comparing products sold under Zara's **Join Life** eco label with the rest of the catalogue. Every item is graded with Weft's own fibre scoring, the same code the website uses.

**Data:** [Fast Fashion Eco Commitment Dataset](https://zenodo.org/record/4261101) (Zenodo, CC BY 1.0): women's items from Zara's Spanish online store, collected on 7 November 2020, with price, the Join Life claim, and the fibre composition of every garment part.
**Tools:** SQL (SQLite) for loading, cleaning and the comparisons; Python (NumPy, SciPy) for the scoring, statistics and charts.

## Findings

**1. On the care label, eco and regular items are made of equally low-scoring fibres.** As the label reads, Join Life items average **25.7** out of 100 and regular items **25.1**. The difference is +0.5 points (95% CI −2.6 to +3.9; permutation p = 0.71): no difference at all.

**2. The whole advantage comes from the claim, which the care label never shows.** The composition table records organic cotton as plain "algodón" and recycled polyester as plain "poliéster". With each Join Life claim applied, eco items average **51.7** vs **25.1**, a difference of **+26.5 points** (95% CI +22.3 to +30.6; p < 0.001). Medians are 54 vs 23. A shopper reading the label can't see any of it.

![Fibre score by group](output/charts/fibre-score.png)

**3. Eco items swap synthetics for cotton, which only pays off if the cotton is organic.** Join Life items are much less synthetic: on average 20% of the fibre, vs 61% for regular items (median 4% vs 77%). Yet as labelled they score the same. Conventional cotton is water- and pesticide-intensive and scores *lower* than polyester in the fibre benchmark (22 vs 30). The switch to cotton only helps where the claim makes it organic.

**4. 38% of eco items earn a B; almost every regular item gets an E.** With the claim applied, 38% of Join Life items grade B and 14% grade C, but **48% still grade D or E** (41 of 86). For regular items it's 97% E. No item reaches A.

![Grades](output/charts/grades.png)

**5. Many claims cover only part of the garment.** 36 Join Life items have a claim covering 90–100% of the fibre (mean score 68). Another 45 cover less than 90%, often "at least 25% recycled polyester". Five are "Care for water" claims about how the item was made, with no fibre benefit (mean score 22). The most common claims among eco items that still grade D or E are "at least 25% recycled polyester" (14 items) and "at least 50% Join Life viscose" (7 items). The fibre benchmark gives that responsibly sourced viscose no better class than ordinary viscose.

![Claim coverage](output/charts/claim-coverage.png)

**6. No green premium: eco items are cheaper.** Join Life items average €14.52 vs €19.66. Within the same category (log-price regression with category fixed effects, robust standard errors), they cost **27% less** (95% CI 19% to 34% less; p < 0.001). They stay 30% cheaper after also controlling for fibre score. The likely reason is product mix: Join Life is concentrated in plain cotton basics (tees, bodysuits, simple dresses), while regular items include more embellished pieces. Better fibres don't come with a higher price here.

![Price by category](output/charts/price.png)

**Also checked**
- **Blends:** no difference in blends of synthetic and natural fibres, which are hard to recycle (37% eco vs 33% regular; Fisher p = 0.57).
- **Price vs fibre score:** across all items, the two are barely related (Spearman ρ = −0.12, p = 0.06).
- **Sensitivity:** scoring "Join Life viscose" generously as ECOVERO raises the eco mean to 52.7. The conclusions don't change.

## What this means

Join Life is not empty: where it applies, the claimed fibres really do score better, and eco items are less synthetic. But the benefit is invisible on the care label. Half of eco-labelled items still land at D or E, and some claims are about a quarter of the garment or about water, not fibre. A shopper who sees "Join Life" learns that *something* is better, not how much.

## Method and decisions

| Decision | Why |
|---|---|
| Score each item twice: as labelled, and with the claim applied | The composition table never says "organic" or "recycled". Comparing only as labelled would be unfair to Zara; comparing only with claims would hide that the label can't show it |
| Take "at least X%" as exactly X% | The claim is taken at its word, no more. It can't be checked from the data |
| Apply a claim only up to the amount of that fibre in the garment | A "50% recycled polyester" claim on a garment that is 40% polyester can cover at most 40% |
| Garment parts (shell, lining) count equally | Same rule as the Weft website |
| Metallised yarn scored as polyester; camel hair as wool | No benchmark class; closest equivalent (3 and 1 rows) |
| Items with no composition excluded | 37 of 276: 8.5% of eco items and 15.9% of regular ones. This is reported, not imputed |
| Bootstrap CIs (10,000 resamples) and permutation tests | Scores are skewed and clustered at a few values, so no normality assumption |
| Price on a log scale, within category | Dresses and skirts cost more than tops, and eco items are more often tops |

**Limitations.** One retailer, one country, one day in 2020, and 239 analysable items: small groups within categories (12–15 eco items in some). Claims are as Zara published them, not verified. The fibre scores rank fibres by their typical impact and say nothing about a particular factory. The price comparison is observational: it shows eco items are not sold at a premium, not that the label lowers prices.

## Run it

```bash
python analysis.py
```

This needs Python 3.10+ with NumPy, SciPy and Matplotlib, and takes about 5 seconds. It builds `output/zara.db`, writes `output/results.json` (every number above) and the charts, and updates `src/data/zaraStudy.json` for the website.

| File | What it does |
|---|---|
| `sql/01_schema.sql` | raw tables, lookup tables, the scores table |
| `sql/02_clean.sql` | clean views (categories, prices in €, fibre ids), data checks |
| `sql/03_questions.sql` | the analysis questions as named queries |
| `analysis.py` | loads the data, parses claims, scores items with `ml/weft_ml/sitedata.py`, statistics, charts |
