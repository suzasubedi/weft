import random
import zlib

import pytest

from weft_ml.lexicon import FIBRES
from weft_ml.models.reader import Entity, assemble, parse_pct
from weft_ml.real_labels import parse_composition
from weft_ml.schema import FibreShare, Section, Span, aggregate
from weft_ml.sitedata import fibre_score, grade, materials
from weft_ml.synth.compose import sample_composition
from weft_ml.synth.layout import render_text
from weft_ml.textproc import bio_tags, project_spans, spans_from_tags, tokenize


def test_aggregate_combines_parts_like_the_website():
    sections = [Section("shell", [FibreShare("polyester", 100)]), Section("lining", [FibreShare("viscose", 100)])]
    assert aggregate(sections) == {"polyester": 50.0, "viscose": 50.0}


def test_fibre_score_matches_the_website():
    # Same numbers as the site's own test: cotton 22 * 0.6 + polyester 30 * 0.4 = 25.2, minus the blend penalty 5.
    assert fibre_score({"cotton": 60, "polyester": 40}) == 20
    assert grade({"organic-linen": 100}) == "A"
    assert grade({}) is None


def test_lexicon_only_uses_fibres_the_website_knows():
    assert set(FIBRES) <= set(materials())


@pytest.mark.parametrize("i", range(40))
def test_generated_spans_point_at_the_right_text(i):
    rng = random.Random(zlib.crc32(f"test:{i}".encode()))
    _, sections = sample_composition(rng)
    text, spans, _ = render_text(sections, rng)
    gold_fibres = {f.id for s in sections for f in s.fibres}
    for s in spans:
        assert text[s.start:s.end].strip() == text[s.start:s.end]
        if s.label == "FIBRE":
            assert s.value in gold_fibres
        if s.label == "PCT":
            assert float(s.value) in {f.pct for sec in sections for f in sec.fibres}


def test_tokenize_keeps_percentages_together():
    toks = [t.text for t in tokenize("97,5 % cotton, 2.5% elastane / élasthanne")]
    assert toks == ["97,5 %", "cotton", "2.5%", "elastane", "élasthanne"]


def test_projection_survives_ocr_typos():
    clean = "60% COTTON\n40% POLYESTER"
    ocr = "6O% C0TTON\n40% POLYESTFR"
    spans = [Span(0, 3, "PCT", "60"), Span(4, 10, "FIBRE", "cotton"), Span(11, 14, "PCT", "40"),
             Span(15, 24, "FIBRE", "polyester")]
    projected = project_spans(clean, ocr, spans)
    assert [ocr[s.start:s.end] for s in projected] == ["6O%", "C0TTON", "40%", "POLYESTFR"]


def test_bio_round_trip():
    text = "100% recycled polyester"
    toks = tokenize(text)
    tags = bio_tags(toks, [Span(0, 4, "PCT", "100"), Span(5, 23, "FIBRE", "recycled-polyester")])
    assert tags == ["B-PCT", "B-FIBRE", "I-FIBRE"]
    assert spans_from_tags(toks, tags) == [("PCT", 0, 1), ("FIBRE", 1, 3)]


@pytest.mark.parametrize("text,value", [("60%", 60), ("6O%", 60), ("97,5 %", 97.5), ("659", 65), ("65 95", 65), ("abc", None)])
def test_parse_pct(text, value):
    assert parse_pct(text) == value


def _e(label, value, line, start):
    return Entity(label, value, str(value), line, start, 0.9)


def test_assembler_uses_translations_to_fix_a_misread_percentage():
    ents = [_e("PCT", 99, 0, 0), _e("FIBRE", "cotton", 0, 1), _e("PCT", 99, 1, 2), _e("FIBRE", "cotton", 1, 3),
            _e("PCT", 49, 2, 4), _e("FIBRE", "elastane", 2, 5), _e("PCT", 1, 3, 6), _e("FIBRE", "elastane", 3, 7)]
    sections, notes = assemble(ents)
    assert {f.id: f.pct for f in sections[0].fibres} == {"cotton": 99, "elastane": 1}
    assert notes


def test_assembler_handles_name_first_lines_and_parts():
    ents = [_e("PART", "shell", 0, 0), _e("FIBRE", "wool", 1, 1), _e("PCT", 70, 1, 2), _e("FIBRE", "polyester", 1, 3),
            _e("PCT", 30, 1, 4), _e("PART", "lining", 2, 5), _e("PCT", 100, 3, 6), _e("FIBRE", "viscose", 3, 7)]
    sections, _ = assemble(ents)
    assert [(s.part, {f.id: f.pct for f in s.fibres}) for s in sections] == [
        ("shell", {"wool": 70, "polyester": 30}), ("lining", {"viscose": 100})]


def test_real_label_annotations():
    s = parse_composition("shell: 100 polyester; lining: 60 viscose, 40 cupro")
    assert [(x.part, [(f.id, f.pct) for f in x.fibres]) for x in s] == [
        ("shell", [("polyester", 100)]), ("lining", [("viscose", 60), ("cupro", 40)])]
    assert parse_composition("98 organic cotton, 2 spandex")[0].fibres[1].id == "elastane"
    with pytest.raises(ValueError):
        parse_composition("50 unobtainium")


def test_fibre_with_unreadable_percentage_takes_the_remainder():
    # "WOOL %": the percentage was lost, but 99% is already accounted for.
    ents = [_e("FIBRE", "ecovero", 0, 0), _e("PCT", 99, 0, 1), _e("FIBRE", "wool", 0, 2)]
    sections, notes = assemble(ents)
    assert {f.id: f.pct for f in sections[0].fibres} == {"ecovero": 99, "wool": 1}
    assert any("inferred" in n for n in notes)


def test_inconsistent_fibre_is_inferred_from_the_total():
    # 73% lyocell read the same twice; ECOVERO read as 71, 21 and 71 (truth: 27).
    ents = [_e("PCT", 73, 0, 0), _e("FIBRE", "lyocell", 0, 1), _e("PCT", 73, 1, 2), _e("FIBRE", "lyocell", 1, 3),
            _e("PCT", 71, 2, 4), _e("FIBRE", "ecovero", 2, 5), _e("PCT", 21, 3, 6), _e("FIBRE", "ecovero", 3, 7),
            _e("PCT", 71, 4, 8), _e("FIBRE", "ecovero", 4, 9)]
    sections, _ = assemble(ents)
    assert {f.id: f.pct for f in sections[0].fibres} == {"lyocell": 73, "ecovero": 27}


def test_ocr_letters_in_percentages():
    assert parse_pct("TI%") == 71
    assert parse_pct("T3%") == 73


def test_part_is_listed_once_when_its_first_fibre_has_no_percentage():
    # Found while porting the reader to the website: a fibre without a percentage, then one with,
    # used to list the part twice and double-count it.
    ents = [_e("FIBRE", "wool", 0, 0), _e("PCT", 30, 1, 1), _e("FIBRE", "polyester", 1, 2)]
    sections, _ = assemble(ents)
    assert [(s.part, {f.id: f.pct for f in s.fibres}) for s in sections] == [("main", {"wool": 70, "polyester": 30})]


def test_web_export_reads_like_the_trained_model():
    from pathlib import Path

    from weft_ml.export_web import WebReader, export
    from weft_ml.models.reader import LabelReader

    model = Path(__file__).resolve().parent.parent / "artifacts" / "label_reader.joblib"
    full = LabelReader.load(model)
    web = WebReader(export(full))
    for text in ["60% COTTON / COTON\n40% POLYESTER", "SHELL\n100% POLYESTER\nLINING\n100% VISCOSE",
                 "Baumwolle 95% Elasthan 5%", "C0TTON 6O%  POLYESTFR 4O%"]:
        assert web.read(text).composition == full.read(text).composition


# ---------------------------------------------------------------- image clean-up and the OCR cascade

def test_median_removes_specks_and_blur_keeps_flat_images_flat():
    import numpy as np

    from weft_ml.enhance import box_blur, median3

    g = np.full((9, 9), 200.0)
    g[4, 4] = 0.0
    assert median3(g)[4, 4] == 200.0
    assert np.allclose(box_blur(np.full((7, 11), 123.0), 3), 123.0)


def test_flatten_evens_out_shading():
    import numpy as np

    from weft_ml.enhance import flatten

    shade = np.tile(np.linspace(80, 240, 120), (80, 1))  # dark on the left, light on the right
    flat = flatten(shade, 15)
    assert flat.std() < shade.std() / 5            # edges keep a little shading
    assert flat[:, 30:90].std() < 1                # away from the edges it's gone


def test_cascade_stops_early_and_prefers_unflagged_confident_readings():
    from types import SimpleNamespace as R

    from weft_ml.enhance import cascade

    fine = {"base": R(needs_review=False, confidence=0.6), "flat": R(needs_review=False, confidence=0.99)}
    assert cascade(fine, ("base", "flat")) == (fine["base"], 1)
    hard = {"base": R(needs_review=True, confidence=0.9), "flat": R(needs_review=False, confidence=0.7)}
    assert cascade(hard, ("base", "flat")) == (hard["flat"], 2)
    both = {"base": R(needs_review=True, confidence=0.4), "flat": R(needs_review=True, confidence=0.3)}
    assert cascade(both, ("base", "flat")) == (both["base"], 2)


@pytest.mark.parametrize("angle", [-30, -12, 0, 18, 35])
def test_tilted_label_is_measured_and_straightened(angle):
    from pathlib import Path

    from PIL import Image

    from weft_ml.enhance import downscale, estimate_skew, grey, rotate

    path = Path(__file__).resolve().parent.parent / "data" / "samples" / "test-000000.jpg"
    with Image.open(path) as img:
        tilted = img.convert("RGB").rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=(235, 235, 230))
    g = downscale(grey(tilted))
    skew = estimate_skew(g)
    assert abs(skew - angle) <= 2


@pytest.mark.parametrize("angle", [-30, 20])
def test_rotate_levels_a_tilted_line(angle):
    import numpy as np
    from PIL import Image, ImageDraw

    from weft_ml.enhance import rotate

    img = Image.new("L", (200, 200), 230)
    ImageDraw.Draw(img).line([(20, 100), (180, 100)], fill=20, width=3)
    tilted = np.asarray(img.rotate(angle, resample=Image.BICUBIC, fillcolor=230)).astype(float)
    level = rotate(tilted, float(angle))
    ys, _ = np.nonzero(level < 100)
    assert ys.std() < 2  # the line is horizontal again
