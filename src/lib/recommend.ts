/**
 * "The swap" recommender: given the piece being checked, find real products that
 * look like it but are made of better fibres.
 *
 * Content-based retrieval in three steps:
 *  1. Filter: same garment type, cut for the same person (or unisex), and a fibre
 *     score at least MIN_GAIN points higher than the piece.
 *  2. Rank by TF-IDF cosine similarity between style words — the product name and
 *     the shop link's folders for the piece; title, product type and tags for each
 *     catalogue item. Rare words ("broderie", "cargo") count far more than common
 *     ones ("top"), which is what makes a match look alike rather than just be the
 *     same type. Matching colour adds a small bonus; fibre gain breaks ties.
 *  3. Diversify: at most one pick per brand, so the three picks aren't one shop.
 *
 * Everything runs in the browser in a few milliseconds over a few thousand items.
 */
import type { Category, Fit } from "../data/alternatives.js";
import type { Catalog, CatalogBrand, CatalogItem } from "./catalog.js";
import { colourWords, linkStemWords, styleTokens } from "./styleWords.js";

export const MIN_GAIN = 5;
/** Never suggest a piece graded below C: a swap from E to D isn't worth buying for. */
export const MIN_PICK_SCORE = 50;
/** When the piece's fibres are unknown, only suggest pieces graded B or better. */
export const MIN_UNKNOWN_SCORE = 65;
/** Similarity at or above this counts as "same look". Tuned on reports/recommender.md. */
export const CLOSE = 0.3;
/** Below this a piece shares almost no style with the query: shown only to reach three picks. */
const MIN_SIMILARITY = 0.15;
const COLOUR_BONUS = 0.08;

export interface Query {
  category: Category;
  fit?: Fit | "";
  /** The piece's fibre score, or null when its fibres couldn't be read. */
  fibreScore: number | null;
  /** Product name, if a link was read. */
  name?: string;
  /** Product link; its folders often name the style ("…/collegehousut/…"). */
  url?: string;
}

export interface Pick {
  item: CatalogItem;
  brand: CatalogBrand;
  similarity: number;
  gain: number;
  /** Style words the pick shares with the piece, to explain the match. */
  shared: string[];
}

export class Recommender {
  private readonly idf = new Map<string, number>();
  private readonly vectors: Map<string, number>[];

  constructor(private readonly catalog: Catalog) {
    const docs = catalog.items.map((item) => styleTokens(`${item.n} ${item.n} ${item.t}`));
    const df = new Map<string, number>();
    for (const doc of docs) for (const w of new Set(doc)) df.set(w, (df.get(w) ?? 0) + 1);
    const n = docs.length;
    for (const [w, d] of df) this.idf.set(w, Math.log((n + 1) / (d + 1)) + 1);
    this.vectors = docs.map((doc) => this.vectorise(doc));
  }

  get size(): number {
    return this.catalog.items.length;
  }

  recommend(query: Query, k = 6): { picks: Pick[]; close: boolean } {
    const text = `${query.name ?? ""} ${query.name ?? ""} ${linkWords(query.url)} ${linkStemWords(query.url)}`;
    const q = this.vectorise(styleTokens(text));
    const qColours = colourWords(text);

    const scored: Pick[] = [];
    this.catalog.items.forEach((item, i) => {
      if (item.c !== query.category) return;
      if (!fitsFor(item.f, query.fit)) return;
      if (query.fibreScore === null ? item.s < MIN_UNKNOWN_SCORE : item.s < MIN_PICK_SCORE) return;
      const gain = query.fibreScore === null ? 0 : item.s - query.fibreScore;
      if (query.fibreScore !== null && gain < MIN_GAIN) return;
      const { cosine, shared } = dot(q, this.vectors[i]);
      const colour = item.k?.some((c) => qColours.has(c)) ? COLOUR_BONUS : 0;
      scored.push({ item, brand: this.catalog.brands[item.b], similarity: cosine + colour, gain, shared });
    });
    // Similarity first; among equally similar pieces, the better-made one.
    scored.sort((a, b) => b.similarity - a.similarity || b.item.s - a.item.s);

    // Variety: first the best match from each brand, then second matches, then (only to reach
    // three picks) pieces that share no style words at all.
    const picks: Pick[] = [];
    const perBrand = new Map<number, number>();
    for (const round of [1, 2]) {
      for (const p of scored) {
        if (picks.length === k) break;
        if (picks.includes(p) || (perBrand.get(p.item.b) ?? 0) >= round) continue;
        if (picks.some((x) => sameProduct(x.item, p.item))) continue;
        if (q.size > 0 && p.similarity < MIN_SIMILARITY) continue;
        perBrand.set(p.item.b, (perBrand.get(p.item.b) ?? 0) + 1);
        picks.push(p);
      }
    }
    for (const p of scored) {
      if (picks.length >= Math.min(3, k)) break;
      if (!picks.includes(p) && !picks.some((x) => x.item.b === p.item.b)) picks.push(p);
    }
    const hasStyle = q.size > 0;
    return { picks, close: !hasStyle || (picks[0]?.similarity ?? 0) >= CLOSE };
  }

  private vectorise(tokens: string[]): Map<string, number> {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, count] of tf) {
      const w = (1 + Math.log(count)) * (this.idf.get(t) ?? 0);
      if (w > 0) {
        v.set(t, w);
        norm += w * w;
      }
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  }
}

function dot(a: Map<string, number>, b: Map<string, number>): { cosine: number; shared: string[] } {
  let sum = 0;
  const shared: string[] = [];
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, w] of small) {
    const other = big.get(t);
    if (other) {
      sum += w * other;
      shared.push(t);
    }
  }
  return { cosine: sum, shared };
}

/** Colourways of one product ("Marble Ava Mini Dress", "Gumdrop Ava Mini Dress") count once. */
function sameProduct(a: CatalogItem, b: CatalogItem): boolean {
  if (a.b !== b.b) return false;
  const wa = new Set(styleTokens(a.n.replace(/\s[-–|]\s.*$/, "")));
  const wb = new Set(styleTokens(b.n.replace(/\s[-–|]\s.*$/, "")));
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / Math.max(1, Math.min(wa.size, wb.size)) >= 0.75;
}

export function fitsFor(pick: Fit, wanted: Fit | "" | undefined): boolean {
  return !wanted || pick === "unisex" || wanted === "unisex" || pick === wanted;
}

/** The words in a product link's path: "/fi/vaatteet/housut/collegehousut/cargo-stripe-trousers-332" → "housut collegehousut cargo stripe trousers". */
export function linkWords(url?: string): string {
  if (!url) return "";
  try {
    return new URL(url).pathname.replace(/[/_.-]+/g, " ");
  } catch {
    return "";
  }
}

let catalogLoading: Promise<Catalog | null> | null = null;
let recommenderLoading: Promise<Recommender | null> | null = null;

/** Loads public/catalog.json once per visit. Resolves to null if it isn't there. */
export function loadCatalog(): Promise<Catalog | null> {
  catalogLoading ??= fetch("/catalog.json")
    .then((res) => (res.ok ? (res.json() as Promise<Catalog>) : null))
    .then((catalog) => (catalog && catalog.items.length > 0 ? catalog : null))
    .catch(() => null);
  return catalogLoading;
}

/** The recommender over the full catalogue, built once. */
export function loadRecommender(): Promise<Recommender | null> {
  recommenderLoading ??= loadCatalog().then((catalog) => (catalog ? new Recommender(catalog) : null));
  return recommenderLoading;
}

/** Only grade B or better makes the lookbook. */
const MIN_LOOKBOOK = 65;

/**
 * A lookbook selection: in each garment type, the best-scoring pieces (B or better) with a photo,
 * one per brand, alternating women's and men's so both are shown.
 */
export function lookbookPicks(catalog: Catalog, perCategory = 4): CatalogItem[] {
  const out: CatalogItem[] = [];
  const categories = [...new Set(catalog.items.map((i) => i.c))];
  for (const c of categories) {
    const pool = catalog.items.filter((i) => i.c === c && i.i && i.s >= MIN_LOOKBOOK).sort((a, b) => b.s - a.s);
    const brands = new Set<number>();
    const picked: CatalogItem[] = [];
    for (const want of ["women", "men", "unisex", "women", "men", "unisex", "women", "men"] as const) {
      const next = pool.find((i) => !brands.has(i.b) && (i.f === want || (want !== "unisex" && i.f === "unisex")));
      if (!next) continue;
      brands.add(next.b);
      picked.push(next);
      if (picked.length === perCategory) break;
    }
    out.push(...picked);
  }
  return out;
}
