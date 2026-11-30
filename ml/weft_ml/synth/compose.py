"""Sample realistic garment compositions.

Most labels come from garment templates that mirror what's actually on shop rails
(cotton tees, stretch denim, acrylic-blend knits, padded jackets). A share of labels are
random mixes so every fibre in the vocabulary appears often enough to learn.
"""

from __future__ import annotations

import random

from ..lexicon import FIBRES
from ..schema import FibreShare, Section

# Each template: (weight, [(part, [(fibre_id, pct), ...]), ...]); pct None = filled randomly.
Template = tuple[float, list[tuple[str, list[tuple[str, float | None]]]]]

TEMPLATES: dict[str, list[Template]] = {
    "tee": [
        (3, [("main", [("cotton", 100)])]),
        (2, [("main", [("organic-cotton", 100)])]),
        (2, [("main", [("cotton", 95), ("elastane", 5)])]),
        (2, [("main", [("cotton", 60), ("polyester", 40)])]),
        (1, [("main", [("cotton", 50), ("polyester", 50)])]),
        (1, [("main", [("recycled-cotton", 60), ("recycled-polyester", 40)])]),
        (1, [("main", [("cotton", 50), ("modal", 50)])]),
        (1, [("main", [("viscose", 95), ("elastane", 5)])]),
    ],
    "jeans": [
        (3, [("main", [("cotton", 98), ("elastane", 2)])]),
        (2, [("main", [("cotton", 99), ("elastane", 1)])]),
        (2, [("main", [("cotton", 100)])]),
        (1, [("main", [("organic-cotton", 60), ("recycled-cotton", 40)])]),
        (1, [("main", [("cotton", 79), ("polyester", 20), ("elastane", 1)])]),
        (1, [("main", [("cotton", 92), ("polyester", 6), ("elastane", 2)])]),
        (1, [("main", [("cotton", 70), ("lyocell", 28), ("elastane", 2)])]),
    ],
    "sweater": [
        (2, [("main", [("acrylic", 50), ("nylon", 30), ("wool", 20)])]),
        (2, [("main", [("wool", 100)])]),
        (1, [("main", [("cashmere", 100)])]),
        (1, [("main", [("organic-cotton", 65), ("recycled-wool", 35)])]),
        (1, [("main", [("viscose", 50), ("polyester", 28), ("nylon", 22)])]),
        (1, [("main", [("acrylic", 100)])]),
        (1, [("main", [("wool", 70), ("polyester", 30)])]),
    ],
    "hoodie": [
        (2, [("main", [("cotton", 80), ("polyester", 20)])]),
        (1, [("main", [("recycled-polyester", 100)])]),
        (1, [("main", [("polyester", 100)])]),
        (1, [("main", [("cotton", 80), ("polyester", 20)]), ("trim", [("cotton", 95), ("elastane", 5)])]),
    ],
    "shirt": [
        (2, [("main", [("cotton", 100)])]),
        (2, [("main", [("linen", 100)])]),
        (1, [("main", [("linen", 55), ("cotton", 45)])]),
        (1, [("main", [("ecovero", 65), ("linen", 35)])]),
        (1, [("main", [("lyocell", 100)])]),
        (1, [("main", [("silk", 100)])]),
    ],
    "dress": [
        (2, [("main", [("viscose", 100)])]),
        (2, [("main", [("polyester", 100)])]),
        (1, [("main", [("lyocell", 73), ("ecovero", 27)])]),
        (1, [("main", [("linen", 55), ("viscose", 45)])]),
        (1, [("shell", [("polyester", 100)]), ("lining", [("polyester", 100)])]),
        (1, [("main", [("bamboo-viscose", 95), ("elastane", 5)])]),
    ],
    "jacket": [
        (2, [("shell", [("polyester", 100)]), ("lining", [("polyester", 100)]), ("filling", [("polyester", 100)])]),
        (2, [("shell", [("wool", 70), ("polyester", 30)]), ("lining", [("viscose", 100)])]),
        (1, [("shell", [("nylon", 100)]), ("lining", [("polyester", 100)])]),
        (1, [("shell", [("recycled-nylon", 100)]), ("lining", [("recycled-polyester", 100)])]),
        (1, [("shell", [("polyurethane", 60), ("viscose", 40)]), ("lining", [("polyester", 100)])]),
        (1, [("shell", [("cotton", 100)]), ("lining", [("cupro", 100)])]),
    ],
    "activewear": [
        (2, [("main", [("nylon", 80), ("elastane", 20)])]),
        (2, [("main", [("recycled-polyester", 78), ("elastane", 22)])]),
        (1, [("main", [("polyester", 88), ("elastane", 12)])]),
        (1, [("main", [("recycled-nylon", 81), ("elastane", 19)])]),
    ],
}

# Fibres that rarely appear in templates, boosted in random mixes.
RARE = ["hemp", "organic-hemp", "organic-linen", "ramie", "cupro", "modal", "silk", "cashmere",
        "polyurethane", "bamboo-viscose", "recycled-wool", "recycled-nylon", "ecovero", "lyocell"]


def _split_100(rng: random.Random, n: int, decimals: bool) -> list[float]:
    """n percentages summing to 100, biased towards a dominant first fibre like real labels."""
    if n == 1:
        return [100.0]
    weights = sorted((rng.gammavariate(0.9, 1.0) for _ in range(n)), reverse=True)
    raw = [w / sum(weights) * 100 for w in weights]
    step = 0.5 if decimals else 1
    vals = [max(step, round(r / step) * step) for r in raw]
    vals[0] += 100 - sum(vals)  # fix rounding on the largest share
    if vals[0] <= 0:
        return _split_100(rng, n, decimals)
    return sorted(vals, reverse=True)


def random_mix(rng: random.Random) -> list[Section]:
    n = rng.choices([1, 2, 3, 4], weights=[3, 5, 3, 1])[0]
    pool = list(FIBRES)
    ids: list[str] = []
    while len(ids) < n:
        pick = rng.choice(RARE) if rng.random() < 0.4 else rng.choice(pool)
        if pick not in ids:
            ids.append(pick)
    pcts = _split_100(rng, n, decimals=rng.random() < 0.15)
    sections = [Section("main", [FibreShare(f, p) for f, p in zip(ids, pcts)])]
    if rng.random() < 0.15:
        lining = rng.choice(["polyester", "viscose", "cupro", "recycled-polyester", "cotton"])
        sections = [Section("shell", sections[0].fibres), Section("lining", [FibreShare(lining, 100.0)])]
    return sections


def sample_composition(rng: random.Random) -> tuple[str, list[Section]]:
    """Return (garment category, sections)."""
    if rng.random() < 0.35:
        return "mixed", random_mix(rng)
    category = rng.choice(list(TEMPLATES))
    weights = [w for w, _ in TEMPLATES[category]]
    _, parts = rng.choices(TEMPLATES[category], weights=weights)[0]
    sections: list[Section] = []
    for part, fibres in parts:
        sections.append(Section(part, [FibreShare(fid, float(pct)) for fid, pct in fibres]))
    return category, sections
