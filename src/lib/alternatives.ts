import { ALTERNATIVES, type Alternative, type Category } from "../data/alternatives.js";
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

/**
 * Picks in the same category whose fibres score at least `margin` points higher than
 * the item being checked, best first. Brand transparency isn't compared because most
 * small brands aren't in the Fashion Transparency Index.
 */
export function betterAlternatives(category: Category, itemFibreScore: number, margin = 5): ScoredAlternative[] {
  return SCORED.filter((a) => a.category === category && a.fibreScore >= itemFibreScore + margin).sort(
    (a, b) => b.fibreScore - a.fibreScore,
  );
}

export function alternativesFor(category: Category): ScoredAlternative[] {
  return SCORED.filter((a) => a.category === category);
}

const CATEGORY_WORDS: [Category, string[]][] = [
  // Order matters: "t-shirt" before "shirt", "sweatshirt" and "fleece" before "jacket".
  ["tee", ["t-shirt", "t shirt", "tshirt", "tee", "tank top", "top", "camisole", "polo"]],
  ["hoodie", ["hoodie", "hooded sweatshirt", "sweatshirt", "fleece", "zip-up"]],
  ["jeans", ["jeans", "jean", "denim"]],
  ["activewear", ["leggings", "legging", "tights", "sports bra", "running", "workout", "yoga", "joggers"]],
  ["dress", ["dress", "skirt", "jumpsuit"]],
  ["sweater", ["sweater", "jumper", "knit", "cardigan", "pullover", "turtleneck"]],
  ["jacket", ["jacket", "coat", "parka", "blazer", "puffer", "anorak", "raincoat", "trench", "gilet", "vest"]],
  ["shirt", ["shirt", "blouse", "overshirt"]],
];

/** Guess the garment type from a product name, e.g. "Relaxed Fit Linen Shirt" → "shirt". */
export function guessCategory(productName: string): Category | null {
  const text = productName.toLowerCase();
  for (const [category, words] of CATEGORY_WORDS) {
    if (words.some((w) => new RegExp(`\\b${w.replace("-", "[- ]?")}\\b`).test(text))) return category;
  }
  return null;
}
