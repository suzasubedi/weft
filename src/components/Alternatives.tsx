import { CATEGORIES, type Category } from "../data/alternatives";
import { betterAlternatives } from "../lib/alternatives";
import { parseComposition } from "../lib/parseComposition";
import { ProductImage } from "./ProductImage";

interface Props {
  category: Category | "";
  fibreScore: number;
}

/** "The swap": better-scoring pieces in the same category, shown inside the result. */
export function Alternatives({ category, fibreScore }: Props) {
  if (!category) {
    return (
      <section className="swap" aria-labelledby="swap-heading">
        <h3 id="swap-heading">The swap</h3>
        <p className="swap-empty">Tell us what the piece is to see better options to buy instead.</p>
      </section>
    );
  }

  const picks = betterAlternatives(category, fibreScore).slice(0, 3);
  const label = CATEGORIES.find((c) => c.id === category)!.label.toLowerCase();

  return (
    <section className="swap" aria-labelledby="swap-heading">
      <h3 id="swap-heading">The swap</h3>
      {picks.length === 0 ? (
        <p className="swap-empty">
          This {label} already scores as well as our picks. The most sustainable choice now is to wear it for a long time.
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
              <p className="swap-brand">✶ {alt.brand} ✶</p>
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
    </section>
  );
}
