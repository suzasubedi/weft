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

/**
 * How much each part of a garment counts. The main fabric is most of what you wear and
 * what the garment is judged on; a lining is a thin inner layer, a filling sits inside, and
 * trims are small. Documented on the Methodology page.
 */
export const PART_WEIGHTS: { pattern: RegExp; weight: number; name: string }[] = [
  { pattern: /\b(lining|sleeve lining|pocket lining|inner)\b/, weight: 0.25, name: "lining" },
  { pattern: /\b(filling|padding|insulation|wadding|fill)\b/, weight: 0.5, name: "filling" },
  { pattern: /\b(trim|trims|contrast|rib|ribbing|pocket|pockets|collar|cuffs|embroidery)\b/, weight: 0.1, name: "trim" },
];

function partWeight(label: string): number {
  return PART_WEIGHTS.find((p) => p.pattern.test(label))?.weight ?? 1;
}

/**
 * Fibre and part names in the languages Weft's shoppers meet most (Finnish, Swedish, German,
 * Polish, Spanish, French), turned into English before matching. Finnish words take endings
 * ("puuvillaa"), so those match on the stem. Compounds come first: "luomupuuvilla" is organic cotton.
 */
const TRANSLATIONS: [string, string][] = [
  ["luomupuuvill\\p{L}*|bio-?baumwoll\\p{L}*", "organic cotton"],
  ["merinovill\\p{L}*", "merino wool"],
  ["kierrätet\\p{L}*|återvunn\\p{L}*|recycelt\\p{L}*|recyclé\\p{L}*|reciclad\\p{L}*", "recycled"],
  ["luomu|ekologisk\\p{L}*", "organic"],
  ["puuvill\\p{L}*|bomull|baumwoll\\p{L}*|bawełn\\p{L}*|algodón|algodon|coton", "cotton"],
  ["polyester\\p{L}+|poliester\\p{L}*|poliéster", "polyester"],
  ["elastaan\\p{L}*|elastan|elasthan", "elastane"],
  ["viskoos\\p{L}*|viskos\\p{L}*|wiskoz\\p{L}*", "viscose"],
  ["polyamid\\p{L}*|poliamid\\p{L}*|nailon\\p{L}*", "polyamide"],
  ["akryyl\\p{L}*|akryl|akryl\\p{L}+|acrylique|acrílico", "acrylic"],
  ["villa\\p{L}?|ull|wolle|wełn\\p{L}*|laine|lana", "wool"],
  ["pellava\\p{L}*|leinen|lin|lino", "linen"],
  ["silkki\\p{L}*|siden|seide|soie|seda|jedwab\\p{L}*", "silk"],
  ["kashmir\\p{L}*|kaschmir|cachemire", "cashmere"],
  ["hamppu\\p{L}*|hampa|hanf|chanvre", "hemp"],
  ["modaali\\p{L}*", "modal"],
  ["polyuretaan\\p{L}*", "polyurethane"],
  ["vuori|foder|futter|doublure|forro", "lining"],
  ["päällinen|päällyskangas|yttertyg|obermaterial|tissu principal", "shell"],
  ["täyte|vaddering|füllung|rembourrage", "filling"],
].map(([pattern, english]) => [pattern, english]);

const TRANSLATION_PATTERNS = TRANSLATIONS.map(
  ([pattern, english]) => [new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, "gu"), english] as const,
);

export function toEnglishFibres(text: string): string {
  return TRANSLATION_PATTERNS.reduce((t, [re, english]) => t.replace(re, english), text);
}

/** Split a label into its parts ("Shell: …", "Lining: …") and tidy whitespace. */
function clean(input: string): { segments: { text: string; weight: number }[]; hadSections: boolean } {
  const lower = toEnglishFibres(input.toLowerCase())
    .replace(/[()]/g, " ")
    // "Shell 100% nylon, Lining 100% polyester": mark the parts as sections, as with a colon.
    .replace(/\b(outer shell|shell|lining|filling|padding|insulation|main fabric|body|trim|contrast)\s+(?=\d)/g, "$1: ");
  const sectionPattern = /\b([a-z][a-z ]{1,24}):/g;
  const labels = [...lower.matchAll(sectionPattern)];
  const hadSections = labels.length > 1;
  const tidy = (t: string) => t.replace(/\s+/g, " ").trim();
  if (!hadSections) {
    const text = tidy(lower.replace(sectionPattern, " "));
    return { segments: text ? [{ text, weight: 1 }] : [], hadSections };
  }
  const segments: { text: string; weight: number }[] = [];
  const before = tidy(lower.slice(0, labels[0].index));
  if (/\d\s*%/.test(before)) segments.push({ text: before, weight: 1 });
  labels.forEach((m, i) => {
    const end = i + 1 < labels.length ? labels[i + 1].index : lower.length;
    segments.push({ text: tidy(lower.slice(m.index + m[0].length, end)), weight: partWeight(m[1]) });
  });
  return { segments: segments.filter((seg) => seg.text), hadSections };
}

/** The fibre/percentage pairs in one part of a label. */
function readSegment(input: string): { name: string; percent: number }[] {
  let text = input;
  // Shop pages write prose: "190gsm single jersey made from 60% recycled cotton and 40% recycled
  // polyester". When the words before the first percentage aren't a fibre, they're a lead-in, not
  // a fibre name, so start reading at the first percentage.
  const firstPercent = text.search(/\d{1,3}(?:[.,]\d+)?\s*%/);
  if (firstPercent > 0) {
    const lead = text.slice(0, firstPercent);
    const leadNumber = lead.search(/\d/);
    const beforeNumber = (leadNumber >= 0 ? lead.slice(0, leadNumber) : lead).replace(/[^a-z\s\-']/g, " ").trim();
    const nameFirst = !!matchMaterial(lead.replace(/[^a-z\s\-']/g, " ").trim().split(/\s+/).slice(-3).join(" "));
    if (!nameFirst && !matchMaterial(beforeNumber)) text = text.slice(firstPercent);
  }
  const percentFirst = /^\d/.test(text);
  const pattern = percentFirst
    ? new RegExp(`${NUMBER}\\s*%\\s*${NAME}`, "g")
    : new RegExp(`${NAME}\\s*${NUMBER}\\s*%`, "g");
  const out: { name: string; percent: number }[] = [];
  for (const match of text.matchAll(pattern)) {
    const [, a, b] = match;
    const name = (percentFirst ? b : a).replace(/\band\b/g, " ").trim();
    const percent = toNumber(percentFirst ? a : b);
    if (name) out.push({ name, percent });
  }
  return out;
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
  const { segments, hadSections } = clean(input);
  if (segments.length === 0) return { fibres: [], unknown: [], warnings };
  const text = segments.map((seg) => seg.text).join(" ");

  const raw: { name: string; percent: number; weight: number }[] = [];
  for (const segment of segments) raw.push(...readSegment(segment.text).map((r) => ({ ...r, weight: segment.weight })));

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
  const weighted = new Map<string, number>();
  const unknown: { name: string; percent: number }[] = [];
  for (const { name, percent, weight } of raw) {
    const material = matchMaterial(name);
    if (!material) {
      unknown.push({ name, percent });
      continue;
    }
    const existing = known.get(material.id);
    if (existing) existing.labelPercent += percent;
    else known.set(material.id, { material, percent: 0, labelPercent: percent });
    weighted.set(material.id, (weighted.get(material.id) ?? 0) + percent * weight);
  }

  const fibres = [...known.values()];
  const labelTotal = raw.reduce((sum, r) => sum + r.percent, 0);
  const knownTotal = fibres.reduce((sum, f) => sum + (weighted.get(f.material.id) ?? 0), 0);
  const weightedParts = segments.some((seg) => seg.weight < 1);

  if (hadSections && labelTotal > 101) {
    warnings.push(
      weightedParts
        ? "This label has several parts. The main fabric counts most: a filling counts half as much, a lining a quarter."
        : "This label has several parts (like shell and lining). They're combined by percentage.",
    );
  } else if (Math.abs(labelTotal - 100) > 1) {
    warnings.push(`The percentages add up to ${round(labelTotal)}%, not 100%. They've been scaled to fit.`);
  }
  if (unknown.length > 0) {
    const names = unknown.map((u) => `"${u.name}"`).join(", ");
    warnings.push(`No data yet for ${names}, so ${unknown.length === 1 ? "it's" : "they're"} left out of the score.`);
  }

  for (const f of fibres) f.percent = knownTotal > 0 ? round(((weighted.get(f.material.id) ?? 0) / knownTotal) * 100) : 0;
  fibres.sort((a, b) => b.percent - a.percent);

  return { fibres, unknown, warnings };
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}
