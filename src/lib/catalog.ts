/**
 * The swap catalogue: real products from well-rated brands, built by
 * scripts/build-catalog.ts from each shop's public product feed.
 *
 * This file is pure (no network), so the same code cleans the data at build
 * time and is unit-tested against fixture feeds.
 */
import { ALTERNATIVES, type Category, type Fit } from "../data/alternatives.js";
import { guessCategory, guessFit } from "./alternatives.js";
import { extractComposition } from "./extractComposition.js";
import { parseComposition } from "./parseComposition.js";
import { htmlToText } from "./productPage.js";
import { scoreItem } from "./score.js";
import { colourWords, styleTokens } from "./styleWords.js";

export interface CatalogBrand {
  name: string;
  /** Shop domain; its Shopify feed lives at https://<domain>/products.json. */
  domain: string;
  /** Independent rating shown with each pick. */
  rating: { label: string; by: string; url: string };
  /** Used when a product doesn't say who it's for (e.g. a women's-only label). */
  defaultFit?: Fit;
}

/** Brands rated "Good" or "Great" by Good On You (checked Dec 2026) that publish a product feed. */
export const CATALOG_BRANDS: CatalogBrand[] = [
  { name: "MUD Jeans", domain: "mudjeans.eu", rating: goy("Great", "mud-jeans") },
  { name: "Kowtow", domain: "kowtowclothing.com", rating: goy("Great", "kowtow"), defaultFit: "women" },
  { name: "People Tree", domain: "peopletree.co.uk", rating: goy("Great", "people-tree"), defaultFit: "women" },
  { name: "Girlfriend Collective", domain: "girlfriend.com", rating: goy("Good", "girlfriend-collective"), defaultFit: "women" },
  { name: "Lucy & Yak", domain: "lucyandyak.com", rating: goy("Good", "lucy-and-yak") },
  { name: "Kotn", domain: "kotn.com", rating: goy("Good", "kotn") },
  { name: "PACT", domain: "wearpact.com", rating: goy("Good", "pact") },
  { name: "Outerknown", domain: "outerknown.com", rating: goy("Good", "outerknown") },
  { name: "Tentree", domain: "tentree.com", rating: goy("Good", "tentree") },
  { name: "Colorful Standard", domain: "colorfulstandard.com", rating: goy("Good", "colorful-standard") },
];

function goy(label: "Good" | "Great", slug: string) {
  return { label, by: "Good On You", url: `https://directory.goodonyou.eco/brand/${slug}` };
}

/** One product as stored in public/catalog.json. Short keys keep the file small. */
export interface CatalogItem {
  /** Index into the catalogue's brand list. */
  b: number;
  /** Product title. */
  n: string;
  /** Garment type. */
  c: Category;
  /** Who it's cut for. */
  f: Fit;
  /** Fibre composition as written by the shop. */
  m: string;
  /** Fibre score, 0–100, from the same engine as the user's item. */
  s: number;
  /** Product page. */
  u: string;
  /** Photo (Shopify CDN, sized for a card). */
  i?: string;
  /** Style text: product type and useful tags, for matching. */
  t: string;
  /** Colour families, e.g. ["cream"]. */
  k?: string[];
}

export interface Catalog {
  built: string;
  brands: CatalogBrand[];
  items: CatalogItem[];
}

/** The parts of a Shopify products.json entry we use. */
export interface ShopifyProduct {
  title: string;
  handle: string;
  body_html?: string | null;
  product_type?: string;
  tags?: string[] | string;
  options?: { name: string; values: string[] }[];
  images?: { src: string }[];
  variants?: { available?: boolean; price?: string }[];
}

export type SkipReason = "not clothing" | "no composition" | "unreadable composition" | "sold out";

/** What became of each product, so the build can report coverage. */
export type Converted = { item: CatalogItem } | { skip: SkipReason; needsPage?: boolean };

/**
 * Turn one feed product into a catalogue item. `pageComposition` is the composition
 * read from the product's own web page, for shops that don't put it in the feed.
 */
export function toCatalogItem(
  brandIndex: number,
  brand: CatalogBrand,
  p: ShopifyProduct,
  pageComposition?: string | null,
): Converted {
  const tags = (Array.isArray(p.tags) ? p.tags : (p.tags ?? "").split(",")).map((t) => t.trim()).filter(Boolean);
  const type = p.product_type ?? "";
  // The title says most; then the shop's own tags ("Jeans"), then its broader product type ("Pants").
  const category = guessCategory(p.title) ?? guessCategory(usefulTags(tags).join(" ")) ?? guessCategory(type);
  if (!category || NOT_CLOTHING.test(`${p.title} ${type}`)) return { skip: "not clothing" };
  if (p.variants && p.variants.length > 0 && !p.variants.some((v) => v.available !== false)) return { skip: "sold out" };

  const bodyText = htmlToText(p.body_html ?? "");
  const composition =
    extractComposition(bodyText) ?? extractComposition(tags.join("\n")) ?? (pageComposition || null);
  if (!composition) return { skip: "no composition", needsPage: pageComposition === undefined };

  const parsed = parseComposition(composition);
  // The percentages as printed must add up to about 100% per part: a composition read only in part
  // ("33% recycled cotton." from a longer list) would otherwise be scaled up and over-scored.
  // A label with several parts (shell, lining) adds up to 100% per part.
  const printed = parsed.fibres.reduce((sum, f) => sum + f.labelPercent, 0);
  const parts = Math.max(1, Math.round(printed / 100));
  if (parsed.fibres.length === 0 || parsed.unknown.length > 0 || Math.abs(printed - 100 * parts) > 3 * parts)
    return { skip: "unreadable composition" };
  const result = scoreItem(parsed.fibres);
  if (!result) return { skip: "unreadable composition" };

  const url = `https://${brand.domain}/products/${p.handle}`;
  const fitText = `${p.title} ${type} ${tags.join(" ")} ${p.handle.replace(/-/g, " ")}`;
  const fit = guessFitFromText(url, fitText) ?? brand.defaultFit ?? "unisex";
  const colourOption = p.options?.find((o) => /colou?r/i.test(o.name))?.values?.[0] ?? "";
  const colours = colourWords(`${p.title} ${colourOption}`);
  const image = p.images?.[0]?.src;

  return {
    item: {
      b: brandIndex,
      n: cleanTitle(p.title),
      c: category,
      f: fit,
      m: composition.replace(/\s*\n\s*/g, ". "),
      s: result.materialScore,
      u: url,
      ...(image ? { i: sizedImage(image) } : {}),
      t: [type, ...usefulTags(tags), ...descriptionStyle(bodyText)].join(" ").slice(0, 300),
      ...(colours.size ? { k: [...colours] } : {}),
    },
  };
}

/** Underwear, accessories and the like: not things the site grades. */
const NOT_CLOTHING =
  /\b(neck ?warmer|headband|glove|gloves|mitten|mittens|gift ?card|bag|tote|backpack|hat|cap|beanie|scarf|sock|socks|underwear|brief|briefs|boxer|boxers|thong|bralette|bikini|swim|mask|blanket|towel|candle|bottle|mug|sticker|poster|patch|repair|insurance|shipping|sample)\b/i;

/** Tags that describe the product (fit, style, collection), not shop bookkeeping. */
export function usefulTags(tags: string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    let t = raw.trim();
    const m = t.match(/^(collection|filter_fit|fit|style|type|category|silhouette|length|neckline|sleeve)[:_](.+)$/i);
    if (m) t = m[2];
    else if (t.includes(":") || t.includes("_")) continue;
    if (/\d/.test(t) || t.length > 28 || t.length < 3) continue;
    if (/^[A-Z0-9 -]+$/.test(t) && t.length > 4) continue; // shouting codes like "NRC MARCH"
    if (BOOKKEEPING.test(t)) continue;
    out.push(t.toLowerCase());
  }
  return [...new Set(out)];
}

/** Tags shops use for their own housekeeping rather than to describe the product. */
const BOOKKEEPING = /\b(sale|preorder|pre-order|season|holiday|review|active|new in|new arrival|bestseller|gift|exclude|hidden|sync|outlet|archive|clearance|promo|discount|bundle|restock)\b/i;

/** Like guessFit, but also counts "women" and "men" anywhere in tags and titles. */
function guessFitFromText(url: string, text: string): Fit | undefined {
  const words = new Set(text.toLowerCase().split(/[^a-z]+/));
  const women = ["women", "womens", "woman", "ladies", "female"].some((w) => words.has(w));
  const men = ["men", "mens", "man", "male"].some((w) => words.has(w));
  if (words.has("unisex") || (women && men)) return "unisex";
  if (women) return "women";
  if (men) return "men";
  return guessFit(url, text);
}

/** Shopify's CDN resizes on request; 600px is plenty for a card. */
function sizedImage(src: string): string {
  const url = src.startsWith("//") ? `https:${src}` : src;
  return url.includes("?") ? `${url}&width=600` : `${url}?width=600`;
}

/**
 * The hand-picked pieces in data/alternatives.ts, as catalogue items, so brands
 * without a product feed (Armedangels, Patagonia, Pure Waste, Nudie) are included.
 * Their brands are appended after `firstBrandIndex`.
 */
export function curatedItems(firstBrandIndex: number): { brands: CatalogBrand[]; items: CatalogItem[] } {
  const brands: CatalogBrand[] = [];
  const items: CatalogItem[] = [];
  for (const alt of ALTERNATIVES) {
    let b = brands.findIndex((x) => x.name === alt.brand);
    if (b < 0) {
      brands.push({ name: alt.brand, domain: new URL(alt.url).hostname, rating: alt.rating });
      b = brands.length - 1;
    }
    const parsed = parseComposition(alt.composition);
    const result = scoreItem(parsed.fibres);
    if (!result) continue;
    const colours = colourWords(alt.name);
    items.push({
      b: firstBrandIndex + b,
      n: alt.name,
      c: alt.category,
      f: alt.fit,
      m: alt.composition,
      s: result.materialScore,
      u: alt.url,
      ...(alt.image ? { i: alt.image } : {}),
      t: (alt.tags ?? []).join(" "),
      ...(colours.size ? { k: [...colours] } : {}),
    });
  }
  return { brands, items };
}

/** Shop titles carry sale notes ("Sun Shirt - FINAL SALE"); keep the product's name. */
export function cleanTitle(title: string): string {
  return title.replace(/\s*[-–|]\s*(final sale|sale|last chance|online exclusive)\s*$/i, "").trim();
}

/** Words that describe how a piece looks, as product descriptions use them. */
const STYLE_VOCAB = new Set(
  (
    "mini midi maxi wrap slip sequin satin lace floral stripe check plaid knit ribbed rib cable denim jean cargo wide " +
    "straight slim skinny loose oversized crop sleeveless puff collar button pleat pleated tiered smock smocked shirred " +
    "ruffle frill crew turtleneck hoodie zip quilted padded corduroy jersey fleece poplin twill velvet sheer broderie " +
    "halter strappy bodycon flare flared bootcut mom boyfriend utility trench bomber blazer cardigan vest tank cami " +
    "longline balloon tie belted drawstring tailored"
  ).split(" "),
);

/** Style words from a product description, e.g. "a tiered midi dress with puff sleeves" → tiered midi puff. */
export function descriptionStyle(text: string): string[] {
  const out = new Set<string>();
  for (const w of styleTokens(text.slice(0, 1500))) if (STYLE_VOCAB.has(w)) out.add(w);
  return [...out].slice(0, 12);
}
