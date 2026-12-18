import { MATERIALS, type Material } from "../data/materials.js";

export interface FibreShare {
  material: Material;
  /** Percentage after normalising so known fibres add up to 100. */
  percent: number;
  /** Percentage exactly as written on the label. */
  labelPercent: number;
}

export interface ParsedComposition {
  fibres: FibreShare[];
  /** Fibre names on the label we don't have data for. */
  unknown: { name: string; percent: number }[];
  warnings: string[];
}

const NUMBER = String.raw`(\d{1,3}(?:[.,]\d+)?)`;
// A fibre name: letters, spaces, hyphens, apostrophes and ® / ™ marks.
const NAME = String.raw`([a-z][a-z\s\-'®™]*)`;

// Aliases sorted longest-first so "organic cotton" wins over "cotton".
const ALIAS_INDEX = MATERIALS.flatMap((material) =>
  material.aliases.map((alias) => ({ alias, material })),
).sort((a, b) => b.alias.length - a.alias.length);

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Find the material a free-text fibre name refers to, e.g. "Organic Cotton (GOTS)". */
export function matchMaterial(name: string): Material | undefined {
  const text = name.toLowerCase().replace(/[™®]/g, "");
  for (const { alias, material } of ALIAS_INDEX) {
    if (new RegExp(`\\b${escapeRegExp(alias)}\\b`).test(text)) return material;
  }
  return undefined;
}

/** Remove section labels like "Shell:" or "Main fabric:" and tidy whitespace. */
function clean(input: string): { text: string; hadSections: boolean } {
  const lower = input.toLowerCase().replace(/[()]/g, " ");
  const sectionPattern = /\b[a-z][a-z ]{1,24}:/g;
  const hadSections = (lower.match(sectionPattern) ?? []).length > 1;
  const text = lower.replace(sectionPattern, " ").replace(/\s+/g, " ").trim();
  return { text, hadSections };
}

function toNumber(raw: string) {
  return Number.parseFloat(raw.replace(",", "."));
}

/**
 * Parse a care-label composition string. Supports both common orders:
 *   "60% cotton, 40% polyester"   and   "Cotton 60% Polyester 40%"
 * plus a bare fibre name ("organic cotton") which is read as 100%.
 */
export function parseComposition(input: string): ParsedComposition {
  const warnings: string[] = [];
  const { text, hadSections } = clean(input);
  if (!text) return { fibres: [], unknown: [], warnings };

  const percentFirst = /^\d/.test(text);
  const pattern = percentFirst
    ? new RegExp(`${NUMBER}\\s*%\\s*${NAME}`, "g")
    : new RegExp(`${NAME}\\s*${NUMBER}\\s*%`, "g");

  const raw: { name: string; percent: number }[] = [];
  for (const match of text.matchAll(pattern)) {
    const [, a, b] = match;
    const name = (percentFirst ? b : a).replace(/\band\b/g, " ").trim();
    const percent = toNumber(percentFirst ? a : b);
    if (name) raw.push({ name, percent });
  }

  // A bare fibre name with no percentages, e.g. "linen".
  if (raw.length === 0) {
    const material = matchMaterial(text);
    if (material && !/\d/.test(text)) {
      warnings.push(`No percentages found, so this is read as 100% ${material.name.toLowerCase()}.`);
      return { fibres: [{ material, percent: 100, labelPercent: 100 }], unknown: [], warnings };
    }
    warnings.push('Couldn\'t read that label. Try a format like "60% cotton, 40% polyester".');
    return { fibres: [], unknown: [], warnings };
  }

  // Merge duplicates (e.g. two parts both containing cotton) and split known from unknown.
  const known = new Map<string, FibreShare>();
  const unknown: { name: string; percent: number }[] = [];
  for (const { name, percent } of raw) {
    const material = matchMaterial(name);
    if (!material) {
      unknown.push({ name, percent });
      continue;
    }
    const existing = known.get(material.id);
    if (existing) existing.labelPercent += percent;
    else known.set(material.id, { material, percent: 0, labelPercent: percent });
  }

  const fibres = [...known.values()];
  const labelTotal = raw.reduce((sum, r) => sum + r.percent, 0);
  const knownTotal = fibres.reduce((sum, f) => sum + f.labelPercent, 0);

  if (hadSections && labelTotal > 101) {
    warnings.push("This label has several parts (like shell and lining). They're combined and weighted equally by percentage.");
  } else if (Math.abs(labelTotal - 100) > 1) {
    warnings.push(`The percentages add up to ${round(labelTotal)}%, not 100%. They've been scaled to fit.`);
  }
  if (unknown.length > 0) {
    const names = unknown.map((u) => `"${u.name}"`).join(", ");
    warnings.push(`No data yet for ${names}, so ${unknown.length === 1 ? "it's" : "they're"} left out of the score.`);
  }

  for (const f of fibres) f.percent = knownTotal > 0 ? round((f.labelPercent / knownTotal) * 100) : 0;
  fibres.sort((a, b) => b.percent - a.percent);

  return { fibres, unknown, warnings };
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}
