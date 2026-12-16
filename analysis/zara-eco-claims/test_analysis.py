"""Checks for the claim parsing and the headline results.  Run: python -m pytest analysis/zara-eco-claims"""

import json
import sqlite3
from pathlib import Path

import pytest

pytest.importorskip("scipy")
import analysis  # noqa: E402


def test_parses_every_claim_shape():
    assert analysis.parse_claim("JOIN LIFE Care for fiber: al menos 75% algodon organico & 15% algodon reciclado.") == [
        (75.0, "cotton", "organic-cotton"), (15.0, "cotton", "recycled-cotton")]
    assert analysis.parse_claim("JOIN LIFE Care for fiber: 100% ECOVERO™ Viscose.") == [(100.0, "viscose", "ecovero")]
    assert analysis.parse_claim("JOIN LIFE Care for water: producido utilizando menos agua.") == []
    assert analysis.parse_claim(None) == []
    with pytest.raises(ValueError):
        analysis.parse_claim("JOIN LIFE Care for fiber: al menos 50% unobtainium.")


def test_claim_is_capped_by_how_much_of_that_fibre_there_is():
    comp, covered = analysis.apply_claim({"polyester": 40, "cotton": 60}, [(50, "polyester", "recycled-polyester")])
    assert comp == {"recycled-polyester": 40, "cotton": 60} and covered == 40


def test_results_reproduce(tmp_path, monkeypatch):
    monkeypatch.setattr(analysis, "OUT", tmp_path)
    monkeypatch.setattr(analysis, "REPO", tmp_path)
    (tmp_path / "src" / "data").mkdir(parents=True)
    db = sqlite3.connect(":memory:")
    analysis.load(db)
    analysis.score(db)
    res = analysis.analyse(db)
    assert (res["n_eco"], res["n_regular"]) == (86, 153)
    assert round(res["tests"]["score_labelled"]["diff"], 1) == 0.5
    assert round(res["tests"]["score_claimed"]["diff"], 1) == 26.5
