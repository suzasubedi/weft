"""Hand-built token features for the classical tagger.

The features describe a token's spelling (shape, prefixes, character n-grams), whether it
looks like a percentage, and its neighbours. Character n-grams let the model recognise
fibre names it has only seen with OCR damage ("POLYESTFR") or in other languages.
"""

from __future__ import annotations

import re

from ..textproc import Token

_DIGITISH = re.compile(r"[0-9OoIlS]")


def shape(text: str) -> str:
    out = []
    for ch in text:
        c = "X" if ch.isupper() else "x" if ch.islower() else "d" if ch.isdigit() else ch
        if not out or out[-1] != c:
            out.append(c)
    return "".join(out)[:8]


def looks_like_pct(text: str) -> bool:
    t = text.replace(" ", "")
    return bool(re.fullmatch(r"[0-9OoIlSTZ]{1,3}([.,][0-9Oo])?%?", t)) and any(c.isdigit() for c in t) or t.endswith("%")


def token_features(tokens: list[Token], i: int) -> dict[str, float]:
    tok = tokens[i]
    t = tok.text
    low = t.lower()
    f: dict[str, float] = {
        "bias": 1.0,
        f"w={low}": 1.0,
        f"shape={shape(t)}": 1.0,
        f"p3={low[:3]}": 1.0,
        f"s3={low[-3:]}": 1.0,
        f"s2={low[-2:]}": 1.0,
        f"len={min(len(t), 12)}": 1.0,
        "has_digit": float(any(c.isdigit() for c in t)),
        "has_pct": float("%" in t),
        "pct_like": float(looks_like_pct(t)),
        "is_upper": float(t.isupper()),
        "is_title": float(t[:1].isupper() and t[1:].islower()),
        "has_tm": float("™" in t or "®" in t),
        "digit_ratio": sum(c.isdigit() for c in t) / len(t),
    }
    padded = f"<{low}>"
    for n in (3, 4):
        for k in range(len(padded) - n + 1):
            f[f"c{n}={padded[k:k + n]}"] = 1.0

    line = [x for x in tokens if x.line == tok.line]
    pos = line.index(tok)
    f["line_first"] = float(pos == 0)
    f["line_last"] = float(pos == len(line) - 1)
    f["line_has_pct"] = float(any(looks_like_pct(x.text) for x in line))
    f[f"line_len={min(len(line), 8)}"] = 1.0

    for off in (-2, -1, 1, 2):
        j = i + off
        if 0 <= j < len(tokens) and tokens[j].line == tok.line:
            nt = tokens[j].text
            f[f"{off}:w={nt.lower()}"] = 1.0
            f[f"{off}:shape={shape(nt)}"] = 1.0
            f[f"{off}:pct_like"] = float(looks_like_pct(nt))
            f[f"{off}:s3={nt.lower()[-3:]}"] = 1.0
        else:
            f[f"{off}:none"] = 1.0
    return f


def sentence_features(tokens: list[Token]) -> list[dict[str, float]]:
    return [token_features(tokens, i) for i in range(len(tokens))]
