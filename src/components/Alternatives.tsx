import { useEffect, useState } from "react";
import { CATEGORIES, type Category, type Fit } from "../data/alternatives";
import { similarSearchUrl } from "../lib/alternatives";
import { curatedItems } from "../lib/catalog";
import { parseComposition } from "../lib/parseComposition";
import { Recommender, loadRecommender, type Pick } from "../lib/recommend";
import { gradeFor } from "../lib/score";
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

/** Until the full catalogue loads (or if it's missing), recommend from the hand-picked pieces. */
const CURATED = (() => {
  const { brands, items } = curatedItems(0);
  return new Recommender({ built: "", brands, items });
})();

function useRecommender(): Recommender {
  const [rec, setRec] = useState<Recommender>(CURATED);
  useEffect(() => {
    let live = true;
    loadRecommender().then((full) => {
      if (live && full) setRec(full);
    });
    return () => {
      live = false;
    };
  }, []);
  return rec;
}

/** "The swap": real pieces that look like this one but are made of better fibres. */
export function Alternatives({ category, fibreScore, fit, productName, productUrl, leadMaterialId }: Props) {
  const rec = useRecommender();

  if (!category) {
    return (
      <section className="swap" aria-labelledby="swap-heading">
        <h3 id="swap-heading">The swap</h3>
        <p className="swap-empty">Tell us what the piece is to see better options to buy instead.</p>
      </section>
    );
  }

  const { picks, close } = rec.recommend({ category, fit, fibreScore, name: productName, url: productUrl });
  const search = productName ? similarSearchUrl(productName, fit, leadMaterialId) : null;
  const label = CATEGORIES.find((c) => c.id === category)!.label.toLowerCase();
  const who = fit === "women" ? "women's " : fit === "men" ? "men's " : "";

  return (
    <section className="swap" aria-labelledby="swap-heading">
      <h3 id="swap-heading">The swap</h3>
      {picks.length > 0 && productName && (
        <p className="swap-lead">
          {close ? "Same look, better fibres." : "Nothing in our catalogue looks quite like it. The closest we found:"}
        </p>
      )}
      {picks.length === 0 ? (
        <p className="swap-empty">
          {`This ${label} already scores as well as the ${who}pieces in our catalogue. The most sustainable choice now is to wear it for a long time.`}
        </p>
      ) : (
        <ul className="swap-list">
          {picks.map((p) => (
            <SwapCard key={p.item.u} pick={p} />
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
      <p className="swap-note">
        Picked from {rec.size.toLocaleString("en")} pieces by brands rated Good or Great, matched on style, fit and garment
        type.
      </p>
    </section>
  );
}

function SwapCard({ pick }: { pick: Pick }) {
  const { item, brand } = pick;
  const grade = gradeFor(item.s);
  const fitLabel = item.f === "women" ? "Women's" : item.f === "men" ? "Men's" : null;
  return (
    <li className="swap-card">
      <a className="swap-photo" href={item.u} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
        <ProductImage
          className="swap-img"
          src={item.i}
          lookupUrl={item.i ? undefined : item.u}
          alt=""
          material={parseComposition(item.m).fibres[0]?.material}
          category={item.c}
          swatchKey={item.u}
        />
        <span className={`grade-chip grade-${grade}`}>{grade}</span>
      </a>
      <p className="swap-brand">
        ✶ {brand.name} ✶ {fitLabel && <span className="look-fit">{fitLabel}</span>}
      </p>
      <a className="swap-name" href={item.u} target="_blank" rel="noopener noreferrer">
        {item.n}
      </a>
      <p className="swap-meta">{item.m}</p>
      <p className="swap-meta">
        +{pick.gain} on fibres. Rated{" "}
        <a href={brand.rating.url} target="_blank" rel="noopener noreferrer">
          {brand.rating.label}
        </a>{" "}
        by {brand.rating.by}.
      </p>
    </li>
  );
}
