import type { Brand } from "../data/brands.js";
import type { FibreShare } from "./parseComposition.js";
import type { ScoreResult } from "./score.js";

/** One plain sentence per fibre: the main reason for its score. */
const REASONS: Record<string, string> = {
  "organic-linen": "It's flax grown with little water and no pesticides.",
  "organic-hemp": "It's a fast-growing crop that needs little water and no pesticides.",
  "recycled-cotton": "It reuses old cotton instead of growing new.",
  "recycled-wool": "It reuses old wool instead of farming more sheep.",
  "recycled-polyester": "It reuses plastic, but still sheds microplastics.",
  "recycled-nylon": "It reuses old nets and carpets, but still sheds microplastics.",
  lyocell: "It's made from wood in a clean, closed-loop process.",
  "organic-cotton": "It's grown without pesticides and with far less water.",
  linen: "Flax is an easy crop that needs little water.",
  hemp: "It's a hardy crop that needs little water.",
  ramie: "Easy to grow, but turning it into fabric uses chemicals.",
  ecovero: "It's a cleaner viscose, but still a chemical process.",
  modal: "It's a refined viscose that still uses harsh chemicals.",
  polyester: "It's made from oil and sheds microplastics.",
  acrylic: "It's made from oil, uses a lot of energy and sheds a lot.",
  wool: "Sheep farming uses a lot of land and releases methane.",
  cotton: "Regular cotton needs huge amounts of water and pesticides to grow.",
  viscose: "It's made with toxic chemicals and can be linked to deforestation.",
  "bamboo-viscose": "The bamboo goes through the same toxic viscose process.",
  cupro: "It's made with heavy chemicals.",
  nylon: "It's made from oil and takes a lot of energy to produce.",
  silk: "Making it takes a lot of energy.",
  cashmere: "Goat herding is wearing out grasslands.",
  elastane: "It's made from oil and makes clothes hard to recycle.",
  polyurethane: "It's plastic and can't be recycled.",
};

/**
 * A short, plain-language reason for the grade: the fibre that decides it,
 * plus one extra line for a blend penalty or a brand's transparency.
 */
export function whyGrade(fibres: FibreShare[], result: ScoreResult, brand: Brand | null): string {
  const lead = fibres[0];
  const main = result.biggestConcern ?? lead;
  if (!main) return "";

  const name = main.material.name.toLowerCase();
  const reason = REASONS[main.material.id] ?? main.material.note;
  const opener =
    main === lead || main.material.id === lead.material.id
      ? `It's ${main.percent}% ${name}.`
      : `The ${main.percent}% ${name} pulls it down.`;

  const parts = [opener, reason];
  if (result.blendPenalty > 0) {
    parts.push("Mixing plastic and natural fibres also makes it hard to recycle.");
  } else if (brand && result.brandScore !== null) {
    if (result.brandScore < 20) parts.push(`${brand.name} also shares little about how its clothes are made.`);
    else if (result.brandScore >= 50) parts.push(`${brand.name} is fairly open about how its clothes are made, which helps.`);
  }
  return parts.join(" ");
}

export const _reasonIds = Object.keys(REASONS);
