/**
 * Typed or pasted label text: which reader to trust.
 *
 * The rule parser is exact on tidy text ("60% cotton, 40% polyester", "Shell 100% nylon,
 * Lining 100% polyester") but can't read foreign or misspelled names ("Baumwolle 100%",
 * "100% C0TTON", "algodón"). The trained model reads those, but on unusual tidy text it can
 * do worse. So: the rules when they recognise at least half of what the label lists,
 * otherwise the model. "Type it" and the paste box both use this, so they agree.
 */
import { parseComposition } from "./parseComposition";

export function rulesReadWell(text: string): boolean {
  const parsed = parseComposition(text);
  if (parsed.fibres.length === 0) return false;
  const known = parsed.fibres.reduce((sum, f) => sum + f.labelPercent, 0);
  const unknown = parsed.unknown.reduce((sum, u) => sum + u.percent, 0);
  return known >= 0.5 * (known + unknown);
}

/**
 * Certification marks ("(GOTS certified)", "OCS", "RWS") say how a fibre was grown, not what
 * it is; the model was never trained on them and can misread them as fibres. The word
 * "organic" that matters stays.
 */
export function withoutCertifications(text: string): string {
  return text
    .replace(/\([^)]*\b(certified|certification|gots|ocs|grs|rcs|rws|fsc|oeko[- ]?tex|bci)\b[^)]*\)/gi, " ")
    .replace(/\b(gots|ocs|grs|rcs|rws|fsc|oeko[- ]?tex)(\s+certified)?\b/gi, " ")
    .replace(/\bpercent\b/gi, "%")
    .replace(/[ \t]+/g, " ")
    .trim();
}
