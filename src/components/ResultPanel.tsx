import type { Brand } from "../data/brands";
import type { Category, Fit } from "../data/alternatives";
import type { ParsedComposition } from "../lib/parseComposition";
import type { ProductInfo } from "../lib/productPage";
import { GRADE_BANDS, WEIGHTS, type ScoreResult } from "../lib/score";
import { colourFor, weaveFor } from "../lib/swatch";
import { whyGrade } from "../lib/whyGrade";
import { Alternatives } from "./Alternatives";
import { ProductImage } from "./ProductImage";
import { Swatch } from "./Swatch";

interface Props {
  parsed: ParsedComposition;
  result: ScoreResult | null;
  brand: Brand | null;
  category: Category | "";
  fit: Fit | "";
  product: ProductInfo | null;
  composition: string;
}

export function ResultPanel({ parsed, result, brand, category, fit, product, composition }: Props) {
  if (!result) {
    return (
      <div className="spread spread-empty" aria-live="polite">
        <p className="empty-title">Nothing on the rail yet.</p>
        <p className="empty-sub">Paste a link, snap the label, or type the composition to see the grade.</p>
        {parsed.warnings.map((w) => (
          <p key={w} className="hint is-error">
            {w}
          </p>
        ))}
      </div>
    );
  }

  const band = GRADE_BANDS.find((b) => b.grade === result.grade)!;
  const concern = result.biggestConcern;
  const lead = parsed.fibres[0];
  const title = product?.name ?? "Your piece";

  return (
    <div className="spread" aria-live="polite">
      <div className="spread-top">
        <figure className="spread-photo">
          <ProductImage
            className="spread-img"
            src={product?.image}
            alt={title}
            material={lead?.material}
            category={category}
            swatchKey={composition}
          />
          <span key={result.grade} className={`grade-stamp grade-${result.grade}`} aria-hidden="true">
            {result.grade}
          </span>
          <figcaption>
            {product?.url ? (
              <a href={product.url} target="_blank" rel="noopener noreferrer">
                {title}
              </a>
            ) : (
              title
            )}
            {brand ? `, ${brand.name}` : product?.brandName ? `, ${product.brandName}` : ""}
          </figcaption>
        </figure>

        <div className="verdict">
          <p className="verdict-kicker">The verdict</p>
          <p className="verdict-label">{band.label}</p>
          <p className="verdict-score">
            <span className="verdict-num">{result.total}</span>
            <span className="verdict-of">/100</span>
          </p>

          <ol className="scale" aria-label={`Grade ${result.grade} on a scale from A, best, to E`}>
            {GRADE_BANDS.map((b) => (
              <li key={b.grade} className={b.grade === result.grade ? `is-on grade-${b.grade}` : undefined}>
                {b.grade}
              </li>
            ))}
          </ol>

          <p className="why-grade">
            <span className="why-grade-q">Why this grade?</span> {whyGrade(parsed.fibres, result, brand)}
          </p>

          <dl className="parts">
            <div>
              <dt>Fibres</dt>
              <dd>
                {result.materialScore}
                <small>{brand ? `${WEIGHTS.material * 100}% of the grade` : "The whole grade"}</small>
              </dd>
            </div>
            <div>
              <dt>{brand ? `${brand.name} transparency` : "Brand transparency"}</dt>
              <dd>
                {result.brandScore ?? "–"}
                <small>
                  {brand
                    ? `${WEIGHTS.brand * 100}% of the grade`
                    : product?.brandName
                      ? `${product.brandName} isn't in the index`
                      : "No brand picked"}
                </small>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <section className="anatomy" aria-labelledby="anatomy-heading">
        <h3 id="anatomy-heading">Anatomy of the piece</h3>
        <div className="anatomy-bar" aria-hidden="true">
          {parsed.fibres.map((f) => (
            <span key={f.material.id} style={{ flexGrow: f.percent }} title={`${f.percent}% ${f.material.name}`}>
              <Swatch weave={weaveFor(f.material)} colour={colourFor(f.material.id)} className="anatomy-swatch" />
            </span>
          ))}
        </div>
        <ul className="anatomy-list">
          {parsed.fibres.map((f) => (
            <li key={f.material.id}>
              <span className="anatomy-pct">{f.percent}%</span>
              <div className="anatomy-body">
                <p className="anatomy-name">
                  {f.material.name}
                  <span className={`fibre-score tone-${tone(f.material.score)}`}>
                    {f.material.score}
                    <small>
                      {f.material.benchmarkClass === "Unclassified" ? " estimate" : ` class ${f.material.benchmarkClass}`}
                    </small>
                  </span>
                </p>
                <p className="anatomy-note">{f.material.note}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="notes" aria-labelledby="notes-heading">
        <h3 id="notes-heading">Editor's notes</h3>
        <ul>
          {concern && (
            <li>
              {capitalise(concern.material.name)} is pulling the grade down most. Look for {swapFor(concern.material.id)}{" "}
              instead.
            </li>
          )}
          {result.syntheticShare > 0 && (
            <li>{result.syntheticShare}% of this is plastic-based fibre, which sheds microfibres in the wash.</li>
          )}
          {result.blendPenalty > 0 && (
            <li>
              Mixing synthetic and natural fibres makes clothes very hard to recycle, so {result.blendPenalty} points come
              off the fibre score.
            </li>
          )}
          {brand?.goodOnYou && (
            <li>
              Good On You rates {brand.name} "{brand.goodOnYou.label}" ({brand.goodOnYou.ratedOn}).{" "}
              <a href={brand.goodOnYouUrl} target="_blank" rel="noopener noreferrer">
                See their current rating
              </a>
              .
            </li>
          )}
          {!concern && result.syntheticShare === 0 && <li>A strong label. The kindest thing now is to wear it for years.</li>}
          {parsed.warnings.map((w) => (
            <li key={w} className="is-warning">
              {w}
            </li>
          ))}
        </ul>
      </section>

      <Alternatives category={category} fibreScore={result.materialScore} fit={fit} productName={product?.name} leadMaterialId={lead?.material.id} />
    </div>
  );
}

function tone(score: number) {
  if (score >= 65) return "good";
  if (score >= 35) return "mid";
  return "poor";
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const SWAPS: Record<string, string> = {
  cotton: "organic or recycled cotton",
  polyester: "recycled polyester, or a natural fibre",
  nylon: "recycled nylon",
  acrylic: "wool blends with recycled wool, or organic cotton knits",
  viscose: "lyocell (Tencel)",
  "bamboo-viscose": "lyocell (Tencel)",
  cupro: "lyocell (Tencel)",
  modal: "lyocell (Tencel)",
  wool: "recycled wool",
  cashmere: "recycled cashmere or recycled wool",
  elastane: "pieces with less stretch fibre",
  polyurethane: "pieces without coatings or faux leather",
  silk: "peace silk or lyocell",
};

function swapFor(id: string) {
  return SWAPS[id] ?? "lower-impact fibres";
}
