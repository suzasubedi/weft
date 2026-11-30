"""The website's fibre list and fibre-only grading, loaded from the exported JSON.

Regenerate the JSON after changing the site's fibres:  npx tsx ml/scripts/export_site_data.ts
"""

from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path

RESOURCES = Path(__file__).parent / "resources"


@lru_cache(maxsize=1)
def site_data() -> dict:
    return json.loads((RESOURCES / "site_data.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def materials() -> dict[str, dict]:
    return {m["id"]: m for m in site_data()["materials"]}


def fibre_ids() -> list[str]:
    return list(materials())


def fibre_score(composition: dict[str, float]) -> float | None:
    """Fibre score exactly as the website computes it (before brand transparency)."""
    total = sum(composition.values()) if composition else 0
    if total <= 0:
        return None
    mats = materials()
    scoring = site_data()["scoring"]
    weighted = sum(mats[f]["score"] * pct for f, pct in composition.items()) / total
    synthetic = sum(pct for f, pct in composition.items() if mats[f]["kind"] == "synthetic") / total * 100
    threshold = scoring["blendThreshold"]
    is_blend = synthetic >= threshold and (100 - synthetic) >= threshold
    score = weighted - (scoring["blendPenalty"] if is_blend else 0)
    # JavaScript's Math.round rounds .5 up; Python's round() rounds to even.
    return max(0.0, min(100.0, float(math.floor(score + 0.5))))


def grade(composition: dict[str, float]) -> str | None:
    score = fibre_score(composition)
    if score is None:
        return None
    for band in site_data()["scoring"]["gradeBands"]:
        if score >= band["min"]:
            return band["grade"]
    return "E"
