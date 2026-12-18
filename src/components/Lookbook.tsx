import { useState } from "react";
import { CATEGORIES, type Category } from "../data/alternatives";
import { alternativesFor, type ScoredAlternative } from "../lib/alternatives";
import { ALTERNATIVES } from "../data/alternatives";
import { parseComposition } from "../lib/parseComposition";
import { ProductImage } from "./ProductImage";

interface Props {
  onCheck: (composition: string, category: Category) => void;
}

/** Every hand-picked piece, laid out like a lookbook spread with a category filter. */
export function Lookbook({ onCheck }: Props) {
  const [filter, setFilter] = useState<Category | "all">("all");
  const pieces: ScoredAlternative[] =
    filter === "all"
      ? CATEGORIES.flatMap((c) => alternativesFor(c.id))
      : alternativesFor(filter);
  const used = new Set(ALTERNATIVES.map((a) => a.category));

  return (
    <section className="section lookbook" id="lookbook" aria-labelledby="lookbook-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="lookbook-heading">The Lookbook</h2>
          <p className="section-deck">
            Pieces from brands rated Good or Great, each graded with the same method as yours. Nobody pays to be here.
          </p>
        </div>

        <div className="filters" role="group" aria-label="Filter the lookbook">
          <button type="button" className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            Everything
          </button>
          {CATEGORIES.filter((c) => used.has(c.id)).map((c) => (
            <button key={c.id} type="button" className="chip" aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="look-rail">
        {pieces.map((alt) => (
          <li key={alt.id} className="look">
            <div className="look-photo">
              <ProductImage
                className="look-img"
                src={alt.image}
                lookupUrl={alt.url}
                alt={`${alt.brand} ${alt.name}`}
                material={parseComposition(alt.composition).fibres[0]?.material}
                category={alt.category}
                swatchKey={alt.id}
              />
              <span className={`grade-chip grade-${alt.grade}`} aria-label={`Grade ${alt.grade}, fibre score ${alt.fibreScore}`}>
                {alt.grade}
              </span>
            </div>
            <p className="look-brand">
              ✶ {alt.brand} ✶ <span className="look-fit">{FIT_LABEL[alt.fit]}</span>
            </p>
            <p className="look-name">{alt.name}</p>
            <p className="look-comp">{alt.composition}</p>
            {alt.note && <p className="look-note">{alt.note}</p>}
            <div className="look-actions">
              <a className="text-link" href={alt.url} target="_blank" rel="noopener noreferrer">
                See the piece
              </a>
              <button type="button" className="text-link" onClick={() => onCheck(alt.composition, alt.category)}>
                Grade it
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FIT_LABEL = { women: "Women's", men: "Men's", unisex: "Unisex" } as const;
