import { useEffect, useMemo, useRef, useState } from "react";
import { BRAND_BY_ID } from "./data/brands";
import type { Category, Fit } from "./data/alternatives";
import { parseComposition } from "./lib/parseComposition";
import { rulesReadWell, withoutCertifications } from "./lib/typedLabel";
import type { ProductInfo } from "./lib/productPage";
import { productFromSnapshot, snapshotFromHash } from "./lib/shopSnapshot";
import { scoreItem } from "./lib/score";
import { SITE } from "./site";
import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Ticker } from "./components/Ticker";
import { LabelInput } from "./components/LabelInput";
import { ResultPanel } from "./components/ResultPanel";
import { Lookbook } from "./components/Lookbook";
import { FibreEdit } from "./components/FibreEdit";
import { BrandIndex } from "./components/BrandIndex";
import { Methodology } from "./components/Methodology";
import { ZaraStudy } from "./components/ZaraStudy";
import { ModelStory } from "./components/ModelStory";
import { ALL_PHOTOS } from "./data/photos";

/**
 * When the rules can't read typed text ("Baumwolle 100%", "100% C0TTON"), read it with the
 * trained label model instead (see lib/typedLabel.ts). Loads the model on first need.
 */
function useModelFallback(text: string): { text: string; label: string; flagged: boolean } | null {
  const [read, setRead] = useState<{ text: string; label: string; flagged: boolean } | null>(null);
  const needed = text.trim() !== "" && !rulesReadWell(withoutCertifications(text));
  useEffect(() => {
    if (!needed) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const [{ loadReader }, { toLabelText }] = await Promise.all([import("./ml/loadReader"), import("./ml/labelText")]);
        const reading = (await loadReader()).read(withoutCertifications(text));
        const label = toLabelText(reading.sections);
        if (live && label) setRead({ text, label, flagged: reading.needsReview });
      } catch {
        /* the model couldn't load: the rules' message stands */
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, needed]);
  return needed && read?.text === text ? read : null;
}

export function App() {
  const [brandId, setBrandId] = useState("");
  const [category, setCategory] = useState<Category | "">("tee");
  const [fit, setFit] = useState<Fit | "">("");
  const [composition, setComposition] = useState("60% cotton, 40% polyester");
  const [product, setProduct] = useState<ProductInfo | null>(null);
  const checkRef = useRef<HTMLElement>(null);

  const brand = brandId ? BRAND_BY_ID[brandId] : null;
  const modelRead = useModelFallback(composition);
  const parsed = useMemo(() => parseComposition(modelRead?.label ?? withoutCertifications(composition)), [composition, modelRead]);
  const result = useMemo(() => scoreItem(parsed.fibres, brand), [parsed, brand]);

  function goToCheck() {
    checkRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function applyProduct(info: ProductInfo) {
    setProduct(info);
    setBrandId(info.brandId ?? "");
    if (info.composition) setComposition(info.composition);
    // A new link replaces the old garment type too, so a pair of trousers never keeps "T-shirt".
    setCategory(info.category ?? "");
    setFit(info.fit ?? "");
  }

  function readFailed(fromLink?: ProductInfo | null) {
    // A failed link or photo must not leave the previous piece's grade on screen. What a link
    // still tells us (garment type, who it's for) is kept, so swaps can be shown.
    setProduct(fromLink ?? null);
    setComposition("");
    if (fromLink?.category) setCategory(fromLink.category);
    setFit(fromLink?.fit ?? "");
  }

  // Arriving from the "Grade it in Weft" bookmark: the shop page's details are in the #hash.
  useEffect(() => {
    const snap = snapshotFromHash(window.location.hash);
    if (!snap) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const info = productFromSnapshot(snap);
    if (info.composition) applyProduct(info);
    else readFailed(info.category ? info : null);
    setTimeout(goToCheck, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function checkComposition(value: string, cat?: Category) {
    setProduct(null);
    setComposition(value);
    if (cat) setCategory(cat);
    goToCheck();
  }

  return (
    <>
      <Nav />
      <main>
        <Hero
          fibres={parsed.fibres}
          result={result}
          product={product}
          brandName={brand?.name}
          category={category}
          composition={composition}
        />

        <Ticker />

        <section ref={checkRef} className="section fitting-room" id="check" aria-labelledby="check-heading">
          <div className="wrap">
            <div className="section-head">
              <h2 id="check-heading">The Fitting Room</h2>
              <p className="section-deck">Bring a piece in three ways. The grade updates as you type.</p>
            </div>
            <div className="fitting-grid">
              <LabelInput
                brandId={brandId}
                onBrandChange={(id) => {
                  setBrandId(id);
                  setProduct(null);
                }}
                category={category}
                onCategoryChange={setCategory}
                fit={fit}
                onFitChange={setFit}
                composition={composition}
                onCompositionChange={(value) => {
                  setComposition(value);
                }}
                onProductRead={applyProduct}
                onReadFailed={readFailed}
              />
              <ResultPanel
                parsed={parsed}
                result={result}
                brand={brand}
                category={category}
                fit={fit}
                product={product}
                composition={composition}
                modelRead={modelRead}
              />
            </div>
          </div>
        </section>

        <ModelStory />

        <Lookbook onCheck={(value, cat) => checkComposition(value, cat)} />
        <FibreEdit onTry={(value) => checkComposition(value)} />
        <BrandIndex
          selectedId={brandId}
          onCheck={(id) => {
            setBrandId(id);
            setProduct(null);
            goToCheck();
          }}
        />
        <ZaraStudy />

        <Methodology />
      </main>

      <footer className="footer">
        <div className="wrap">
          <p className="footer-mark" aria-hidden="true">
            {SITE.name}
          </p>
          <p className="footer-credit">
            Designed and built by <strong>{SITE.author.name}</strong>: the website, the label-reading model and the
            data analysis. <a href={SITE.author.repo}>Code on GitHub</a> ·{" "}
            <a href={SITE.author.linkedin}>LinkedIn</a> · <a href={SITE.author.github}>More projects</a>
          </p>
          <div className="footer-cols">
            <p>
              Transparency data:{" "}
              <a href="https://www.fashionrevolution.org/fashion-transparency-index/">Fashion Transparency Index</a> by
              Fashion Revolution, licensed CC BY-NC 4.0. Fibre classes: MADE-BY Environmental Benchmark for Fibres.
            </p>
            <p>
              Cover and fibre photos from <a href="https://unsplash.com/license">Unsplash</a> by{" "}
              {[...new Set(ALL_PHOTOS.map((p) => p.by))].map((by, i, all) => (
                <span key={by}>
                  <a href={`https://unsplash.com/@${by}`}>@{by}</a>
                  {i < all.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
            <p>
              Product photos belong to the brands and load from their sites. Ratings and products change, so check the
              sources before relying on a grade.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
