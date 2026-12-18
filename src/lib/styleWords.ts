/**
 * Turns product text ("Shaped broderie blouse", ".../housut/collegehousut/...") into
 * style words the recommender can compare. Synonyms and the Finnish/Swedish/German
 * words shops put in their links are folded into one English word, and plurals are
 * made singular, so "eyelet blouses" and "broderie blouse" share both their words.
 */

/** Synonyms and shop-link words, folded together. */
export const SAME_AS: Record<string, string> = {
  // trousers
  pants: "trouser",
  pant: "trouser",
  housut: "trouser",
  byxor: "trouser",
  hosen: "trouser",
  sweatpants: "sweatpant",
  sweatpant: "sweatpant",
  joggers: "sweatpant",
  jogger: "sweatpant",
  joggingbyxor: "sweatpant",
  collegehousut: "sweatpant",
  trackpants: "sweatpant",
  college: "sweatpant",
  trackpant: "sweatpant",
  chinos: "chino",
  // tops and shirts
  puserot: "blouse",
  paitapuserot: "blouse",
  blusar: "blouse",
  blusen: "blouse",
  tshirt: "tee",
  "t-shirt": "tee",
  "t-shirts": "tee",
  tshirts: "tee",
  "t-paidat": "tee",
  "t-paita": "tee",
  camisole: "cami",
  singlet: "tank",
  vest: "tank",
  // knitwear
  jumper: "sweater",
  pullover: "sweater",
  neuleet: "sweater",
  knitted: "knit",
  knitwear: "knit",
  cardi: "cardigan",
  // sweats
  hoody: "hoodie",
  hooded: "hoodie",
  hupparit: "hoodie",
  crewneck: "crew",
  // dresses and skirts
  mekot: "dress",
  hameet: "skirt",
  kleider: "dress",
  // jeans
  farkut: "jean",
  jeans: "jean",
  denim: "jean",
  // outerwear
  takit: "jacket",
  raincoat: "rain",
  waterproof: "rain",
  anorak: "rain",
  parka: "coat",
  overcoat: "coat",
  // activewear
  tights: "legging",
  leggings: "legging",
  // details
  embroidered: "broderie",
  embroidery: "broderie",
  eyelet: "broderie",
  anglaise: "broderie",
  broderie: "broderie",
  puff: "puff",
  puffed: "puff",
  balloon: "puff",
  stripe: "stripe",
  striped: "stripe",
  stripes: "stripe",
  pinstripe: "stripe",
  oversize: "oversized",
  baggy: "loose",
  relaxed: "loose",
  boxy: "loose",
  wideleg: "wide",
  flared: "flare",
  cropped: "crop",
  sleeveless: "sleeveless",
  longsleeve: "long",
};

/** Words that say nothing about the style. */
export const STOP = new Set([
  "the", "and", "with", "for", "from", "made", "new", "our", "your", "you", "this", "that", "its",
  "women", "womens", "woman", "men", "mens", "man", "unisex", "kids", "ladies",
  "organic", "recycled", "cotton", "linen", "wool", "hemp", "tencel", "lyocell", "polyester", "nylon", "viscose",
  "sale", "fit", "size", "sizes", "pack", "set", "edition", "collection", "classic", "essential", "everyday", "basic",
  "vaatteet", "naisten", "miesten", "dam", "herr", "damen", "herren", "products", "product", "shop", "html",
]);

/** Colour words, folded into families so "ecru" matches "cream". */
export const COLOURS: Record<string, string> = {
  black: "black", noir: "black", jet: "black", onyx: "black", charcoal: "grey",
  white: "white", ivory: "cream", cream: "cream", ecru: "cream", natural: "cream", oat: "cream", oatmeal: "cream", bone: "cream", off: "cream",
  grey: "grey", gray: "grey", heather: "grey", melange: "grey", silver: "grey", slate: "grey",
  blue: "blue", navy: "navy", indigo: "blue", cobalt: "blue", sky: "blue", azure: "blue",
  red: "red", burgundy: "red", wine: "red", cherry: "red", rust: "orange",
  pink: "pink", rose: "pink", blush: "pink", lilac: "purple", lavender: "purple", purple: "purple", plum: "purple",
  green: "green", olive: "green", khaki: "green", sage: "green", moss: "green", forest: "green", mint: "green",
  brown: "brown", chocolate: "brown", camel: "brown", tan: "brown", beige: "beige", sand: "beige", taupe: "beige", stone: "beige",
  yellow: "yellow", mustard: "yellow", lemon: "yellow", orange: "orange", terracotta: "orange",
};

/** Style words in a piece of text, as a list (duplicates kept, for term counts). */
export function styleTokens(text: string): string[] {
  const out: string[] = [];
  const cleaned = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bt[\s-]?shirts?\b/g, "tshirt")
    .replace(/\bwide[\s-]leg\b/g, "wideleg")
    .replace(/\blong[\s-]sleeves?d?\b/g, "longsleeve");
  for (const raw of cleaned.split(/[^a-z-]+/)) {
    for (const part of raw.includes("-") && !SAME_AS[raw] ? raw.split("-") : [raw]) {
      const w = part.replace(/^-+|-+$/g, "");
      if (w.length < 3 || STOP.has(w) || COLOURS[w]) continue;
      out.push(SAME_AS[w] ?? singular(w));
    }
  }
  return out;
}

/** Colour families named in a piece of text. */
export function colourWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().split(/[^a-z]+/)) if (COLOURS[w]) out.add(COLOURS[w]);
  return out;
}

function singular(w: string): string {
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith("sses") || w.endsWith("xes")) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) return w.slice(0, -1);
  return w;
}
