import type { Category } from "../data/alternatives";
import type { FibreShare } from "../lib/parseComposition";
import type { ProductInfo } from "../lib/productPage";
import { GRADE_BANDS, type ScoreResult } from "../lib/score";
import { SITE } from "../site";
import { ALTERNATIVES } from "../data/alternatives";
import { BRANDS } from "../data/brands";
import { COVER_PHOTO, photoUrl } from "../data/photos";
import { ProductImage } from "./ProductImage";
import { RotatingBadge } from "./RotatingBadge";

interface Props {
  fibres: FibreShare[];
  result: ScoreResult | null;
  product: ProductInfo | null;
  brandName?: string;
  category: Category | "";
  composition: string;
}

const CONTENTS = [
  { href: "#check", name: "The Fitting Room", line: "Grade any piece in seconds" },
  { href: "#lookbook", name: "The Lookbook", line: `${ALTERNATIVES.length} pieces worth buying` },
  { href: "#fibres", name: "The Fibre Edit", line: "From organic linen to nylon" },
  { href: "#brands", name: "Who's Telling?", line: `${BRANDS.length} brands, ranked on openness` },
];

/**
 * A magazine cover. The cover star is whatever item is being checked right now,
 * so the hero changes as soon as someone pastes a link or a label.
 */
export function Hero({ fibres, result, product, brandName, category, composition }: Props) {
  const lead = fibres[0];
  const band = result ? GRADE_BANDS.find((b) => b.grade === result.grade) : undefined;
  const title = product?.name ?? (brandName ? `${brandName}, as labelled` : "Your item, as labelled");

  return (
    <section className="hero" id="top" aria-labelledby="masthead">
      <div className="wrap">
        <div className="hero-meta">
          <span>
            {SITE.issue}: {SITE.issueTitle}
          </span>
          <span>{SITE.season}</span>
        </div>

        <h1 className="masthead" id="masthead">
          {SITE.name}
        </h1>

        <div className="hero-grid">
          <div className="cover-lines">
            <p className="cover-headline">What is your wardrobe really made of?</p>
            <p className="cover-strap">Paste a link. Snap the label. Get the grade.</p>
            <div className="cover-actions">
              <a className="btn btn-ink" href="#check">
                Check an item
              </a>
              <a className="btn btn-line" href="#lookbook">
                Browse better picks
              </a>
            </div>

            <nav className="contents" aria-label="In this issue">
              <p className="contents-title">In this issue</p>
              <ol>
                {CONTENTS.map((c) => (
                  <li key={c.href}>
                    <a href={c.href}>
                      <span className="contents-name">{c.name}</span>
                      <span className="contents-line">{c.line}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </div>

          <figure className="cover-card">
            <div className="cover-photo">
              <ProductImage
                className="cover-img"
                src={product?.image}
                alt={product ? title : COVER_PHOTO.alt}
                material={lead?.material}
                category={category}
                swatchKey={composition}
                fallbackSrc={photoUrl(COVER_PHOTO, 900, 1125)}
              />
              <ul className="cover-callouts" aria-label="Composition">
                {fibres.slice(0, 3).map((f) => (
                  <li key={f.material.id}>
                    <span className="callout-pct">{f.percent}%</span> {f.material.name.toLowerCase()}
                  </li>
                ))}
              </ul>
            </div>
            <figcaption>
              <span className="cover-caption-title">{title}</span>
              {band && <span className="cover-caption-verdict">{band.label}</span>}
            </figcaption>
            {result && (
              <RotatingBadge className="cover-badge" text="Graded on fibre ✶ graded on transparency ✶ ">
                <span className="badge-grade">{result.grade}</span>
                <span className="badge-score">{result.total}/100</span>
              </RotatingBadge>
            )}
          </figure>
        </div>
      </div>
    </section>
  );
}
