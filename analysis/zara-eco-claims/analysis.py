"""Does Zara's eco label mean better materials, and does it cost more?

Loads the Fast Fashion Eco Commitment Dataset (276 Zara items, November 2020) into SQLite,
grades every item with Weft's own fibre scoring (ml/weft_ml/sitedata.py, identical to the
website), and compares items with Zara's "Join Life" eco label against the rest.

    python analysis.py            # writes output/: results.json, charts/*.png, zara.db
                                  # and ../../src/data/zaraStudy.json for the website

Analysis decisions (each is reported in REPORT.md):
- The care-label table never says "organic" or "recycled": an item sold as organic cotton is
  recorded as plain cotton. Each item is therefore scored twice: as labelled, and with its
  Join Life fibre claim applied (the claimed share of cotton becomes organic cotton, and so on).
  Claims say "at least X%", so X% is used: the claim is taken at its word, no more.
- "Join Life viscose" and "linen grown in Europe" have no better class in the fibre benchmark,
  so they stay viscose and linen. A sensitivity check scores Join Life viscose as ECOVERO.
- Items without a composition (37 of 276) are excluded; how they split is reported.
- Prices are compared on a log scale within product categories, since dresses cost more than tops.
"""

from __future__ import annotations

import csv
import json
import math
import re
import sqlite3
import sys
from pathlib import Path

import numpy as np
from scipy import stats

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
sys.path.insert(0, str(REPO / "ml"))
from weft_ml.sitedata import fibre_score, grade, materials  # noqa: E402

DATA = HERE / "data"
OUT = HERE / "output"
SEED = 20201107  # the day the data was collected
N_BOOT = 10_000

FIBRE_MAP = {
    "algodon": ("cotton", ""),
    "poliester": ("polyester", ""),
    "elastano": ("elastane", ""),
    "viscosa": ("viscose", ""),
    "poliamida": ("nylon", "polyamide"),
    "nailon": ("nylon", ""),
    "liocel": ("lyocell", ""),
    "lino": ("linen", ""),
    "acrilico": ("acrylic", ""),
    "lana": ("wool", ""),
    "modal": ("modal", ""),
    "cupro": ("cupro", ""),
    "fibra metalizada": ("polyester", "metallised yarn, usually coated polyester film; scored as polyester"),
    "camello": ("wool", "camel hair; no benchmark class, scored as wool (closest animal fibre)"),
}

CATEGORIES = {
    "VESTIDO": "Dresses",
    "BLUSA": "Tops", "CAMISA": "Tops", "CAMISETA": "Tops", "BODY": "Tops", "CUERPO": "Tops",
    "TOP": "Tops", "SUDADERA": "Tops",
    "FALDA": "Skirts",
    "PANTALÓN": "Trousers & shorts", "BERMUDA": "Trousers & shorts", "SHORTS": "Trousers & shorts",
    "JOGGING": "Trousers & shorts", "LEGGING": "Trousers & shorts",
}

# Join Life claim phrases -> (fibre on the label, what the claim makes it). Unknown phrases fail loudly.
CLAIM_FIBRES = [
    ("algodon organico", "cotton", "organic-cotton"),
    ("algodon reciclado", "cotton", "recycled-cotton"),
    ("poliester reciclado", "polyester", "recycled-polyester"),
    ("poliamida reciclada", "nylon", "recycled-nylon"),
    ("ecovero", "viscose", "ecovero"),
    ("viscosa join life", "viscose", "viscose"),
    ("tencel", "lyocell", "lyocell"),
    ("lino de cultivo europeo", "linen", "linen"),
]
CLAIM_RE = re.compile(r"(\d+(?:[.,]\d+)?)%\s+([^&.]+)")


def parse_claim(title: str | None) -> list[tuple[float, str, str]]:
    """'JOIN LIFE Care for fiber: al menos 75% algodon organico & 15% algodon reciclado.'
    -> [(75, 'cotton', 'organic-cotton'), (15, 'cotton', 'recycled-cotton')]"""
    if not title or "care for fiber" not in title.lower():
        return []
    out = []
    for pct, phrase in CLAIM_RE.findall(title.lower()):
        phrase = phrase.strip()
        match = next(((b, t) for key, b, t in CLAIM_FIBRES if key in phrase), None)
        if match is None:
            raise ValueError(f"unknown claim phrase: {phrase!r} in {title!r}")
        out.append((float(pct.replace(",", ".")), *match))
    return out


def apply_claim(comp: dict[str, float], claim: list[tuple[float, str, str]], viscose_as: str = "viscose"
                ) -> tuple[dict[str, float], float]:
    """Move the claimed share of each fibre to its better version. Returns the new composition
    and the share of the garment the claim covers (capped by how much of that fibre there is)."""
    comp = dict(comp)
    covered = 0.0
    for pct, base, target in claim:
        if target == "viscose":
            target = viscose_as
        moved = min(pct, comp.get(base, 0.0))
        covered += moved
        if moved and target != base:
            comp[base] -= moved
            comp[target] = comp.get(target, 0.0) + moved
            if comp[base] <= 1e-9:
                del comp[base]
    return comp, covered


def synthetic_share(comp: dict[str, float]) -> float:
    mats = materials()
    return sum(p for f, p in comp.items() if mats[f]["kind"] == "synthetic")


def is_blend(comp: dict[str, float]) -> bool:
    s = synthetic_share(comp)
    return s >= 5 and 100 - s >= 5


# ---------------------------------------------------------------- statistics

def bootstrap_diff(a: np.ndarray, b: np.ndarray, rng: np.random.Generator) -> tuple[float, float, float]:
    """Difference in means (a - b) with a 95% percentile bootstrap interval."""
    diffs = np.array([rng.choice(a, a.size).mean() - rng.choice(b, b.size).mean() for _ in range(N_BOOT)])
    return float(a.mean() - b.mean()), float(np.percentile(diffs, 2.5)), float(np.percentile(diffs, 97.5))


def permutation_p(a: np.ndarray, b: np.ndarray, rng: np.random.Generator) -> float:
    """Two-sided permutation test for a difference in means."""
    observed = abs(a.mean() - b.mean())
    pooled = np.concatenate([a, b])
    hits = 0
    for _ in range(N_BOOT):
        rng.shuffle(pooled)
        hits += abs(pooled[:a.size].mean() - pooled[a.size:].mean()) >= observed
    return (hits + 1) / (N_BOOT + 1)


def ols_hc1(y: np.ndarray, X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """OLS coefficients and heteroskedasticity-robust (HC1) standard errors."""
    n, k = X.shape
    XtX_inv = np.linalg.inv(X.T @ X)
    beta = XtX_inv @ X.T @ y
    resid = y - X @ beta
    meat = X.T @ (X * (resid ** 2)[:, None])
    cov = XtX_inv @ meat @ XtX_inv * n / (n - k)
    return beta, np.sqrt(np.diag(cov))


def price_model(rows: list[dict], extra: str | None = None) -> dict:
    """log(price) ~ eco + category (+ extra). The eco coefficient, as a % premium with a 95% CI."""
    cats = sorted({r["category"] for r in rows})
    base = cats[0]
    cols = ["const", "eco"] + [f"cat:{c}" for c in cats if c != base] + ([extra] if extra else [])
    X = np.array([[1.0, float(r["eco"])] + [float(r["category"] == c) for c in cats if c != base]
                  + ([float(r[extra])] if extra else []) for r in rows])
    y = np.log(np.array([r["price_eur"] for r in rows]))
    beta, se = ols_hc1(y, X)
    b, s = beta[1], se[1]
    pct = lambda v: (math.exp(v) - 1) * 100  # noqa: E731
    return {"premium_pct": pct(b), "ci_low": pct(b - 1.96 * s), "ci_high": pct(b + 1.96 * s),
            "p": float(2 * stats.norm.sf(abs(b / s))), "n": len(rows), "baseline_category": base,
            "columns": cols, "coef": dict(zip(cols, map(float, beta)))}


# ---------------------------------------------------------------- pipeline

def load(db: sqlite3.Connection) -> None:
    db.executescript((HERE / "sql" / "01_schema.sql").read_text())
    with open(DATA / "fastFasionItemsDim.csv", newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh, delimiter="|"))
    db.executemany("INSERT INTO raw_items VALUES (?,?,?,?,?,?,?)",
                   [(int(r["item_code"]), r["item_name"], r["item_desc"], r["join_life"],
                     r["joinlife_title"] or None, r["joinlife_desc"] or None, int(r["item_price"])) for r in rows])
    with open(DATA / "fastFashionCompDim.csv", newline="", encoding="utf-8") as fh:
        comp = list(csv.DictReader(fh, delimiter="|"))
    db.executemany("INSERT INTO raw_composition VALUES (?,?,?,?)",
                   [(int(r["item_code"]), r["part_name"], r["material"], r["percent"]) for r in comp])
    db.executemany("INSERT INTO fibre_map VALUES (?,?,?)", [(k, v, n) for k, (v, n) in FIBRE_MAP.items()])
    db.executemany("INSERT INTO category_map VALUES (?,?)", list(CATEGORIES.items()))
    db.executescript((HERE / "sql" / "02_clean.sql").read_text())
    bad_totals = db.execute("SELECT COUNT(*) FROM check_part_totals").fetchone()[0]
    unmapped = [r[0] for r in db.execute("SELECT material FROM check_unmapped")]
    assert bad_totals == 0, f"{bad_totals} garment parts don't add up to 100%"
    assert not unmapped, f"unmapped fibres: {unmapped}"


def item_compositions(db: sqlite3.Connection) -> dict[int, dict[str, float]]:
    """Each item's composition with garment parts counted equally (the website's aggregate)."""
    parts: dict[int, dict[str, dict[str, float]]] = {}
    for code, part, fid, pct in db.execute("SELECT item_code, part, fibre_id, pct FROM composition"):
        p = parts.setdefault(code, {}).setdefault(part, {})
        p[fid] = p.get(fid, 0.0) + pct
    out = {}
    for code, ps in parts.items():
        comp: dict[str, float] = {}
        for p in ps.values():
            for fid, pct in p.items():
                comp[fid] = comp.get(fid, 0.0) + pct / len(ps)
        out[code] = comp
    return out


def score(db: sqlite3.Connection, viscose_as: str = "viscose") -> None:
    claims = {code: parse_claim(t) for code, t in db.execute("SELECT item_code, claim FROM items")}
    rows = []
    for code, comp in item_compositions(db).items():
        claimed, covered = apply_claim(comp, claims.get(code, []), viscose_as)
        rows.append((code, fibre_score(comp), fibre_score(claimed), grade(comp), grade(claimed), covered,
                     synthetic_share(comp), int(is_blend(comp))))
    db.execute("DELETE FROM item_scores")
    db.executemany("INSERT INTO item_scores VALUES (?,?,?,?,?,?,?,?)", rows)


def run_queries(db: sqlite3.Connection) -> dict[str, list[dict]]:
    text = (HERE / "sql" / "03_questions.sql").read_text()
    out = {}
    for block in text.split("-- name: ")[1:]:
        name, sql = block.split("\n", 1)
        cur = db.execute(sql)
        cols = [c[0] for c in cur.description]
        out[name.strip()] = [dict(zip(cols, r)) for r in cur.fetchall()]
    return out


def analyse(db: sqlite3.Connection) -> dict:
    rng = np.random.default_rng(SEED)
    cur = db.execute("SELECT * FROM scored")
    cols = [c[0] for c in cur.description]
    rows = [dict(zip(cols, r)) for r in cur.fetchall()]
    eco = [r for r in rows if r["eco"]]
    reg = [r for r in rows if not r["eco"]]
    arr = lambda rs, k: np.array([r[k] for r in rs], dtype=float)  # noqa: E731

    tests = {}
    for key in ("score_labelled", "score_claimed", "synthetic_share", "price_eur"):
        a, b = arr(eco, key), arr(reg, key)
        d, lo, hi = bootstrap_diff(a, b, rng)
        tests[key] = {"eco_mean": float(a.mean()), "regular_mean": float(b.mean()), "diff": d,
                      "ci_low": lo, "ci_high": hi, "p_permutation": permutation_p(a, b, rng),
                      "p_mann_whitney": float(stats.mannwhitneyu(a, b).pvalue),
                      "eco_median": float(np.median(a)), "regular_median": float(np.median(b))}
    blend = {"eco_pct": 100 * arr(eco, "is_blend").mean(), "regular_pct": 100 * arr(reg, "is_blend").mean(),
             "p_fisher": float(stats.fisher_exact([[sum(r["is_blend"] for r in eco), sum(not r["is_blend"] for r in eco)],
                                                   [sum(r["is_blend"] for r in reg), sum(not r["is_blend"] for r in reg)]]).pvalue)}
    good = lambda rs: 100 * np.mean([r["grade_claimed"] in ("A", "B") for r in rs])  # noqa: E731
    price = {"by_eco_and_category": price_model(rows),
             "controlling_for_fibre_score": price_model(rows, "score_claimed")}
    rho, p_rho = stats.spearmanr(arr(rows, "price_eur"), arr(rows, "score_claimed"))
    return {"n_eco": len(eco), "n_regular": len(reg), "tests": tests, "blends": blend,
            "pct_grade_a_or_b": {"eco": good(eco), "regular": good(reg)},
            "price": price, "price_vs_score_spearman": {"rho": float(rho), "p": float(p_rho)},
            "items": rows}


# ---------------------------------------------------------------- charts

BLUE, ORANGE = "#257de0", "#f47230"  # categorical slots 1 and 2 (validated default palette)
INK, MUTED, GRID = "#191919", "#666666", "#e6e6e6"


def charts(res: dict, q: dict) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    plt.rcParams.update({"font.size": 10, "axes.edgecolor": MUTED, "axes.labelcolor": INK, "xtick.color": MUTED,
                         "ytick.color": MUTED, "axes.spines.top": False, "axes.spines.right": False})
    (OUT / "charts").mkdir(parents=True, exist_ok=True)
    items = res["items"]

    # 1. Fibre score: every item as a dot, means with 95% CIs, as labelled and with the claim.
    fig, axes = plt.subplots(1, 2, figsize=(9, 4.2), sharey=True)
    rng = np.random.default_rng(1)
    for ax, key, title in zip(axes, ("score_labelled", "score_claimed"), ("As the care label says", "With the eco claim applied")):
        t = res["tests"][key]
        for x, (is_eco, colour, label) in enumerate(((True, BLUE, "Join Life"), (False, ORANGE, "Regular"))):
            ys = np.array([r[key] for r in items if bool(r["eco"]) == is_eco])
            ax.scatter(x + rng.uniform(-0.18, 0.18, ys.size), ys, s=14, color=colour, alpha=0.45, linewidths=0)
            m = t["eco_mean"] if is_eco else t["regular_mean"]
            ax.plot([x - 0.3, x + 0.3], [m, m], color=INK, lw=2)
            ax.annotate(f"mean {m:.0f}", (x + 0.32, m), va="center", fontsize=9, color=INK)
        ax.set_xticks([0, 1], ["Join Life", "Regular"])
        ax.set_xlim(-0.6, 1.9)
        ax.set_title(title, loc="left", fontsize=10, color=INK)
        ax.yaxis.grid(True, color=GRID); ax.set_axisbelow(True)
        ax.text(0, -0.17, f"Difference {t['diff']:+.1f} points (95% CI {t['ci_low']:+.1f} to {t['ci_high']:+.1f})",
                transform=ax.transAxes, fontsize=8.5, color=MUTED)
    axes[0].set_ylabel("Weft fibre score (0-100)")
    fig.suptitle("Join Life items score higher on fibres, but only once the claim is counted", x=0.01, ha="left",
                 fontsize=11.5, color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "charts" / "fibre-score.png", dpi=200)
    plt.close(fig)

    # 2. Grade distribution (with claim), share of each group.
    grades = "ABCDE"
    fig, ax = plt.subplots(figsize=(7, 3.6))
    w = 0.38
    for k, (is_eco, colour, label) in enumerate(((1, BLUE, "Join Life"), (0, ORANGE, "Regular"))):
        pcts = [next((g["pct"] for g in q["grades"] if g["eco"] == is_eco and g["grade"] == gr), 0) for gr in grades]
        xs = np.arange(5) + (k - 0.5) * w
        ax.bar(xs, pcts, w - 0.04, color=colour, label=label)
        for x, p in zip(xs, pcts):
            if p >= 3:
                ax.text(x, p + 1, f"{p:.0f}%", ha="center", fontsize=8, color=INK)
    ax.set_xticks(range(5), grades)
    ax.set_ylabel("% of items")
    ax.legend(frameon=False)
    ax.yaxis.grid(True, color=GRID); ax.set_axisbelow(True)
    ax.set_title("Weft grades, eco claim applied: 97% of regular items get an E", loc="left", fontsize=11, color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "charts" / "grades.png", dpi=200)
    plt.close(fig)

    # 3. How much of the garment the claim covers.
    cov = q["claim_coverage"]
    fig, ax = plt.subplots(figsize=(7, 2.8))
    labels = [c["covered"] for c in cov][::-1]
    ns = [c["n"] for c in cov][::-1]
    ax.barh(labels, ns, color=BLUE, height=0.6)
    for y, n in enumerate(ns):
        ax.text(n + 0.5, y, str(n), va="center", fontsize=9, color=INK)
    ax.set_xlabel("Join Life items")
    ax.set_title("Share of the garment its Join Life claim covers", loc="left", fontsize=11, color=INK)
    ax.xaxis.grid(True, color=GRID); ax.set_axisbelow(True)
    fig.tight_layout()
    fig.savefig(OUT / "charts" / "claim-coverage.png", dpi=200)
    plt.close(fig)

    # 4. Price by category: eco items are cheaper, not dearer.
    cats = q["by_category"]
    fig, ax = plt.subplots(figsize=(7.4, 3.4))
    for y, c in enumerate(cats[::-1]):
        ax.plot([c["price_eco"], c["price_regular"]], [y, y], color=GRID, lw=3, zorder=1)
        ax.scatter([c["price_eco"]], [y], s=60, color=BLUE, zorder=2, label="Join Life" if y == 0 else None)
        ax.scatter([c["price_regular"]], [y], s=60, color=ORANGE, zorder=2, label="Regular" if y == 0 else None)
        ax.text(max(c["price_eco"], c["price_regular"]) + 0.6, y, f"n = {c['n_eco']} / {c['n_regular']}",
                va="center", fontsize=8, color=MUTED)
    ax.set_yticks(range(len(cats)), [c["category"] for c in cats[::-1]])
    ax.set_xlabel("Average price (€)")
    ax.set_xlim(10, 32)
    ax.set_ylim(-0.6, len(cats) - 0.2)
    ax.xaxis.grid(True, color=GRID); ax.set_axisbelow(True)
    ax.legend(frameon=False, loc="upper right", ncol=2, bbox_to_anchor=(1.0, 1.02))
    pm = res["price"]["by_eco_and_category"]
    ax.set_title(f"No green premium: Join Life items cost {abs(pm['premium_pct']):.0f}% less in the same category",
                 loc="left", fontsize=11, color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "charts" / "price.png", dpi=200)
    plt.close(fig)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    db_path = OUT / "zara.db"
    db_path.unlink(missing_ok=True)
    db = sqlite3.connect(db_path)
    load(db)
    score(db)
    queries = run_queries(db)
    res = analyse(db)

    # Sensitivity: count Join Life viscose as ECOVERO (the most generous reading).
    score(db, viscose_as="ecovero")
    generous = analyse(db)["tests"]["score_claimed"]
    score(db)  # back to the main reading
    db.commit()

    charts(res, queries)
    items = res.pop("items")
    results = {"source": "Fast Fashion Eco Commitment Dataset, Zenodo 4261101 (CC BY 1.0)",
               "fibre_map_notes": {k: n for k, (_, n) in FIBRE_MAP.items() if n},
               **res, "sensitivity_viscose_as_ecovero": generous, "queries": queries}
    (OUT / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False, default=float))

    # Compact version for the website's data story.
    site = {
        "n": len(items), "nEco": res["n_eco"], "nRegular": res["n_regular"],
        "score": {k: {kk: round(v, 1) for kk, v in res["tests"][k].items() if not kk.startswith("p_")}
                  | {"p": round(res["tests"][k]["p_permutation"], 4)} for k in ("score_labelled", "score_claimed")},
        "synthetic": {k: round(v, 1) for k, v in res["tests"]["synthetic_share"].items() if not k.startswith("p_")},
        "blends": {k: round(v, 1) for k, v in res["blends"].items() if k != "p_fisher"},
        "gradeAorB": {k: round(v, 1) for k, v in res["pct_grade_a_or_b"].items()},
        "price": {k: round(v, 1) for k, v in res["price"]["by_eco_and_category"].items() if k in ("premium_pct", "ci_low", "ci_high")}
                 | {"p": round(res["price"]["by_eco_and_category"]["p"], 3)},
        "grades": queries["grades"], "claimCoverage": queries["claim_coverage"],
        "items": [{"eco": bool(r["eco"]), "category": r["category"], "price": r["price_eur"],
                   "labelled": r["score_labelled"], "claimed": r["score_claimed"], "grade": r["grade_claimed"]} for r in items],
    }
    (REPO / "src" / "data" / "zaraStudy.json").write_text(json.dumps(site, ensure_ascii=False))
    print(json.dumps({k: results[k] for k in ("n_eco", "n_regular", "tests", "blends", "pct_grade_a_or_b",
                                              "price_vs_score_spearman", "sensitivity_viscose_as_ecovero")}, indent=1))
    print(json.dumps(results["price"], indent=1))
    for name in ("coverage", "headline", "claim_coverage", "by_category"):
        print(name, json.dumps(queries[name], ensure_ascii=False))
    print("still low:", len(queries["still_low"]))


if __name__ == "__main__":
    main()
