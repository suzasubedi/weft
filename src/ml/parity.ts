/** Compare the TypeScript reader with the Python reference on saved cases. */

import type { LabelReader, Reading } from "./reader";

export interface ParityCase {
  id: string;
  text: string;
  sections: Reading["sections"];
  composition: Record<string, number>;
  confidence: number;
  needsReview: boolean;
  entities: [string, string | number, number, number][];
  notes: string[];
}

/** Differences between what TypeScript read and what Python read, empty if they agree. */
export function compare(reader: LabelReader, c: ParityCase): string[] {
  const r = reader.read(c.text);
  const diffs: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const ents = r.entities.map((e) => [e.label, e.value, e.line]);
  if (!same(ents, c.entities.map(([l, v, line]) => [l, v, line]))) diffs.push(`entities ${JSON.stringify(ents)}`);
  r.entities.forEach((e, i) => {
    const want = c.entities[i]?.[3];
    if (want !== undefined && Math.abs(e.confidence - want) > 1e-6) diffs.push(`entity ${i} confidence ${e.confidence} vs ${want}`);
  });
  if (!same(r.sections, c.sections)) diffs.push(`sections ${JSON.stringify(r.sections)}`);
  const keys = new Set([...Object.keys(r.composition), ...Object.keys(c.composition)]);
  for (const k of keys) if (r.composition[k] !== c.composition[k]) diffs.push(`composition ${k}: ${r.composition[k]} vs ${c.composition[k]}`);
  if (Math.abs(r.confidence - c.confidence) > 1e-3) diffs.push(`confidence ${r.confidence} vs ${c.confidence}`);
  if (r.needsReview !== c.needsReview) diffs.push(`needsReview ${r.needsReview}`);
  if (!same(r.notes, c.notes)) diffs.push(`notes ${JSON.stringify(r.notes)} vs ${JSON.stringify(c.notes)}`);
  return diffs;
}
