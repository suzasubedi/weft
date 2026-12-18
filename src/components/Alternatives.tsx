import { CATEGORIES, type Category, type Fit } from "../data/alternatives";
import { betterAlternatives, similarSearchUrl, swapsFor } from "../lib/alternatives";
import { parseComposition } from "../lib/parseComposition";
import { ProductImage } from "./ProductImage";

interface Props {
  category: Category | "";
  fibreScore: number;
  fit?: Fit | "";
  productName?: string;
  productUrl?: string;
  /** The fibre that makes up most of the piece, for the "find a similar one" search. */
  leadMaterialId?: string;
}

/** "The swap": better-scoring pieces in the same category, shown inside the result. */
export function Alternatives({ category, fibreScore, fit, productName, productUrl, leadMaterialId }: Props) {
  if (!category) {
    return (
      <section className="swap" aria-labelledby="swap-heading">
        <h3 id="swap-heading">The swap</h3>
        <p className="swap-empty">Tell us what the piece is to see better options to buy instead.</p>
      </section>
    );
  }

  const { picks, close } = swapsFor(category, fibreScore, { fit, name: productName, url: productUrl });
  const search = productName ? similarSearchUrl(productName, fit, leadMaterialId) : null;
  const label = CATEGORIES.find((c) => c.id === category)!.label.toLowerCase();
  const anyBetter = betterAlternatives(category, fibreScore).length > 0;

  return (
    <section className="swap" aria-labelledby="swap-heading">
      <h3 id="swap-heading">The swap</h3>
      {picks.length > 0 && productName && (
        <p className="swap-lead">{close ? "Same look, better fibres." : "Nothing on our list looks quite like it. The closest we have:"}</p>
      )}
      {picks.length === 0 ? (
        <p className="swap-empty">
          {anyBetter && fit
            ? `We don't have a better ${fit === "women" ? "women's" : "men's"} ${label} on our list yet, so we're not showing one that won't fit.`
            : `This ${label} already scores as well as our picks. The most sustainable choice now is to wear it for a long time.`}
        </p>
      ) : (
        <ul className="swap-list">
          {picks.map((alt) => (
            <li key={alt.id} className="swap-card">
              <a className="swap-photo" href={alt.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
                <ProductImage
                  className="swap-img"
                  src={alt.image}
                  lookupUrl={alt.url}
                  alt=""
                  material={parseComposition(alt.composition).fibres[0]?.material}
                  category={alt.category}
                  swatchKey={alt.id}
                />
                <span className={`grade-chip grade-${alt.grade}`}>{alt.grade}</span>
              </a>
              <p className="swap-brand">
                ✶ {alt.brand} ✶ {alt.fit !== "unisex" && <span className="look-fit">{alt.fit === "women" ? "Women's" : "Men's"}</span>}
              </p>
              <a className="swap-name" href={alt.url} target="_blank" rel="noopener noreferrer">
                {alt.name}
              </a>
              <p className="swap-meta">{alt.composition}</p>
              <p className="swap-meta">
                +{alt.fibreScore - fibreScore} on fibres. Rated{" "}
                <a href={alt.rating.url} target="_blank" rel="noopener noreferrer">
                  {alt.rating.label}
                </a>{" "}
                by {alt.rating.by}.
              </p>
            </li>
          ))}
        </ul>
      )}
      {search && (
        <p className="swap-search">
          <a href={search} target="_blank" rel="noopener noreferrer">
            Find more like this in a better fibre →
          </a>
        </p>
      )}
    </section>
  );
}
