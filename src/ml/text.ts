/**
 * Text helpers that behave like the Python versions in ml/weft_ml (textproc.py, features.py).
 * Python strings count code points, so slicing and lengths here do too.
 */

export interface Token {
  text: string;
  start: number;
  end: number;
  line: number;
}

// Same pattern as TOKEN_RE in ml/weft_ml/textproc.py.
const TOKEN_RE = /\p{Nd}+(?:[.,]\p{Nd}+)?\s?%|[^\s/|;:()%·•]+%?|%/gu;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
  let line = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const start = m.index;
    let end = start + m[0].length;
    // Trim trailing punctuation like "cotton," or "40%." but keep decimals inside numbers.
    while (end > start + 1 && ".,-–".includes(text[end - 1])) end--;
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= start) line++;
    tokens.push({ text: text.slice(start, end), start, end, line });
  }
  return tokens;
}

/** Group BIO tags into [label, firstToken, lastTokenExclusive]. */
export function spansFromTags(tokens: Token[], tags: string[]): [string, number, number][] {
  const out: [string, number, number][] = [];
  let i = 0;
  while (i < tokens.length) {
    const tag = tags[i];
    if (tag === "O") {
      i++;
      continue;
    }
    const label = tag.slice(2);
    let j = i + 1;
    while (j < tokens.length && tags[j] === `I-${label}` && tokens[j].line === tokens[i].line) j++;
    out.push([label, i, j]);
    i = j;
  }
  return out;
}

// ---------------------------------------------------------------- Python string predicates

const UPPER = /[\p{Uppercase}]/u;
const LOWER = /[\p{Lowercase}]/u;
const CASED = /[\p{Uppercase}\p{Lowercase}\p{Lt}]/u;
// str.isdigit(): decimal digits plus digits like superscripts and circled numbers.
const DIGIT = /[\p{Nd}²³¹⁰⁴-⁹₀-₉①-⑨⑴-⑼⒈-⒐]/u;
const SPACE = /^\s$/u;

export const chars = (s: string): string[] => Array.from(s);
export const isDigit = (ch: string) => DIGIT.test(ch);
export const isSpace = (ch: string) => SPACE.test(ch);

/** str.isupper(): at least one cased character, and every cased character is uppercase. */
export function isUpper(s: string): boolean {
  let cased = false;
  for (const ch of s) {
    if (LOWER.test(ch) || (CASED.test(ch) && !UPPER.test(ch))) return false;
    if (UPPER.test(ch)) cased = true;
  }
  return cased;
}

/** str.islower(): at least one cased character, and every cased character is lowercase. */
export function isLower(s: string): boolean {
  let cased = false;
  for (const ch of s) {
    if (UPPER.test(ch) || (CASED.test(ch) && !LOWER.test(ch))) return false;
    if (LOWER.test(ch)) cased = true;
  }
  return cased;
}

/** Python's round(x, digits) for the values we meet: halves round to even. */
export function pyRound(x: number, digits = 1): number {
  const f = 10 ** digits;
  const y = x * f;
  const fl = Math.floor(y);
  const diff = y - fl;
  let r: number;
  if (diff > 0.5) r = fl + 1;
  else if (diff < 0.5) r = fl;
  else r = fl % 2 === 0 ? fl : fl + 1;
  return r / f;
}

/** Python's f"{x:g}" for percentages. */
export function fmtG(x: number): string {
  return String(Number(x.toPrecision(6)));
}
