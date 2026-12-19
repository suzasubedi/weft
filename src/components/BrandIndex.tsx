import { BRANDS, transparencyPercent } from "../data/brands";

interface Props {
  selectedId: string;
  onCheck: (brandId: string) => void;
}

/** Brands ranked by supply-chain transparency, styled as a numbered magazine list. */
export function BrandIndex({ selectedId, onCheck }: Props) {
  const rows = [...BRANDS].sort((a, b) => b.fti2023 - a.fti2023);

  return (
    <section className="section brands" id="brands" aria-labelledby="brands-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="brands-heading">Who's Telling?</h2>
          <p className="section-deck">
            Brands ranked by the Fashion Transparency Index 2023: how much each one discloses about its suppliers,
            workers and impact. Telling isn't the same as doing, so a brand only nudges a grade, by 7 points at most.
          </p>
        </div>

        <ol className="index">
          {rows.map((brand, i) => {
            const pct = transparencyPercent(brand);
            return (
              <li key={brand.id} className={brand.id === selectedId ? "is-selected" : undefined}>
                <span className="index-rank" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="index-name">
                  <span className="index-brand">{brand.name}</span>
                  {brand.owner && <span className="index-owner">{brand.owner}</span>}
                </div>
                <div className="index-bar">
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                  <a href={brand.ftiSource} target="_blank" rel="noopener noreferrer" className="index-pct">
                    {Math.round(pct)}%<span className="visually-hidden"> transparency, source</span>
                  </a>
                </div>
                <div className="index-goy">
                  <span className="index-goy-label">Good On You</span>
                  <a href={brand.goodOnYouUrl} target="_blank" rel="noopener noreferrer">
                    {brand.goodOnYou ? brand.goodOnYou.label : "Look up"}
                  </a>
                </div>
                <button type="button" className="text-link index-check" onClick={() => onCheck(brand.id)}>
                  Check a piece<span className="visually-hidden"> from {brand.name}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
