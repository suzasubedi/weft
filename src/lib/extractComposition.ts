import { parseComposition } from "./parseComposition.js";

/**
 * Pull the fibre composition out of messy text: OCR output from a care-label photo,
 * or the text of a product web page.
 *
 * Care labels repeat the same composition in many languages and mix in care symbols,
 * sizes and factory codes. We keep only the lines that have a percentage *and* a fibre
 * we recognise, drop exact duplicates, and return them one per line so the user can
 * check them before scoring.
 */
export function extractComposition(rawText: string): string | null {
  const lines = fixOcrDigits(rawText)
    .split(/\r?\n|\s\|\s|•/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const kept: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (!/\d\s*%/.test(line)) continue;
    const parsed = parseComposition(line);
    if (parsed.fibres.length === 0) continue;

    const cleaned = keepFibreSegments(line);
    const key = cleaned.toLowerCase().replace(/[^a-z0-9%]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(cleaned);
  }

  return kept.length > 0 ? kept.join("\n") : null;
}

/**
 * OCR often reads 0 as O, 1 as l or I, and 5 as S inside numbers. Only touch
 * characters that sit directly in front of a percent sign, so words are left alone.
 */
export function fixOcrDigits(text: string): string {
  return text.replace(/(^|[^a-zA-Z])([0-9OoIlS]{1,3}(?:[.,][0-9Oo])?)(\s*)(%|°\/o|o\/o)/g, (_m, before, num, space) => {
    const digits = num.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/S/g, "5");
    return `${before}${digits}${space}%`;
  });
}

/**
 * Many labels put every language on one line: "60% cotton / coton / algodón".
 * The parser copes with that, but the textarea is easier to read if we trim each
 * "percent + name" segment down to the part before the first slash.
 */
function keepFibreSegments(line: string): string {
  return line
    .split(/(?=\b\d{1,3}(?:[.,]\d+)?\s*%)/)
    .map((segment) => segment.split(/\s[/\-–]\s/)[0].trim())
    .filter(Boolean)
    .join(" ")
    .replace(/[,;]\s*$/, "");
}
