-- Each query is named with "-- name:"; analysis.py runs them in order and saves the results.

-- name: coverage
-- How many items, how many eco-labelled, and how many have no composition (excluded).
SELECT eco, COUNT(*) AS items, SUM(has_composition) AS with_composition,
       SUM(NOT has_composition) AS missing_composition,
       ROUND(100.0 * SUM(NOT has_composition) / COUNT(*), 1) AS pct_missing
FROM items GROUP BY eco ORDER BY eco DESC;

-- name: headline
-- Average Weft fibre score, synthetic share, blends and price: eco vs regular.
SELECT eco, COUNT(*) AS n,
       ROUND(AVG(score_labelled), 1)  AS mean_score_labelled,
       ROUND(AVG(score_claimed), 1)   AS mean_score_claimed,
       ROUND(AVG(synthetic_share), 1) AS mean_synthetic_pct,
       ROUND(100.0 * AVG(is_blend), 1) AS pct_blends,
       ROUND(AVG(price_eur), 2)       AS mean_price_eur
FROM scored GROUP BY eco ORDER BY eco DESC;

-- name: grades
-- Grade distribution, with the eco claim applied.
SELECT eco, grade_claimed AS grade, COUNT(*) AS n,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY eco), 1) AS pct
FROM scored GROUP BY eco, grade_claimed ORDER BY eco DESC, grade;

-- name: claim_coverage
-- How much of an eco garment does its claim actually cover?
SELECT CASE WHEN claim LIKE '%Care for water%' THEN 'water (no fibre claim)'
            WHEN claim_share >= 90 THEN '90-100%'
            WHEN claim_share >= 50 THEN '50-89%'
            ELSE 'under 50%' END AS covered,
       COUNT(*) AS n, ROUND(AVG(score_claimed), 1) AS mean_score
FROM scored WHERE eco GROUP BY covered ORDER BY MIN(claim_share) DESC;

-- name: still_low
-- Eco-labelled items that still grade D or E with their claim applied.
SELECT item_code, item_name, category, claim, ROUND(claim_share) AS claim_share,
       ROUND(synthetic_share) AS synthetic_pct, score_claimed, grade_claimed, price_eur
FROM scored WHERE eco AND grade_claimed IN ('D', 'E') ORDER BY score_claimed;

-- name: by_category
-- The same comparison within each category, so the mix of products can't explain it.
SELECT category,
       SUM(eco) AS n_eco, SUM(NOT eco) AS n_regular,
       ROUND(AVG(CASE WHEN eco THEN score_claimed END), 1)      AS score_eco,
       ROUND(AVG(CASE WHEN NOT eco THEN score_claimed END), 1)  AS score_regular,
       ROUND(AVG(CASE WHEN eco THEN price_eur END), 2)          AS price_eco,
       ROUND(AVG(CASE WHEN NOT eco THEN price_eur END), 2)      AS price_regular
FROM scored GROUP BY category HAVING SUM(eco) >= 3 AND SUM(NOT eco) >= 3 ORDER BY COUNT(*) DESC;

-- name: fibres
-- What the catalogue is made of: share of all fibre, weighting each item equally.
WITH parts AS (
  SELECT item_code, COUNT(DISTINCT part) AS n_parts FROM composition GROUP BY item_code
), per_item AS (   -- each garment part counts equally, as on the website
  SELECT c.item_code, c.fibre_id, SUM(c.pct) / p.n_parts AS pct
  FROM composition c JOIN parts p USING (item_code) GROUP BY c.item_code, c.fibre_id
)
SELECT p.fibre_id, ROUND(SUM(p.pct) / (SELECT COUNT(DISTINCT item_code) FROM composition), 1) AS pct_of_all_fibre,
       ROUND(SUM(CASE WHEN i.eco THEN p.pct END) / (SELECT COUNT(*) FROM items WHERE eco AND has_composition), 1) AS pct_eco,
       ROUND(SUM(CASE WHEN NOT i.eco THEN p.pct END) / (SELECT COUNT(*) FROM items WHERE NOT eco AND has_composition), 1) AS pct_regular
FROM per_item p JOIN items i USING (item_code)
GROUP BY p.fibre_id ORDER BY pct_of_all_fibre DESC;
