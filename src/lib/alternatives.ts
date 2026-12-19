import { ALTERNATIVES, type Alternative, type Category, type Fit } from "../data/alternatives.js";
import { linkStemWords } from "./styleWords.js";
import { parseComposition } from "./parseComposition.js";
import { gradeFor, scoreItem, type Grade } from "./score.js";

export interface ScoredAlternative extends Alternative {
  fibreScore: number;
  grade: Grade;
}

/** Score every alternative once, with the same engine used for the user's item. */
const SCORED: ScoredAlternative[] = ALTERNATIVES.map((alt) => {
  const result = scoreItem(parseComposition(alt.composition).fibres);
  if (!result) throw new Error(`Alternative "${alt.id}" has a composition the parser can't read.`);
  return { ...alt, fibreScore: result.materialScore, grade: gradeFor(result.materialScore) };
});

export interface SwapContext {
  /** Who the piece being checked is for, when known. */
  fit?: Fit | "";
  /** Its product name, used to prefer picks of the same style ("blouse" → blouses). */
  name?: string;
  /** Its product link. The folders often name the style too (".../collegehousut/..."). */
  url?: string;
}

/** The product name plus the words in its link's path, for style matching. */
function describe(context: SwapContext): string {
  let path = "";
  try {
    if (context.url) path = new URL(context.url).pathname.replace(/[\/_-]/g, " ");
  } catch {
    /* ignore a broken link */
  }
  return `${context.name ?? ""} ${path}`;
}

/**
 * Picks in the same category whose fibres score at least `margin` points higher than
 * the item being checked. Picks cut for someone else are left out (a women's blouse
 * never gets a men's shirt), then the closest in style come first, then the best scores.
 * Brand transparency isn't compared because most small brands aren't in the index.
 */
export function betterAlternatives(
  category: Category,
  itemFibreScore: number,
  context: SwapContext = {},
  margin = 5,
): ScoredAlternative[] {
  const words = styleWords(describe(context));
  return SCORED.filter(
    (a) => a.category === category && a.fibreScore >= itemFibreScore + margin && fitsFor(a.fit, context.fit),
  )
    .map((a) => ({ a, similarity: similarity(a, words), sameFit: a.fit === context.fit ? 1 : 0 }))
    .sort((x, y) => y.similarity - x.similarity || y.sameFit - x.sameFit || y.a.fibreScore - x.a.fibreScore)
    .map(({ a }) => a);
}

/** Picks that share at least this many style words count as a close match. */
export const CLOSE_MATCH = 2;

/**
 * The swap shown under a result. With a product name, only close matches are kept
 * ("broderie blouse" → broderie blouses), so the swap really looks like the piece.
 * `close` is false when nothing on the list is that similar.
 */
export function swapsFor(
  category: Category,
  itemFibreScore: number,
  context: SwapContext = {},
): { picks: ScoredAlternative[]; close: boolean } {
  const ranked = betterAlternatives(category, itemFibreScore, context);
  if (!context.name) return { picks: ranked.slice(0, 3), close: true };
  const words = styleWords(describe(context));
  const close = ranked.filter((a) => similarity(a, words) >= CLOSE_MATCH);
  return close.length > 0 ? { picks: close.slice(0, 3), close: true } : { picks: ranked.slice(0, 1), close: false };
}

/** The better version of a fibre to search for. */
const BETTER_FIBRE: Record<string, string> = {
  cotton: "organic cotton",
  polyester: "recycled polyester",
  nylon: "recycled nylon",
  acrylic: "wool",
  wool: "recycled wool",
  cashmere: "recycled cashmere",
  viscose: "lyocell",
  "bamboo-viscose": "lyocell",
  modal: "lyocell",
  cupro: "lyocell",
  elastane: "organic cotton",
  polyurethane: "organic cotton",
  silk: "lyocell",
};

/**
 * A shopping search for the same style in a better fibre, e.g.
 * "women's shaped broderie blouse organic cotton". Used when our list has nothing close.
 */
export function similarSearchUrl(name: string, fit: Fit | "" | undefined, leadMaterialId?: string): string {
  const who = fit === "women" ? "women's " : fit === "men" ? "men's " : "";
  const fibre = (leadMaterialId && BETTER_FIBRE[leadMaterialId]) ?? "organic";
  const style = name
    .toLowerCase()
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !["women", "womens", "men", "mens", "the", "and", "with"].includes(w))
    .slice(0, 6)
    .join(" ");
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${who}${style} ${fibre}`.trim())}`;
}

function fitsFor(pick: Fit, wanted: Fit | "" | undefined): boolean {
  return !wanted || pick === "unisex" || wanted === "unisex" || pick === wanted;
}

/** Shared style words between the product name and a pick's name and tags. */
function similarity(alt: Alternative, words: Set<string>): number {
  if (words.size === 0) return 0;
  const theirs = styleWords([alt.name, ...(alt.tags ?? [])].join(" "));
  let shared = 0;
  for (const w of words) if (theirs.has(w)) shared++;
  return shared;
}

/** Synonyms folded together so "eyelet" matches "broderie" and "jumper" matches "sweater". */
const SAME_AS: Record<string, string> = {
  pants: "trouser",
  pant: "trouser",
  housut: "trouser",
  sweatpants: "sweatpant",
  joggers: "sweatpant",
  jogger: "sweatpant",
  collegehousut: "sweatpant",
  trackpants: "sweatpant",
  college: "sweatpant",
  puserot: "blouse",
  paitapuserot: "blouse",
  embroidered: "broderie",
  embroidery: "broderie",
  eyelet: "broderie",
  anglaise: "broderie",
  jumper: "sweater",
  pullover: "sweater",
  tshirt: "tee",
  "t-shirt": "tee",
  tights: "leggings",
  raincoat: "rain",
  waterproof: "rain",
  puff: "puff",
  balloon: "puff",
};

const STOP = new Set(["the", "and", "with", "of", "in", "a", "for", "women", "womens", "men", "mens", "made", "organic", "cotton"]);

function styleWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z-]+/)) {
    const w = raw.replace(/^-+|-+$/g, "");
    if (w.length < 3 || STOP.has(w)) continue;
    out.add(SAME_AS[w] ?? w.replace(/s$/, ""));
  }
  return out;
}

export function alternativesFor(category: Category): ScoredAlternative[] {
  return SCORED.filter((a) => a.category === category);
}

const CATEGORY_WORDS: [Category, string[]][] = [
  // Order matters: "t-shirt" before "shirt", "sweatshirt" and "fleece" before "jacket".
  ["tee", ["t-shirt", "t shirt", "tshirt", "tee", "tank top", "top", "camisole", "polo"]],
  ["hoodie", ["hoodie", "hooded sweatshirt", "sweatshirt", "fleece", "zip-up"]],
  ["jeans", ["jeans", "jean", "denim"]],
  ["activewear", ["leggings", "legging", "tights", "sports bra", "running", "workout", "yoga"]],
  ["trousers", ["trousers", "trouser", "pants", "chinos", "chino", "cargo", "joggers", "jogger", "sweatpants", "track pants", "culottes", "shorts"]],
  ["dress", ["dress", "skirt", "jumpsuit"]],
  ["sweater", ["sweater", "jumper", "knit", "cardigan", "pullover", "turtleneck"]],
  ["jacket", ["jacket", "coat", "parka", "blazer", "puffer", "anorak", "raincoat", "trench", "gilet", "vest"]],
  ["shirt", ["shirt", "blouse", "overshirt"]],
];

/**
 * Words shops put in their links, in the languages of the shops people here use most
 * (Finnish, Swedish, German, Dutch, French, Spanish, Italian). Checked when the
 * product name alone doesn't say what the piece is.
 */
const LINK_WORDS: [Category, string[]][] = [
  ["tee", ["t-paidat", "t-paita", "t-shirts", "toppit", "topit", "tops", "linnut"]],
  ["hoodie", ["hupparit", "huppari", "collegepaidat", "hoodies", "sweatshirts"]],
  ["jeans", ["farkut", "jeans", "denim"]],
  ["trousers", ["housut", "collegehousut", "byxor", "hosen", "broeken", "pantalons", "pantalones", "pantaloni", "trousers", "pants"]],
  ["dress", ["mekot", "hameet", "klanningar", "kjolar", "kleider", "rocke", "jurken", "robes", "vestidos", "dresses", "skirts"]],
  ["sweater", ["neuleet", "villapaidat", "trojor", "stickat", "pullover", "knitwear"]],
  ["jacket", ["takit", "jackor", "jacken", "jassen", "vestes", "chaquetas", "jackets", "coats"]],
  ["shirt", ["puserot", "kauluspaidat", "paitapuserot", "blusar", "blusen", "blouses", "shirts", "chemises", "camisas"]],
  ["activewear", ["urheiluvaatteet", "treenivaatteet", "sportswear", "activewear"]],
];

/** Guess the garment type from a product link's path, e.g. ".../housut/..." → "trousers". */
export function guessCategoryFromUrl(url: string): Category | null {
  let segments: string[];
  try {
    segments = new URL(url).pathname.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split("/");
  } catch {
    return null;
  }
  // The most specific folder is the last one, so read the path from the end.
  for (const segment of segments.reverse()) {
    for (const [category, words] of LINK_WORDS) if (words.includes(segment)) return category;
  }
  // Compound product names in the slug: "paljettiminimekko" → sequin mini dress.
  return guessCategory(linkStemWords(url));
}

/** Guess the garment type from a product name, e.g. "Relaxed Fit Linen Shirt" → "shirt". */
export function guessCategory(productName: string): Category | null {
  const text = productName.toLowerCase();
  for (const [category, words] of CATEGORY_WORDS) {
    if (words.some((w) => new RegExp(`\\b${w.replace("-", "[- ]?")}(s|es)?\\b`).test(text))) return category;
  }
  return null;
}

const WOMEN_WORDS = ["women", "womens", "woman", "ladies", "lady", "female", "girls", "dam", "damen", "dames", "naiset", "nais", "naisten", "femme", "femmes", "mujer", "donna", "kvinna", "kvinner", "dame"];
const MEN_WORDS = ["men", "mens", "man", "male", "herr", "herren", "heren", "miehet", "miesten", "homme", "hommes", "hombre", "uomo", "herre"];
/** Shops that only sell women's clothes. */
const WOMEN_ONLY_SHOPS = ["ginatricot.com", "monki.com", "stories.com", "na-kd.com", "bikbok.com", "nelly.com"];
/** Garments that are almost always cut for women. */
const WOMEN_GARMENTS = ["blouse", "dress", "skirt", "bra", "bikini", "camisole", "bodysuit"];

/**
 * Guess who a piece is cut for from its link, name and any gender the page states.
 * Returns undefined when there's no clear sign, so every pick stays available.
 */
export function guessFit(url: string, name = "", statedGender = ""): Fit | undefined {
  const stated = statedGender.toLowerCase();
  if (/\bunisex\b/.test(stated)) return "unisex";
  if (/\b(female|women|woman)\b/.test(stated)) return "women";
  if (/\b(male|men|man)\b/.test(stated)) return "men";

  let host = "";
  let path = "";
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    path = u.pathname.toLowerCase();
  } catch {
    /* not a URL: fall back to the name */
  }
  if (WOMEN_ONLY_SHOPS.some((shop) => host === shop || host.endsWith(`.${shop}`))) return "women";

  const words = new Set(`${path} ${name.toLowerCase()}`.split(/[^a-z]+/).filter(Boolean));
  const women = WOMEN_WORDS.some((w) => words.has(w));
  const men = MEN_WORDS.some((w) => words.has(w));
  if (women && !men) return "women";
  if (men && !women) return "men";
  if (/\bunisex\b/.test(name.toLowerCase())) return "unisex";
  const garmentText = `${name} ${linkStemWords(url)}`.toLowerCase();
  if (WOMEN_GARMENTS.some((g) => new RegExp(`\\b${g}s?\\b`).test(garmentText))) return "women";
  return undefined;
}
