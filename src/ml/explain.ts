import { MATERIALS } from "../data/materials";
import type { Reading } from "./reader";

const NAMES = new Map(MATERIALS.map((m) => [m.id, m.name.toLowerCase()]));
const fibreName = (id: string) => NAMES.get(id) ?? id;

/** Plain-English versions of the assembler's notes. */
export function explainNote(note: string): string {
  const out = explainRaw(note);
  return out.charAt(0).toUpperCase() + out.slice(1);
}

function explainRaw(note: string): string {
  let m = /^(\w+): (\S+) had no readable percentage; inferred (\S+)% from the total$/.exec(note);
  if (m) return `${partPrefix(m[1])}couldn't read the percentage for ${fibreName(m[2])}, so it took the ${m[3]}% left over.`;
  m = /^(\w+): (\S+) was read inconsistently; inferred (\S+)% from the total$/.exec(note);
  if (m) return `${partPrefix(m[1])}the translations disagreed on ${fibreName(m[2])}, so it used ${m[3]}%, which makes the total 100%.`;
  m = /^(\w+): adjusted percentages so they add up to 100$/.exec(note);
  if (m) return `${partPrefix(m[1])}picked the readings that add up to 100%, where OCR gave conflicting numbers.`;
  m = /^(\w+): dropped an unsupported reading of (\S+)$/.exec(note);
  if (m) return `${partPrefix(m[1])}ignored a stray "${fibreName(m[2])}" that appeared only once and broke the total.`;
  if (note.startsWith("no percentage found")) return "No percentage on the label, so the single fibre is read as 100%.";
  return note;
}

function partPrefix(part: string) {
  return part === "main" ? "" : `${part[0].toUpperCase()}${part.slice(1)}: `;
}

/** Why a reading should be checked, in words. Empty when it looks fine. */
export function reviewReasons(r: Reading): string[] {
  const reasons: string[] = [];
  if (Object.keys(r.composition).length === 0) return ["it couldn't find any fibres"];
  for (const s of r.sections) {
    const total = s.fibres.reduce((t, f) => t + f.pct, 0);
    if (Math.abs(total - 100) > 1) reasons.push(`${s.part === "main" ? "the fibres" : `the ${s.part}`} add up to ${Math.round(total * 10) / 10}%, not 100%`);
  }
  if (r.confidence < 0.5) reasons.push("it wasn't sure about some of the words");
  if (r.notes.some((n) => n.startsWith("no percentage found"))) reasons.push("it couldn't read any percentage, so it assumed 100%");
  return reasons;
}
