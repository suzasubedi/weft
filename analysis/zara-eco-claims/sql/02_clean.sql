-- Clean views: English categories, prices in euros, numeric percentages, Weft fibre ids.
DROP VIEW IF EXISTS items;
CREATE VIEW items AS
SELECT
  i.item_code,
  i.item_name,
  COALESCE(c.category, 'Other')                    AS category,
  i.join_life = 'True'                             AS eco,
  i.joinlife_title                                 AS claim,
  i.item_price / 100.0                             AS price_eur,
  EXISTS (SELECT 1 FROM raw_composition r WHERE r.item_code = i.item_code) AS has_composition
FROM raw_items i
LEFT JOIN category_map c
  ON c.first_word = UPPER(CASE WHEN INSTR(i.item_name, ' ') > 0
                               THEN SUBSTR(i.item_name, 1, INSTR(i.item_name, ' ') - 1)
                               ELSE i.item_name END);

DROP VIEW IF EXISTS composition;
CREATE VIEW composition AS
SELECT
  r.item_code,
  CASE r.part_name WHEN 'EXTERIOR' THEN 'shell' WHEN 'FORRO' THEN 'lining' ELSE LOWER(r.part_name) END AS part,
  r.material,
  m.fibre_id,
  CAST(REPLACE(r.percent, '%', '') AS REAL) AS pct
FROM raw_composition r
JOIN fibre_map m ON m.material = r.material;

-- Data checks: every part should add up to 100%, and every fibre should be mapped.
DROP VIEW IF EXISTS check_part_totals;
CREATE VIEW check_part_totals AS
SELECT item_code, part, SUM(pct) AS total FROM composition GROUP BY item_code, part HAVING ABS(SUM(pct) - 100) > 0.5;

DROP VIEW IF EXISTS check_unmapped;
CREATE VIEW check_unmapped AS
SELECT DISTINCT material FROM raw_composition WHERE material NOT IN (SELECT material FROM fibre_map);

-- The analysis set: items with a composition, joined to their scores.
DROP VIEW IF EXISTS scored;
CREATE VIEW scored AS
SELECT i.*, s.score_labelled, s.score_claimed, s.grade_labelled, s.grade_claimed,
       s.claim_share, s.synthetic_share, s.is_blend
FROM items i JOIN item_scores s USING (item_code)
WHERE i.has_composition;
