-- Raw tables, loaded unchanged from the two CSV files (pipe-separated).
DROP TABLE IF EXISTS raw_items;
CREATE TABLE raw_items (
  item_code       INTEGER PRIMARY KEY,
  item_name       TEXT NOT NULL,
  item_desc       TEXT,
  join_life       TEXT NOT NULL,      -- 'True' / 'False'
  joinlife_title  TEXT,
  joinlife_desc   TEXT,
  item_price      INTEGER NOT NULL    -- euro cents
);

DROP TABLE IF EXISTS raw_composition;
CREATE TABLE raw_composition (
  item_code  INTEGER NOT NULL REFERENCES raw_items(item_code),
  part_name  TEXT NOT NULL,           -- EXTERIOR (shell) / FORRO (lining)
  material   TEXT NOT NULL,           -- Spanish fibre name
  percent    TEXT NOT NULL            -- e.g. '62%'
);

-- Lookup tables written by analysis.py (documented there): Spanish fibre names to Weft fibre ids,
-- and the first word of the product name to an English category.
DROP TABLE IF EXISTS fibre_map;
CREATE TABLE fibre_map (material TEXT PRIMARY KEY, fibre_id TEXT NOT NULL, note TEXT);

DROP TABLE IF EXISTS category_map;
CREATE TABLE category_map (first_word TEXT PRIMARY KEY, category TEXT NOT NULL);

-- One row per item and fibre after applying the item's Join Life claim, plus its Weft score.
DROP TABLE IF EXISTS item_scores;
CREATE TABLE item_scores (
  item_code          INTEGER PRIMARY KEY REFERENCES raw_items(item_code),
  score_labelled     REAL,   -- Weft fibre score from the care label as recorded
  score_claimed      REAL,   -- ... with the Join Life fibre claim applied
  grade_labelled     TEXT,
  grade_claimed      TEXT,
  claim_share        REAL,   -- % of the garment the eco claim covers (0 if none)
  synthetic_share    REAL,   -- % polyester, nylon, acrylic, elastane...
  is_blend           INTEGER -- synthetic and natural/cellulosic fibres both >= 5%
);
