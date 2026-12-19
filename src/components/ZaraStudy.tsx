import { useEffect, useId, useMemo, useRef, useState } from "react";
import study from "../data/zaraStudy.json";

/**
 * "Join Life, investigated": a data story from analysis/zara-eco-claims (SQL + Python).
 * Every number here comes from src/data/zaraStudy.json, which analysis.py writes.
 */

type View = "labelled" | "claimed";
interface Item {
  eco: boolean;
  category: string;
  price: number;
  labelled: number;
  claimed: number;
  grade: string;
}

const REPO = "https://github.com/suzasubedi/weft/tree/main/analysis/zara-eco-claims";
const GRADES = ["A", "B", "C", "D", "E"] as const;
const fmt = (n: number, d = 1) => n.toFixed(d).replace(/\.0$/, "");
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${fmt(Math.abs(n))}`;

/** Deterministic jitter so the dots don't jump on every render. */
function jitter(i: number) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/** Width of an element in CSS pixels, so the chart is drawn at its real size (text stays legible). */
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(300, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function StripChart({ items, view }: { items: Item[]; view: View }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth<HTMLDivElement>(720);
  const narrow = W < 560;
  const H = narrow ? 210 : 230;
  const pad = { l: narrow ? 74 : 96, r: 16, t: 16, b: 40 };
  const x = (v: number) => pad.l + (v / 100) * (W - pad.l - pad.r);
  const rows = [
    { eco: true, label: "Join Life", y: narrow ? 64 : 70 },
    { eco: false, label: "Regular", y: narrow ? 136 : 150 },
  ];
  const means = rows.map((r) => {
    const vs = items.filter((it) => it.eco === r.eco).map((it) => it[view]);
    return vs.reduce((a, b) => a + b, 0) / vs.length;
  });
  const h = hover !== null ? items[hover] : null;

  return (
    <div className="story-chart" ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fibre score of every item, ${view === "labelled" ? "as labelled" : "with the eco claim applied"}`}>
        {[0, 20, 40, 60, 80, 100].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={pad.t} y2={H - pad.b} className="story-grid" />
            <text x={x(t)} y={H - pad.b + 18} className="story-tick" textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        <text x={x(50)} y={H - 4} className="story-tick" textAnchor="middle">
          Weft fibre score (0–100)
        </text>
        {rows.map((r, k) => (
          <g key={r.label}>
            <text x={pad.l - 14} y={r.y + 4} className="story-row" textAnchor="end">
              {r.label}
            </text>
            <line x1={x(means[k])} x2={x(means[k])} y1={r.y - 34} y2={r.y + 34} className="story-mean" />
            <text x={x(means[k]) + 6} y={r.y - 26} className="story-mean-label">
              mean {fmt(means[k], 0)}
            </text>
          </g>
        ))}
        {items.map((it, i) => {
          const row = rows[it.eco ? 0 : 1];
          const cy = row.y + jitter(i) * (narrow ? 40 : 44);
          return (
            <g
              key={i}
              className="story-dot-g"
              style={{ transform: `translate(${x(it[view])}px, ${cy}px)` }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <circle r={9} className="story-hit" />
              <circle r={hover === i ? 5.5 : 4} className={`story-dot ${it.eco ? "is-eco" : "is-regular"}`} />
            </g>
          );
        })}
      </svg>
      <p className="story-tooltip" aria-live="polite">
        {h
          ? `${h.eco ? "Join Life" : "Regular"} · ${h.category} · €${h.price.toFixed(2)} · fibre score ${h[view]}${h.eco ? ` (${h.labelled} as labelled, ${h.claimed} with its claim)` : ""} · grade ${h.grade}`
          : "Each dot is one item. Hover for details."}
      </p>
    </div>
  );
}

function GradeBars() {
  const rows = [
    { eco: 1, label: "Join Life" },
    { eco: 0, label: "Regular" },
  ];
  return (
    <div className="story-grades">
      {rows.map((r) => {
        const cells = GRADES.map((g) => ({
          g,
          pct: study.grades.find((x) => x.eco === r.eco && x.grade === g)?.pct ?? 0,
        })).filter((c) => c.pct > 0);
        return (
          <div className="story-grade-row" key={r.label}>
            <span className="story-row-label">{r.label}</span>
            <span className="story-grade-bar" role="img" aria-label={`${r.label}: ${cells.map((c) => `${c.pct}% grade ${c.g}`).join(", ")}`}>
              {cells.map((c) => (
                <span key={c.g} className={`seg grade-${c.g.toLowerCase()}`} style={{ flexBasis: `${c.pct}%` }} title={`Grade ${c.g}: ${c.pct}%`}>
                  {c.pct >= 9 ? `${c.g} ${Math.round(c.pct)}%` : ""}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function PriceDumbbells({ items }: { items: Item[] }) {
  const cats = useMemo(() => {
    const names = ["Tops", "Dresses", "Trousers & shorts", "Skirts"];
    return names.map((c) => {
      const mean = (eco: boolean) => {
        const ps = items.filter((i) => i.category === c && i.eco === eco).map((i) => i.price);
        return { mean: ps.reduce((a, b) => a + b, 0) / ps.length, n: ps.length };
      };
      return { c, eco: mean(true), reg: mean(false) };
    });
  }, [items]);
  const lo = 10;
  const hi = 30;
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <ul className="story-price">
      {cats.map(({ c, eco, reg }) => (
        <li key={c}>
          <span className="story-row-label">{c}</span>
          <span className="story-price-track">
            <span className="story-price-line" style={{ left: pos(eco.mean), width: `calc(${pos(reg.mean)} - ${pos(eco.mean)})` }} />
            <span className="story-price-dot is-eco" style={{ left: pos(eco.mean) }} title={`Join Life: €${eco.mean.toFixed(2)} (n=${eco.n})`} />
            <span className="story-price-dot is-regular" style={{ left: pos(reg.mean) }} title={`Regular: €${reg.mean.toFixed(2)} (n=${reg.n})`} />
          </span>
          <span className="story-price-values">
            €{eco.mean.toFixed(0)} vs €{reg.mean.toFixed(0)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ZaraStudy() {
  const [view, setView] = useState<View>("labelled");
  const items = study.items as Item[];
  const s = view === "labelled" ? study.score.score_labelled : study.score.score_claimed;
  const legendId = useId();
  const dOrE = 100 - (study.grades.filter((g) => g.eco === 1 && (g.grade === "A" || g.grade === "B" || g.grade === "C")).reduce((t, g) => t + g.pct, 0));

  return (
    <section className="section story" id="investigation" aria-labelledby="story-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="story-heading">Join Life, Investigated</h2>
          <p className="section-deck">
            Zara sells some pieces under its "Join Life" eco label. Are they made of better stuff, and do they cost more?
            Of 276 Zara items collected, {study.n} list their fibres ({study.nEco} Join Life, {study.nRegular} regular), and we
            graded those with the same scoring as the Fitting Room.
          </p>
        </div>

        <div className="story-stats">
          <div>
            <p className="story-stat">{signed(study.score.score_labelled.diff)}</p>
            <p>points between eco and regular items <strong>as the care label reads</strong>. No difference.</p>
          </div>
          <div>
            <p className="story-stat">{signed(study.score.score_claimed.diff)}</p>
            <p>points once the eco claim is counted: organic and recycled fibres the label never names.</p>
          </div>
          <div>
            <p className="story-stat">{fmt(dOrE, 0)}%</p>
            <p>of Join Life items still grade D or E, even taking the claim at its word.</p>
          </div>
          <div>
            <p className="story-stat">−{fmt(Math.abs(study.price.premium_pct), 0)}%</p>
            <p>price for Join Life within the same category. No green premium: eco pieces are cheaper basics.</p>
          </div>
        </div>

        <div className="story-block">
          <div className="story-block-head">
            <h3>Every item, scored</h3>
            <div className="segmented" role="group" aria-label="Score shown">
              <button type="button" aria-pressed={view === "labelled"} onClick={() => setView("labelled")}>
                As labelled
              </button>
              <button type="button" aria-pressed={view === "claimed"} onClick={() => setView("claimed")}>
                With the eco claim
              </button>
            </div>
          </div>
          <p className="story-legend" id={legendId}>
            <span className="story-legend-item">
              <span className="story-key is-eco" /> Join Life ({study.nEco})
            </span>
            <span className="story-legend-item">
              <span className="story-key is-regular" /> Regular ({study.nRegular})
            </span>
            <span>
              · Difference {signed(s.diff)} points (95% CI {signed(s.ci_low)} to {signed(s.ci_high)})
            </span>
          </p>
          <StripChart items={items} view={view} />
          <p className="story-note">
            {view === "labelled"
              ? "The care label records organic cotton as just \"cotton\" and recycled polyester as just \"polyester\". Read that way, eco items are no better: they use less polyester but more conventional cotton, which scores even lower."
              : "With each claim applied (\"at least 50% organic cotton\" makes half the cotton organic), eco items pull clearly ahead. But a shopper can't see this from the label."}
          </p>
        </div>

        <div className="story-split">
          <div className="story-block">
            <h3>Grades, eco claim applied</h3>
            <GradeBars />
            <p className="story-note">
              Join Life items: {fmt(study.gradeAorB.eco, 0)}% grade A or B. Regular: {fmt(study.gradeAorB.regular, 0)}%. Many claims cover only a part of the
              garment, like "at least 25% recycled polyester".
            </p>
          </div>
          <div className="story-block">
            <h3>Average price by category</h3>
            <p className="story-legend">
              <span className="story-legend-item">
                <span className="story-key is-eco" /> Join Life
              </span>
              <span className="story-legend-item">
                <span className="story-key is-regular" /> Regular
              </span>
            </p>
            <PriceDumbbells items={items} />
            <p className="story-note">
              {fmt(Math.abs(study.price.premium_pct), 0)}% cheaper within the same category (95% CI {fmt(Math.abs(study.price.ci_high), 0)}–{fmt(Math.abs(study.price.ci_low), 0)}%), from a
              log-price regression with category fixed effects.
            </p>
          </div>
        </div>

        <details className="story-table">
          <summary>Show the numbers as a table</summary>
          <table>
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">Join Life</th>
                <th scope="col">Regular</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Items</th>
                <td>{study.nEco}</td>
                <td>{study.nRegular}</td>
              </tr>
              <tr>
                <th scope="row">Mean fibre score, as labelled</th>
                <td>{fmt(study.score.score_labelled.eco_mean)}</td>
                <td>{fmt(study.score.score_labelled.regular_mean)}</td>
              </tr>
              <tr>
                <th scope="row">Mean fibre score, with claim</th>
                <td>{fmt(study.score.score_claimed.eco_mean)}</td>
                <td>{fmt(study.score.score_claimed.regular_mean)}</td>
              </tr>
              <tr>
                <th scope="row">Synthetic fibre share</th>
                <td>{fmt(study.synthetic.eco_mean)}%</td>
                <td>{fmt(study.synthetic.regular_mean)}%</td>
              </tr>
              <tr>
                <th scope="row">Synthetic–natural blends</th>
                <td>{fmt(study.blends.eco_pct)}%</td>
                <td>{fmt(study.blends.regular_pct)}%</td>
              </tr>
              <tr>
                <th scope="row">Grade A or B, with claim</th>
                <td>{fmt(study.gradeAorB.eco)}%</td>
                <td>{fmt(study.gradeAorB.regular)}%</td>
              </tr>
            </tbody>
          </table>
        </details>

        <p className="story-source">
          Data: Fast Fashion Eco Commitment Dataset (Zara Spain, November 2020; CC BY 1.0). One retailer, one day; claims
          as published, not verified. SQL, statistics and every decision:{" "}
          <a href={REPO} target="_blank" rel="noopener noreferrer">
            the full analysis on GitHub
          </a>
          .
        </p>
      </div>
    </section>
  );
}
