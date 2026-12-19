import { useEffect, useState } from "react";
import { CATEGORIES, type Category } from "../data/alternatives";
import type { Catalog, CatalogItem } from "../lib/catalog";
import { parseComposition } from "../lib/parseComposition";
import { loadCatalog, lookbookPicks } from "../lib/recommend";
import { gradeFor } from "../lib/score";
import { ProductImage } from "./ProductImage";

interface Props {
  onCheck: (composition: string, category: Category) => void;
}

/** Real pieces from well-rated brands, with their shop photos, laid out like a lookbook spread. */
export function Lookbook({ onCheck }: Props) {
  const [filter, setFilter] = useState<Category | "all">("all");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  useEffect(() => {
    loadCatalog().then(setCatalog);
  }, []);

  const picks = catalog ? lookbookPicks(catalog) : [];
  const pieces = filter === "all" ? picks : picks.filter((p) => p.c === filter);
  const used = new Set(picks.map((p) => p.c));

  return (
    <section className="section lookbook" id="lookbook" aria-labelledby="lookbook-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="lookbook-heading">The Lookbook</h2>
          <p className="section-deck">
            The best-graded pieces in each category from brands rated Good or Great, graded with the same method as yours.
            Nobody pays to be here.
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

      {catalog === null ? (
        <p className="wrap look-loading">Loading the lookbook…</p>
      ) : (
        <ul className="look-rail">
          {pieces.map((item) => (
            <LookCard key={item.u} item={item} brand={catalog.brands[item.b].name} onCheck={onCheck} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LookCard({ item, brand, onCheck }: { item: CatalogItem; brand: string; onCheck: Props["onCheck"] }) {
  const grade = gradeFor(item.s);
  return (
    <li className="look">
      <div className="look-photo">
        <ProductImage
          className="look-img"
          src={item.i}
          alt={`${brand} ${item.n}`}
          material={parseComposition(item.m).fibres[0]?.material}
          category={item.c}
          swatchKey={item.u}
        />
        <span className={`grade-chip grade-${grade}`} aria-label={`Grade ${grade}, fibre score ${item.s}`}>
          {grade}
        </span>
      </div>
      <p className="look-brand">
        ✶ {brand} ✶ <span className="look-fit">{FIT_LABEL[item.f]}</span>
      </p>
      <p className="look-name">{item.n.replace(/^(women's|men's|womens|mens)\s+/i, "")}</p>
      <p className="look-comp">{item.m}</p>
      <div className="look-actions">
        <a className="text-link" href={item.u} target="_blank" rel="noopener noreferrer">
          See the piece
        </a>
        <button type="button" className="text-link" onClick={() => onCheck(item.m, item.c)}>
          Grade it
        </button>
      </div>
    </li>
  );
}

const FIT_LABEL = { women: "Women's", men: "Men's", unisex: "Unisex" } as const;
